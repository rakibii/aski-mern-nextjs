'use client';

// The "1:1 session" badge in the chat's status bar and the pop-up it opens:
// the pair's 1:1 sessions, with book, move, cancel and mark done for booked
// live sessions, and set, change or remove the time for the 1:1 session that
// came with an assignment. It opens on hover with a mouse and on tap on a
// phone or tablet; a click (or tap) keeps it open until the next click,
// Escape, or a click outside.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, isToday, isTomorrow } from 'date-fns';
import {
  CalendarClock,
  CalendarPlus,
  Check,
  CreditCard,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/lib/currency';
import {
  useBookChatSessionMutation,
  useCancelChatSessionMutation,
  useClearOneToOneTimeMutation,
  useCompleteChatSessionMutation,
  useGetChatSessionsQuery,
  useGetTutorSlotsQuery,
  useRescheduleChatSessionMutation,
  useSetOneToOneTimeMutation,
} from '@/lib/services/chat';
import {
  DEFAULT_SESSION_MINUTES,
  assignmentsWithDoneSession,
  buildSessionItems,
  dateFromLocalParts,
  localDateTimeParts,
  sessionActions,
  sessionBadgeInfo,
  slotMinutes,
  type SessionItem,
  type SessionState,
} from '../oneToOneSessions';
import { Badge } from './AssignmentBadge';

type SessionsPopoverProps = {
  chatId: string;
  /** The pair's open paid work (the chat's assignments). */
  assignments: any[];
  currentUserId: string;
  /** The other person's name, as in the chat header. */
  otherName: string;
  currency: string;
  /** The admin's "sessions" switch: booking new live sessions. */
  bookingEnabled: boolean;
  /** Show the badge even when the chat isn't between a student and a tutor. */
  alwaysShow?: boolean;
  className?: string;
};

type ConfirmAction = { kind: 'cancel' | 'done' | 'removeTime'; item: SessionItem };

const HOVER_CLOSE_DELAY_MS = 250;
const SESSION_LENGTHS = [30, 45, 60, 90, 120];

const errorText = (error: any, fallback: string) =>
  error?.data?.message || error?.data?.error || fallback;

const firstName = (name: string) => (name || '').trim().split(/\s+/)[0] || name;

const dayLabel = (date: Date) => {
  if (isToday(date)) return 'Today';
  if (isTomorrow(date)) return 'Tomorrow';
  return format(date, 'EEE d MMM');
};

const timeRange = (start: Date, end: Date | null) =>
  end ? `${format(start, 'h:mm a')} – ${format(end, 'h:mm a')}` : format(start, 'h:mm a');

const STATE_CHIPS: Record<SessionState, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-primary-50 text-primary-700' },
  live: { label: 'On now', className: 'bg-emerald-50 text-emerald-700' },
  ended: { label: 'Ended', className: 'bg-gray-100 text-gray-600' },
  awaiting_payment: { label: 'Awaiting payment', className: 'bg-amber-50 text-amber-700' },
  no_time: { label: 'No time yet', className: 'bg-amber-50 text-amber-700' },
};

const ACTION_TONES = {
  primary: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  neutral: 'text-gray-700 hover:bg-gray-100',
  danger: 'text-rose-600 hover:bg-rose-50',
};

