import { connection } from "next/server";
import { verifyMailbox, type MailboxCheck } from "@/lib/mail-delivery";

export async function POST(request: Request) {
  await connection();
  const body = (await request.json()) as Partial<MailboxCheck>;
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

  try {
    await verifyMailbox({
      delivery: body.delivery,
      gmailAddress: body.gmailAddress,
      gmailAppPassword: body.gmailAppPassword,
      smtpHost: body.smtpHost,
      smtpPort: Number(body.smtpPort) || (body.smtpSecure ? 465 : 587),
      smtpUser: body.smtpUser,
      smtpPassword: body.smtpPassword,
      smtpSecure: Boolean(body.smtpSecure),
    });
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not verify this account.";
    return Response.json({ error: message }, { status: 400 });
  }
}
