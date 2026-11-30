import nodemailer from "nodemailer";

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

function mailboxTransport(input: MailboxCheck) {
  if (input.delivery === "gmail") {
    return nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: (input.gmailAddress ?? "").trim(),
        pass: (input.gmailAppPassword ?? "").replace(/\s+/g, ""),
      },
    });
  }
  return nodemailer.createTransport({
    host: (input.smtpHost ?? "").trim(),
    port: input.smtpPort || 587,
    secure: Boolean(input.smtpSecure),
    auth: {
      user: (input.smtpUser ?? "").trim(),
      pass: input.smtpPassword ?? "",
    },
  });
}

export async function verifyMailbox(input: MailboxCheck): Promise<void> {
  try {
    await mailboxTransport(input).verify();
  } catch (error) {
    throw new Error(errorText(error));
  }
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
  return flat.slice(0, 240);
}

export async function deliverMessages(
  input: DeliveryRequest,
  onProgress?: (done: number, total: number) => void,
): Promise<{
  sentIds: string[];
  failed: { id: string; error: string }[];
}> {
  const messages = input.messages.filter(
    (message) => message.id && message.to.includes("@") && message.subject && message.text,
  );
  if (messages.length === 0) return { sentIds: [], failed: [] };
  if (messages.length > 100) {
    throw new Error("Send 100 addresses or fewer at a time.");
  }

  const transporter = mailboxTransport(input);

  try {
    await transporter.verify();
  } catch (error) {
    throw new Error(errorText(error));
  }

  const from =
    input.delivery === "gmail" ? input.gmailAddress.trim() : input.from.trim() || input.smtpUser.trim();
  const sentIds: string[] = [];
  const failed: { id: string; error: string }[] = [];
  const total = messages.length;
  onProgress?.(0, total);
  for (const message of messages) {
    try {
      await transporter.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      sentIds.push(message.id);
    } catch (error) {
      failed.push({ id: message.id, error: errorText(error) });
    }
    onProgress?.(sentIds.length + failed.length, total);
  }
  return { sentIds, failed };
}
