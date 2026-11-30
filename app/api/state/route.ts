import { connection } from "next/server";
import { readState, writeSending, writeTemplates } from "@/lib/sqlite-store";
import type { SendingState } from "@/lib/sending-storage";
import type { EmailTemplate } from "@/lib/types/email-template";

export async function GET() {
  await connection();
  return Response.json(readState());
}

export async function PUT(request: Request) {
  await connection();
  const body = (await request.json()) as {
    templates?: EmailTemplate[];
    sending?: SendingState;
  };
  if (Array.isArray(body.templates)) writeTemplates(body.templates);
  if (body.sending && typeof body.sending === "object") writeSending(body.sending);
  return Response.json(readState());
}
