'use client';

import React from 'react';
import { format } from 'date-fns';
import { CalendarDays, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { OfferMeta } from './CustomOfferCard';

export const PAYMENT_METHODS = [
  { value: 'bkash', label: 'bKash' },
  { value: 'nagad', label: 'Nagad' },
  { value: 'rocket', label: 'Rocket' },
] as const;

interface OfferPaymentDialogProps {
  open: boolean;
  offer: OfferMeta | null;
  tutorName?: string;
  formatAmount: (value?: number) => string;
  method: string;
  onMethodChange: (method: string) => void;
  submitting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/**
 * The payment step of accepting a custom offer: the student checks the terms,
 * picks how to pay, and goes on to the payment page. The offer is accepted
 * only once that payment clears.
 */
const OfferPaymentDialog = ({
  open,
  offer,
  tutorName,
  formatAmount,
  method,
  onMethodChange,
  submitting,
  onOpenChange,
  onConfirm,
}: OfferPaymentDialogProps) => {
  const deadline = offer?.proposedDeadline ? new Date(offer.proposedDeadline) : null;
  const amount = formatAmount(offer?.proposedBudget ?? 0);

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-0 text-left">
          <DialogTitle className="text-lg font-bold text-gray-900">Accept and pay</DialogTitle>
          <p className="text-sm text-gray-500">
            The offer is accepted as soon as your payment goes through.
          </p>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-600">
              Custom offer{tutorName ? ` from ${tutorName}` : ''}
            </p>
            <p className="mt-1 line-clamp-2 break-words text-sm font-semibold text-gray-900">
              {offer?.title || 'Custom offer'}
            </p>
            <div className="mt-3 flex items-end justify-between gap-3 border-t border-gray-100 pt-3">
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <CalendarDays className="h-3.5 w-3.5" />
                Delivery by{' '}
                <span className="font-semibold text-gray-800">
                  {deadline && !Number.isNaN(deadline.getTime())
                    ? format(deadline, 'MMM d, yyyy')
                    : 'Not set'}
                </span>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-gray-500">Total</p>
                <p className="text-xl font-bold leading-none text-gray-900">{amount}</p>
              </div>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">Payment method</legend>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((option) => {
                const selected = method === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      selected
                        ? 'border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-500'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    } ${submitting ? 'pointer-events-none opacity-60' : ''}`}
                  >
                    <input
                      type="radio"
                      name="offer-payment-method"
                      value={option.value}
                      checked={selected}
                      onChange={() => onMethodChange(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-gray-500">
            <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-primary-500" />
            You will complete the payment securely on UddoktaPay. If you leave without paying, the
            offer stays open in this chat so you can pay or decline later.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50/60 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="whitespace-nowrap rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            {submitting ? 'Opening payment…' : 'Continue to payment'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OfferPaymentDialog;
