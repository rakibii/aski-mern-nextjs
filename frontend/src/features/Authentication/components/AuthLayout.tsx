'use client';

import React, { InputHTMLAttributes, ReactNode, forwardRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { AskiMark } from '@/components/common/AskiMark';
import { TAGLINE } from '@/constants/brand';

// Shared look for the sign-in, sign-up and password pages: one card that is
// a single column on phones and tablets, and gains an illustration panel on
// laptops. Inputs, buttons and links share the same sizes and brand purple.

export const authLabelClass = 'mb-1.5 block text-sm font-medium text-gray-800';

export const authInputClass =
  'h-11 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-900 placeholder:text-gray-400 transition focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/15 disabled:bg-gray-50';

export const authPrimaryButtonClass =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm shadow-primary-600/25 transition hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none';

export const authSecondaryButtonClass =
  'inline-flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-800 transition hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20 disabled:cursor-not-allowed disabled:opacity-60';

export const authSwitchLinkClass =
  'shrink-0 rounded-full border border-gray-200 px-3.5 py-1.5 text-xs font-semibold text-gray-800 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 sm:text-sm';

export const authErrorClass =
  'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700';

export const authSuccessClass =
  'rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700';

export const AuthLogo = () => (
  <Link href="/" aria-label="Aski home" className="inline-flex shrink-0">
    <Image
      src="/assets/main-logo.svg"
      alt="Aski"
      width={120}
      height={30}
      className="h-auto w-24 object-contain sm:w-[110px]"
      priority
    />
  </Link>
);

type AuthArtProps = {
  src: string;
  alt: string;
  title: string;
  text: string;
  badgePosition?: 'top' | 'bottom';
};

const AuthArt = ({ src, alt, title, text, badgePosition = 'bottom' }: AuthArtProps) => (
  <div className="relative hidden p-3 lg:block">
    <div className="relative h-full min-h-[600px] overflow-hidden rounded-[1.25rem] bg-[#f3b860]">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 1024px) 50vw, 1px"
        className="object-cover"
        priority
      />
      <div className={`absolute inset-x-5 ${badgePosition === 'top' ? 'top-5' : 'bottom-5'}`}>
        <div className="flex items-center gap-3 rounded-2xl bg-white/85 p-4 shadow-lg shadow-black/5 backdrop-blur-md">
          <AskiMark className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="font-semibold text-gray-900">{title}</p>
            <p className="text-sm text-gray-600">{text}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
);

type AuthShellProps = {
  children: ReactNode;
  headerAction?: ReactNode;
  art?: AuthArtProps;
  artSide?: 'left' | 'right';
  /** Narrow card with no illustration (password and verification pages). */
  compact?: boolean;
};

export const AuthShell = ({
  children,
  headerAction,
  art,
  artSide = 'right',
  compact = false,
}: AuthShellProps) => {
  const hasArt = Boolean(art) && !compact;
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f7f6fb] px-3 py-6 sm:px-6 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[420px] w-[680px] max-w-[140vw] -translate-x-1/2 rounded-full bg-primary-100/70 blur-3xl"
      />
      <div
        className={`relative w-full overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-28px_rgba(45,28,200,0.28)] ring-1 ring-gray-900/5 ${
          hasArt ? 'max-w-[480px] lg:grid lg:max-w-6xl lg:grid-cols-2' : 'max-w-[440px]'
        }`}
      >
        {hasArt && artSide === 'left' && art && <AuthArt {...art} />}
        <div className={`flex flex-col ${compact ? 'p-6 sm:p-9' : 'p-6 sm:p-10 lg:p-12 xl:p-14'}`}>
          <div className="mb-8 flex items-center justify-between gap-3 sm:mb-10">
            <AuthLogo />
            {headerAction}
          </div>
          {children}
          {/* The tagline, on every sign-in page. Laptops with the picture
              panel show it there instead. */}
          <p
            className={`mt-auto flex items-center justify-center gap-2 pt-8 text-xs font-medium text-gray-400 ${
              hasArt ? 'lg:hidden' : ''
            }`}
          >
            <AskiMark className="h-4 w-4 rounded" />
            {TAGLINE}.
          </p>
        </div>
        {hasArt && artSide === 'right' && art && <AuthArt {...art} />}
      </div>
    </div>
  );
};

export const AuthIconBadge = ({ children }: { children: ReactNode }) => (
  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 ring-1 ring-primary-100">
    {children}
  </div>
);

export const AuthDivider = ({ label }: { label: string }) => (
  <div className="my-5 flex items-center gap-3 text-xs text-gray-400">
    <span className="h-px flex-1 bg-gray-200" />
    {label}
    <span className="h-px flex-1 bg-gray-200" />
  </div>
);

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  visible?: boolean;
  onToggleVisible?: () => void;
};

// Password box with a show/hide eye. Works on its own, or with visibility
// controlled by the parent (the sign-up hook keeps that state).
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ visible, onToggleVisible, className, ...props }, ref) => {
    const [localVisible, setLocalVisible] = useState(false);
    const isVisible = visible ?? localVisible;
    const toggle = onToggleVisible ?? (() => setLocalVisible((v) => !v));
    return (
      <div className="relative">
        <input
          ref={ref}
          type={isVisible ? 'text' : 'password'}
          className={`${authInputClass} pr-11 ${className ?? ''}`}
          {...props}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

export const GoogleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"
    />
    <path
      fill="#FF3D00"
      d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"
    />
    <path
      fill="#4CAF50"
      d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"
    />
    <path
      fill="#1976D2"
      d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"
    />
  </svg>
);
