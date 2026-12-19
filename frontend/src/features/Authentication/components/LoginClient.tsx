'use client';

import React from 'react';
import Link from 'next/link';
import { useLoginLogic } from '../hooks/useLoginLogic';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { TAGLINE } from '@/constants/brand';
import { RoleConflictWarning } from './RoleConflictWarning';
import {
  AuthDivider,
  AuthShell,
  GoogleIcon,
  PasswordInput,
  authErrorClass,
  authInputClass,
  authLabelClass,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
  authSuccessClass,
  authSwitchLinkClass,
} from './AuthLayout';

export const LoginClient = () => {
  const {
    formik,
    loading,
    loginRole,
    isRoleMissing,
    canUseGoogleLogin,
    handleGoogleLogin,
    serverErrorMessage,
    serverSuccessMessage,
    roleConflict,
  } = useLoginLogic();

  const { values, errors, handleChange, handleSubmit } = formik;
  const { features } = useFeatureFlags();

  const heading =
    loginRole === 'admin'
      ? 'Sign in to admin account'
      : loginRole === 'tutor'
        ? 'Sign in as a teacher'
        : 'Sign in to your account';

  const accountLabel =
    loginRole === 'tutor'
      ? 'Teacher account'
      : loginRole === 'user'
        ? 'Student account'
        : loginRole
          ? `${loginRole.charAt(0).toUpperCase()}${loginRole.slice(1)} account`
          : 'Account';

  const headerAction =
    loginRole === 'user' ? (
      <Link href="/account/login?role=tutor" className={authSwitchLinkClass}>
        Login as a teacher
      </Link>
    ) : loginRole === 'tutor' ? (
      <Link href="/account/login?role=user" className={authSwitchLinkClass}>
        Login as a student
      </Link>
    ) : null;

  return (
    <AuthShell
      headerAction={headerAction}
      art={{
        src: '/assets/login.png',
        alt: 'Student holding books',
        title: `${TAGLINE}.`,
        text: 'Welcome back. Your tutors and assignments are waiting for you.',
      }}
    >
      <div className="mb-7">
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
          <span className="h-1.5 w-1.5 rounded-full bg-primary-500" aria-hidden="true" />
          {accountLabel}
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{heading}</h1>
        <p className="mt-2 text-sm text-gray-500 sm:text-base">
          Welcome back. Enter your details to continue.
        </p>
      </div>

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

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="password" className="block text-sm font-medium text-gray-800">
              Password
            </label>
            <Link
              href="/account/reset-password-link"
              className="text-sm font-medium text-primary-600 transition-colors hover:text-primary-800"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            value={values.password}
            onChange={handleChange}
            placeholder="Enter your password"
          />
          {errors.password && <p className="mt-1.5 text-sm text-red-600">{errors.password}</p>}
        </div>

        {serverErrorMessage && roleConflict && (
          <RoleConflictWarning registeredAs={roleConflict} message={serverErrorMessage} />
        )}
        {serverErrorMessage && !roleConflict && (
          <div className={authErrorClass}>{serverErrorMessage}</div>
        )}
        {serverSuccessMessage && <div className={authSuccessClass}>{serverSuccessMessage}</div>}

        <button
          type="submit"
          disabled={loading || isRoleMissing}
          className={authPrimaryButtonClass}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      {features.googleLogin && canUseGoogleLogin && (
        <>
          <AuthDivider label="or" />
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isRoleMissing}
            className={authSecondaryButtonClass}
          >
            <GoogleIcon />
            Continue with Google
          </button>
        </>
      )}

      {loginRole !== 'admin' && (
        <p className="mt-7 text-center text-sm text-gray-600">
          Don&apos;t have an account?{' '}
          <Link
            href={loginRole === 'tutor' ? '/account/register?role=tutor' : '/account/register'}
            className="font-semibold text-primary-600 hover:text-primary-800"
          >
            Sign up
          </Link>
        </p>
      )}
      <p className="mt-auto pt-8 text-center text-xs text-gray-400">
        <Link href="/terms" className="underline-offset-2 hover:text-gray-700 hover:underline">
          Terms of Service
        </Link>
        {' · '}
        <Link href="/privacy" className="underline-offset-2 hover:text-gray-700 hover:underline">
          Privacy Policy
        </Link>
      </p>
    </AuthShell>
  );
};
