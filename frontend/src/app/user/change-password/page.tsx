'use client';
import { useFormik } from 'formik';
import { changePasswordSchema } from '@/validation/schemas';
import { useChangePasswordMutation } from '@/lib/services/auth';
import { useState } from 'react';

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

  return (
    <div className="flex items-start justify-center pt-10 h-full">
      <div className="w-full max-w-md p-8 bg-white rounded-lg shadow-lg">
        <h2 className="text-2xl font-bold mb-6 text-center">Change Password</h2>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="current_password" className="block font-medium mb-2">
              Current Password
            </label>
            <input
              type="password"
              id="current_password"
              name="current_password"
              autoComplete="current-password"
              value={values.current_password}
              onChange={handleChange}
              className="w-full border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 p-2"
              placeholder="Enter your current password"
            />
            <p className="text-xs text-gray-500 px-2 mt-1">
              Signed up with Google? Leave this empty, sign out and sign in again with Google, then
              change your password within 10 minutes.
            </p>
            {errors.current_password && (
              <div className="text-sm text-red-500 px-2">{errors.current_password}</div>
            )}
          </div>
          <div className="mb-4">
            <label htmlFor="password" className="block font-medium mb-2">
              New Password
            </label>
            <input
              type="password"
              id="password"
              name="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
              className="w-full border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 p-2"
              placeholder="Enter your new password"
            />
            {errors.password && <div className="text-sm text-red-500 px-2">{errors.password}</div>}
          </div>
          <div className="mb-6">
            <label htmlFor="password_confirmation" className="block font-medium mb-2">
              Confirm New Password
            </label>
            <input
              type="password"
              id="password_confirmation"
              name="password_confirmation"
              autoComplete="new-password"
              value={values.password_confirmation}
              onChange={handleChange}
              className="w-full border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 p-2"
              placeholder="Confirm your new password"
            />
            {errors.password_confirmation && (
              <div className="text-sm text-red-500 px-2">{errors.password_confirmation}</div>
            )}
          </div>
          <button
            type="submit"
            className="w-full bg-indigo-500 hover:bg-indigo-600 text-white font-medium py-2 px-4 rounded-md focus:outline-none focus:ring focus:ring-indigo-200 focus:ring-opacity-50 disabled:bg-gray-400"
            disabled={loading}
          >
            Change Password
          </button>
        </form>
        {serverSuccessMessage && (
          <div className="text-sm text-primary-500 font-semibold px-2 text-center">
            {serverSuccessMessage}
          </div>
        )}
        {serverErrorMessage && (
          <div className="text-sm text-red-500 font-semibold px-2 text-center">
            {serverErrorMessage}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChangePassword;
