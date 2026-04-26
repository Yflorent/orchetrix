#!/usr/bin/env node
// One-off sweep to align every page with the Linear-style design tokens.
// Idempotent — safe to re-run, only replaces known legacy patterns.

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = "D:/Projets/claude/Orchestrix/apps/web/src";

const REPLACEMENTS = [
  // Headers: 2xl bold → xl medium tracking-tight. Only touches page-level h1.
  [/className="text-2xl font-bold text-\[var\(--color-text-primary\)\]"/g,
   'className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight"'],
  [/className="text-2xl font-bold text-\[var\(--color-text-primary\)\] mb-2"/g,
   'className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight mb-2"'],
  [/className="text-2xl font-bold tracking-tight text-\[var\(--color-text-primary\)\]"/g,
   'className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight"'],

  // Page root grey bg → white.
  [/className="min-h-screen bg-\[var\(--color-bg-secondary\)\]"/g,
   'className="min-h-screen bg-[var(--color-bg-primary)]"'],

  // Legacy Tailwind primary-* saturation → neutral indigo tokens.
  [/bg-primary-50 text-primary-800/g,
   'bg-[var(--color-info-bg)] text-[var(--color-border-focus)]'],
  [/bg-primary-100 text-primary-700/g,
   'bg-[var(--color-info-bg)] text-[var(--color-border-focus)]'],
  [/bg-primary-100 text-primary-800/g,
   'bg-[var(--color-info-bg)] text-[var(--color-border-focus)]'],
  [/text-primary-600\b/g, 'text-[var(--color-border-focus)]'],
  [/text-primary-700\b/g, 'text-[var(--color-border-focus)]'],
  [/bg-primary-50\b/g, 'bg-[var(--color-info-bg)]'],
  [/bg-primary-100\b/g, 'bg-[var(--color-info-bg)]'],
  [/border-primary-200\b/g, 'border-[var(--color-border-focus)]/30'],
  [/border-primary-500\b/g, 'border-[var(--color-border-focus)]'],
  [/ring-primary-200\b/g, 'ring-[var(--color-border-focus)]/30'],

  // Status colors → tokens.
  [/bg-green-500\/10 text-green-600/g,
   'bg-[var(--color-success-bg)] text-[var(--color-success)]'],
  [/bg-green-500\/10 text-green-500/g,
   'bg-[var(--color-success-bg)] text-[var(--color-success)]'],
  [/bg-emerald-500\/10 text-emerald-600/g,
   'bg-[var(--color-success-bg)] text-[var(--color-success)]'],
  [/bg-red-500\/10 text-red-600/g,
   'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'],
  [/bg-red-500\/10 text-red-500/g,
   'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'],
  [/bg-amber-500\/10 text-amber-600/g,
   'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'],
  [/bg-amber-500\/10 text-amber-500/g,
   'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'],

  // Hard-coded hex status → tokens (keeps text semantics).
  [/text-\[#dc2626\]/g, 'text-[var(--color-danger)]'],
  [/bg-\[#fef2f2\] border border-\[#fecaca\] text-\[#dc2626\]/g,
   'bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/30 text-[var(--color-danger)]'],
];

let filesTouched = 0;
let replacements = 0;

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const s = statSync(p);
    if (s.isDirectory()) {
      walk(p);
      continue;
    }
    const ext = extname(p);
    if (![".tsx", ".ts"].includes(ext)) continue;
    const orig = readFileSync(p, "utf8");
    let next = orig;
    let localCount = 0;
    for (const [re, sub] of REPLACEMENTS) {
      next = next.replace(re, (...args) => {
        localCount += 1;
        return typeof sub === "function" ? sub(...args) : sub;
      });
    }
    if (next !== orig) {
      writeFileSync(p, next, "utf8");
      filesTouched += 1;
      replacements += localCount;
      console.log(`  ${p.replace(ROOT, ".").replace(/\\/g, "/")}  (+${localCount})`);
    }
  }
}

console.log("Sweeping apps/web/src for Linear-style tokens…");
walk(ROOT);
console.log(`\nDone. ${replacements} replacements across ${filesTouched} files.`);
