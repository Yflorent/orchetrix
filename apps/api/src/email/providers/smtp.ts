import nodemailer, { type Transporter } from "nodemailer";
import { getEnv } from "../../config/index.js";
import { ApiError } from "../../errors/index.js";
import type { EmailMessage, EmailProvider, EmailSendResult } from "./base.js";

export class SmtpEmailProvider implements EmailProvider {
  readonly name = "smtp" as const;
  private transporter: Transporter;

  constructor(transporter?: Transporter) {
    if (transporter) {
      this.transporter = transporter;
      return;
    }
    const env = getEnv();
    if (!env.SMTP_HOST) {
      throw new ApiError(500, "EMAIL_CONFIG", "SMTP_HOST is required when EMAIL_PROVIDER=smtp");
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER && env.SMTP_PASSWORD
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: message.from,
      to: message.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: message.headers,
    });
    return { providerMessageId: info.messageId, accepted: (info.accepted?.length ?? 0) > 0 };
  }
}
