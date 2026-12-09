import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { adminApi } from '@/lib/adminApi';

export type WithdrawalRow = Record<string, any>;

const WITHDRAWALS_PAGE_SIZE = 20;

export const useAdminWithdrawalsLogic = () => {
  // The queue is paged and oldest first, so no request is hidden past the
  // newest 20 (M18).
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useSWR(['admin-withdrawals', page], () =>
    adminApi.finance.getWithdrawals({ page, limit: WITHDRAWALS_PAGE_SIZE })
  );
  const pagination = data?.pagination;
  const { data: processedResponse } = useSWR('admin-withdrawals-processed', () =>
    adminApi.finance.getTransactions({
      type: 'withdrawal',
      status: 'completed',
      page: 1,
      limit: 10,
    })
  );

  const withdrawals = useMemo(() => data?.data ?? [], [data]);
  const processed = useMemo(() => processedResponse?.data ?? [], [processedResponse]);
  const [selected, setSelected] = useState<WithdrawalRow | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutReference, setPayoutReference] = useState('');
  const [gateway, setGateway] = useState('bank_transfer');
  const [note, setNote] = useState('');

  // When the last request on a later page is handled, step back a page
  // instead of showing an empty queue.
  const afterQueueChange = () => {
    if (withdrawals.length <= 1 && page > 1) {
      setPage((current) => Math.max(1, current - 1));
    } else {
      mutate();
    }
  };

  const openConfirm = (row: WithdrawalRow) => {
    setSelected(row);
    setChecked(false);
    setPayoutReference('');
    setGateway('bank_transfer');
    setNote('');
    setConfirmOpen(true);
  };

  const handleProcess = async () => {
    if (!selected?.withdrawal?.transactionId) return;
    setIsSubmitting(true);
    try {
      await adminApi.finance.processWithdrawal(selected.withdrawal.transactionId, {
        payoutReference: payoutReference.trim(),
        gateway,
        note: note.trim(),
      });
      toast.success('Withdrawal processed');
      setConfirmOpen(false);
      afterQueueChange();
    } catch (submitError: any) {
      toast.error(submitError?.message || 'Unable to process withdrawal');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selected?.withdrawal?.transactionId) return;
    setIsSubmitting(true);
    try {
      await adminApi.finance.rejectWithdrawal(selected.withdrawal.transactionId, {
        note: note.trim(),
      });
      toast.success('Withdrawal rejected and refunded');
      setConfirmOpen(false);
      afterQueueChange();
    } catch (submitError: any) {
      toast.error(submitError?.message || 'Unable to reject withdrawal');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    page,
    setPage,
    pagination,
    withdrawals,
    processed,
    selected,
    confirmOpen,
    setConfirmOpen,
    checked,
    setChecked,
    isSubmitting,
    payoutReference,
    setPayoutReference,
    gateway,
    setGateway,
    note,
    setNote,
    openConfirm,
    handleProcess,
    handleReject,
    isLoading,
    error,
  };
};
