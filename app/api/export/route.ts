import { connection } from "next/server";
import { exportDatabase } from "@/lib/sqlite-store";

export async function GET() {
  await connection();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return new Response(new Uint8Array(exportDatabase()), {
    headers: {
      "Content-Type": "application/vnd.sqlite3",
      "Content-Disposition": `attachment; filename="email-sender-bot-${stamp}.sqlite"`,
      "Cache-Control": "no-store",
    },
  });
}
