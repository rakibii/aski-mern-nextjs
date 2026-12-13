'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Share2 } from 'lucide-react';

export const getPublicTutorProfilePath = (tutorId: string) =>
  `/public/tutor-profile/${encodeURIComponent(tutorId)}`;

/**
 * Shares a public tutor profile link: native share sheet where the browser
 * has one (phones), otherwise copies the link to the clipboard.
 * Returns true when the link was copied (so callers can show "Copied").
 */
export const shareTutorProfileLink = async (url: string, name?: string) => {
  const title = name ? `${name} on Aski` : 'Tutor profile on Aski';
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: `See ${name || 'this tutor'}'s qualifications and rates on Aski`, url });
      return false;
    } catch (error: any) {
      if (error?.name === 'AbortError') return false;
    }
  }
  await copyText(url);
  return true;
};

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'absolute';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
};

interface ShareTutorProfileCardProps {
  tutorId?: string;
  name?: string;
  isApproved?: boolean;
}

const ShareTutorProfileCard = ({ tutorId, name, isApproved = true }: ShareTutorProfileCardProps) => {
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanNativeShare(typeof navigator.share === 'function');
  }, []);

  if (!tutorId) return null;

  const path = getPublicTutorProfilePath(tutorId);
  const url = origin ? `${origin}${path}` : path;

  const flashCopied = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopy = async () => {
    await copyText(url);
    flashCopied();
  };

  const handleShare = async () => {
    const didCopy = await shareTutorProfileLink(url, name);
    if (didCopy) flashCopied();
  };

  return (
    <div className="mb-8 rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50 via-white to-amber-50 p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-purple-600 p-2.5 text-white shadow-sm shadow-purple-200">
            <Share2 className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-base font-bold text-gray-900">Share your tutor profile</h4>
            <p className="mt-0.5 text-sm text-gray-500">
              Anyone with this link can see your title, qualification, institution, experience, subjects and rates.
              Your email, phone and bank details are never shown.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleShare}
          className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-black px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-gray-200 transition-all hover:bg-gray-800 active:scale-[0.98]"
        >
          {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
          <span>{copied ? 'Link copied' : canNativeShare ? 'Share profile' : 'Share'}</span>
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <Link2 className="h-4 w-4 shrink-0 text-gray-400" />
          <span className="truncate text-sm font-medium text-gray-700" title={url}>
            {url}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 sm:flex-none"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <a
            href={path}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 sm:flex-none"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Preview</span>
          </a>
        </div>
      </div>

      <p className="mt-3 text-xs text-gray-500">
        {isApproved
          ? 'Click Save Settings after editing so the public page shows your latest details.'
          : 'Your public page goes live once your tutor account is approved.'}
      </p>
    </div>
  );
};

export default ShareTutorProfileCard;
