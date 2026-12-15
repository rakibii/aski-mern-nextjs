'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle, Flag, MessageSquare, User as UserIcon } from 'lucide-react';

interface MatchedUserCardProps {
  user: { _id?: string; name?: string; email?: string };
  roleLabel: string;
  /** Public profile page of the other person, when there is one (tutors). */
  profileHref?: string;
  /** The assignment's conversation, opened by the message button. */
  chatId?: string;
  /**
   * Whether the message button is shown. The chat only opens once the
   * student has paid, so before that there is no message button.
   */
  canMessage: boolean;
  onReport?: () => void;
}

// The other person on an assignment: "View Profile" opens their profile, the
// message button opens the conversation (only after payment), and reporting is
// its own button (the message icon used to open the report form).
export const MatchedUserCard: React.FC<MatchedUserCardProps> = ({
  user,
  roleLabel,
  profileHref,
  chatId,
  canMessage,
  onReport,
}) => {
  const messagesHref = chatId
    ? `/user/messages?chatId=${encodeURIComponent(chatId)}`
    : '/user/messages';

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 text-center">
      <div className="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-3 relative">
        <UserIcon size={28} className="text-primary-600" />
        <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-400 border-2 border-white rounded-full flex items-center justify-center">
          <CheckCircle size={10} className="text-white" />
        </span>
      </div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
        {roleLabel}
      </p>
      <h4 className="text-base font-bold text-gray-900">{user.name}</h4>
      <p className="text-xs text-gray-400 mb-4 truncate">{user.email}</p>
      {(profileHref || canMessage) && (
        <div className="flex gap-2">
          {profileHref && (
            <Link
              href={profileHref}
              className="flex-1 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold py-2.5 rounded-xl transition-colors shadow-sm shadow-primary-600/20"
            >
              View Profile
            </Link>
          )}
          {canMessage && (
            <Link
              href={messagesHref}
              aria-label="Open conversation"
              title="Open conversation"
              className={`${profileHref ? 'w-10 bg-primary-50 text-primary-700 hover:bg-primary-100' : 'flex-1 gap-2 text-xs font-semibold bg-primary-600 text-white hover:bg-primary-700'} rounded-xl flex items-center justify-center py-2.5 transition-colors`}
            >
              <MessageSquare size={14} />
              {!profileHref && <span>Message</span>}
            </Link>
          )}
        </div>
      )}
      {!canMessage && (
        <p className={`${profileHref ? 'mt-3' : ''} text-[11px] text-gray-400`}>
          Chat opens after payment
        </p>
      )}
      {onReport && (
        <button
          type="button"
          onClick={onReport}
          className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 hover:underline"
        >
          <Flag size={12} />
          Report
        </button>
      )}
    </div>
  );
};

export default MatchedUserCard;
