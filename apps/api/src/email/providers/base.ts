export interface EmailMessage {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  categories?: string[];
  customArgs?: Record<string, string>;
}

export interface EmailSendResult {
  providerMessageId?: string;
  accepted?: boolean;
}

export interface EmailProvider {
  readonly name: "console" | "smtp" | "sendgrid";
  send(message: EmailMessage): Promise<EmailSendResult>;
}
