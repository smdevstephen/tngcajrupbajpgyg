import { connection } from "next/server";
import { readBackgroundSend, writeBackgroundSend } from "@/lib/sqlite-store";

export async function GET() {
  await connection();
  return Response.json({ backgroundSend: readBackgroundSend() });
}

export async function PUT(request: Request) {
  await connection();
  const body = (await request.json()) as { backgroundSend?: unknown };
  writeBackgroundSend(body.backgroundSend ?? null);
  return Response.json({ backgroundSend: readBackgroundSend() });
}
