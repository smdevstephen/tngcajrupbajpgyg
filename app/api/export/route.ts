import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { exportDatabase } from "@/lib/sqlite-store";

function authorized(request: Request): boolean {
  const expected = process.env.EXPORT_TOKEN;
  if (!expected) return false;
  const header = request.headers.get("authorization");
  const provided =
    header?.startsWith("Bearer ") ? header.slice(7) : new URL(request.url).searchParams.get("token") ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  await connection();
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return new Response(new Uint8Array(exportDatabase()), {
    headers: {
      "Content-Type": "application/vnd.sqlite3",
      "Content-Disposition": `attachment; filename="email-sender-bot-${stamp}.sqlite"`,
      "Cache-Control": "no-store",
    },
  });
}
