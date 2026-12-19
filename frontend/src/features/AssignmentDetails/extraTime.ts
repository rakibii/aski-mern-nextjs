// Extra time on overdue work: the tutor asks for it, the student approves,
// gives a different amount, or declines. Same rules as the backend's
// utils/deadlineExtension.js.

export const EXTRA_TIME_OPTIONS = [12, 24, 48, 72, 168];

const HOUR_MS = 60 * 60 * 1000;

/** "12 hours", "1 day", "2 days", "36 hours". */
export const durationLabel = (hours?: number | null): string => {
  const value = Number(hours) || 0;
  if (value > 0 && value % 24 === 0) {
    const days = value / 24;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  return `${value} ${value === 1 ? 'hour' : 'hours'}`;
};

/** "12 more hours", "1 more day", "2 more days". */
export const moreTimeLabel = (hours?: number | null): string => {
  const [count, unit] = durationLabel(hours).split(' ');
  return `${count} more ${unit}`;
};

/**
 * The deadline after giving `hours` more: from the current deadline, or from
 * now when it has already passed (what the server does when time is given).
 */
export const extendedDeadline = (
  deadline: string | Date | null | undefined,
  hours: number,
  now: Date = new Date()
): Date => {
  const current = deadline ? new Date(deadline).getTime() : 0;
  const base = Math.max(Number.isFinite(current) ? current : 0, now.getTime());
  return new Date(base + hours * HOUR_MS);
};

/** An id that may come back as a plain string or a populated document. */
export const idOf = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String((value as { _id?: unknown })._id ?? '');
  }
  return String(value);
};

/** First name of a populated person, if the field is one. */
export const firstNameOf = (value: unknown): string => {
  if (!value || typeof value !== 'object') return '';
  const name = (value as { name?: unknown }).name;
  return typeof name === 'string' ? name.trim().split(/\s+/)[0] || '' : '';
};
