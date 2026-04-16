import { describe, it, expect, beforeEach } from "vitest";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe.js";
import { renderDigestEmail, renderNotificationEmail } from "./templates.js";
import { ConsoleEmailProvider } from "./providers/console.js";

describe("email/unsubscribe tokens", () => {
  beforeEach(() => {
    process.env.EMAIL_UNSUBSCRIBE_SECRET = "orchestrix-test-unsubscribe-secret-xxxxxxxxxx";
    delete process.env.EMAIL_APP_URL;
  });

  it("signs and verifies a valid token round-trip", () => {
    const token = createUnsubscribeToken({
      userId: "user-123",
      organisationId: "org-456",
      scope: "organisation",
    });
    const payload = verifyUnsubscribeToken(token);
    expect(payload).toBeTruthy();
    expect(payload?.userId).toBe("user-123");
    expect(payload?.organisationId).toBe("org-456");
    expect(payload?.scope).toBe("organisation");
  });

  it("rejects tampered tokens", () => {
    const token = createUnsubscribeToken({
      userId: "u1",
      organisationId: "o1",
      scope: "all",
    });
    const [encoded, signature] = token.split(".");
    const tampered = `${encoded}.${signature?.slice(0, -2)}xx`;
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    expect(verifyUnsubscribeToken("")).toBeNull();
    expect(verifyUnsubscribeToken("invalid")).toBeNull();
    expect(verifyUnsubscribeToken("a.b.c")).toBeNull();
  });

  it("preserves event_type scope", () => {
    const token = createUnsubscribeToken({
      userId: "u1",
      organisationId: "o1",
      scope: "event_type",
      eventType: "mission.completed",
    });
    const payload = verifyUnsubscribeToken(token);
    expect(payload?.scope).toBe("event_type");
    expect(payload?.eventType).toBe("mission.completed");
  });
});

describe("email/templates", () => {
  it("renders a notification email with all sections", () => {
    const rendered = renderNotificationEmail({
      title: "Mission « Dossier client » assignée",
      body: "Vous avez été désigné·e comme responsable.",
      recipientName: "Alice",
      organisationName: "Acme Corp",
      eventType: "mission.assigned",
      actionUrl: "https://app.example.com/missions/123",
      actionLabel: "Voir la mission",
      unsubscribeUrl: "https://app.example.com/unsub/tkn",
      preferencesUrl: "https://app.example.com/prefs",
    });
    expect(rendered.subject).toContain("Acme Corp");
    expect(rendered.subject).toContain("Mission");
    expect(rendered.html).toContain("Alice");
    expect(rendered.html).toContain("https://app.example.com/missions/123");
    expect(rendered.html).toContain("Voir la mission");
    expect(rendered.html).toContain("Se désabonner");
    expect(rendered.text).toContain("Mission");
    expect(rendered.text).toContain("Désabonnement");
  });

  it("escapes HTML-dangerous characters in title and body", () => {
    const rendered = renderNotificationEmail({
      title: '<script>alert("xss")</script>',
      body: "<b>bold</b>",
      recipientName: "Bob",
      organisationName: "Acme",
      eventType: "test",
      unsubscribeUrl: "https://x/u",
      preferencesUrl: "https://x/p",
    });
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.html).toContain("&lt;b&gt;bold&lt;/b&gt;");
  });

  it("renders a digest email with multiple items", () => {
    const rendered = renderDigestEmail({
      recipientName: "Carole",
      organisationName: "Acme",
      cadence: "daily",
      items: [
        {
          title: "Mission créée",
          body: "Nouvelle mission ajoutée",
          createdAt: "2026-04-16T08:00:00Z",
          eventType: "mission.created",
          actionUrl: "https://app/x",
        },
        {
          title: "Alerte budget",
          body: null,
          createdAt: "2026-04-16T09:00:00Z",
          eventType: "budget.alert",
        },
      ],
      unsubscribeUrl: "https://x/u",
      preferencesUrl: "https://x/p",
    });
    expect(rendered.subject).toContain("Résumé quotidien");
    expect(rendered.subject).toContain("2 notifications");
    expect(rendered.html).toContain("Mission créée");
    expect(rendered.html).toContain("Alerte budget");
    expect(rendered.html).toContain("mission.created");
  });
});

describe("email/providers/ConsoleEmailProvider", () => {
  it("returns a synthetic provider message id without throwing", async () => {
    const provider = new ConsoleEmailProvider();
    const result = await provider.send({
      to: "test@example.com",
      from: "no-reply@orchestrix.local",
      subject: "Hello",
      text: "Hi",
      html: "<p>Hi</p>",
    });
    expect(result.accepted).toBe(true);
    expect(result.providerMessageId).toMatch(/^console-/);
  });
});
