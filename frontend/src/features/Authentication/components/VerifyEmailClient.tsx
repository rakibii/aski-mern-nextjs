'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useVerifyEmailLogic } from '../hooks/useVerifyEmailLogic';
import {
  AuthIconBadge,
  AuthShell,
  authErrorClass,
  authPrimaryButtonClass,
  authSuccessClass,
} from './AuthLayout';

export const VerifyEmailClient = () => {
  const {
    formik,
    urlEmail,
    loginHref,
    serverErrorMessage,
    serverSuccessMessage,
    loading,
    otpValues,
    handleOtpChange,
    handleKeyDown,
    resending,
    handleResend,
  } = useVerifyEmailLogic();

  const { values, handleSubmit } = formik;

  return (
    <AuthShell compact>
      <AuthIconBadge>
        <MailCheck className="h-5 w-5" />
      </AuthIconBadge>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Verify your email</h1>
      <p className="mb-7 mt-2 text-sm text-gray-500">
        We sent a code to{' '}
        <span className="break-all font-medium text-gray-800">
          {values.email || urlEmail || 'your email'}
        </span>
      </p>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex justify-center gap-2.5 sm:gap-3">
          {otpValues.map((digit, index) => (
            <input
              key={index}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              id={`otp-${index}`}
              aria-label={`Digit ${index + 1}`}
              value={digit}
              onChange={(e) => handleOtpChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              className="h-12 w-12 min-w-0 rounded-xl border border-gray-200 bg-white text-center text-lg font-semibold text-gray-900 transition focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/15 sm:h-14 sm:w-14 sm:text-2xl"
              maxLength={1}
            />
          ))}
        </div>

        {serverSuccessMessage && <div className={authSuccessClass}>{serverSuccessMessage}</div>}
        {serverErrorMessage && <div className={authErrorClass}>{serverErrorMessage}</div>}

        <button type="submit" disabled={loading} className={authPrimaryButtonClass}>
          {loading ? 'Checking…' : 'Continue'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        Didn&apos;t receive the email?{' '}
        <button
          type="button"
          onClick={handleResend}
          disabled={resending}
          className="font-semibold text-primary-600 hover:text-primary-800 disabled:opacity-50"
        >
          {resending ? 'Sending…' : 'Click to resend'}
        </button>
      </p>

      <Link
        href={loginHref}
        className="mt-6 inline-flex items-center justify-center gap-2 self-center text-sm font-medium text-gray-600 transition-colors hover:text-primary-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to log in
      </Link>
    </AuthShell>
  );
};
