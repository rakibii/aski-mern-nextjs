'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  XCircle,
  CheckCircle,
  Send,
  Hourglass,
  CalendarPlus,
  TimerReset,
} from 'lucide-react';
import {
  useRequestExtensionMutation,
  useGrantExtensionMutation,
  useRespondToExtensionMutation,
  useCancelOverdueAssignmentMutation,
} from '@/lib/services/assignments';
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
import { toast } from 'sonner';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import {
  EXTRA_TIME_OPTIONS,
  durationLabel,
  moreTimeLabel,
  extendedDeadline,
  idOf,
  firstNameOf,
} from '../extraTime';

interface OverdueBannerProps {
  assignment: any;
  isStudent: boolean;
  isTutor: boolean;
  currentUserId: string;
  onRefetch: () => void;
  /** Smaller layout for the chat's side panel; the actions are the same. */
  compact?: boolean;
  /** The other person's name when the assignment doesn't carry it (chat). */
  otherPartyName?: string;
}

const formatDeadline = (date: Date) =>
  date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const fieldClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none';

/**
 * Overdue work, on the assignment page and in the chat's side panel. The tutor
 * can ask for more time; the student can approve it, give a different amount,
 * decline, give extra time without being asked, or cancel for a refund once
 * the grace period is over.
 */
