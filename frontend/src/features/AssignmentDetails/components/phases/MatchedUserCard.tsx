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
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50">
          <UserIcon size={22} className="text-primary-600" />
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-emerald-400">
            <CheckCircle size={8} className="text-white" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{roleLabel}</p>
          <h4 className="text-sm font-bold leading-snug text-gray-900 [overflow-wrap:anywhere]">{user.name}</h4>
          {user.email && <p className="truncate text-xs text-gray-400">{user.email}</p>}
        </div>
        {onReport && (
          <button
            type="button"
            onClick={onReport}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
          >
            <Flag size={12} />
            Report
          </button>
        )}
      </div>
      {(profileHref || canMessage) && (
        <div className="mt-4 flex gap-2">
          {profileHref && (
            <Link
              href={profileHref}
              className="flex-1 rounded-xl bg-primary-600 py-2.5 text-center text-xs font-semibold text-white shadow-sm shadow-primary-600/20 transition-colors hover:bg-primary-700"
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
        <p className={`${profileHref ? 'mt-2.5' : 'mt-3'} text-center text-[11px] text-gray-400`}>
          Chat opens after payment
        </p>
      )}
    </section>
  );
};

export default MatchedUserCard;
