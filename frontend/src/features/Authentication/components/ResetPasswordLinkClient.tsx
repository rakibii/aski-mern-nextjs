'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useResetPasswordLinkLogic } from '../hooks/useResetPasswordLinkLogic';
import {
  AuthIconBadge,
  AuthShell,
  authErrorClass,
  authInputClass,
  authLabelClass,
  authPrimaryButtonClass,
  authSuccessClass,
} from './AuthLayout';

export const ResetPasswordLinkClient = () => {
  const { formik, serverErrorMessage, serverSuccessMessage, loading } = useResetPasswordLinkLogic();
  const { values, errors, handleChange, handleSubmit } = formik;

  return (
    <AuthShell compact>
      <AuthIconBadge>
        <LockKeyhole className="h-5 w-5" />
      </AuthIconBadge>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Forgot password?</h1>
      <p className="mb-7 mt-2 text-sm text-gray-500">
        No worries, we&apos;ll send you reset instructions.
      </p>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="email" className={authLabelClass}>
            Email address
          </label>
          <input
            type="email"
            id="email"
            name="email"
            autoComplete="email"
            value={values.email}
            onChange={handleChange}
            className={authInputClass}
            placeholder="you@example.com"
          />
          {errors.email && <p className="mt-1.5 text-sm text-red-600">{errors.email}</p>}
        </div>

        {serverSuccessMessage && <div className={authSuccessClass}>{serverSuccessMessage}</div>}
        {serverErrorMessage && <div className={authErrorClass}>{serverErrorMessage}</div>}

        <button type="submit" disabled={loading} className={authPrimaryButtonClass}>
          {loading ? 'Sending…' : 'Reset password'}
        </button>
      </form>

      <Link
        href="/account/login?role=user"
        className="mt-7 inline-flex items-center justify-center gap-2 self-center text-sm font-medium text-gray-600 transition-colors hover:text-primary-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to log in
      </Link>
    </AuthShell>
  );
};
