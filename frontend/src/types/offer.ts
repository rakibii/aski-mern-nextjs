export interface CustomOffer {
  _id: string;
  assignment: string;
  conversation: string;
  tutor: string;
  student: string;
  proposedBudget: number;
  proposedDeadline: string;
  message?: string;
  // awaiting_payment: the student pressed Accept and is paying; the offer is
  // accepted once the payment clears.
  status: 'pending' | 'awaiting_payment' | 'accepted' | 'declined' | 'expired';
  acceptedAt?: string;
  paidAt?: string;
  createdAt: string;
  expiresAt: string;
}
