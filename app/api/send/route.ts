import { connection } from "next/server";
import { deliverMessages, type DeliveryRequest } from "@/lib/mail-delivery";
import { normalizeAppPassword } from "@/lib/send-batch";
import { readState } from "@/lib/sqlite-store";
import type { GmailAccount, SmtpAccount } from "@/lib/sending-storage";

function gmailIsVerified(accounts: GmailAccount[], address: string, password: string): boolean {
  const normalizedAddress = address.trim().toLowerCase();
  const normalizedPassword = normalizeAppPassword(password);
  return accounts.some(
    (account) =>
      account.verified &&
      account.address.trim().toLowerCase() === normalizedAddress &&
      normalizeAppPassword(account.appPassword) === normalizedPassword,
  );
}

function smtpIsVerified(
  accounts: SmtpAccount[],
  input: { host: string; port: number; user: string; password: string; secure: boolean },
): boolean {
  const host = input.host.trim().toLowerCase();
  const user = input.user.trim().toLowerCase();
  const port = input.port || (input.secure ? 465 : 587);
  return accounts.some((account) => {
    const accountPort = Number(account.port) || (account.secure ? 465 : 587);
    return (
      account.verified &&
      account.host.trim().toLowerCase() === host &&
      account.user.trim().toLowerCase() === user &&
      account.password === input.password &&
      accountPort === port &&
      Boolean(account.secure) === input.secure
    );
  });
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json()) as Partial<DeliveryRequest>;
  if (body.delivery !== "gmail" && body.delivery !== "smtp") {
    return Response.json({ error: "Choose Gmail or SMTP." }, { status: 400 });
  }
  if (body.delivery === "gmail") {
    if (!body.gmailAddress?.includes("@") || !body.gmailAppPassword) {
      return Response.json({ error: "Enter the Gmail address and app password." }, { status: 400 });
    }
  } else if (!body.smtpHost?.trim() || !body.smtpUser?.trim() || !body.smtpPassword) {
    return Response.json({ error: "Enter the SMTP host, username, and password." }, { status: 400 });
  }

  const delivery = body.delivery;
  const { sending } = readState();
  if (delivery === "gmail") {
    if (!gmailIsVerified(sending.gmailAccounts, body.gmailAddress ?? "", body.gmailAppPassword ?? "")) {
      return Response.json(
        { error: "Verify this Gmail account under Courier before sending." },
        { status: 400 },
      );
    }
  } else if (
    !smtpIsVerified(sending.smtpAccounts, {
      host: body.smtpHost ?? "",
      port: Number(body.smtpPort) || (body.smtpSecure ? 465 : 587),
      user: body.smtpUser ?? "",
      password: body.smtpPassword ?? "",
      secure: Boolean(body.smtpSecure),
    })
  ) {
    return Response.json({ error: "Verify this SMTP account under Courier before sending." }, { status: 400 });
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const write = (event: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const result = await deliverMessages(
          {
            delivery,
            from: body.from ?? "",
            gmailAddress: body.gmailAddress ?? "",
            gmailAppPassword: body.gmailAppPassword ?? "",
            smtpHost: body.smtpHost ?? "",
            smtpPort: Number(body.smtpPort) || (body.smtpSecure ? 465 : 587),
            smtpUser: body.smtpUser ?? "",
            smtpPassword: body.smtpPassword ?? "",
            smtpSecure: Boolean(body.smtpSecure),
            messages: Array.isArray(body.messages) ? body.messages : [],
          },
          (done, total, email) => write({ type: "progress", done, total, email }),
        );
        write({ type: "done", sentIds: result.sentIds, failed: result.failed });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not send email.";
        write({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
