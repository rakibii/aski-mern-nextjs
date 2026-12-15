'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { useResetPasswordConfirmLogic } from '../hooks/useResetPasswordConfirmLogic';
import {
  AuthIconBadge,
  AuthShell,
  PasswordInput,
  authErrorClass,
  authLabelClass,
  authPrimaryButtonClass,
  authSuccessClass,
} from './AuthLayout';

export const ResetPasswordConfirmClient = () => {
  const { formik, loading, serverErrorMessage, serverSuccessMessage } =
    useResetPasswordConfirmLogic();
  const { values, errors, handleChange, handleSubmit } = formik;

  return (
    <AuthShell compact>
      <AuthIconBadge>
        <KeyRound className="h-5 w-5" />
      </AuthIconBadge>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Set a new password</h1>
      <p className="mb-7 mt-2 text-sm text-gray-500">
        Choose a strong password you have not used before.
      </p>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="password" className={authLabelClass}>
            New password
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            value={values.password}
            onChange={handleChange}
            placeholder="Enter a new password"
          />
          {errors.password && <p className="mt-1.5 text-sm text-red-600">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="password_confirmation" className={authLabelClass}>
            Confirm password
          </label>
          <PasswordInput
            id="password_confirmation"
            name="password_confirmation"
            autoComplete="new-password"
            value={values.password_confirmation}
            onChange={handleChange}
            placeholder="Re-enter your password"
          />
          {errors.password_confirmation && (
            <p className="mt-1.5 text-sm text-red-600">{errors.password_confirmation}</p>
          )}
        </div>

        {serverSuccessMessage && <div className={authSuccessClass}>{serverSuccessMessage}</div>}
        {serverErrorMessage && <div className={authErrorClass}>{serverErrorMessage}</div>}

        <button type="submit" disabled={loading} className={authPrimaryButtonClass}>
          {loading ? 'Saving…' : 'Reset password'}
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
