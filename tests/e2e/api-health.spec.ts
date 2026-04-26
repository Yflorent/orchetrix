import { test, expect } from "@playwright/test";

test.describe("API Health", () => {
  test("API health endpoint responds", async ({ request }) => {
    const response = await request.get("http://localhost:3001/health");
    expect(response.ok()).toBeTruthy();

    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("orchestrix-api");
  });

  test("API auth endpoints are reachable", async ({ request }) => {
    const loginResponse = await request.post(
      "http://localhost:3001/api/v1/auth/login",
      {
        data: {
          email: "nonexistent@orchestrix.test",
          password: "WrongPassword123!",
        },
      },
    );
    expect(loginResponse.status()).toBeGreaterThanOrEqual(400);
    expect(loginResponse.status()).toBeLessThan(600);
  });
});
