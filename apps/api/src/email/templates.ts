import { getEnv } from "../config/index.js";

export interface NotificationTemplateVars {
  title: string;
  body: string | null;
  recipientName: string;
  organisationName: string;
  eventType: string;
  actionUrl?: string;
  actionLabel?: string;
  unsubscribeUrl: string;
  preferencesUrl: string;
  data?: Record<string, unknown>;
}

export interface DigestTemplateVars {
  recipientName: string;
  organisationName: string;
  cadence: "daily" | "weekly";
  items: Array<{
    title: string;
    body: string | null;
    createdAt: string;
    eventType: string;
    actionUrl?: string;
  }>;
  unsubscribeUrl: string;
  preferencesUrl: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapHtml(inner: string, preheader: string): string {
  const env = getEnv();
  const year = new Date().getUTCFullYear();
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Orchestrix</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
    <div style="display:none;visibility:hidden;opacity:0;overflow:hidden;mso-hide:all;height:0;width:0;line-height:0;max-height:0;max-width:0;font-size:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f5f7;padding:32px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.04);overflow:hidden;">
            <tr>
              <td style="background:#111827;padding:20px 32px;">
                <a href="${escapeHtml(env.EMAIL_APP_URL)}" style="color:#fff;font-weight:700;text-decoration:none;font-size:18px;letter-spacing:0.5px;">Orchestrix</a>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">${inner}</td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">
                Orchestrix &middot; ${year}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function footerBlock(vars: { unsubscribeUrl: string; preferencesUrl: string }): string {
  return `<p style="margin-top:32px;font-size:12px;color:#6b7280;line-height:1.5;">Vous recevez cet email suite aux activités de votre organisation Orchestrix. <a href="${escapeHtml(vars.preferencesUrl)}" style="color:#4f46e5;">Gérer mes préférences</a> · <a href="${escapeHtml(vars.unsubscribeUrl)}" style="color:#4f46e5;">Se désabonner</a></p>`;
}

function footerText(vars: { unsubscribeUrl: string; preferencesUrl: string }): string {
  return `\n\n--\nOrchestrix\nGérer préférences: ${vars.preferencesUrl}\nDésabonnement: ${vars.unsubscribeUrl}\n`;
}

export function renderNotificationEmail(vars: NotificationTemplateVars): RenderedEmail {
  const subject = `[${vars.organisationName}] ${vars.title}`;
  const bodyText = vars.body ?? "";
  const greeting = vars.recipientName ? `Bonjour ${vars.recipientName},` : "Bonjour,";
  const actionBlock = vars.actionUrl
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(vars.actionUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">${escapeHtml(vars.actionLabel ?? "Voir dans Orchestrix")}</a></p>`
    : "";
  const inner = `
    <p style="margin:0 0 16px 0;font-size:14px;color:#6b7280;">${escapeHtml(greeting)}</p>
    <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.4;color:#111827;">${escapeHtml(vars.title)}</h1>
    ${bodyText ? `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">${escapeHtml(bodyText).replace(/\n/g, "<br/>")}</p>` : ""}
    ${actionBlock}
    ${footerBlock(vars)}
  `;
  const text = `${greeting}\n\n${vars.title}\n\n${bodyText}${vars.actionUrl ? `\n\n${vars.actionLabel ?? "Ouvrir"}: ${vars.actionUrl}` : ""}${footerText(vars)}`;
  const preheader = bodyText ? bodyText.slice(0, 120) : vars.title;
  return { subject, text, html: wrapHtml(inner, preheader) };
}

export function renderDigestEmail(vars: DigestTemplateVars): RenderedEmail {
  const label = vars.cadence === "daily" ? "Résumé quotidien" : "Résumé hebdomadaire";
  const subject = `[${vars.organisationName}] ${label} — ${vars.items.length} notification${vars.items.length > 1 ? "s" : ""}`;
  const greeting = vars.recipientName ? `Bonjour ${vars.recipientName},` : "Bonjour,";
  const listItems = vars.items
    .map((item) => {
      const action = item.actionUrl
        ? `<a href="${escapeHtml(item.actionUrl)}" style="color:#4f46e5;text-decoration:none;">Ouvrir →</a>`
        : "";
      return `<li style="margin-bottom:16px;padding:12px;background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">
        <div style="font-weight:600;color:#111827;">${escapeHtml(item.title)}</div>
        ${item.body ? `<div style="color:#4b5563;font-size:14px;margin-top:4px;">${escapeHtml(item.body.slice(0, 240))}${item.body.length > 240 ? "…" : ""}</div>` : ""}
        <div style="color:#9ca3af;font-size:12px;margin-top:6px;">${escapeHtml(item.eventType)} · ${escapeHtml(item.createdAt)} ${action}</div>
      </li>`;
    })
    .join("\n");
  const inner = `
    <p style="margin:0 0 16px 0;font-size:14px;color:#6b7280;">${escapeHtml(greeting)}</p>
    <h1 style="margin:0 0 12px 0;font-size:20px;color:#111827;">${escapeHtml(label)}</h1>
    <p style="margin:0 0 16px 0;font-size:15px;color:#374151;">Voici un résumé des ${vars.items.length} notification(s) reçues.</p>
    <ul style="list-style:none;padding:0;margin:0;">${listItems}</ul>
    ${footerBlock(vars)}
  `;
  const text = `${greeting}\n\n${label}\n\n${vars.items
    .map((i) => `- ${i.title}${i.body ? `\n  ${i.body.slice(0, 200)}` : ""}${i.actionUrl ? `\n  ${i.actionUrl}` : ""}`)
    .join("\n\n")}${footerText(vars)}`;
  const preheader = `${vars.items.length} notification${vars.items.length > 1 ? "s" : ""} récentes`;
  return { subject, text, html: wrapHtml(inner, preheader) };
}
