'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  Clock,
  DollarSign,
  Star,
  FileText,
  CheckCircle,
  X,
  MessageSquare,
  Mail,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSocket } from '@/lib/hooks/useSocket';
import {
  useGetProposalsByAssignmentQuery,
  useAcceptProposalMutation,
  useRejectProposalMutation,
} from '@/lib/services/proposals';
import { useCreateChatMutation } from '@/lib/services/chat';
import { assignmentsApi } from '@/lib/services/assignments';
import { useDispatch } from 'react-redux';
import { Skeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY, formatCurrency } from '@/lib/currency';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import SendProposalModal from '@/components/common/SendProposalModal';
import { isAssignmentChatOpen } from '../chatAccess';

interface ProposalsListProps {
  assignmentId: string;
  isStudent: boolean;
  currency?: string;
  currentUserId?: string;
  assignment?: any;
}

const ProposalsList = ({
  assignmentId,
  isStudent,
  currency,
  currentUserId,
  assignment,
}: ProposalsListProps) => {
  const router = useRouter();
  const dispatch = useDispatch();
  const activeCurrency = currency || DEFAULT_CURRENCY;
  const formatAmount = (value?: number) => formatCurrency(value, activeCurrency);

  const [selectedProposalForReview, setSelectedProposalForReview] = useState<any | null>(null);
  const [editingProposal, setEditingProposal] = useState<any | null>(null);

  const {
    data: proposalsData,
    isLoading,
    error,
    refetch,
  } = useGetProposalsByAssignmentQuery(assignmentId, {
    pollingInterval: 15000,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });

  const [acceptProposal] = useAcceptProposalMutation();
  const [rejectProposal] = useRejectProposalMutation();
  const [createChat, { isLoading: isCreatingChat }] = useCreateChatMutation();

  // Messaging opens once the student has paid, and only with the hired tutor.
  const chatOpen = isAssignmentChatOpen(assignment);
  const hiredTutorId = String(assignment?.assignedTutor?._id || assignment?.assignedTutor || '');

  // Filter proposals so a tutor only sees their own proposal
  const proposals = useMemo(() => {
    const list = proposalsData?.data?.proposals || [];
    if (!isStudent && currentUserId) {
      return list.filter((p: any) => (p.tutor?._id || p.tutor) === currentUserId);
    }
    return list;
  }, [proposalsData, isStudent, currentUserId]);

  useSocket({
    onNotification: (payload) => {
      const incoming = payload?.notification || payload;
      const incomingAssignmentId = incoming?.data?.assignmentId || incoming?.assignmentId;
      if (incomingAssignmentId === assignmentId) {
        refetch();
      }
    },
    onChatUpdated: (payload) => {
      if (payload?.assignmentId === assignmentId) {
        refetch();
      }
    },
  });

  const handleAcceptProposal = async (proposalId: string) => {
    try {
      await acceptProposal({ id: proposalId }).unwrap();
      refetch();
      dispatch(assignmentsApi.util.invalidateTags([{ type: 'Assignment', id: assignmentId }]));
    } catch (error) {
      console.error('Failed to accept proposal:', error);
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    try {
      await rejectProposal({ id: proposalId }).unwrap();
      refetch();
    } catch (error) {
      console.error('Failed to reject proposal:', error);
    }
  };

  const handleMessageTutor = async (tutorId: string, existingConversation?: string | any) => {
    const conversationId = typeof existingConversation === 'string' ? existingConversation : existingConversation?._id;
    if (conversationId) {
      router.push(`/user/messages?chatId=${conversationId}`);
      return;
    }

    try {
      const response: any = await createChat({
        type: 'direct',
        tutorId: tutorId,
        participants: [tutorId],
      }).unwrap();

      if (response.status === 'success' || response.chat?._id) {
        router.push(`/user/messages?chatId=${response.chat?._id || response.data?.chat?._id}`);
      }
    } catch (error) {
      console.error('Failed to create chat:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <h3 className="mb-4 text-lg font-bold text-gray-900">Proposals</h3>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-gray-100 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <h3 className="mb-4 text-lg font-bold text-gray-900">Proposals</h3>
        <div className="py-8 text-center">
          <div className="mb-2 text-sm text-red-600">Failed to load proposals</div>
          <button
            onClick={() => refetch()}
            className="text-sm font-semibold text-primary-700 hover:underline"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const review = selectedProposalForReview;
  const reviewTutor = review?.tutor as any;
  const reviewBio = reviewTutor?.tutorProfile?.bio || reviewTutor?.about || '';
  const reviewStats = reviewTutor?.publicStats;
  const reviewHasRating = Number(reviewStats?.totalReviews || 0) > 0;

  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5">
        <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          {isStudent ? 'Proposals' : 'Your proposal'}
          {isStudent && (
            <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">
              {proposals.length}
            </span>
          )}
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          {isStudent
            ? 'Review bid proposals submitted by academic tutors for this project.'
            : 'The proposal you sent for this assignment.'}
        </p>
      </div>

      {proposals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/60 px-4 py-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <MessageSquare className="h-6 w-6" />
          </div>
          <h4 className="mb-1 text-base font-semibold text-gray-900">No proposal submitted</h4>
          <p className="mx-auto max-w-sm text-sm text-gray-500">
            {isStudent
              ? "Tutors haven't submitted any proposals for this assignment yet."
              : "You haven't submitted a proposal for this assignment yet. Send a proposal from the action panel to get started."}
          </p>
        </div>
      ) : (
        <ul className="@container space-y-3">
          {proposals.map((proposal) => {
            const tutor = proposal.tutor as any;
            const conversation = assignment?.chatId || proposal.conversation;
            const canMessageTutor =
              chatOpen &&
              Boolean(hiredTutorId) &&
              String(tutor?._id || '') === hiredTutorId &&
              Boolean(isStudent || conversation);
            const bio = tutor?.tutorProfile?.bio || tutor?.about || proposal.title || '';
            const status = String(proposal.status || '');
            const statusChip = PROPOSAL_STATUS_CHIPS[status];
            return (
              <li
                key={proposal._id}
                className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 transition-colors hover:border-primary-100 hover:bg-primary-50/20 sm:p-5 @lg:flex-row @lg:items-center @lg:gap-5"
              >
                {/* Tutor: avatar, name, short bio, delivery time */}
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
                  <TutorAvatar name={tutor?.name} image={tutor?.profileImage} className="h-11 w-11 sm:h-12 sm:w-12" />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <h4 className="truncate text-sm font-bold text-gray-900 sm:text-base">{tutor?.name}</h4>
                      {statusChip && (
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusChip.className}`}>
                          {statusChip.label}
                        </span>
                      )}
                    </div>
                    {bio && (
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-gray-500">{bio}</p>
                    )}
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-700">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                      Delivery in {proposal.estimatedDeliveryTime} hours
                    </p>
                  </div>
                </div>

                {/* Offer: price, message (after payment) and the action */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 pt-3 @lg:flex-col @lg:items-end @lg:justify-center @lg:gap-2 @lg:border-0 @lg:pt-0">
                  <p className="text-base font-bold whitespace-nowrap text-gray-900 sm:text-lg">
                    {formatAmount(proposal.proposedPrice)}
                  </p>
                  <div className="flex items-center gap-2">
                    {canMessageTutor && (
                      <button
                        onClick={() => handleMessageTutor(tutor._id, conversation)}
                        disabled={isCreatingChat}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 transition-colors hover:border-primary-200 hover:text-primary-700 disabled:opacity-50"
                        title="Message Tutor"
                        aria-label={`Message ${tutor?.name || 'tutor'}`}
                      >
                        <Mail className="h-4 w-4" />
                      </button>
                    )}

                    {isStudent ? (
                      <Button
                        onClick={() => setSelectedProposalForReview(proposal)}
                        className="h-9 shrink-0 rounded-xl bg-primary-50 px-4 text-xs font-semibold text-primary-700 shadow-none hover:bg-primary-100"
                      >
                        Review
                      </Button>
                    ) : status === 'pending' &&
                      String(proposal.tutor?._id || proposal.tutor || '') === String(currentUserId || '') ? (
                      // Only the tutor's own proposal, while still pending, can be
                      // edited (the server refuses anything else).
                      <Button
                        onClick={() => setEditingProposal(proposal)}
                        className="h-9 shrink-0 rounded-xl bg-primary-50 px-4 text-xs font-semibold text-primary-700 shadow-none hover:bg-primary-100"
                      >
                        Edit Proposal
                      </Button>
                    ) : (
                      !statusChip && (
                        <span className="shrink-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold capitalize text-gray-600">
                          {status.replace('_', ' ') || 'Sent'}
                        </span>
                      )
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Review Dialog */}
      {review && (
        <Dialog open={!!review} onOpenChange={(open) => !open && setSelectedProposalForReview(null)}>
          <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-3xl border-none bg-white p-0 shadow-2xl sm:max-w-[640px]">
            {/* Header */}
            <div className="border-b border-gray-100 bg-gradient-to-br from-primary-50 via-white to-white px-5 py-5 pr-12 sm:px-6">
              <DialogHeader className="text-left">
                <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-gray-900 sm:text-xl">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
                    <FileText className="h-4.5 w-4.5" />
                  </span>
                  Review Proposal
                </DialogTitle>
                <DialogDescription className="text-xs text-gray-500 sm:text-sm">
                  Evaluate terms and tutor profiles before accepting the contract
                </DialogDescription>
              </DialogHeader>
            </div>

            {/* Content */}
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {/* Tutor */}
              <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                <div className="flex items-start gap-3 sm:gap-4">
                  <TutorAvatar name={reviewTutor?.name} image={reviewTutor?.profileImage} className="h-12 w-12 sm:h-14 sm:w-14" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h5 className="truncate text-sm font-bold text-gray-900 sm:text-base">{reviewTutor?.name}</h5>
                      {isStudent && reviewTutor?._id && (
                        <Link
                          href={`/user/tutors/tutor-profile/${reviewTutor._id}`}
                          className="text-xs font-semibold text-primary-700 hover:underline"
                        >
                          View profile
                        </Link>
                      )}
                    </div>
                    {reviewHasRating ? (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-600 sm:text-sm">
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                        <span className="font-bold text-gray-800">{Number(reviewStats.averageRating || 0).toFixed(1)}</span>
                        <span className="text-gray-400">({reviewStats.totalReviews} reviews)</span>
                      </div>
                    ) : (
                      <span className="mt-1 inline-block rounded-md bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
                        New Tutor
                      </span>
                    )}
                    {reviewBio && <p className="mt-2 text-xs leading-relaxed text-gray-600 sm:text-[13px]">{reviewBio}</p>}
                  </div>
                </div>
              </div>

              {/* Offer */}
              <div className="space-y-4">
                <div>
                  <h4 className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-400">Proposed Offer</h4>
                  <h3 className="text-sm font-bold text-gray-900 sm:text-base">{review.title}</h3>
                </div>

                <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                      <DollarSign className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase text-gray-400">Proposed Price</span>
                      <span className="text-sm font-bold text-gray-900">{formatAmount(review.proposedPrice)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase text-gray-400">Estimated Delivery</span>
                      <span className="text-sm font-bold text-gray-900">{review.estimatedDeliveryTime} hours</span>
                    </div>
                  </div>
                </div>

                {review.description && (
                  <ReviewSection label="Proposal Description">{review.description}</ReviewSection>
                )}
                {review.coverLetter && <ReviewSection label="Cover Letter">{review.coverLetter}</ReviewSection>}
                {review.relevantExperience && (
                  <ReviewSection label="Relevant Experience">{review.relevantExperience}</ReviewSection>
                )}

                {review.attachments && review.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">Attachments</span>
                    <div className="space-y-2">
                      {review.attachments.map((attachment: any, index: number) => (
                        <a
                          key={index}
                          href={attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 rounded-xl border border-gray-100 px-3 py-2 text-xs text-gray-700 transition-colors hover:border-primary-200 hover:text-primary-700 sm:text-sm"
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="truncate">{attachment.originalName}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer: actions or the proposal's status */}
            <div className="border-t border-gray-100 bg-white px-5 py-4 sm:px-6">
              {isStudent && review.status === 'pending' && (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      handleRejectProposal(review._id);
                      setSelectedProposalForReview(null);
                    }}
                    className="h-11 rounded-xl border-rose-200 px-5 text-sm font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    Reject Offer
                  </Button>
                  <Button
                    onClick={() => {
                      handleAcceptProposal(review._id);
                      setSelectedProposalForReview(null);
                    }}
                    className="h-11 rounded-xl bg-primary-600 px-6 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 hover:bg-primary-700"
                  >
                    <CheckCircle className="h-4 w-4" />
                    Accept Proposal
                  </Button>
                </div>
              )}

              {review.status === 'accepted' && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 sm:text-sm">
                  <CheckCircle className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                  <span>This proposal has already been accepted</span>
                </div>
              )}

              {review.status === 'rejected' && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 sm:text-sm">
                  <X className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                  <span>This proposal was rejected</span>
                </div>
              )}

              {['withdrawn', 'cancelled'].includes(review.status) && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-800 sm:text-sm">
                  <Clock className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                  <span>This proposal is no longer active ({review.status})</span>
                </div>
              )}

              {!isStudent && review.status === 'pending' && (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedProposalForReview(null)}
                    className="h-11 rounded-xl px-5 text-sm font-semibold"
                  >
                    Close
                  </Button>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Proposal Modal */}
      {editingProposal && assignment && (
        <SendProposalModal
          isOpen={!!editingProposal}
          onClose={() => {
            setEditingProposal(null);
            refetch();
          }}
          assignment={assignment}
          proposalToEdit={editingProposal}
          currency={currency}
        />
      )}
    </section>
  );
};

const PROPOSAL_STATUS_CHIPS: Record<string, { label: string; className: string }> = {
  accepted: { label: 'Accepted', className: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', className: 'bg-rose-50 text-rose-700' },
  withdrawn: { label: 'Withdrawn', className: 'bg-gray-100 text-gray-600' },
  cancelled: { label: 'Cancelled', className: 'bg-gray-100 text-gray-600' },
};

const getInitials = (name?: string) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

const TutorAvatar = ({ name, image, className = '' }: { name?: string; image?: string; className?: string }) => (
  <div
    className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-50 text-sm font-bold text-primary-700 ring-1 ring-primary-100 ${className}`}
  >
    {image ? (
      <img src={image} alt={name || 'Tutor'} className="h-full w-full object-cover" />
    ) : (
      <span aria-hidden="true">{getInitials(name)}</span>
    )}
  </div>
);

const ReviewSection = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-1.5">
    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">{label}</span>
    <p className="whitespace-pre-line rounded-xl border border-gray-100 bg-gray-50/50 p-3.5 text-xs leading-relaxed text-gray-700 sm:text-sm">
      {children}
    </p>
  </div>
);

export default ProposalsList;