const ActionButton = ({
  tone = 'neutral',
  icon,
  children,
  onClick,
}: {
  tone?: keyof typeof ACTION_TONES;
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${ACTION_TONES[tone]}`}
  >
    {icon}
    {children}
  </button>
);

const SessionsPopover = ({
  chatId,
  assignments,
  currentUserId,
  otherName,
  currency,
  bookingEnabled,
  alwaysShow = false,
  className = '',
}: SessionsPopoverProps) => {
  const { data, isLoading } = useGetChatSessionsQuery(chatId, { skip: !chatId });
  const pair = data?.data?.pair ?? null;
  const me = String(currentUserId || '');

  // A clock for "Upcoming" / "On now" / "Ended", moved on every minute.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const items = useMemo(
    () => buildSessionItems(data?.data?.sessions || [], assignments || [], now),
    [data, assignments, now]
  );
  const doneCount = (data?.data?.doneCount || 0) + assignmentsWithDoneSession(assignments || []).length;
  const badge = sessionBadgeInfo(items, doneCount);

  const viewerIsStudent = Boolean(pair && pair.studentId === me);
  const canBook = viewerIsStudent && bookingEnabled && Boolean(pair?.tutorId);
  const other = firstName(otherName);

  // ── Pop-up open state: hover with a mouse, click/tap to keep it open ──
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  useEffect(() => cancelClose, []);

  const openOnHover = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    cancelClose();
    setOpen(true);
  };
  const closeOnLeave = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse' || pinned) return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
  };
  const closePopup = () => {
    cancelClose();
    setOpen(false);
    setPinned(false);
  };
  const toggleFromBadge = () => {
    cancelClose();
    if (!open) {
      setOpen(true);
      setPinned(true);
    } else if (!pinned) {
      setPinned(true);
    } else {
      closePopup();
    }
  };

  // ── Dialogs opened from the pop-up ──
  const [slotDialog, setSlotDialog] = useState<{ mode: 'book' | 'move'; item?: SessionItem } | null>(null);
  const [timeDialog, setTimeDialog] = useState<SessionItem | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);

  const [cancelSession, { isLoading: cancelling }] = useCancelChatSessionMutation();
  const [completeSession, { isLoading: completing }] = useCompleteChatSessionMutation();
  const [clearTime, { isLoading: clearing }] = useClearOneToOneTimeMutation();
  const confirmBusy = cancelling || completing || clearing;

  const startDialog = (show: () => void) => {
    closePopup();
    show();
  };

  const runConfirm = async () => {
    if (!confirm) return;
    const { kind, item } = confirm;
    try {
      if (kind === 'cancel') {
        const result = await cancelSession(item.id).unwrap();
        toast.success(result?.message || 'Session cancelled');
      } else if (kind === 'done') {
        const result = await completeSession(item.id).unwrap();
        toast.success(result?.message || 'Session marked as done');
      } else {
        await clearTime(item.id).unwrap();
        toast.success('Session time removed');
      }
      setConfirm(null);
    } catch (error) {
      toast.error(errorText(error, 'That did not work. Please try again.'));
    }
  };

  if (!alwaysShow && !pair && items.length === 0) return null;

  const renderItem = (item: SessionItem) => {
    const actions = sessionActions(item, me);
    const chip = STATE_CHIPS[item.state];
    return (
      <li key={item.key} className="rounded-xl border border-gray-100 bg-white px-3 py-2.5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
            <CalendarClock className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <p className="text-[13px] font-semibold text-gray-900">
                {item.start ? dayLabel(item.start) : 'Time not set'}
              </p>
              <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${chip.className}`}>
                {chip.label}
              </span>
            </div>
            <p className="text-xs text-gray-600">
              {item.start
                ? `${timeRange(item.start, item.end)}${item.minutes ? ` · ${item.minutes} min` : ''}`
                : 'Agree a time in the chat, then set it here.'}
            </p>
            <p className="truncate text-[11px] text-gray-500">
              {item.source === 'booked'
                ? `Live session${item.price ? ` · ${formatCurrency(item.price, currency)}` : ''}`
                : `Part of "${item.assignmentTitle}"`}
            </p>
          </div>
        </div>

        {Object.values(actions).some(Boolean) && (
          <div className="mt-2 flex flex-wrap gap-1 pl-[2.625rem]">
            {actions.pay && (
              <ActionButton
                tone="primary"
                icon={<CreditCard className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (item.checkoutUrl) window.location.assign(item.checkoutUrl);
                }}
              >
                Pay now
              </ActionButton>
            )}
            {actions.setTime && (
              <ActionButton
                tone={item.start ? 'neutral' : 'primary'}
                icon={item.start ? <Pencil className="h-3.5 w-3.5" /> : <CalendarPlus className="h-3.5 w-3.5" />}
                onClick={() => startDialog(() => setTimeDialog(item))}
              >
                {item.start ? 'Change time' : 'Set time'}
              </ActionButton>
            )}
            {actions.reschedule && (
              <ActionButton
                icon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => startDialog(() => setSlotDialog({ mode: 'move', item }))}
              >
                Reschedule
              </ActionButton>
            )}
            {actions.markDone && (
              <ActionButton
                tone="primary"
                icon={<Check className="h-3.5 w-3.5" />}
                onClick={() => startDialog(() => setConfirm({ kind: 'done', item }))}
              >
                Mark done
              </ActionButton>
            )}
            {actions.removeTime && (
              <ActionButton
                tone="danger"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => startDialog(() => setConfirm({ kind: 'removeTime', item }))}
              >
                Remove time
              </ActionButton>
            )}
            {actions.cancel && (
              <ActionButton
                tone="danger"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => startDialog(() => setConfirm({ kind: 'cancel', item }))}
              >
                Cancel
              </ActionButton>
            )}
          </div>
        )}
      </li>
    );
  };

  const confirmCopy = (() => {
    if (!confirm) return null;
    const { kind, item } = confirm;
    const when = item.start ? `${dayLabel(item.start)}, ${format(item.start, 'h:mm a')}` : '';
    if (kind === 'done') {
      return {
        title: 'Mark this session as done?',
        body: `This pays ${other} for the session on ${when}. It can't be undone.`,
        action: 'Mark done',
      };
    }
    if (kind === 'removeTime') {
      return {
        title: 'Remove the time?',
        body: `The 1:1 session stays part of "${item.assignmentTitle}". You can set a new time whenever you like.`,
        action: 'Remove time',
      };
    }
    if (item.state === 'awaiting_payment') {
      return {
        title: 'Cancel this booking?',
        body: `It isn't paid yet. Cancelling frees the ${when} slot.`,
        action: 'Cancel booking',
      };
    }
    return {
      title: 'Cancel this session?',
      body: viewerIsStudent || item.studentId === me
        ? `The ${when} session with ${other} is cancelled and your payment goes back to your Aski wallet.`
        : `The ${when} session is cancelled and ${other} gets the payment back in their Aski wallet.`,
      action: 'Cancel session',
    };
  })();

  return (
    <>
      <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : closePopup())}>
        <PopoverAnchor asChild>
          <button
            ref={anchorRef}
            type="button"
            onClick={toggleFromBadge}
            onPointerEnter={openOnHover}
            onPointerLeave={closeOnLeave}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={`rounded-full transition-opacity hover:opacity-80 ${className}`}
            title="1:1 sessions"
          >
            <Badge tone={badge.tone} dot={badge.dot} label={badge.label} count={badge.count} />
          </button>
        </PopoverAnchor>
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onPointerEnter={openOnHover}
          onPointerLeave={closeOnLeave}
          // Opening on hover must not take the focus from the message box.
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          // A click on the badge itself is handled by the badge (keeps or closes).
          onInteractOutside={(event) => {
            if (anchorRef.current?.contains(event.target as Node)) event.preventDefault();
          }}
          className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border-gray-100 p-0 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2 border-b border-gray-100 px-4 pb-2 pt-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">1:1 sessions</p>
              <p className="truncate text-[11px] text-gray-500">with {otherName}</p>
            </div>
            <button
              type="button"
              onClick={closePopup}
              aria-label="Close"
              className="-mr-1 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading sessions...
              </div>
            ) : items.length === 0 ? (
              <div className="px-2 py-5 text-center">
                <p className="text-sm font-medium text-gray-700">No 1:1 sessions yet</p>
                <p className="mt-1 text-xs text-gray-500">
                  {canBook
                    ? `Book a live session with ${other} below.`
                    : viewerIsStudent
                      ? 'Booking live sessions is switched off at the moment.'
                      : pair
                        ? `${other} can book a live session with you from your profile.`
                        : 'Sessions between a student and a tutor show here.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">{items.map(renderItem)}</ul>
            )}
          </div>

          {canBook && (
            <div className="border-t border-gray-100 p-2">
              <Button
                type="button"
                size="sm"
                onClick={() => startDialog(() => setSlotDialog({ mode: 'book' }))}
                className="h-9 w-full rounded-xl bg-primary-600 font-semibold text-white hover:bg-primary-700"
              >
                <CalendarPlus className="mr-1.5 h-4 w-4" />
                Book a live session
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>

      {slotDialog && pair?.tutorId && (
        <SlotDialog
          mode={slotDialog.mode}
          item={slotDialog.item}
          tutorId={pair.tutorId}
          tutorName={otherName}
          currency={currency}
          onClose={() => setSlotDialog(null)}
        />
      )}

      {timeDialog && (
        <IncludedTimeDialog item={timeDialog} otherName={other} onClose={() => setTimeDialog(null)} />
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(next) => !next && !confirmBusy && setConfirm(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmBusy}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={confirmBusy}
              onClick={(event) => {
                // Stays open until the change is saved.
                event.preventDefault();
                runConfirm();
              }}
              className={
                confirm?.kind === 'done'
                  ? 'bg-primary-600 text-white hover:bg-primary-700'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
              }
            >
              {confirmBusy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {confirmCopy?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

/** Pick a day and one of the tutor's open slots: book (and pay) or move. */
const SlotDialog = ({
  mode,
  item,
  tutorId,
  tutorName,
  currency,
  onClose,
}: {
  mode: 'book' | 'move';
  item?: SessionItem;
  tutorId: string;
  tutorName: string;
  currency: string;
  onClose: () => void;
}) => {
  const today = localDateTimeParts(new Date()).date;
  const [date, setDate] = useState(() =>
    item?.start && item.start.getTime() > Date.now() ? localDateTimeParts(item.start).date : today
  );
  const [slot, setSlot] = useState<string | null>(null);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today;
  // Always fresh: a slot may have been taken (or freed) a moment ago.
  const { data, isFetching, isError } = useGetTutorSlotsQuery(
    { tutorId, date },
    { skip: !validDate, refetchOnMountOrArgChange: true }
  );
  const [bookSession, { isLoading: booking }] = useBookChatSessionMutation();
  const [moveSession, { isLoading: moving }] = useRescheduleChatSessionMutation();
  const busy = booking || moving;

  const currentDay = item?.start ? localDateTimeParts(item.start).date : null;
  const slots = (Array.isArray(data?.data) ? data.data : [])
    .filter((entry) => (entry.available !== undefined ? entry.available : !entry.isBooked))
    // A move keeps the length that was paid for, and skips the current slot.
    .filter((entry) => mode === 'book' || slotMinutes(entry.slot) === item?.minutes)
    .filter((entry) => !(mode === 'move' && date === currentDay && entry.slot === item?.slot));
  const chosen = slots.find((entry) => entry.slot === slot) || null;

  const submit = async () => {
    if (!chosen) return;
    try {
      if (mode === 'book') {
        const result = await bookSession({ tutorId, date, slot: chosen.slot }).unwrap();
        const checkoutUrl = result?.data?.checkoutUrl;
        if (!checkoutUrl) {
          toast.error('Payment link not available. Please try again.');
          return;
        }
        toast.success('Taking you to payment');
        window.location.assign(checkoutUrl);
        return;
      }
      if (!item) return;
      await moveSession({ id: item.id, date, slot: chosen.slot }).unwrap();
      toast.success('Session moved');
      onClose();
    } catch (error) {
      toast.error(errorText(error, 'That did not work. Please try again.'));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle>{mode === 'book' ? 'Book a live session' : 'Reschedule the session'}</DialogTitle>
          <DialogDescription>
            {mode === 'book'
              ? `Pick a day and one of ${firstName(tutorName)}'s open times. You pay to confirm it.`
              : `Pick a new day and time. The session stays ${item?.minutes || DEFAULT_SESSION_MINUTES} minutes and keeps its payment.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-700">Day</span>
            <Input
              type="date"
              min={today}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setSlot(null);
              }}
            />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Open times</span>
            {!validDate ? (
              <p className="rounded-xl bg-gray-50 px-3 py-3 text-xs text-gray-500">Pick today or a later day.</p>
            ) : isFetching ? (
              <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-3 text-xs text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading open times...
              </div>
            ) : isError ? (
              <p className="rounded-xl bg-rose-50 px-3 py-3 text-xs text-rose-700">
                Could not load the open times. Please try again.
              </p>
            ) : slots.length === 0 ? (
              <p className="rounded-xl bg-amber-50 px-3 py-3 text-xs text-amber-800">
                No open times on this day. Try another day.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {slots.map((entry) => {
                  const selected = entry.slot === slot;
                  return (
                    <button
                      key={entry.slot}
                      type="button"
                      onClick={() => setSlot(entry.slot)}
                      aria-pressed={selected}
                      className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                        selected
                          ? 'border-primary-600 bg-primary-600 text-white'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-primary-200 hover:text-primary-700'
                      }`}
                    >
                      <span className="block text-xs font-bold">{entry.slot.replace('-', ' – ')}</span>
                      <span className={`block text-[10px] ${selected ? 'text-white/80' : 'text-gray-500'}`}>
                        {mode === 'book' ? formatCurrency(entry.price, currency) : `${entry.duration} min`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose} className="rounded-xl">
            Back
          </Button>
          <Button
            type="button"
            disabled={!chosen || busy}
            onClick={submit}
            className="rounded-xl bg-primary-600 font-semibold text-white hover:bg-primary-700"
          >
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {mode === 'book'
              ? chosen
                ? `Pay ${formatCurrency(chosen.price, currency)} and book`
                : 'Pay and book'
              : 'Move session'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Set or change the time of the 1:1 session that came with an assignment. */
const IncludedTimeDialog = ({
  item,
  otherName,
  onClose,
}: {
  item: SessionItem;
  otherName: string;
  onClose: () => void;
}) => {
  const initial = useMemo(() => {
    if (item.start) return localDateTimeParts(item.start);
    const tomorrow = addDays(new Date(), 1);
    tomorrow.setHours(16, 0, 0, 0);
    return localDateTimeParts(tomorrow);
  }, [item.start]);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [minutes, setMinutes] = useState(item.minutes || DEFAULT_SESSION_MINUTES);
  const [setOneToOneTime, { isLoading: saving }] = useSetOneToOneTimeMutation();

  // When the dialog opened: enough to catch a time already past (the server
  // checks again when saving).
  const [openedAt] = useState(() => Date.now());
  const at = dateFromLocalParts(date, time);
  const inPast = Boolean(at && at.getTime() <= openedAt);
  const today = localDateTimeParts(new Date()).date;

  const submit = async () => {
    if (!at || inPast) return;
    try {
      const result = await setOneToOneTime({ assignmentId: item.id, at: at.toISOString(), minutes }).unwrap();
      toast.success(result?.message || 'Session time saved');
      onClose();
    } catch (error) {
      toast.error(errorText(error, 'Could not save the time. Please try again.'));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle>{item.start ? 'Change the session time' : 'Set the session time'}</DialogTitle>
          <DialogDescription>
            {`The 1:1 session for "${item.assignmentTitle}". ${otherName} sees the new time in the chat, in their own time zone.`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-700">Day</span>
            <Input type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-700">Time</span>
            <Input type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-gray-700">Length</span>
          <div className="flex flex-wrap gap-1.5">
            {SESSION_LENGTHS.map((length) => (
              <button
                key={length}
                type="button"
                onClick={() => setMinutes(length)}
                aria-pressed={minutes === length}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  minutes === length
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-primary-200'
                }`}
              >
                {length} min
              </button>
            ))}
          </div>
        </div>

        {(!at || inPast) && (
          <p className="text-xs text-rose-600">{at ? 'Pick a time that has not passed yet.' : 'Pick a day and a time.'}</p>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose} className="rounded-xl">
            Back
          </Button>
          <Button
            type="button"
            disabled={!at || inPast || saving}
            onClick={submit}
            className="rounded-xl bg-primary-600 font-semibold text-white hover:bg-primary-700"
          >
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Save time
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SessionsPopover;
