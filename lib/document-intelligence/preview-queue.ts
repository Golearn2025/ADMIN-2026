const LIMIT = 1;
let active = 0;
const waiting: Array<() => void> = [];

export async function withHeavyWorkSlot<T>(work: () => Promise<T>): Promise<T> {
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

export const withPreviewSlot = withHeavyWorkSlot;
