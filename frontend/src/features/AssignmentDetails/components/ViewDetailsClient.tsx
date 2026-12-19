'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Clock,
  Check,
  AlertCircle,
  MoreVertical,
  Edit,
  Trash2,
  FileText,
  MessageSquare,
  CreditCard,
  Send,
  Award
} from 'lucide-react';
import ReportModal from '@/components/common/ReportModal';
import { Skeleton } from '@/components/ui/skeleton';
import { useViewDetailsLogic, getWorkflowStep } from '../hooks/useViewDetailsLogic';
import { useDeleteAssignmentMutation } from '@/lib/services/assignments';
import { canEditAssignment } from '../editAssignment';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

// Import our phase-specific workspace views
import { BiddingPhaseView } from './phases/BiddingPhaseView';
import { EscrowPhaseView } from './phases/EscrowPhaseView';
import { ActiveWorkspaceView } from './phases/ActiveWorkspaceView';
import { ReviewCompletionView } from './phases/ReviewCompletionView';

export const ViewDetailsClient = () => {
  const {
    router,
    showProposal,
    setShowProposal,
    reportOpen,
    setReportOpen,
    reportStudentOpen,
    setReportStudentOpen,
    now,
    assignmentData,
    isLoading,
    error,
    refetch,
    submissionsData,
    currentUser,
    isTutorRole,
    currency,
    formatAmount,
    handleSendProposal,
    handleRequestedTutorProfile,
  } = useViewDetailsLogic();

  const [deleteAssignment, { isLoading: isDeleting }] = useDeleteAssignmentMutation();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const defaultStep = getWorkflowStep(assignmentData?.data);
  const [selectedStep, setSelectedStep] = useState<string | null>(null);

  useEffect(() => {
    setSelectedStep(null);
  }, [defaultStep]);

  const handleDelete = async () => {
    if (!assignmentData?.data?._id) return;
    try {
      await deleteAssignment(assignmentData.data._id).unwrap();
      setIsDeleteDialogOpen(false);
      router.push('/user/assignments');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Failed to delete assignment');
    }
  };

  if (isLoading) {
    return (
      <div className="w-full mx-auto px-4 py-6 sm:px-6 lg:px-8 bg-gray-50/50 min-h-screen">
        {/* Header Skeleton */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-3 flex-1">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-8 w-3/4 rounded-lg" />
            <div className="flex gap-2">
              <Skeleton className="h-4 w-20 rounded-full" />
              <Skeleton className="h-4 w-28 rounded-full" />
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <Skeleton className="h-10 w-36 rounded-full" />
            <Skeleton className="h-4 w-28 rounded" />
          </div>
        </div>

        {/* Milestones Skeleton */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
          <div className="flex items-center justify-between mb-4">
            <Skeleton className="h-5 w-36 rounded" />
            <Skeleton className="h-5 w-20 rounded" />
          </div>
          <div className="grid grid-cols-5 pt-2">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="flex flex-col items-center gap-2">
                <Skeleton className="h-8 w-8 rounded-full sm:h-9 sm:w-9" />
                <Skeleton className="h-3 w-12 rounded" />
              </div>
            ))}
          </div>
        </div>

        {/* Columns Grid Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
              <Skeleton className="h-6 w-32 rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-5/6 rounded" />
            </div>
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
              <Skeleton className="h-6 w-40 rounded" />
              <div className="grid grid-cols-3 gap-4">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
              </div>
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4 text-center flex flex-col items-center">
              <Skeleton className="h-16 w-16 rounded-2xl" />
              <Skeleton className="h-4 w-32 rounded" />
              <Skeleton className="h-3 w-40 rounded" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
              <Skeleton className="h-5 w-28 rounded" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-red-600 mb-4">
            {error && 'data' in error
              ? (error.data as any)?.message || 'Failed to load assignment details'
              : 'Failed to load assignment details'}
          </p>
          <button
            onClick={() => router.back()}
            className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const assignment = assignmentData?.data;
  const latestSubmissionStatus = submissionsData?.data?.[0]?.status;

  if (!assignment) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-gray-500 mx-auto mb-4" />
          <p className="text-gray-600 mb-4">Assignment not found</p>
          <button
            onClick={() => router.back()}
            className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const isAssignmentStudent = assignment.student?._id === currentUser?._id;
  const reporterType = isTutorRole ? 'tutor' : 'user';

  const workflowSteps = [
    { id: 'details', label: 'Details', icon: FileText },
    { id: 'proposals', label: 'Proposals', icon: MessageSquare },
    { id: 'payment', label: 'Payment', icon: CreditCard },
    { id: 'submission', label: 'Submission', icon: Send },
    { id: 'review', label: 'Review', icon: Award },
  ];

  const activeStep = selectedStep || defaultStep;
  const isAssignmentCompleted = assignment.status === 'completed';
  const currentStepIndex = Math.max(
    0,
    workflowSteps.findIndex((step) => step.id === defaultStep)
  );
  // Each finished step is one fifth of the work; only an approved (completed)
  // assignment reaches 100%.
  const progressPercent = isAssignmentCompleted
    ? 100
    : Math.round((currentStepIndex / workflowSteps.length) * 100);

  const formatDeadline = (deadline: string, showCountdown: boolean) => {
    const date = new Date(deadline);
    if (Number.isNaN(date.getTime())) {
      return 'Deadline unavailable';
    }
    if (!showCountdown) {
      return `Deadline: ${date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
    }
    const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);

    const formatParts = (totalSeconds: number) => {
      const absSeconds = Math.max(0, totalSeconds);
      const days = Math.floor(absSeconds / 86400);
      const hours = Math.floor((absSeconds % 86400) / 3600);
      const minutes = Math.floor((absSeconds % 3600) / 60);
      const seconds = absSeconds % 60;
      const parts = [];
      if (days > 0) {
        parts.push(`${days}d`);
        if (hours > 0) parts.push(`${hours}h`);
        if (minutes > 0) parts.push(`${minutes}m`);
        return parts.join(' ');
      }
      if (hours > 0) parts.push(`${hours}h`);
      if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
      parts.push(`${seconds}s`);
      return parts.join(' ');
    };

    if (diffSeconds > 0) {
      return `Time remaining: ${formatParts(diffSeconds)}`;
    }
    if (diffSeconds === 0) {
      return 'Due now';
    }
    return `Overdue by ${formatParts(Math.abs(diffSeconds))}`;
  };

  // The countdown only runs while the tutor is still working. Once the work
  // is submitted, approved or in a dispute, the plain deadline date is shown.
  const timerActiveStatuses = [
    'proposal_accepted',
    'in_progress',
    'submission_pending',
    'revision_requested',
    'assigned',
    'overdue',
  ];
  const showDeadlineCountdown = timerActiveStatuses.includes(assignment.status);

  // Render the appropriate body component based on the active lifecycle stage
  const renderPhaseView = () => {
    switch (activeStep) {
      case 'details':
        return (
          <BiddingPhaseView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            currency={currency}
            formatAmount={formatAmount}
            refetch={refetch}
            showProposal={showProposal}
            setShowProposal={setShowProposal}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
            handleSendProposal={handleSendProposal}
            handleRequestedTutorProfile={handleRequestedTutorProfile}
            mode="details"
          />
        );
      case 'proposals':
        return (
          <BiddingPhaseView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            currency={currency}
            formatAmount={formatAmount}
            refetch={refetch}
            showProposal={showProposal}
            setShowProposal={setShowProposal}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
            handleSendProposal={handleSendProposal}
            handleRequestedTutorProfile={handleRequestedTutorProfile}
            mode="proposals"
          />
        );
      case 'payment':
        return (
          <EscrowPhaseView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            currency={currency}
            formatAmount={formatAmount}
            refetch={refetch}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
          />
        );
      case 'submission':
        return (
          <ActiveWorkspaceView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            currency={currency}
            formatAmount={formatAmount}
            refetch={refetch}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
            handleRequestedTutorProfile={handleRequestedTutorProfile}
          />
        );
      case 'review':
        return (
          <ReviewCompletionView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            refetch={refetch}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
            latestSubmissionStatus={latestSubmissionStatus as any}
          />
        );
      default:
        return (
          <BiddingPhaseView
            assignment={assignment}
            currentUser={currentUser}
            isTutorRole={isTutorRole}
            currency={currency}
            formatAmount={formatAmount}
            refetch={refetch}
            showProposal={showProposal}
            setShowProposal={setShowProposal}
            setReportOpen={setReportOpen}
            setReportStudentOpen={setReportStudentOpen}
            handleSendProposal={handleSendProposal}
            handleRequestedTutorProfile={handleRequestedTutorProfile}
          />
        );
    }
  };

  const statusTone = getStatusTone(assignment.status);

  return (
    <div className="w-full mx-auto px-4 py-6 sm:px-6 lg:px-8">
      {/* Header: title, status and deadline */}
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-gray-400">Assignment Details</p>
          <h1 className="text-2xl font-bold leading-tight text-gray-900 break-words sm:text-3xl">{assignment.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${statusTone.pill}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusTone.dot}`} />
              {assignment.status.replace(/_/g, ' ')}
            </span>
            <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <Clock size={13} className="shrink-0 text-gray-400" />
              {formatDeadline(assignment.deadline, showDeadlineCountdown)}
            </span>
          </div>
        </div>
        {isAssignmentStudent && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Assignment options"
              className="shrink-0 rounded-xl border border-gray-200 bg-white p-2 text-gray-500 transition-colors hover:border-primary-200 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
            >
              <MoreVertical className="h-5 w-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {canEditAssignment(assignment, currentUser?._id) ? (
                <DropdownMenuItem asChild className="cursor-pointer text-gray-700 font-medium">
                  <Link href={`/user/assignments/edit/${assignment._id}`}>
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  disabled
                  className="flex-col items-start gap-0.5 text-gray-700 font-medium"
                >
                  <span className="flex items-center">
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </span>
                  <span className="pl-6 text-[11px] font-normal leading-snug text-gray-500">
                    Not available after you accept a proposal
                  </span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50 font-medium"
                onClick={() => setIsDeleteDialogOpen(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Progress: five steps that fit every screen width */}
      <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-gray-900 sm:text-base">Milestones Progress</h3>
          <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
            {progressPercent}% Complete
          </span>
        </div>
        <ol className="grid grid-cols-5">
          {workflowSteps.map((step, index) => {
            const isComplete = isAssignmentCompleted ? true : index < currentStepIndex;
            const isActive = !isAssignmentCompleted && index === currentStepIndex;
            const isSelected = step.id === activeStep;
            const isReachable = index <= currentStepIndex;
            const IconComponent = step.icon;

            let circleClass = 'border-gray-200 bg-white text-gray-300';
            if (isComplete) {
              circleClass = 'border-primary-600 bg-primary-600 text-white hover:bg-primary-700';
            } else if (isActive) {
              circleClass = 'border-primary-600 bg-white text-primary-700';
            }
            const ringClass = isSelected ? 'ring-4 ring-primary-100' : '';

            return (
              <li key={step.id} className="relative flex flex-col items-center">
                {index < workflowSteps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-1/2 top-[15px] h-0.5 w-full sm:top-[17px] ${
                      isAssignmentCompleted || index < currentStepIndex ? 'bg-primary-500' : 'bg-gray-200'
                    }`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isReachable) {
                      setSelectedStep(isActive ? null : step.id);
                    }
                  }}
                  disabled={!isReachable}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={`${step.label}${isComplete ? ' (done)' : isActive ? ' (current step)' : ''}`}
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-200 disabled:cursor-not-allowed sm:h-9 sm:w-9 ${circleClass} ${ringClass}`}
                >
                  {isComplete ? (
                    <Check size={16} strokeWidth={3} />
                  ) : (
                    <IconComponent size={15} />
                  )}
                </button>
                <span
                  className={`mt-2 whitespace-nowrap text-center text-[10px] font-semibold sm:text-xs ${
                    isSelected || isActive ? 'text-primary-700' : isComplete ? 'text-gray-700' : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Phase-Specific Layout */}
      {renderPhaseView()}

      {assignment && (
        <ReportModal
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          reporterType={reporterType}
          reportedType="assignment"
          reportedId={assignment._id}
        />
      )}
      {assignment?.student?._id && isTutorRole && (
        <ReportModal
          isOpen={reportStudentOpen}
          onClose={() => setReportStudentOpen(false)}
          reporterType="tutor"
          reportedType="userProfile"
          reportedId={assignment.student._id}
        />
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your
              assignment and withdraw any pending proposals.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const STATUS_TONES: Record<string, { pill: string; dot: string }> = {
  neutral: { pill: 'border border-gray-200 bg-white text-gray-700', dot: 'bg-gray-400' },
  active: { pill: 'bg-primary-50 text-primary-700', dot: 'bg-primary-500' },
  waiting: { pill: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  done: { pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  problem: { pill: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

const getStatusTone = (status?: string) => {
  switch (status) {
    case 'proposal_received':
    case 'proposal_accepted':
    case 'assigned':
    case 'in_progress':
    case 'submission_pending':
      return STATUS_TONES.active;
    case 'submitted':
    case 'revision_requested':
      return STATUS_TONES.waiting;
    case 'completed':
    case 'resolved':
      return STATUS_TONES.done;
    case 'overdue':
    case 'disputed':
    case 'cancelled':
      return STATUS_TONES.problem;
    default:
      return STATUS_TONES.neutral;
  }
};
