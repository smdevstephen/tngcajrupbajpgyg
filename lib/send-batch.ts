export const SEND_BATCH_LIMIT = 100;

export function normalizeAppPassword(value: string): string {
  return value.replace(/\s+/g, "");
}

export function batchesOf<T>(items: T[], size = SEND_BATCH_LIMIT): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}
