const LIMIT = 2;
let active = 0;
const waiting: Array<() => void> = [];

export async function withPreviewSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= LIMIT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active += 1;
  try {
    return await work();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}
