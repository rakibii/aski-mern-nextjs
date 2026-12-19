'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useRouter } from 'nextjs-toploader/app';
import { ArrowLeft, FileText, Lock, Paperclip } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetUserQuery } from '@/lib/services/auth';
import {
  useGetAssignmentByIdQuery,
  useUpdateAssignmentMutation,
} from '@/lib/services/assignments';
import useCurrency from '@/lib/hooks/useCurrency';
import { SUBJECTS } from '@/features/UserDashboard/components/uploadForm/constants';
import { TopicsInput } from '@/features/UserDashboard/components/uploadForm/TopicsInput';
import { FileUploadZone } from '@/features/UserDashboard/components/uploadForm/FileUploadZone';
import { useFileUpload } from '@/features/UserDashboard/components/uploadForm/hooks/useFileUpload';
import { useTopics } from '@/features/UserDashboard/components/uploadForm/hooks/useTopics';
import {
  toIsoDeadline,
  toLocalDateTimeInput,
} from '@/features/UserDashboard/components/uploadForm/utils';
import type { Assignment } from '@/types/assignment';
import {
  buildAssignmentUpdate,
  canEditAssignment,
  isBudgetLocked,
} from '../editAssignment';

const inputClass =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/15 sm:px-4 sm:py-3 sm:text-base';
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-900 sm:mb-2 sm:text-base';

const PageShell = ({ backHref, children }: { backHref: string; children: React.ReactNode }) => (
  <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
    <Link
      href={backHref}
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-primary-700"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to assignment
    </Link>
    {children}
  </div>
);

type EditFormProps = {
  assignment: Assignment & { paymentStatus?: string };
  onDone: () => void;
};

