export const POSITION_GAP = 1024;
export const MIN_POSITION_GAP = 0.0001;

export function getAppendPosition(lastPosition: number | null): number {
  return lastPosition === null ? POSITION_GAP : lastPosition + POSITION_GAP;
}

export function getPrependPosition(firstPosition: number): number {
  return firstPosition / 2;
}

export function getBetweenPosition(prevPosition: number, nextPosition: number): number {
  return (prevPosition + nextPosition) / 2;
}

export function calculatePosition(
  prevPosition: number | null,
  nextPosition: number | null
): number {
  if (prevPosition === null && nextPosition === null) {
    return POSITION_GAP;
  }

  if (prevPosition === null && nextPosition !== null) {
    return getPrependPosition(nextPosition);
  }

  if (prevPosition !== null && nextPosition === null) {
    return getAppendPosition(prevPosition);
  }

  return getBetweenPosition(prevPosition as number, nextPosition as number);
}

export function needsRebalance(
  prevPosition: number | null,
  nextPosition: number | null
): boolean {
  if (prevPosition !== null && nextPosition !== null) {
    return nextPosition - prevPosition <= MIN_POSITION_GAP;
  }

  if (prevPosition === null && nextPosition !== null) {
    return nextPosition <= MIN_POSITION_GAP;
  }

  return false;
}

export function buildRebalancedPositions<T extends { id: string }>(
  items: readonly T[]
): Array<{ id: string; position: number }> {
  return items.map((item, index) => ({
    id: item.id,
    position: (index + 1) * POSITION_GAP,
  }));
}
