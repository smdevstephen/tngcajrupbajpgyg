import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { normalizeAppPassword, SEND_BATCH_LIMIT } from "@/lib/send-batch";

type Transporter = ReturnType<typeof nodemailer.createTransport>;

export type OutboundMessage = {
  id: string;
  to: string;
  subject: string;
  text: string;
};

export type DeliveryRequest = {
  delivery: "gmail" | "smtp";
  from: string;
  gmailAddress: string;
  gmailAppPassword: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpSecure: boolean;
  messages: OutboundMessage[];
};

export type MailboxCheck = {
  delivery: "gmail" | "smtp";
  gmailAddress?: string;
  gmailAppPassword?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  smtpSecure?: boolean;
};

const APP_PASSWORD = /^[a-zA-Z0-9]{16}$/;

function transportOptions(options: SMTPTransport.Options): SMTPTransport.Options {
  return {
    ...options,
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 60_000,
  };
}

function gmailAttempts(address: string, password: string): SMTPTransport.Options[] {
  const auth = { user: address, pass: password };
  return [
    transportOptions({ host: "smtp.gmail.com", port: 465, secure: true, auth }),
    transportOptions({ host: "smtp.gmail.com", port: 587, secure: false, requireTLS: true, auth }),
  ];
}

function smtpOptions(input: MailboxCheck): SMTPTransport.Options {
  return transportOptions({
    host: (input.smtpHost ?? "").trim(),
    port: input.smtpPort || 587,
    secure: Boolean(input.smtpSecure),
    auth: {
      user: (input.smtpUser ?? "").trim(),
      pass: input.smtpPassword ?? "",
    },
    tls: { minVersion: "TLSv1.2" },
  });
}

function closeQuietly(transporter: Transporter) {
  try {
    transporter.close();
  } catch {
    // The socket may already be gone after a failed handshake.
  }
}

function authRejected(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return /535|534|InvalidSecondFactor|Username and Password not accepted|Application-specific password/i.test(
    message,
  );
}

function transientFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return /ECONNECTION|ETIMEDOUT|ESOCKET|ECONNRESET|EPIPE|421|450|451|452/i.test(message);
}

async function openTransport(input: MailboxCheck): Promise<Transporter> {
  if (input.delivery === "gmail") {
    const user = (input.gmailAddress ?? "").trim();
    const pass = normalizeAppPassword(input.gmailAppPassword ?? "");
    if (!APP_PASSWORD.test(pass)) {
      throw new Error(
        "Gmail requires a 16-character app password. Create one in Google Account → Security → App passwords, then paste it here.",
      );
    }
    let lastError: unknown;
    for (const options of gmailAttempts(user, pass)) {
      const transporter = nodemailer.createTransport(options);
      try {
        await transporter.verify();
        return transporter;
      } catch (error) {
        lastError = error;
        closeQuietly(transporter);
        if (authRejected(error)) break;
      }
    }
    throw new Error(errorText(lastError));
  }

  const transporter = nodemailer.createTransport(smtpOptions(input));
  try {
    await transporter.verify();
    return transporter;
  } catch (error) {
    closeQuietly(transporter);
    throw new Error(errorText(error));
  }
}

// Railway's non-Pro plans drop outbound SMTP (465/587) but allow IMAP (993),
// so Gmail app passwords are verified with an IMAP login.
async function verifyGmailOverImap(address: string, password: string): Promise<void> {
  const pass = normalizeAppPassword(password);
  if (!APP_PASSWORD.test(pass)) {
    throw new Error(
      "Gmail requires a 16-character app password. Create one in Google Account → Security → App passwords, then paste it here.",
    );
  }
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: address.trim(), pass },
    logger: false,
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
  } catch (error) {
    const e = error as { authenticationFailed?: boolean; message?: string };
    if (e.authenticationFailed) {
      throw new Error(
        "Gmail refused this app password. Create a new one in Google Account → Security → App passwords and paste all 16 characters.",
      );
    }
    throw new Error(errorText(error));
  } finally {
    try {
      client.close();
    } catch {
      // already closed
    }
  }
}

// Railway's non-Pro plans block outbound SMTP, so when the Google OAuth variables
// are set, Gmail messages go out over HTTPS through the Gmail API instead.
function gmailApiConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REFRESH_TOKEN?.trim(),
  );
}

