'use client';

import React from 'react';
import {
  FileText,
  Send,
  MessageSquare,
  User as UserIcon,
  Star
} from 'lucide-react';
import SendProposalModal from '@/components/common/SendProposalModal';
import ProposalsList from '../ProposalsList';
import { Assignment } from '@/types/assignment';
import { MatchedUserCard } from './MatchedUserCard';
import { isAssignmentChatOpen } from '../../chatAccess';
import {
  BudgetCard,
  DeliverablesCard,
  PricingTipCard,
  ResourcesCard,
  assignmentBudget,
} from './InfoCards';

interface BiddingPhaseViewProps {
  assignment: Assignment;
  currentUser: any;
  isTutorRole: boolean;
  currency: string;
  formatAmount: (value?: number) => string;
  refetch: () => void;
  showProposal: boolean;
  setShowProposal: (show: boolean) => void;
  setReportOpen?: (open: boolean) => void;
  setReportStudentOpen: (open: boolean) => void;
  handleSendProposal: () => void;
  handleRequestedTutorProfile: (assignment: Assignment) => void;
  mode?: 'details' | 'proposals';
}

export const BiddingPhaseView: React.FC<BiddingPhaseViewProps> = ({
  assignment,
  currentUser,
  isTutorRole,
  currency,
  formatAmount,
  refetch,
  showProposal,
  setShowProposal,
  setReportOpen,
  setReportStudentOpen,
  handleSendProposal,
  handleRequestedTutorProfile,
  mode = 'details',
}) => {
  const isAssignmentStudent = assignment.student?._id === currentUser?._id;
  const openStatuses = ['pending', 'created', 'proposal_received'];
  const canTutorSubmitProposal =
    Boolean(isTutorRole) &&
    openStatuses.includes(assignment.status) &&
    !assignment.assignedTutor &&
    (!assignment.requestedTutor || assignment.requestedTutor?._id === currentUser?._id);

  // Matched User details
  const matchedUser = isAssignmentStudent
    ? assignment.assignedTutor
    : assignment.student;
  const matchedRoleLabel = isAssignmentStudent ? 'Assigned Tutor' : 'Student Client';
  // A budget of 0 is "no budget": `0 && ...` would render a literal 0.
  const hasBudget = assignmentBudget(assignment) > 0;
  const budgetAmount = formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      {/* Left Column - Main Content */}
      <div className="lg:col-span-2 space-y-6">
        {mode === 'details' ? (
          <>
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

            {/* Project Activity */}
            <div className="bg-white rounded-2xl p-5 sm:p-7 shadow-sm border border-gray-100">
              <h3 className="text-base font-bold text-gray-900 mb-5">Project Activity</h3>
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                <div className="border border-gray-100 rounded-xl p-3 sm:p-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <div className="w-9 h-9 bg-primary-50 rounded-lg flex items-center justify-center shrink-0">
                    <Star size={16} className="text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-gray-900">{assignment.viewCount || 0}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Views</p>
                  </div>
                </div>
                <div className="border border-gray-100 rounded-xl p-3 sm:p-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <div className="w-9 h-9 bg-primary-50 rounded-lg flex items-center justify-center shrink-0">
                    <FileText size={16} className="text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-gray-900">{assignment.proposalCount || 0}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Proposals</p>
                  </div>
                </div>
                <div className="border border-gray-100 rounded-xl p-3 sm:p-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <div className="w-9 h-9 bg-primary-50 rounded-lg flex items-center justify-center shrink-0">
                    <MessageSquare size={16} className="text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-gray-900 capitalize">{assignment.discussionCount && assignment.discussionCount > 0 ? 'Active' : 'Pending'}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Discussion</p>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Proposals list (it renders its own card and heading) */
          <ProposalsList
            assignmentId={assignment._id}
            isStudent={isAssignmentStudent}
            currency={currency}
            currentUserId={currentUser?._id}
            assignment={assignment}
          />
        )}
      </div>

      {/* Right Column - Secondary Actions & Metadata */}
      <div className="space-y-4">
        {/* On the Proposals tab the budget stays visible on every screen,
            so proposals can be compared with it. */}
        {hasBudget && (
          <BudgetCard
            amount={budgetAmount}
            priority={assignment.priority}
            className={mode === 'details' ? 'hidden lg:block' : ''}
          />
        )}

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
            onReport={() => (isTutorRole ? setReportStudentOpen(true) : setReportOpen && setReportOpen(true))}
          />
        )}

        <DeliverablesCard assignment={assignment} viewerIsStudent={isAssignmentStudent} />

        {/* Resources / Attachments */}
        <ResourcesCard assignment={assignment}>
          {assignment.requestedTutor && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-xs font-semibold text-gray-500 mb-2">Requested Tutor</p>
              <div className="flex items-center justify-between gap-2 bg-gray-50 rounded-lg px-3 py-2">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <UserIcon size={14} className="text-gray-400" />
                  <span className="text-xs font-medium">{assignment.requestedTutor.name}</span>
                </div>
                <button onClick={() => handleRequestedTutorProfile(assignment)} className="text-xs font-semibold text-primary-700 hover:underline">View</button>
              </div>
            </div>
          )}

          {/* Tutors can send a proposal from the details page too (a new
              assignment opens on details, where the button used to be missing). */}
          {isTutorRole && !isAssignmentStudent && canTutorSubmitProposal && (
            <button onClick={handleSendProposal} className="mt-4 w-full bg-primary-600 hover:bg-primary-700 text-white font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm transition-colors shadow-sm shadow-primary-600/20">
              <Send size={14} />
              <span>Send Proposal</span>
            </button>
          )}
          {mode === 'proposals' && isTutorRole && !isAssignmentStudent && !canTutorSubmitProposal && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 font-medium">
              This assignment is not accepting proposals right now.
            </div>
          )}

          {isTutorRole && assignment.student?._id && (
            <button onClick={() => setReportStudentOpen(true)} className="mt-3 w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 transition-colors">
              Report student profile
            </button>
          )}
        </ResourcesCard>

        {/* Secure Best Pricing tip: for the student who posted it, while
            tutors can still bid (it means nothing once a tutor is hired). */}
        {isAssignmentStudent && !assignment.assignedTutor && <PricingTipCard />}
      </div>

      {showProposal && isTutorRole && assignment && (
        <SendProposalModal
          isOpen={showProposal}
          onClose={() => setShowProposal(false)}
          assignment={assignment}
          currency={currency}
        />
      )}
    </div>
  );
};
