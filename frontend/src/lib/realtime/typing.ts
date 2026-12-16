/**
 * "Typing…" signals. The composer reports every key press; sending each one
 * flooded the server and the other person's screen. Instead the start signal
 * goes out once, then again every few seconds while typing continues, and the
 * other side hides the indicator by itself if no signal arrives for a while
 * (the stop signal is lost when a connection drops).
 */

/** While someone keeps typing, repeat the start signal this often */
export const TYPING_RESEND_MS = 3000;

/** Hide someone's "typing…" when no signal arrived for this long */
export const TYPING_EXPIRE_MS = 6000;

export interface TypingSignalState {
  /** Chat the last start signal went to, or null when none is active */
  chatId: string | null;
  sentAt: number;
}

export const IDLE_TYPING_STATE: TypingSignalState = { chatId: null, sentAt: 0 };

/** Whether a key press in `chatId` should send a start signal now. */
export const nextTypingStart = (
  prev: TypingSignalState,
  chatId: string,
  now: number
): { state: TypingSignalState; send: boolean } => {
  if (prev.chatId === chatId && now - prev.sentAt < TYPING_RESEND_MS) {
    return { state: prev, send: false };
  }
  return { state: { chatId, sentAt: now }, send: true };
};

/** The chat to send a stop signal to (null when nothing was started). */
export const typingStopTarget = (prev: TypingSignalState): string | null => prev.chatId;