async function gmailAccessToken(): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID?.trim() ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "",
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN?.trim() ?? "",
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await response.json().catch(() => null)) as {
    access_token?: string;
    error_description?: string;
  } | null;
  if (!response.ok || !data?.access_token) {
    throw new Error(
      `Google rejected the refresh token: ${data?.error_description ?? response.status}. Re-authorize the Gmail account and update GOOGLE_REFRESH_TOKEN.`,
    );
  }
  return data.access_token;
}

async function sendViaGmailApi(
  messages: OutboundMessage[],
  from: string,
  onProgress?: (done: number, total: number, email: string) => void,
): Promise<{ sentIds: string[]; failed: { id: string; error: string }[] }> {
  const accessToken = await gmailAccessToken();
  const builder = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const sentIds: string[] = [];
  const failed: { id: string; error: string }[] = [];
  onProgress?.(0, messages.length, "");
  for (const message of messages) {
    try {
      const built = await builder.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      const raw = (built.message as Buffer).toString("base64url");
      const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) {
        sentIds.push(message.id);
      } else {
        const detail = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        failed.push({
          id: message.id,
          error: (detail?.error?.message ?? `Gmail API returned ${response.status}.`).slice(0, 240),
        });
      }
    } catch (error) {
      failed.push({
        id: message.id,
        error: error instanceof Error ? error.message.slice(0, 240) : "Could not send email.",
      });
    }
    onProgress?.(sentIds.length + failed.length, messages.length, message.to);
  }
  return { sentIds, failed };
}

export async function verifyMailbox(input: MailboxCheck): Promise<void> {
  if (input.delivery === "gmail") {
    await verifyGmailOverImap(input.gmailAddress ?? "", input.gmailAppPassword ?? "");
    return;
  }
  const transporter = await openTransport(input);
  closeQuietly(transporter);
}

function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "Could not send email.";
  const flat = message.replace(/\s+/g, " ");
  if (/534-5\.7\.9|InvalidSecondFactor|Application-specific password required/i.test(flat)) {
    return "Gmail requires a 16-character app password. Create one in Google Account → Security → App passwords, then paste it here.";
  }
  if (/535-5\.7\.8|Username and Password not accepted/i.test(flat)) {
    return "Gmail refused this app password. Create a new one in Google Account → Security → App passwords and paste all 16 characters.";
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ESOCKET|ECONNECTION|ECONNRESET/i.test(flat)) {
    return "Could not reach the mail server. Check the host, port, and network, then verify the account again.";
  }
  if (/Too many login attempts|421|450|451|452/i.test(flat)) {
    return "The mail server is rate-limiting this account. Wait a few minutes, then send the remaining addresses.";
  }
  return flat.slice(0, 240);
}

export async function deliverMessages(
  input: DeliveryRequest,
  onProgress?: (done: number, total: number, email: string) => void,
): Promise<{
  sentIds: string[];
  failed: { id: string; error: string }[];
}> {
  const messages = input.messages.filter(
    (message) => message.id && message.to.includes("@") && message.subject && message.text,
  );
  if (messages.length === 0) return { sentIds: [], failed: [] };
  if (messages.length > SEND_BATCH_LIMIT) {
    throw new Error("Send 100 addresses or fewer at a time.");
  }

  if (input.delivery === "gmail" && gmailApiConfigured()) {
    return sendViaGmailApi(messages, input.gmailAddress.trim(), onProgress);
  }

  let transporter = await openTransport(input);
  const from =
    input.delivery === "gmail" ? input.gmailAddress.trim() : input.from.trim() || input.smtpUser.trim();
  const sentIds: string[] = [];
  const failed: { id: string; error: string }[] = [];
  const total = messages.length;
  onProgress?.(0, total, "");
  try {
    for (const message of messages) {
      const mail = {
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      };
      try {
        await transporter.sendMail(mail);
        sentIds.push(message.id);
      } catch (error) {
        if (!transientFailure(error)) {
          failed.push({ id: message.id, error: errorText(error) });
        } else {
          closeQuietly(transporter);
          try {
            transporter = await openTransport(input);
            await transporter.sendMail(mail);
            sentIds.push(message.id);
          } catch (retryError) {
            failed.push({ id: message.id, error: errorText(retryError) });
          }
        }
      }
      onProgress?.(sentIds.length + failed.length, total, message.to);
    }
  } finally {
    closeQuietly(transporter);
  }
  return { sentIds, failed };
}
