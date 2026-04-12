import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../server.js";
import { getDatabase, closeDatabase } from "@orchestrix/db";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Express } from "express";

const JWT_SECRET = "orchestrix-dev-secret-change-in-production";
const __dirname = dirname(fileURLToPath(import.meta.url));

function authHeader(sub = "00000000-0000-0000-0000-000000000001") {
  const token = jwt.sign({ sub }, JWT_SECRET, { expiresIn: "1h" });
  return `Bearer ${token}`;
}

let app: Express;

beforeAll(async () => {
  // PGlite init + migrations can be slow on Windows
  const tmpDir = mkdtempSync(`${tmpdir()}/orchestrix-test-`);
  process.env.DB_MODE = "pglite";
  process.env.PGLITE_DATA_DIR = tmpDir;
  process.env.NODE_ENV = "test";

  const db = getDatabase();
  const migrationsFolder = resolve(
    __dirname,
    "../../../../../packages/db/src/migrations",
  );
  await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder });

  app = createApp();
}, 30_000);

afterAll(async () => {
  await closeDatabase();
});

describe("POST /api/v1/organisations", () => {
  it("creates an organisation with default startup template", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({ name: "Test Startup", slug: "test-startup" });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Test Startup");
    expect(res.body.slug).toBe("test-startup");
    expect(res.body.templateType).toBe("startup");
    expect(res.body.settings).toBeDefined();
    expect(res.body.id).toBeDefined();
  });

  it("creates an organisation with agence template", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({ name: "Mon Agence", slug: "mon-agence", template: "agence" });

    expect(res.status).toBe(201);
    expect(res.body.templateType).toBe("agence");
  });

  it("creates an organisation with enterprise template", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({
        name: "Big Corp",
        slug: "big-corp",
        template: "enterprise",
      });

    expect(res.status).toBe(201);
    expect(res.body.templateType).toBe("enterprise");
  });

  it("returns 409 for duplicate slug", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({ name: "Duplicate", slug: "test-startup" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("ORGANISATION_SLUG_CONFLICT");
  });

  it("returns 400 for invalid slug", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({ name: "Bad Slug", slug: "INVALID_SLUG!" });

    expect(res.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app)
      .post("/api/v1/organisations")
      .send({ name: "No Auth", slug: "no-auth" });

    expect(res.status).toBe(401);
  });
});

describe("GET /api/v1/organisations", () => {
  it("lists organisations with pagination", async () => {
    const res = await request(app)
      .get("/api/v1/organisations")
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
    expect(res.body.pagination).toBeDefined();
    expect(res.body.pagination.page).toBe(1);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(3);
  });

  it("filters by template type", async () => {
    const res = await request(app)
      .get("/api/v1/organisations?template=agence")
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.every((o: { templateType: string }) => o.templateType === "agence")).toBe(
      true,
    );
  });

  it("searches by name", async () => {
    const res = await request(app)
      .get("/api/v1/organisations?search=Startup")
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("paginates correctly", async () => {
    const res = await request(app)
      .get("/api/v1/organisations?page=1&limit=2")
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(2);
    expect(res.body.pagination.limit).toBe(2);
  });
});

describe("GET /api/v1/organisations/:id", () => {
  it("returns an organisation by id", async () => {
    const list = await request(app)
      .get("/api/v1/organisations")
      .set("Authorization", authHeader());

    const org = list.body.data[0];

    const res = await request(app)
      .get(`/api/v1/organisations/${org.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(org.id);
    expect(res.body.name).toBe(org.name);
  });

  it("returns 404 for non-existent id", async () => {
    const res = await request(app)
      .get("/api/v1/organisations/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("ORGANISATION_NOT_FOUND");
  });

  it("returns 400 for invalid uuid", async () => {
    const res = await request(app)
      .get("/api/v1/organisations/not-a-uuid")
      .set("Authorization", authHeader());

    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/v1/organisations/:id", () => {
  it("updates organisation name", async () => {
    const list = await request(app)
      .get("/api/v1/organisations")
      .set("Authorization", authHeader());

    const org = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/organisations/${org.id}`)
      .set("Authorization", authHeader())
      .send({ name: "Updated Name" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated Name");
    expect(res.body.id).toBe(org.id);
  });

  it("rejects duplicate slug on update", async () => {
    const list = await request(app)
      .get("/api/v1/organisations")
      .set("Authorization", authHeader());

    const org1 = list.body.data[0];
    const org2 = list.body.data[1];

    const res = await request(app)
      .patch(`/api/v1/organisations/${org1.id}`)
      .set("Authorization", authHeader())
      .send({ slug: org2.slug });

    expect(res.status).toBe(409);
  });

  it("returns 404 for non-existent organisation", async () => {
    const res = await request(app)
      .patch("/api/v1/organisations/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader())
      .send({ name: "Ghost" });

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/v1/organisations/:id", () => {
  let orgIdToDelete: string;

  it("soft deletes an organisation", async () => {
    const create = await request(app)
      .post("/api/v1/organisations")
      .set("Authorization", authHeader())
      .send({ name: "To Delete", slug: "to-delete" });

    orgIdToDelete = create.body.id;

    const res = await request(app)
      .delete(`/api/v1/organisations/${orgIdToDelete}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(204);
  });

  it("archived organisation is not listed", async () => {
    const res = await request(app)
      .get("/api/v1/organisations")
      .set("Authorization", authHeader());

    const found = res.body.data.find(
      (o: { id: string }) => o.id === orgIdToDelete,
    );
    expect(found).toBeUndefined();
  });

  it("archived organisation returns 404 on GET", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgIdToDelete}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });

  it("returns 404 when deleting non-existent org", async () => {
    const res = await request(app)
      .delete("/api/v1/organisations/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });
});
