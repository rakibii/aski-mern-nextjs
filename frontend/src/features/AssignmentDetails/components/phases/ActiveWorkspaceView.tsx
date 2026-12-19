'use client';

import React, { useState } from 'react';
import {
  FileText,
  Clock,
  Briefcase,
} from 'lucide-react';
import TutorSubmissionPanel from '../TutorSubmissionPanel';
import OverdueBanner from '../OverdueBanner';
import { Assignment } from '@/types/assignment';
import { MatchedUserCard } from './MatchedUserCard';
import { isAssignmentChatOpen } from '../../chatAccess';
import { BudgetCard, DeliverablesCard, ResourcesCard, assignmentBudget } from './InfoCards';

interface ActiveWorkspaceViewProps {
  assignment: Assignment;
  currentUser: any;
  isTutorRole: boolean;
  currency: string;
  formatAmount: (value?: number) => string;
  refetch: () => void;
  setReportOpen: (open: boolean) => void;
  setReportStudentOpen: (open: boolean) => void;
  handleRequestedTutorProfile: (assignment: Assignment) => void;
}

export const ActiveWorkspaceView: React.FC<ActiveWorkspaceViewProps> = ({
  assignment,
  currentUser,
  isTutorRole,
  currency,
  formatAmount,
  refetch,
  setReportOpen,
  setReportStudentOpen,
  handleRequestedTutorProfile,
}) => {
  const [activeTab, setActiveTab] = useState<'workspace' | 'details'>('workspace');

  const isAssignmentStudent = assignment.student?._id === currentUser?._id;
  const isAssignmentTutor = assignment.assignedTutor?._id === currentUser?._id;

  const canTutorSubmitWork =
    isAssignmentTutor &&
    assignment.paymentStatus === 'paid' &&
    ['assigned', 'in_progress', 'submission_pending', 'revision_requested', 'overdue'].includes(
      assignment.status
    );

  const revisionRequests = assignment.revisionRequests;
  const latestRevision =
    Array.isArray(revisionRequests) && revisionRequests.length
      ? revisionRequests[revisionRequests.length - 1]
      : undefined;
  const latestRevisionNote = latestRevision?.note?.trim() || '';

  // Get matched user info to show in sidebar
  const matchedUser = isAssignmentStudent
    ? assignment.assignedTutor
    : assignment.student;
  const matchedRoleLabel = isAssignmentStudent ? 'Assigned Tutor' : 'Student Client';
  // A budget of 0 is "no budget": `0 && ...` would render a literal 0.
  const hasBudget = assignmentBudget(assignment) > 0;
  const budgetAmount = formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0);

  return (
    <div className="space-y-6">
      {/* Tabs Selector */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab('workspace')}
          className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 py-3 border-b-2 text-sm font-semibold transition-colors focus:outline-none sm:flex-none sm:justify-start sm:px-6 ${
            activeTab === 'workspace'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Briefcase size={16} />
          Workspace
        </button>
        <button
          onClick={() => setActiveTab('details')}
          className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 py-3 border-b-2 text-sm font-semibold transition-colors focus:outline-none sm:flex-none sm:justify-start sm:px-6 ${
            activeTab === 'details'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <FileText size={16} />
          <span className="sm:hidden">Details</span>
          <span className="hidden sm:inline">Requirements & Details</span>
        </button>
      </div>

      {activeTab === 'workspace' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Left Column - Active Actions */}
          <div className="lg:col-span-2 space-y-6">
            {/* Overdue Alert Banner */}
            {assignment.status === 'overdue' && (
              <OverdueBanner
                assignment={assignment}
                isStudent={isAssignmentStudent}
                isTutor={isAssignmentTutor}
                currentUserId={currentUser?._id || ''}
                onRefetch={refetch}
              />
            )}

            {/* In Progress Status Panel for Student */}
            {isAssignmentStudent &&
              assignment.assignedTutor &&
              assignment.paymentStatus === 'paid' &&
              [
                'in_progress',
                'submission_pending',
                'revision_requested',
                'assigned',
                'overdue',
              ].includes(assignment.status) && (
                <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-sm border border-gray-100 flex flex-col items-start gap-3 sm:flex-row sm:gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0 text-primary-600">
                    <Clock size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Work In Progress</h3>
                    <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                      Your tutor is actively working on the assignment. We have secured the payment in escrow. You will be notified automatically when the tutor submits the final solution.
                    </p>
                  </div>
                </div>
              )}

            {/* The student's revision request, shown to the tutor */}
            {isAssignmentTutor && assignment.status === 'revision_requested' && latestRevisionNote && (
              <div className="bg-amber-50 rounded-2xl p-6 shadow-sm border border-amber-200">
                <h3 className="text-base font-bold text-amber-900">Revision requested</h3>
                {latestRevision?.requestedAt && (
                  <p className="text-xs text-amber-700 mt-1">
                    {new Date(latestRevision.requestedAt).toLocaleString()}
                  </p>
                )}
                <p className="text-sm text-amber-900 mt-3 whitespace-pre-line">{latestRevisionNote}</p>
              </div>
            )}

            {/* Submit work panel for Tutor */}
            {isAssignmentTutor && assignment.paymentStatus === 'paid' && canTutorSubmitWork && (
              <TutorSubmissionPanel assignment={assignment} onSubmitted={() => refetch()} />
            )}
          </div>

          {/* Right Column - sidebar info */}
          <div className="space-y-4">
            {/* Matched User Card */}
            {matchedUser && (
              <MatchedUserCard
                user={matchedUser}
                roleLabel={matchedRoleLabel}
                profileHref={
                  isAssignmentStudent && matchedUser._id
                    ? `/user/tutors/tutor-profile/${matchedUser._id}`
                    : undefined
                }
                chatId={assignment.chatId}
                canMessage={isAssignmentChatOpen(assignment)}
                onReport={() => (isTutorRole ? setReportStudentOpen(true) : setReportOpen(true))}
              />
            )}

            <DeliverablesCard assignment={assignment} viewerIsStudent={isAssignmentStudent} />
          </div>
        </div>
      )}

      {activeTab === 'details' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Left Column - Specs */}
          <div className="lg:col-span-2 space-y-6">
            {/* Budget sits above the description on phones and tablets; on
                laptops it moves to the top of the side column. */}
            {hasBudget && (
              <BudgetCard amount={budgetAmount} priority={assignment.priority} layout="wide" className="lg:hidden" />
            )}

            {/* Description */}
            <div className="bg-white rounded-2xl p-5 sm:p-7 shadow-sm border border-gray-100">
              <h3 className="text-base font-bold text-gray-900 mb-4">Description</h3>
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line break-words">{assignment.description}</p>
              {assignment.topics && assignment.topics.length > 0 && (
                <div className="mt-5 pt-5 border-t border-gray-100">
                  <div className="flex flex-wrap gap-2">
                    {assignment.topics.map((topic: string, index: number) => (
                      <span key={index} className="px-3 py-1 bg-primary-50 text-primary-700 rounded-full text-xs font-medium">{topic}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column - budget and resources */}
          <div className="space-y-4">
            {hasBudget && (
              <BudgetCard amount={budgetAmount} priority={assignment.priority} className="hidden lg:block" />
            )}
            <DeliverablesCard assignment={assignment} viewerIsStudent={isAssignmentStudent} />
            <ResourcesCard assignment={assignment} />
          </div>
        </div>
      )}
    </div>
  );
};