const EditAssignmentForm = ({ assignment, onDone }: EditFormProps) => {
  const { currency } = useCurrency();
  const [updateAssignment, { isLoading: isSaving }] = useUpdateAssignmentMutation();
  const budgetLocked = isBudgetLocked(assignment);
  const startingBudget = Number(assignment.budget ?? assignment.estimatedCost) || undefined;

  const [fields, setFields] = useState({
    title: assignment.title || '',
    description: assignment.description || '',
    subject: assignment.subject || '',
    deadline: assignment.deadline ? toLocalDateTimeInput(assignment.deadline) : '',
    budget: startingBudget,
  });
  const [error, setError] = useState('');

  const topicsHook = useTopics();
  const [topicsLoaded, setTopicsLoaded] = useState(false);
  if (!topicsLoaded) {
    setTopicsLoaded(true);
    if (assignment.topics?.length) topicsHook.replaceTopics(assignment.topics);
  }
  const fileUpload = useFileUpload();

  // Older assignments can carry a subject that is not in today's list.
  const subjectOptions: string[] = [...SUBJECTS];
  if (assignment.subject && !subjectOptions.includes(assignment.subject)) {
    subjectOptions.unshift(assignment.subject);
  }

  const savedFiles = assignment.attachments || [];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!fields.title.trim() || !fields.description.trim() || !fields.subject.trim()) {
      setError('Please fill in the title, description and subject.');
      return;
    }
    if (!fields.deadline) {
      setError('Please choose a deadline.');
      return;
    }
    try {
      const data = buildAssignmentUpdate(
        {
          title: fields.title,
          description: fields.description,
          subject: fields.subject,
          deadline: toIsoDeadline(fields.deadline),
          topics: topicsHook.topics,
          budget: fields.budget,
        },
        { budgetLocked, newFiles: fileUpload.files }
      );
      // The service sends whatever body it is given (JSON or a multipart form).
      await updateAssignment({ id: assignment._id, data: data as never }).unwrap();
      onDone();
    } catch (err: unknown) {
      const apiError = err as { data?: { message?: string } };
      setError(apiError?.data?.message || 'Could not save your changes. Please try again.');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-8"
    >
      <div className="mb-6 border-b border-gray-100 pb-5">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-gray-400">
          Edit assignment
        </p>
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">Update your assignment</h1>
        <p className="mt-1.5 text-sm text-gray-500">
          Tutors see these changes the next time they open this assignment.
        </p>
      </div>

      <div className="mb-5 sm:mb-6">
        <div className="mb-1.5 flex items-center justify-between sm:mb-2">
          <label htmlFor="edit-title" className="block text-sm font-medium text-gray-900 sm:text-base">
            Project Title <span className="text-red-500">*</span>
          </label>
          <span className="text-xs text-gray-400 sm:text-sm">{fields.title.length}/250</span>
        </div>
        <input
          id="edit-title"
          type="text"
          value={fields.title}
          onChange={(e) => setFields((prev) => ({ ...prev, title: e.target.value }))}
          className={inputClass}
          maxLength={250}
          required
        />
      </div>

      <div className="mb-5 sm:mb-6">
        <label htmlFor="edit-description" className={labelClass}>
          Project Description <span className="text-red-500">*</span>
        </label>
        <textarea
          id="edit-description"
          rows={5}
          value={fields.description}
          onChange={(e) => setFields((prev) => ({ ...prev, description: e.target.value }))}
          className={`${inputClass} resize-y`}
          required
        />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 sm:mb-6 sm:grid-cols-2 sm:gap-4">
        <div>
          <label htmlFor="edit-subject" className={labelClass}>
            Subject <span className="text-red-500">*</span>
          </label>
          <select
            id="edit-subject"
            value={fields.subject}
            onChange={(e) => setFields((prev) => ({ ...prev, subject: e.target.value }))}
            className={inputClass}
            required
          >
            <option value="">Select a Subject</option>
            {subjectOptions.map((subject) => (
              <option key={subject} value={subject}>
                {subject}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-deadline" className={labelClass}>
            Deadline <span className="text-red-500">*</span>
          </label>
          <input
            id="edit-deadline"
            type="datetime-local"
            value={fields.deadline}
            onChange={(e) => setFields((prev) => ({ ...prev, deadline: e.target.value }))}
            className={inputClass}
            min={toLocalDateTimeInput(new Date())}
            required
          />
        </div>
      </div>

      <div className="mb-5 sm:mb-6">
        <label htmlFor="edit-budget" className={labelClass}>
          Budget (Optional)
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-gray-500 sm:left-4 sm:text-xs">
            {currency}
          </span>
          <input
            id="edit-budget"
            type="number"
            placeholder="0.00"
            min="0"
            step="0.01"
            value={fields.budget || ''}
            disabled={budgetLocked}
            onChange={(e) => {
              const value = parseFloat(e.target.value);
              setFields((prev) => ({ ...prev, budget: Number.isFinite(value) ? value : undefined }));
            }}
            className={`${inputClass} pl-10 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 sm:pl-12`}
          />
        </div>
        {budgetLocked && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-gray-500">
            <Lock className="h-3.5 w-3.5" />
            The price is fixed now that a tutor has been chosen.
          </p>
        )}
      </div>

      <TopicsInput
        topics={topicsHook.topics}
        newTopic={topicsHook.newTopic}
        onNewTopicChange={topicsHook.setNewTopic}
        onAddTopic={topicsHook.handleAddNewTopic}
        onRemoveTopic={topicsHook.removeTopic}
        onKeyPress={topicsHook.handleKeyPress}
      />

      {savedFiles.length > 0 && (
        <div className="mb-5 sm:mb-6">
          <p className={labelClass}>Files already attached</p>
          <ul className="space-y-2">
            {savedFiles.map((file, index) => (
              <li
                key={`${file.filename || file.originalName}-${index}`}
                className="flex min-w-0 items-center gap-2.5 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-gray-700"
              >
                <Paperclip className="h-4 w-4 shrink-0 text-gray-400" />
                <span className="truncate">{file.originalName || file.filename}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <FileUploadZone
        files={fileUpload.files}
        previewUrls={fileUpload.previewUrls}
        isDragging={fileUpload.isDragging}
        fileError={fileUpload.fileError}
        fileInputRef={fileUpload.fileInputRef}
        onFileInputChange={fileUpload.handleFileInputChange}
        onDragOver={fileUpload.handleDragOver}
        onDragLeave={fileUpload.handleDragLeave}
        onDrop={fileUpload.handleDrop}
        onRemoveFile={fileUpload.handleRemoveFile}
        onClick={fileUpload.openFilePicker}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onDone}
          className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
};

export const EditAssignmentClient = () => {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const assignmentId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const detailsHref = assignmentId
    ? `/user/assignments/view-details/${assignmentId}`
    : '/user/assignments';

  const { data: userData, isLoading: isUserLoading } = useGetUserQuery();
  const { data, isLoading, isError } = useGetAssignmentByIdQuery(assignmentId as string, {
    skip: !assignmentId,
  });

  if (isLoading || isUserLoading) {
    return (
      <PageShell backHref={detailsHref}>
        <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 sm:p-8">
          <Skeleton className="h-7 w-1/2 rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </PageShell>
    );
  }

  const assignment = data?.data as (Assignment & { paymentStatus?: string }) | undefined;
  const userId = userData?.user?._id;

  if (isError || !assignment) {
    return (
      <PageShell backHref="/user/assignments">
        <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <FileText className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-semibold text-gray-900">Assignment not found</p>
          <p className="mt-1 text-sm text-gray-500">It may have been deleted.</p>
        </div>
      </PageShell>
    );
  }

  if (!canEditAssignment(assignment, userId)) {
    const isOwner =
      (typeof assignment.student === 'string' ? assignment.student : assignment.student?._id) ===
      userId;
    return (
      <PageShell backHref={detailsHref}>
        <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <Lock className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-semibold text-gray-900">This assignment can&apos;t be edited</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
            {isOwner
              ? 'Assignments can be edited until you accept a tutor’s proposal. To change the work now, message your tutor from the assignment page.'
              : 'Only the student who posted this assignment can edit it.'}
          </p>
          <Link
            href={detailsHref}
            className="mt-5 inline-flex rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            Back to assignment
          </Link>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell backHref={detailsHref}>
      <EditAssignmentForm assignment={assignment} onDone={() => router.push(detailsHref)} />
    </PageShell>
  );
};
