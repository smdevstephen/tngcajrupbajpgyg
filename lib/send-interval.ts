export const SEND_GAP_MIN_MS = 10_000;
export const SEND_GAP_MAX_MS = 30_000;
export const SEND_GAP_AVG_MS = (SEND_GAP_MIN_MS + SEND_GAP_MAX_MS) / 2;

export function randomSendGapMs(): number {
  const span = SEND_GAP_MAX_MS - SEND_GAP_MIN_MS;
  return SEND_GAP_MIN_MS + Math.floor(Math.random() * (span + 1));
}

type EstimateItem = { status: string };

export function estimateRemainingMs(items: EstimateItem[], waitUntil: number | null, now: number): number {
  const queued = items.filter((item) => item.status === "queued").length;
  const waiting = items.some((item) => item.status === "waiting");
  const sending = items.some((item) => item.status === "sending");
  const attempted = items.some((item) => item.status === "sent" || item.status === "failed");
  if (queued === 0 && !waiting && !sending) return 0;
  if (waiting && waitUntil) return Math.max(0, waitUntil - now) + queued * SEND_GAP_AVG_MS;
  if (sending || attempted) return queued * SEND_GAP_AVG_MS;
  return Math.max(0, queued - 1) * SEND_GAP_AVG_MS;
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return "Finishing";
  const totalSeconds = Math.ceil(ms / 1000);
  if (totalSeconds < 60) return `About ${totalSeconds}s left`;
  let minutes = Math.ceil(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  minutes %= 60;
  if (hours === 0) return `About ${minutes} min left`;
  if (minutes === 0) return `About ${hours} h left`;
  return `About ${hours} h ${minutes} min left`;
}
