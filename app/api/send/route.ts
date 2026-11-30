import { connection } from "next/server";
import { deliverMessages, type DeliveryRequest } from "@/lib/mail-delivery";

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
          (done, total) => write({ type: "progress", done, total }),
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
