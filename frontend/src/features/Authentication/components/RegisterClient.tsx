'use client';

import React from 'react';
import Link from 'next/link';
import { useRegisterLogic } from '../hooks/useRegisterLogic';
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

export const RegisterClient = () => {
  const {
    formik,
    serverErrorMessage,
    serverSuccessMessage,
    roleConflict,
    showPassword,
    setShowPassword,
    termsAccepted,
    setTermsAccepted,
    showConfirmPassword,
    setShowConfirmPassword,
    loading,
    userRole,
    showFormNotification,
    formData,
    handleGoogleLogin,
  } = useRegisterLogic();

  const { values, errors, touched, handleChange, handleSubmit, handleBlur } = formik;
  const { features } = useFeatureFlags();
  const isTutor = userRole === 'tutor';

  const headerAction = isTutor ? (
    <Link href="/account/register" className={authSwitchLinkClass}>
      Apply as a student
    </Link>
  ) : (
    <Link href="/account/register?role=tutor" className={authSwitchLinkClass}>
      Apply as a teacher
    </Link>
  );

  return (
    <AuthShell
      headerAction={headerAction}
      artSide="left"
      art={{
        src: '/assets/signup.png',
        alt: 'A tutor helping a student at a desk',
        title: isTutor ? 'Students ask Aski when their AI fails' : `${TAGLINE}.`,
        text: isTutor
          ? 'Join as a teacher and help them, on flexible hours.'
          : 'Join as a student and get help from verified human tutors.',
        badgePosition: 'top',
      }}
    >
      {/* Shown when the person started posting a task before signing up */}
      {showFormNotification && formData?.formData && (
        <div className="mb-6 rounded-2xl border border-primary-100 bg-primary-50/70 p-4">
          <h3 className="mb-1 text-sm font-semibold text-primary-900">
            📝 Your assignment request is saved!
          </h3>
          <p className="text-sm text-primary-800/80">
            Complete registration to continue with: &quot;
            {formData.formData.description?.substring(0, 50)}...&quot;
          </p>
        </div>
      )}

      <div className="mb-6">
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
          <span className="h-1.5 w-1.5 rounded-full bg-primary-500" aria-hidden="true" />
          {isTutor ? 'Teacher account' : 'Student account'}
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {isTutor ? (
            <>
              Create your <span className="text-primary-600">teacher</span> account
            </>
          ) : (
            'Create an account'
          )}
        </h1>
        <p className="mt-2 text-sm text-gray-500 sm:text-base">
          {isTutor
            ? 'Share your knowledge and get paid for helping students.'
            : 'Get help from verified tutors in minutes.'}
        </p>
      </div>

      {features.googleLogin && (
        <>
          <button type="button" onClick={handleGoogleLogin} className={authSecondaryButtonClass}>
            <GoogleIcon />
            Register with Google
          </button>
          <AuthDivider label="Or use your personal email" />
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className={authLabelClass}>
            Name
          </label>
          <input
            type="text"
            id="name"
            name="name"
            autoComplete="name"
            value={values.name}
            onChange={handleChange}
            onBlur={handleBlur}
            className={authInputClass}
            placeholder="Enter your name"
          />
          {touched.name && errors.name && (
            <p className="mt-1.5 text-sm text-red-600">{errors.name}</p>
          )}
        </div>

        <div>
          <label htmlFor="email" className={authLabelClass}>
            Email
          </label>
          <input
            type="email"
            id="email"
            name="email"
            autoComplete="email"
            value={values.email}
            onChange={handleChange}
            onBlur={handleBlur}
            className={authInputClass}
            placeholder="you@example.com"
          />
          {touched.email && errors.email && (
            <p className="mt-1.5 text-sm text-red-600">{errors.email}</p>
          )}
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="password" className={authLabelClass}>
              Password
            </label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
              onBlur={handleBlur}
              visible={showPassword}
              onToggleVisible={() => setShowPassword(!showPassword)}
              placeholder="Create a password"
            />
            {touched.password && errors.password && (
              <p className="mt-1.5 text-sm text-red-600">{errors.password}</p>
            )}
          </div>

          <div className="min-w-0">
            <label htmlFor="password_confirmation" className={authLabelClass}>
              Confirm password
            </label>
            <PasswordInput
              id="password_confirmation"
              name="password_confirmation"
              autoComplete="new-password"
              value={values.password_confirmation}
              onChange={handleChange}
              onBlur={handleBlur}
              visible={showConfirmPassword}
              onToggleVisible={() => setShowConfirmPassword(!showConfirmPassword)}
              placeholder="Repeat your password"
            />
            {touched.password_confirmation && errors.password_confirmation && (
              <p className="mt-1.5 text-sm text-red-600">{errors.password_confirmation}</p>
            )}
          </div>
        </div>

        <label
          htmlFor="terms"
          className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-sm text-gray-600"
        >
          <input
            type="checkbox"
            id="terms"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-primary-600"
          />
          <span>
            By registering your details, you agree with our{' '}
            <Link href="/terms" className="font-medium text-primary-600 hover:text-primary-800">
              Terms &amp; Conditions
            </Link>
            , and{' '}
            <Link href="/privacy" className="font-medium text-primary-600 hover:text-primary-800">
              Privacy and Cookie Policy
            </Link>
          </span>
        </label>

        <button
          type="submit"
          disabled={loading || !termsAccepted}
          className={authPrimaryButtonClass}
        >
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      {serverSuccessMessage && <div className={`mt-4 ${authSuccessClass}`}>{serverSuccessMessage}</div>}
      {serverErrorMessage && roleConflict && (
        <div className="mt-4">
          <RoleConflictWarning registeredAs={roleConflict} message={serverErrorMessage} />
        </div>
      )}
      {serverErrorMessage && !roleConflict && (
        <div className={`mt-4 ${authErrorClass}`}>{serverErrorMessage}</div>
      )}

      <p className="mt-7 text-center text-sm text-gray-600">
        Already have an account?{' '}
        <Link
          href={`/account/login?role=${isTutor ? 'tutor' : 'user'}`}
          className="font-semibold text-primary-600 hover:text-primary-800"
        >
          Login
        </Link>
      </p>
    </AuthShell>
  );
};
