import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import jwt from "jsonwebtoken";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@orchestrix/db/schema";

process.env.JWT_SECRET = "test-secret-key-that-is-at-least-32-chars";
process.env.JWT_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";

let pglite: PGlite;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any;

beforeAll(async () => {
  pglite = new PGlite();
  db = drizzle({ client: pglite, schema });

  await pglite.exec(`
    CREATE TABLE IF NOT EXISTS "users" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "email" varchar(255) NOT NULL UNIQUE,
      "password_hash" text,
      "name" varchar(255) NOT NULL,
      "avatar_url" text,
      "sso_provider" varchar(50),
      "sso_external_id" varchar(255),
      "email_verified" boolean DEFAULT false NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "organisations" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "slug" varchar(100) NOT NULL UNIQUE,
      "template_type" varchar(50) DEFAULT 'startup' NOT NULL,
      "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "logo_url" text,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
      "archived_at" timestamp with time zone
    );

    CREATE TABLE IF NOT EXISTS "organisation_members" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "role" varchar(50) DEFAULT 'member' NOT NULL,
      "permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "joined_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "sessions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "token_hash" text NOT NULL UNIQUE,
      "ip_address" text,
      "user_agent" text,
      "expires_at" timestamp with time zone NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    );
  `);

  vi.mock("@orchestrix/db", async (importOriginal) => {
    const original = await importOriginal<typeof import("@orchestrix/db")>();
    return {
      ...original,
      getDatabase: () => db,
    };
  });
});

afterAll(async () => {
  await pglite.close();
});

beforeEach(async () => {
  await pglite.exec(`
    DELETE FROM "sessions";
    DELETE FROM "organisation_members";
    DELETE FROM "users";
    DELETE FROM "organisations";
  `);
});

describe("auth service", () => {
  async function getAuthService() {
    return await import("./auth.js");
  }

  describe("register", () => {
    it("creates a new user and returns id, email, name", async () => {
      const auth = await getAuthService();
      const user = await auth.register("alice@example.com", "password123", "Alice");

      expect(user).toMatchObject({
        email: "alice@example.com",
        name: "Alice",
      });
      expect(user.id).toBeDefined();
    });

    it("normalizes email to lowercase", async () => {
      const auth = await getAuthService();
      const user = await auth.register("Alice@Example.COM", "password123", "Alice");
      expect(user.email).toBe("alice@example.com");
    });

    it("rejects duplicate email", async () => {
      const auth = await getAuthService();
      await auth.register("alice@example.com", "password123", "Alice");

      await expect(
        auth.register("alice@example.com", "other-pass", "Alice2"),
      ).rejects.toMatchObject({ code: "AUTH_EMAIL_EXISTS" });
    });
  });

  describe("login", () => {
    it("returns access token, refresh token, and user on valid credentials", async () => {
      const auth = await getAuthService();
      await auth.register("bob@example.com", "securepass1", "Bob");

      const result = await auth.login("bob@example.com", "securepass1", {});

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user).toMatchObject({ email: "bob@example.com", name: "Bob" });

      const decoded = jwt.decode(result.accessToken) as Record<string, unknown>;
      expect(decoded.sub).toBe(result.user.id);
    });

    it("rejects wrong password", async () => {
      const auth = await getAuthService();
      await auth.register("bob@example.com", "securepass1", "Bob");

      await expect(
        auth.login("bob@example.com", "wrong-password", {}),
      ).rejects.toMatchObject({ code: "AUTH_INVALID_CREDENTIALS" });
    });

    it("rejects non-existent email", async () => {
      const auth = await getAuthService();

      await expect(
        auth.login("ghost@example.com", "anything", {}),
      ).rejects.toMatchObject({ code: "AUTH_INVALID_CREDENTIALS" });
    });
  });

  describe("refresh", () => {
    it("issues new token pair and invalidates old refresh token", async () => {
      const auth = await getAuthService();
      await auth.register("carol@example.com", "mypass123", "Carol");
      const loginResult = await auth.login("carol@example.com", "mypass123", {});

      const refreshResult = await auth.refresh(loginResult.refreshToken, {});

      expect(refreshResult.accessToken).toBeDefined();
      expect(refreshResult.refreshToken).toBeDefined();
      expect(refreshResult.refreshToken).not.toBe(loginResult.refreshToken);

      await expect(
        auth.refresh(loginResult.refreshToken, {}),
      ).rejects.toMatchObject({ code: "AUTH_SESSION_EXPIRED" });
    });

    it("rejects invalid refresh token", async () => {
      const auth = await getAuthService();

      await expect(
        auth.refresh("00000000-0000-0000-0000-000000000000", {}),
      ).rejects.toMatchObject({ code: "AUTH_SESSION_EXPIRED" });
    });
  });

  describe("logout", () => {
    it("invalidates the refresh token", async () => {
      const auth = await getAuthService();
      await auth.register("dave@example.com", "davepass1", "Dave");
      const loginResult = await auth.login("dave@example.com", "davepass1", {});

      await auth.logout(loginResult.refreshToken);

      await expect(
        auth.refresh(loginResult.refreshToken, {}),
      ).rejects.toMatchObject({ code: "AUTH_SESSION_EXPIRED" });
    });
  });
});
