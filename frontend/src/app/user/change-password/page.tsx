'use client';
import { useFormik } from 'formik';
import { changePasswordSchema } from '@/validation/schemas';
import { useChangePasswordMutation } from '@/lib/services/auth';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound } from 'lucide-react';

const initialValues = {
  current_password: '',
  password: '',
  password_confirmation: '',
};
const ChangePassword = () => {
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [serverSuccessMessage, setServerSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [changePassword] = useChangePasswordMutation();
  const { values, errors, handleChange, handleSubmit } = useFormik({
    initialValues,
    validationSchema: changePasswordSchema,
    onSubmit: async (values, action) => {
      setLoading(true);
      try {
        const payload = values.current_password
          ? values
          : { password: values.password, password_confirmation: values.password_confirmation };
        const response: any = await changePassword(payload);
        if (response.data && response.data.status === 'success') {
          setServerSuccessMessage(response.data.message);
          setServerErrorMessage('');
          action.resetForm();
          setLoading(false);
        }
        if (response.error) {
          setServerErrorMessage(
            response.error?.data?.message || 'Unable to change password. Please try again.'
          );
          setServerSuccessMessage('');
          setLoading(false);
        }
      } catch (error) {
        // console.log(error);
        setLoading(false);
      }
    },
  });

  const inputClass =
    'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/15';

  return (
    <div className="mx-auto w-full max-w-md px-4 py-6 sm:py-10">
      <Link
        href="/user/profile"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-primary-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to profile
      </Link>
      <div className="w-full rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-primary-50 p-2.5 text-primary-600">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">Change Password</h1>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="current_password" className="mb-2 block text-sm font-medium text-gray-900">
              Current Password
            </label>
            <input
              type="password"
              id="current_password"
              name="current_password"
              autoComplete="current-password"
              value={values.current_password}
              onChange={handleChange}
              className={inputClass}
              placeholder="Enter your current password"
            />
            <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
              Signed up with Google? Leave this empty, sign out and sign in again with Google, then
              change your password within 10 minutes.
            </p>
            {errors.current_password && (
              <div className="mt-1 text-sm text-red-500">{errors.current_password}</div>
            )}
          </div>
          <div className="mb-4">
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-gray-900">
              New Password
            </label>
            <input
              type="password"
              id="password"
              name="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
              className={inputClass}
              placeholder="Enter your new password"
            />
            {errors.password && <div className="mt-1 text-sm text-red-500">{errors.password}</div>}
          </div>
          <div className="mb-6">
            <label
              htmlFor="password_confirmation"
              className="mb-2 block text-sm font-medium text-gray-900"
            >
              Confirm New Password
            </label>
            <input
              type="password"
              id="password_confirmation"
              name="password_confirmation"
              autoComplete="new-password"
              value={values.password_confirmation}
              onChange={handleChange}
              className={inputClass}
              placeholder="Confirm your new password"
            />
            {errors.password_confirmation && (
              <div className="mt-1 text-sm text-red-500">{errors.password_confirmation}</div>
            )}
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-primary-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20 disabled:opacity-60"
            disabled={loading}
          >
            {loading ? 'Changing…' : 'Change Password'}
          </button>
        </form>
        {serverSuccessMessage && (
          <div className="mt-4 rounded-xl border border-green-100 bg-green-50 p-3 text-center text-sm font-medium text-green-700">
            {serverSuccessMessage}
          </div>
        )}
        {serverErrorMessage && (
          <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-center text-sm font-medium text-red-600">
            {serverErrorMessage}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChangePassword;
