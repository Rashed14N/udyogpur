/** Every "today" in the city is a day in Dhaka (Asia/Dhaka, UTC+6, no daylight saving). */
const DHAKA_OFFSET_MS = 6 * 3600_000;

/** 'YYYY-MM-DD' in Dhaka. */
export function dhakaToday(now: number = Date.now()): string {
  return new Date(now + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

const parse = (day: string): [number, number, number] => {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
};
const fmt = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Calendar months later; the 31st becomes the month's last day (like Postgres' date + interval). */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = parse(day);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return fmt(ny, nm, Math.min(d, last));
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = parse(day);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** The smallest whole number of months m with today + m months >= ends (0 when it is over). A part month counts as a whole one. */
export function monthsLeft(today: string, ends: string): number {
  let m = 0;
  while (addMonths(today, m) < ends) m++;
  return m;
}
