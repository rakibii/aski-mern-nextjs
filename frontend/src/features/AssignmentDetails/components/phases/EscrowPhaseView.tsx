'use client';

import React from 'react';
import {
  FileText,
  CheckCircle,
  MessageSquare,
  CreditCard,
  User as UserIcon,
  AlertCircle
} from 'lucide-react';
import PaymentComponent from '../PaymentComponent';
import { Assignment } from '@/types/assignment';
import { MatchedUserCard } from './MatchedUserCard';
import { isAssignmentChatOpen } from '../../chatAccess';

interface EscrowPhaseViewProps {
  assignment: Assignment;
  currentUser: any;
  isTutorRole: boolean;
  currency: string;
  formatAmount: (value?: number) => string;
  refetch: () => void;
  setReportOpen: (open: boolean) => void;
  setReportStudentOpen: (open: boolean) => void;
}

export const EscrowPhaseView: React.FC<EscrowPhaseViewProps> = ({
  assignment,
  currentUser,
  isTutorRole,
  currency,
  formatAmount,
  refetch,
  setReportOpen,
  setReportStudentOpen,
}) => {
  const isAssignmentStudent = assignment.student?._id === currentUser?._id;
  const isAssignmentTutor = assignment.assignedTutor?._id === currentUser?._id;

  const showPaymentSection =
    Boolean(isAssignmentStudent) &&
    Boolean(assignment.assignedTutor) &&
    assignment.paymentStatus !== 'paid' &&
    !['cancelled', 'disputed', 'resolved', 'completed'].includes(assignment.status);

  const showPaymentComplete = Boolean(isAssignmentStudent) && assignment.paymentStatus === 'paid';

  // Get matched user info to show in sidebar
  const matchedUser = isAssignmentStudent
    ? assignment.assignedTutor
    : assignment.student;
  const matchedRoleLabel = isAssignmentStudent ? 'Assigned Tutor' : 'Student Client';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      {/* Left Column - Payment details / Status */}
      <div className="lg:col-span-2 space-y-6">
        {/* Main Escrow Status Card */}
        <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-sm border border-gray-100">
          <div className="flex items-start gap-3 sm:items-center sm:gap-4 mb-6">
            <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0 text-primary-600">
              <CreditCard size={24} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Contract Security Deposit (Escrow)</h3>
              <p className="text-sm text-gray-500">Secure the budget before starting the assignment</p>
            </div>
          </div>

          <div className="border border-gray-100 rounded-xl p-5 bg-gray-50/50 mb-6">
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm text-gray-500 font-medium">Assignment Budget</span>
              <span className="text-base font-bold text-gray-950">
                {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
              </span>
            </div>
            <div className="flex justify-between items-center pt-3 border-t border-gray-100">
              <span className="text-sm text-gray-500 font-medium">Escrow Status</span>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
                assignment.paymentStatus === 'paid'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {assignment.paymentStatus === 'paid' ? 'Secured' : 'Awaiting Deposit'}
              </span>
            </div>
          </div>

          {showPaymentSection && (
            <PaymentComponent
              assignment={assignment}
              onPaymentComplete={() => refetch()}
              currency={currency}
            />
          )}

          {showPaymentComplete && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle className="text-emerald-500 shrink-0 mt-0.5" size={18} />
              <div>
                <h4 className="text-sm font-bold text-emerald-900">Payment completed</h4>
                <p className="text-xs text-emerald-700 mt-1">
                  We have secured {formatAmount(assignment.paymentAmount ?? assignment.budget ?? assignment.estimatedCost ?? 0)} in escrow. The tutor has been notified to begin execution.
                </p>
              </div>
            </div>
          )}

          {isTutorRole && assignment.paymentStatus !== 'paid' && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3">
              <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={18} />
              <div>
                <h4 className="text-sm font-bold text-amber-900">Awaiting Deposit</h4>
                <p className="text-xs text-amber-700 mt-1">
                  Please do not begin working or submitting materials. Tutors are protected under our Escrow terms; execution should only commence once the student has secured the deposit.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Assignment Static description & topic summary */}
        {/* <div className="bg-white rounded-2xl p-5 sm:p-7 shadow-sm border border-gray-100">
          <h3 className="text-base font-bold text-gray-900 mb-4">Assignment Description</h3>
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{assignment.description}</p>
        </div> */}
      </div>

      {/* Right Column - Matched User & Details */}
      <div className="space-y-6">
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

        {/* Required Deliverables */}
        {(assignment.requestOneToOneSession || assignment.videoExplanation) && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-4">
              <CheckCircle size={15} className="text-primary-600 shrink-0" />
              <h4 className="text-sm font-bold text-gray-900">Required Deliverables</h4>
            </div>
            <div className="space-y-3">
              {assignment.requestOneToOneSession && (
                <div className="flex items-start gap-2 text-sm text-gray-700 font-medium">
                  <div className="mt-0.5 shrink-0 w-4 h-4 rounded-full bg-primary-100 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary-600"></div>
                  </div>
                  <span>1:1 Session with Student</span>
                </div>
              )}
              {assignment.videoExplanation && (
                <div className="flex items-start gap-2 text-sm text-gray-700 font-medium">
                  <div className="mt-0.5 shrink-0 w-4 h-4 rounded-full bg-primary-100 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary-600"></div>
                  </div>
                  <span>Video Explanation</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Resources Card */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-5">
            <FileText size={15} className="text-gray-700" />
            <h4 className="text-sm font-bold text-gray-900">Resources</h4>
          </div>
          <div className="space-y-2.5">
            {assignment.attachments && assignment.attachments.length > 0 ? (
              assignment.attachments.map((attachment: any, index: number) => (
                <a key={index} href={attachment.url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-3 p-2.5 bg-gray-50 hover:bg-primary-50/60 rounded-xl transition-colors border border-gray-100 hover:border-primary-100 group">
                  <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shrink-0 border border-gray-100">
                    <FileText size={14} className="text-primary-600" />
                  </div>
                  <span className="text-xs font-medium text-gray-700 truncate group-hover:text-primary-700 transition-colors">{attachment.originalName}</span>
                </a>
              ))
            ) : (
              <p className="text-xs text-gray-400">No attachments available.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
