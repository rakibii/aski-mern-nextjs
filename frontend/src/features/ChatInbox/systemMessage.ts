// Automatic messages from Aski itself (type "system", no sender), such as the
// one posted when a student's payment clears. They carry one text for the
// student and one for the tutor, and each person sees their own. A time in
// the text is written as {when} (with the time itself in meta.when), so each
// person reads it in their own time zone.

import { format } from 'date-fns';

type MessageLike = {
  type?: string;
  content?: string | null;
  meta?: Record<string, any> | null;
} | null | undefined;

export const isSystemMessage = (message: MessageLike): boolean => message?.type === 'system';

const WHEN_TOKEN = '{when}';

/** "Mon 22 Dec, 4:00 PM" in the browser's time zone, or '' for a bad date. */
export const formatNoticeTime = (value: unknown): string => {
  if (typeof value !== 'string' && !(value instanceof Date)) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? format(date, 'EEE d MMM, h:mm a') : '';
};

const withWhen = (text: string, message: NonNullable<MessageLike>): string => {
  if (!text.includes(WHEN_TOKEN)) return text;
  const when = formatNoticeTime(message.meta?.when) || 'the planned time';
  return text.split(WHEN_TOKEN).join(when);
};

/** The text of a message as the person with `userId` should see it. */
export const messageTextFor = (message: MessageLike, userId?: string | null): string => {
  if (!message) return '';
  const content = typeof message.content === 'string' ? message.content : '';
  if (!isSystemMessage(message)) return content;

  const texts = message.meta?.text;
  const me = userId ? String(userId) : '';
  if (!me || !texts || typeof texts !== 'object') return withWhen(content, message);

  if (me === String(message.meta?.tutorId ?? '') && typeof texts.tutor === 'string' && texts.tutor) {
    return withWhen(texts.tutor, message);
  }
  if (me === String(message.meta?.studentId ?? '') && typeof texts.student === 'string' && texts.student) {
    return withWhen(texts.student, message);
  }
  return withWhen(content, message);
};
