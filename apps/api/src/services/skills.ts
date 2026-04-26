import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, eq, isNotNull } from "drizzle-orm";
import {
  getDatabase,
  agentCapacites,
  capacites,
} from "@orchestrix/db";
import { createLogger } from "../utils/logger.js";

const log = createLogger("services:skills");

export interface MaterialisedSkill {
  slug: string;
  name: string;
  sourceCapaciteId: string;
}

export interface SkillsDir {
  /** Absolute path to a tmp directory that already contains `.claude/skills/<slug>/SKILL.md` files. */
  dir: string;
  skills: MaterialisedSkill[];
  cleanup: () => Promise<void>;
}

/**
 * Materialises the `body` of every `type='skill'` capacite assigned to an
 * agent into an ephemeral directory suitable for `claude --add-dir`. Callers
 * MUST invoke `cleanup()` after the CLI run — even on error — to avoid
 * leaking tmp dirs. Returns an empty skills[] if the agent has none, which
 * is the signal for the caller to skip passing --add-dir entirely.
 */
export async function buildSkillsDir(agentId: string): Promise<SkillsDir> {
  const db = getDatabase();
  const rows = await db
    .select({
      id: capacites.id,
      slug: capacites.slug,
      name: capacites.name,
      body: capacites.body,
    })
    .from(agentCapacites)
    .innerJoin(capacites, eq(agentCapacites.capaciteId, capacites.id))
    .where(
      and(
        eq(agentCapacites.agentId, agentId),
        eq(capacites.type, "skill"),
        isNotNull(capacites.body),
      ),
    );

  // mkdtemp succeeds even when we have no skills — we still return a valid
  // dir so callers can use a uniform cleanup path, but we flag skills=[] so
  // they can choose not to pass --add-dir when empty.
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "orchestrix-skills-"));
  const skillsRoot = path.join(root, ".claude", "skills");
  await fs.mkdir(skillsRoot, { recursive: true });

  const materialised: MaterialisedSkill[] = [];
  for (const row of rows) {
    if (!row.body || row.body.trim().length === 0) continue;
    const slug = sanitiseSlug(row.slug);
    if (!slug) continue;
    const skillDir = path.join(skillsRoot, slug);
    try {
      await fs.mkdir(skillDir, { recursive: true });
      await fs.writeFile(path.join(skillDir, "SKILL.md"), row.body, "utf8");
      materialised.push({ slug, name: row.name, sourceCapaciteId: row.id });
    } catch (err) {
      log.warn({ err, slug, agentId }, "skipping skill, write failed");
    }
  }

  return {
    dir: root,
    skills: materialised,
    cleanup: async () => {
      try {
        await fs.rm(root, { recursive: true, force: true });
      } catch (err) {
        log.warn({ err, dir: root }, "failed to clean up skills dir");
      }
    },
  };
}

// Slug sanitisation: Claude skills expect safe POSIX-ish names. We don't try
// to invent one here — if the DB slug is already garbage we just drop the
// skill rather than silently corrupting the filesystem. Slugs in Orchestrix
// are validated at create time so this is a belt-and-braces check.
function sanitiseSlug(slug: string): string | null {
  const trimmed = slug.trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) return null;
  if (trimmed.startsWith(".") || trimmed.startsWith("/")) return null;
  return trimmed;
}
