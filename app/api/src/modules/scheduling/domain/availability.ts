export function overlaps(
  startAt: Date,
  endAt: Date,
  otherStartAt: Date,
  otherEndAt: Date,
): boolean {
  return startAt < otherEndAt && endAt > otherStartAt;
}

export function calculateEndAt(startAt: Date, durationMinutes: number): Date {
  return new Date(startAt.getTime() + durationMinutes * 60_000);
}

export function calculateHoldExpiration(now: Date): Date {
  return new Date(now.getTime() + 5 * 60_000);
}
