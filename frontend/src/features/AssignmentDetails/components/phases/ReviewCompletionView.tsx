'use client';

import React from 'react';
import {
  CheckCircle,
  MessageSquare,
  User as UserIcon,
  Award
} from 'lucide-react';
import CompletionFeedback from '../completionFeedback/CompletionFeedback';
import SubmissionReviewSummary from '../SubmissionReviewSummary';
import { Assignment } from '@/types/assignment';
import { MatchedUserCard } from './MatchedUserCard';
import { isAssignmentChatOpen } from '../../chatAccess';
import { DeliverablesCard, ResourcesCard } from './InfoCards';

interface ReviewCompletionViewProps {
  assignment: Assignment;
  currentUser: any;
  isTutorRole: boolean;
  refetch: () => void;
  setReportOpen: (open: boolean) => void;
  setReportStudentOpen: (open: boolean) => void;
  latestSubmissionStatus?: 'submitted' | 'under_review' | 'completed' | 'revision_requested';
}

export const ReviewCompletionView: React.FC<ReviewCompletionViewProps> = ({
  assignment,
  currentUser,
  isTutorRole,
  refetch,
  setReportOpen,
  setReportStudentOpen,
  latestSubmissionStatus,
}) => {
  const isAssignmentStudent = assignment.student?._id === currentUser?._id;
  const isAssignmentTutor = assignment.assignedTutor?._id === currentUser?._id;

  const showCompletionFeedback =
    Boolean(isAssignmentStudent) && ['submitted', 'completed'].includes(assignment.status);

  // Get matched user info to show in sidebar
  const matchedUser = isAssignmentStudent
    ? assignment.assignedTutor
    : assignment.student;
  const matchedRoleLabel = isAssignmentStudent ? 'Assigned Tutor' : 'Student Client';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      {/* Left Column - Submissions / Review / Feedback */}
      <div className="lg:col-span-2 space-y-6">
        {/* Tutor: Submission sent panel */}
        {isAssignmentTutor && assignment.status === 'submitted' && (
          <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-sm border border-gray-100 flex flex-col items-start gap-3 sm:flex-row sm:gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0 text-primary-600">
              <Award size={24} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Submission Sent</h3>
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                Your deliverables have been successfully uploaded and are currently with the student for review. You will be notified automatically if revisions are requested.
              </p>
            </div>
          </div>
        )}

        {/* Tutor: Assignment completed panel */}
        {isAssignmentTutor && assignment.status === 'completed' && (
          <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-sm border border-gray-100 flex flex-col items-start gap-3 sm:flex-row sm:gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0 text-emerald-600">
              <CheckCircle size={24} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-emerald-950">Assignment Completed</h3>
              <p className="text-sm text-emerald-700 mt-2 leading-relaxed">
                Congratulations! The student has reviewed and approved your submission. The payment has been released from escrow to your wallet.
              </p>
            </div>
          </div>
        )}

        {/* Submission History / Summary */}
        {isAssignmentTutor &&
          ['submitted', 'completed', 'revision_requested'].includes(assignment.status) && (
            <SubmissionReviewSummary
              assignment={assignment}
              submissionStatus={latestSubmissionStatus}
            />
          )}

        {/* Student Feedback & Decision block */}
        {showCompletionFeedback && (
          <CompletionFeedback assignment={assignment} onCompleted={() => refetch()} />
        )}
      </div>

      {/* Right Column - matched info */}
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
        <ResourcesCard assignment={assignment} />
      </div>
    </div>
  );
};
