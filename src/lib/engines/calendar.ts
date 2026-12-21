export function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`Expected an ISO date, received ${value}`);
  }
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export function nextTradingDay(date: Date): Date {
  const next = new Date(date.getTime());
  do {
    next.setUTCDate(next.getUTCDate() + 1);
  } while (isWeekend(next));
  return next;
}

export function tradingDaysInclusive(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = parseDate(start);
  const last = parseDate(end);
  if (isWeekend(cursor)) cursor = nextTradingDay(cursor);
  while (cursor.getTime() <= last.getTime()) {
    if (!isWeekend(cursor)) days.push(formatDate(cursor));
    cursor = new Date(cursor.getTime());
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function addTradingDays(start: string, count: number): string {
  let cursor = parseDate(start);
  if (isWeekend(cursor)) cursor = nextTradingDay(cursor);
  for (let i = 1; i < count; i += 1) cursor = nextTradingDay(cursor);
  return formatDate(cursor);
}

export function todayUtc(): string {
  return formatDate(new Date());
}