const OverdueBanner = ({
  assignment,
  isStudent,
  isTutor,
  currentUserId,
  onRefetch,
  compact = false,
  otherPartyName,
}: OverdueBannerProps) => {
  const { features } = useFeatureFlags();
  const extensionsOn = Boolean(features.deadlineExtensions);

  // Tutor: "Ask for more time" form. Student: "Give extra time" form.
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [showGiveForm, setShowGiveForm] = useState(false);
  const [requestHours, setRequestHours] = useState(24);
  const [requestReason, setRequestReason] = useState('');
  const [giveHours, setGiveHours] = useState(24);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);

  const [requestExtension, { isLoading: isRequesting }] = useRequestExtensionMutation();
  const [grantExtension, { isLoading: isGiving }] = useGrantExtensionMutation();
  const [respondToExtension, { isLoading: isResponding }] = useRespondToExtensionMutation();
  const [cancelOverdue, { isLoading: isCancelling }] = useCancelOverdueAssignmentMutation();

  const extensionRequest = assignment.overdueExtension;
  const hasPendingExtension = extensionRequest?.status === 'pending';
  const requestedById = idOf(extensionRequest?.requestedBy);
  const extensionRequestedByMe = Boolean(currentUserId) && requestedById === String(currentUserId);
  const canRespondToExtension = hasPendingExtension && !extensionRequestedByMe && (isStudent || isTutor);
  const requestedHours = Number(extensionRequest?.extensionHours) || 0;
  const lastRequestDeclined = extensionRequest?.status === 'rejected';

  const otherFirstName = firstNameOf({ name: otherPartyName });
  const tutorName = firstNameOf(assignment.assignedTutor) || (isStudent ? otherFirstName : '');
  const studentName = firstNameOf(assignment.student) || (isTutor ? otherFirstName : '');
  const tutorLabel = tutorName || 'Your tutor';
  const studentLabel = studentName || 'the student';

  // Grace period: the student may cancel for a refund once it is over.
  const now = new Date();
  const gracePeriodEnd = assignment.gracePeriodEndsAt
    ? new Date(assignment.gracePeriodEndsAt)
    : null;
  const canCancelNow = !gracePeriodEnd || now >= gracePeriodEnd;
  const graceRemainingMs = gracePeriodEnd
    ? Math.max(0, gracePeriodEnd.getTime() - now.getTime())
    : 0;
  const graceRemainingHours = Math.ceil(graceRemainingMs / (60 * 60 * 1000));

  const handleRequestExtension = async () => {
    if (!requestReason.trim()) {
      toast.error('Please tell the student why you need more time');
      return;
    }
    try {
      await requestExtension({
        id: assignment._id,
        extensionHours: requestHours,
        reason: requestReason.trim(),
      }).unwrap();
      toast.success('Request sent to the student');
      setShowRequestForm(false);
      setRequestReason('');
      onRefetch();
    } catch (err: any) {
      toast.error(err?.data?.message || 'Could not send your request');
    }
  };

  const handleGiveTime = async () => {
    try {
      await grantExtension({ id: assignment._id, extensionHours: giveHours }).unwrap();
      toast.success(`You gave ${tutorName || 'your tutor'} ${moreTimeLabel(giveHours)}`);
      setShowGiveForm(false);
      onRefetch();
    } catch (err: any) {
      toast.error(err?.data?.message || 'Could not give extra time');
    }
  };

  const handleRespondExtension = async (action: 'approve' | 'reject') => {
    try {
      await respondToExtension({ id: assignment._id, action }).unwrap();
      toast.success(action === 'approve' ? 'Extra time approved' : 'Request declined');
      onRefetch();
    } catch (err: any) {
      toast.error(err?.data?.message || 'Could not answer the request');
    }
  };

  const handleCancel = async () => {
    try {
      await cancelOverdue(assignment._id).unwrap();
      toast.success('Assignment cancelled and refund processed');
      setIsCancelDialogOpen(false);
      onRefetch();
    } catch (err: any) {
      toast.error(err?.data?.message || 'Failed to cancel assignment');
      setIsCancelDialogOpen(false);
    }
  };

  if (assignment.status !== 'overdue') return null;

  const buttonSize = compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm';
  const smallButtonSize = compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs';
  const cardSpacing = compact ? 'mt-3 p-3' : 'mt-4 p-4';

  // A student answering the tutor's request sees what approving it now gives.
  const deadlineIfApproved =
    canRespondToExtension && requestedHours > 0
      ? extendedDeadline(assignment.deadline, requestedHours, now)
      : null;
  const deadlineIfGiven = extendedDeadline(assignment.deadline, giveHours, now);

  const showTutorAsk = isTutor && extensionsOn && !hasPendingExtension && !showRequestForm;
  const showStudentGive = isStudent && extensionsOn && !hasPendingExtension && !showGiveForm;

  return (
    <>
      <div
        className={
          compact
            ? 'rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50/60 p-3'
            : 'rounded-2xl border-2 border-red-200 bg-gradient-to-r from-red-50 via-rose-50 to-orange-50 p-5 sm:p-6 shadow-sm'
        }
      >
        <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-4'}`}>
          {!compact && (
            <div className="shrink-0 w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3
              className={`font-bold text-red-900 mb-1 ${
                compact ? 'flex items-center gap-1.5 text-sm' : 'text-lg'
              }`}
            >
              {compact && <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />}
              Assignment Overdue
            </h3>
            <p className={`text-red-700 leading-relaxed ${compact ? 'text-xs' : 'text-sm'}`}>
              This assignment has passed its deadline.{' '}
              {isStudent
                ? extensionsOn
                  ? 'You can give your tutor more time or cancel for a refund.'
                  : 'You can cancel for a refund.'
                : extensionsOn
                  ? 'Ask the student for more time, or submit your work as soon as you can.'
                  : 'Please submit your work as soon as possible to avoid cancellation.'}
            </p>

            {isStudent && !canCancelNow && (
              <div className="mt-3 flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <Hourglass className="w-3.5 h-3.5 shrink-0" />
                <span>
                  The tutor has a {graceRemainingHours}h grace period to submit work.
                  You can cancel after this period ends.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* The tutor's request, for the student to answer */}
        {canRespondToExtension && (
          <div data-extension-request className={`border border-primary-100 bg-white rounded-xl shadow-sm ${cardSpacing}`}>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50">
                <Clock className="w-4 h-4 text-primary-600" />
              </span>
              <h4 className="text-sm font-bold text-gray-900">
                {isStudent ? `${tutorLabel} is asking for more time` : 'The student is asking for more time'}
              </h4>
            </div>
            <p className={`mt-2 text-gray-900 ${compact ? 'text-sm' : 'text-base'} font-semibold`}>
              {moreTimeLabel(requestedHours)}
            </p>
            {extensionRequest?.reason && (
              <p className="mt-1 text-xs text-gray-600 leading-relaxed break-words">
                <span className="font-medium text-gray-700">Reason:</span> {extensionRequest.reason}
              </p>
            )}
            {deadlineIfApproved && (
              <p className="mt-1 text-xs text-gray-500">
                New deadline if you approve now:{' '}
                <span className="font-medium text-gray-700">{formatDeadline(deadlineIfApproved)}</span>
              </p>
            )}

            <div className={`flex flex-wrap gap-2 ${compact ? 'mt-3' : 'mt-4'}`}>
              <button
                type="button"
                onClick={() => handleRespondExtension('approve')}
                disabled={isResponding || isGiving}
                className={`flex items-center gap-1.5 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 ${smallButtonSize}`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                {isResponding ? 'Saving...' : `Approve ${durationLabel(requestedHours)}`}
              </button>
              {isStudent && extensionsOn && !showGiveForm && (
                <button
                  type="button"
                  onClick={() => {
                    setGiveHours(requestedHours > 0 ? requestedHours : 24);
                    setShowGiveForm(true);
                  }}
                  disabled={isResponding || isGiving}
                  className={`flex items-center gap-1.5 bg-white text-gray-800 font-semibold rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors disabled:opacity-50 ${smallButtonSize}`}
                >
                  <TimerReset className="w-3.5 h-3.5 text-primary-600" />
                  Give a different time
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRespondExtension('reject')}
                disabled={isResponding || isGiving}
                className={`flex items-center gap-1.5 bg-white text-red-600 font-semibold rounded-lg border border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50 ${smallButtonSize}`}
              >
                <XCircle className="w-3.5 h-3.5" />
                Decline
              </button>
            </div>
          </div>
        )}

        {/* My own request, waiting for an answer */}
        {hasPendingExtension && extensionRequestedByMe && (
          <div className={`border border-primary-100 bg-white rounded-xl ${cardSpacing}`}>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50">
                <Clock className="w-4 h-4 text-primary-600" />
              </span>
              <h4 className="text-sm font-bold text-gray-900">Request sent</h4>
            </div>
            <p className="mt-2 text-xs text-gray-600 leading-relaxed">
              You asked for <span className="font-semibold text-gray-900">{moreTimeLabel(requestedHours)}</span>.{' '}
              {isTutor
                ? `Waiting for ${studentLabel} to approve it, give a different time, or decline.`
                : 'Waiting for the tutor to answer.'}
            </p>
            {extensionRequest?.reason && (
              <p className="mt-1 text-xs text-gray-500 break-words">
                <span className="font-medium text-gray-600">Reason:</span> {extensionRequest.reason}
              </p>
            )}
          </div>
        )}

        {/* The student said no to the tutor's last request */}
        {isTutor && lastRequestDeclined && !hasPendingExtension && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-white/70 px-3 py-2 text-xs text-red-700">
            <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>
              {studentName ? `${studentName} declined` : 'The student declined'} your last request for more time.
              You can ask again with a reason, or submit your work now.
            </span>
          </div>
        )}

        {/* Student: give extra time (with or without the tutor asking) */}
        {isStudent && extensionsOn && showGiveForm && (
          <div className={`border border-gray-200 bg-white rounded-xl space-y-3 ${cardSpacing}`}>
            <div>
              <h4 className="text-sm font-bold text-gray-900">Give {tutorName || 'your tutor'} extra time</h4>
              <p className="mt-0.5 text-xs text-gray-500">
                The new deadline starts right away and the assignment goes back to In Progress.
              </p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block" htmlFor={`give-hours-${assignment._id}`}>
                Extra time
              </label>
              <select
                id={`give-hours-${assignment._id}`}
                value={giveHours}
                onChange={(e) => setGiveHours(Number(e.target.value))}
                className={fieldClass}
              >
                {EXTRA_TIME_OPTIONS.map((hours) => (
                  <option key={hours} value={hours}>
                    {durationLabel(hours)}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-gray-500">
                New deadline:{' '}
                <span className="font-medium text-gray-700">{formatDeadline(deadlineIfGiven)}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleGiveTime}
                disabled={isGiving || isResponding}
                className="flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white text-xs font-semibold rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                {isGiving ? 'Saving...' : `Give ${durationLabel(giveHours)}`}
              </button>
              <button
                type="button"
                onClick={() => setShowGiveForm(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {/* Main actions */}
        {(isStudent || (isTutor && !showRequestForm)) && (
          <div className={`flex flex-wrap ${compact ? 'mt-3 gap-2' : 'mt-5 gap-3'}`}>
            {showTutorAsk && (
              <button
                type="button"
                onClick={() => setShowRequestForm(true)}
                className={`flex items-center gap-2 bg-white text-gray-800 font-semibold rounded-xl border border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm ${buttonSize}`}
              >
                <Clock className="w-4 h-4 text-primary-600" />
                Ask for more time
              </button>
            )}

            {showStudentGive && (
              <button
                type="button"
                onClick={() => {
                  setGiveHours(24);
                  setShowGiveForm(true);
                }}
                className={`flex items-center gap-2 bg-white text-gray-800 font-semibold rounded-xl border border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm ${buttonSize}`}
              >
                <CalendarPlus className="w-4 h-4 text-primary-600" />
                Give extra time
              </button>
            )}

            {isStudent && (
              <button
                type="button"
                onClick={() => setIsCancelDialogOpen(true)}
                disabled={!canCancelNow}
                className={`flex items-center gap-2 bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${buttonSize}`}
              >
                <XCircle className="w-4 h-4" />
                {canCancelNow ? 'Cancel & Refund' : `Cancel in ${graceRemainingHours}h`}
              </button>
            )}

            {isTutor && !showRequestForm && (
              <div className="flex items-center gap-2 text-xs text-gray-500 bg-white/50 px-3 py-2 rounded-lg border border-gray-100">
                <Send className="w-3.5 h-3.5 shrink-0" />
                {compact
                  ? 'You can still submit on the assignment page. It will be marked as "Submitted Late".'
                  : 'You can still submit your work below. It will be marked as "Submitted Late".'}
              </div>
            )}
          </div>
        )}

        {/* Tutor: ask for more time */}
        {isTutor && extensionsOn && showRequestForm && !hasPendingExtension && (
          <div className={`border border-gray-200 bg-white rounded-xl space-y-3 ${cardSpacing}`}>
            <div>
              <h4 className="text-sm font-bold text-gray-900">Ask for more time</h4>
              <p className="mt-0.5 text-xs text-gray-500">
                {studentName || 'The student'} can approve it, give you a different time, or decline.
              </p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block" htmlFor={`ask-hours-${assignment._id}`}>
                How much more time?
              </label>
              <select
                id={`ask-hours-${assignment._id}`}
                value={requestHours}
                onChange={(e) => setRequestHours(Number(e.target.value))}
                className={fieldClass}
              >
                {EXTRA_TIME_OPTIONS.map((hours) => (
                  <option key={hours} value={hours}>
                    {durationLabel(hours)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block" htmlFor={`ask-reason-${assignment._id}`}>
                Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id={`ask-reason-${assignment._id}`}
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="Tell the student why you need more time..."
                rows={3}
                maxLength={500}
                className={`${fieldClass} resize-none`}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRequestExtension}
                disabled={isRequesting || !requestReason.trim()}
                className="flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white text-xs font-semibold rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {isRequesting ? 'Sending...' : 'Send request'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRequestForm(false);
                  setRequestReason('');
                }}
                className="px-4 py-2 text-xs font-semibold text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Cancel confirmation dialog */}
      <AlertDialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel overdue assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will cancel the assignment and refund the payment to your wallet balance.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Assignment</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancel}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              disabled={isCancelling}
            >
              {isCancelling ? 'Processing...' : 'Cancel & Refund'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default OverdueBanner;
