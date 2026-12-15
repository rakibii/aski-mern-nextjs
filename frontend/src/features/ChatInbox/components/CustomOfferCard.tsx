'use client';

import React from 'react';
import { format, formatDistanceToNowStrict } from 'date-fns';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Loader2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';

export type OfferStatus = 'pending' | 'awaiting_payment' | 'accepted' | 'declined' | 'expired';

export interface OfferMeta {
  offerId?: string;
  student?: string;
  tutor?: string;
  title?: string;
  description?: string;
  proposedBudget?: number;
  proposedDeadline?: string;
  message?: string;
  status?: string;
  expiresAt?: string;
  paidAt?: string;
}

const STATUS_STYLES: Record<OfferStatus, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  awaiting_payment: {
    label: 'Payment due',
    className: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  accepted: { label: 'Accepted', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  declined: { label: 'Declined', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  expired: { label: 'Expired', className: 'bg-gray-100 text-gray-600 ring-gray-200' },
};

/** The card's status, counting an unanswered offer past its expiry as expired. */
export const getOfferStatus = (meta?: OfferMeta | null, now: number = Date.now()): OfferStatus => {
  const raw = (meta?.status || 'pending') as OfferStatus;
  const status: OfferStatus = raw in STATUS_STYLES ? raw : 'pending';
  if (status === 'pending' && meta?.expiresAt) {
    const expiresAt = new Date(meta.expiresAt).getTime();
    if (Number.isFinite(expiresAt) && expiresAt < now) return 'expired';
  }
  return status;
};

const safeDate = (value?: string) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

interface CustomOfferCardProps {
  meta: OfferMeta;
  fallbackTitle?: string;
  /** True for the student the offer was sent to: they see Accept and Decline. */
  isRecipient: boolean;
  /** The other person's name, for the tutor's "waiting" line. */
  counterpartName?: string;
  formatAmount: (value?: number) => string;
  busy?: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
}

const CustomOfferCard = ({
  meta,
  fallbackTitle,
  isRecipient,
  counterpartName,
  formatAmount,
  busy = false,
  onAccept,
  onDecline,
}: CustomOfferCardProps) => {
  const status = getOfferStatus(meta);
  const pill = STATUS_STYLES[status];
  const title = meta.title || fallbackTitle || 'Custom offer';
  const deadline = safeDate(meta.proposedDeadline);
  const expiresAt = safeDate(meta.expiresAt);
  const firstName = (counterpartName || '').trim().split(/\s+/)[0] || 'the student';
  const amount = formatAmount(meta.proposedBudget ?? 0);

  return (
    <div
      data-testid="custom-offer-card"
      className="w-[300px] sm:w-[340px] max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-sm"
    >
      {/* Header */}
      <div className="border-b border-gray-100 bg-gradient-to-br from-primary-50/80 via-white to-white px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm">
            <FileText className="h-4 w-4" />
          </div>
          <p className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wide text-primary-600">
            Custom offer
          </p>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${pill.className}`}
          >
            {pill.label}
          </span>
        </div>
        <h4 className="mt-2.5 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-gray-900">
          {title}
        </h4>
      </div>

      {/* Terms */}
      <div className="space-y-3 px-4 py-3.5">
        {meta.description && meta.description !== title && (
          <p className="line-clamp-4 whitespace-pre-line break-words text-sm leading-relaxed text-gray-600">
            {meta.description}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-gray-50 px-3 py-2.5 ring-1 ring-inset ring-gray-100">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
              <Wallet className="h-3.5 w-3.5" /> Price
            </p>
            <p className="mt-0.5 truncate text-base font-bold text-gray-900" title={amount}>
              {amount}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2.5 ring-1 ring-inset ring-gray-100">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
              <CalendarDays className="h-3.5 w-3.5" /> Delivery by
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold leading-6 text-gray-900">
              {deadline ? format(deadline, 'MMM d, yyyy') : 'Not set'}
            </p>
          </div>
        </div>

        {meta.message && (
          <div className="rounded-xl border-l-[3px] border-primary-300 bg-primary-50/40 px-3 py-2">
            <p className="text-[11px] font-medium text-gray-500">Note from the tutor</p>
            <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-gray-700">
              {meta.message}
            </p>
          </div>
        )}
      </div>

      {/* What happens next */}
      <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3">
        {status === 'pending' && isRecipient && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onAccept}
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-primary-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Accept &amp; pay
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <X className="h-4 w-4" />
                Decline
              </button>
            </div>
            <p className="text-[11px] leading-snug text-gray-500">
              The offer is accepted once your payment goes through.
              {expiresAt && ` Expires in ${formatDistanceToNowStrict(expiresAt)}.`}
            </p>
          </div>
        )}

        {status === 'pending' && !isRecipient && (
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Waiting for {firstName} to accept
              {expiresAt && ` · expires in ${formatDistanceToNowStrict(expiresAt)}`}
            </span>
          </p>
        )}

        {status === 'awaiting_payment' && isRecipient && (
          <div className="space-y-2">
            <p className="flex items-start gap-1.5 text-xs text-sky-800">
              <CreditCard className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>You accepted this offer. Complete the payment to confirm it.</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onAccept}
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-primary-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                Pay now
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <X className="h-4 w-4" />
                Decline
              </button>
            </div>
          </div>
        )}

        {status === 'awaiting_payment' && !isRecipient && (
          <p className="flex items-center gap-1.5 text-xs text-sky-800">
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span>
              {firstName === 'the student' ? 'The student' : firstName} accepted. Waiting for the
              payment.
            </span>
          </p>
        )}

        {status === 'accepted' && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{meta.paidAt ? 'Accepted and paid. Work can begin.' : 'Offer accepted.'}</span>
          </p>
        )}

        {status === 'declined' && (
          <p className="flex items-center gap-1.5 text-xs text-rose-700">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            <span>This offer was declined.</span>
          </p>
        )}

        {status === 'expired' && (
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>This offer expired without an answer.</span>
          </p>
        )}
      </div>
    </div>
  );
};

export default CustomOfferCard;
