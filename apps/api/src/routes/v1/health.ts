import { Router } from "express";
import { sql } from "drizzle-orm";
import { getDatabase } from "@orchestrix/db";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok", version: process.env.npm_package_version ?? "0.1.0" });
});

router.get("/ready", async (_req, res) => {
  try {
    const db = getDatabase();
    await db.execute(sql`SELECT 1`);
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "not_ready", reason: "database unavailable" });
  }
});

export default router;
