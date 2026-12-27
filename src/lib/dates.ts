const dayLength = 86_400_000;

function daysAgo(date: Date) {
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  return Math.round((midnight(new Date()) - midnight(date)) / dayLength);
}

const clock = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

const shortDay = (date: Date) => date.toLocaleDateString([], { day: 'numeric', month: 'short' });

/** Heading for a group of notes. */
export function period(iso: string) {
  const date = new Date(iso);
  const days = daysAgo(date);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Previous 7 days';
  return date.toLocaleDateString([], { month: 'long', year: 'numeric' });
}

export function shortDate(iso: string) {
  const date = new Date(iso);
  const days = daysAgo(date);
  if (days <= 1) return clock(date);
  if (days < 7) return date.toLocaleDateString([], { weekday: 'long' });
  return shortDay(date);
}

export function longDate(iso: string) {
  const date = new Date(iso);
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}, ${clock(date)}`;
}

/** A day like 2026-12-31 in a short form. */
export const dayText = (day: string) => shortDay(new Date(`${day}T00:00`));

/** How far away a due day is. */
export function dueText(day: string) {
  const days = -daysAgo(new Date(`${day}T00:00`));
  const names: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };
  return { text: names[days] ?? dayText(day), late: days < 0, days };
}
