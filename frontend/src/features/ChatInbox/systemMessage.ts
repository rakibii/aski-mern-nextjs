// Automatic messages from Aski itself (type "system", no sender), such as the
// one posted when a student's payment clears. They carry one text for the
// student and one for the tutor, and each person sees their own.

type MessageLike = {
  type?: string;
  content?: string | null;
  meta?: Record<string, any> | null;
} | null | undefined;

export const isSystemMessage = (message: MessageLike): boolean => message?.type === 'system';

/** The text of a message as the person with `userId` should see it. */
export const messageTextFor = (message: MessageLike, userId?: string | null): string => {
  if (!message) return '';
  const content = typeof message.content === 'string' ? message.content : '';
  if (!isSystemMessage(message)) return content;

  const texts = message.meta?.text;
  const me = userId ? String(userId) : '';
  if (!me || !texts || typeof texts !== 'object') return content;

  if (me === String(message.meta?.tutorId ?? '') && typeof texts.tutor === 'string' && texts.tutor) {
    return texts.tutor;
  }
  if (me === String(message.meta?.studentId ?? '') && typeof texts.student === 'string' && texts.student) {
    return texts.student;
  }
  return content;
};
