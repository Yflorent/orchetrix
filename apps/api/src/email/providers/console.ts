import { logger } from "../../utils/logger.js";
import type { EmailMessage, EmailProvider, EmailSendResult } from "./base.js";

export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console" as const;

  async send(message: EmailMessage): Promise<EmailSendResult> {
    logger.info(
      {
        to: message.to,
        from: message.from,
        subject: message.subject,
        categories: message.categories,
        customArgs: message.customArgs,
        bodyPreview: message.text.slice(0, 160),
      },
      "[email:console] simulated send",
    );
    return { providerMessageId: `console-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, accepted: true };
  }
}
