import sgMail from "@sendgrid/mail";
import { getEnv } from "../../config/index.js";
import { ApiError } from "../../errors/index.js";
import type { EmailMessage, EmailProvider, EmailSendResult } from "./base.js";

export class SendGridEmailProvider implements EmailProvider {
  readonly name = "sendgrid" as const;

  constructor(apiKey?: string) {
    const env = getEnv();
    const key = apiKey ?? env.SENDGRID_API_KEY;
    if (!key) {
      throw new ApiError(500, "EMAIL_CONFIG", "SENDGRID_API_KEY is required when EMAIL_PROVIDER=sendgrid");
    }
    sgMail.setApiKey(key);
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const [response] = await sgMail.send({
      to: message.to,
      from: message.from,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: message.headers,
      categories: message.categories,
      customArgs: message.customArgs,
    });
    const messageId = response.headers["x-message-id"] as string | undefined;
    return { providerMessageId: messageId, accepted: response.statusCode < 300 };
  }
}
