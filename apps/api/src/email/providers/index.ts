import { getEnv } from "../../config/index.js";
import { logger } from "../../utils/logger.js";
import { ConsoleEmailProvider } from "./console.js";
import { SmtpEmailProvider } from "./smtp.js";
import { SendGridEmailProvider } from "./sendgrid.js";
import type { EmailProvider } from "./base.js";

let _provider: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (_provider) return _provider;
  const env = getEnv();
  switch (env.EMAIL_PROVIDER) {
    case "sendgrid":
      _provider = new SendGridEmailProvider();
      break;
    case "smtp":
      _provider = new SmtpEmailProvider();
      break;
    default:
      _provider = new ConsoleEmailProvider();
      break;
  }
  logger.info({ provider: _provider.name }, "Email provider initialized");
  return _provider;
}

export function setEmailProviderForTests(provider: EmailProvider | null): void {
  _provider = provider;
}

export type { EmailProvider } from "./base.js";
export type { EmailMessage, EmailSendResult } from "./base.js";
