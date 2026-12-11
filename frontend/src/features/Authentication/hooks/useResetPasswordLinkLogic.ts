import { useFormik } from 'formik';
import { resetPasswordLinkSchema } from '@/validation/schemas';
import { useResetPasswordLinkMutation } from '@/lib/services/auth';
import { useState } from 'react';

const initialValues = {
  email: '',
};

export const useResetPasswordLinkLogic = () => {
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [serverSuccessMessage, setServerSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetPasswordLink] = useResetPasswordLinkMutation();

  const formik = useFormik({
    initialValues,
    validationSchema: resetPasswordLinkSchema,
    onSubmit: async (values, action) => {
      setLoading(true);
      setServerErrorMessage('');
      setServerSuccessMessage('');
      try {
        const response: any = await resetPasswordLink(values);
        if (response.data && response.data.status === 'success') {
          setServerSuccessMessage(response.data.message);
          action.resetForm();
        } else if (response.error?.data?.status === 'failed') {
          setServerErrorMessage(response.error.data.message);
        } else {
          setServerErrorMessage('Something went wrong. Please try again in a moment.');
        }
      } catch (error) {
        setServerErrorMessage('Something went wrong. Please try again in a moment.');
      } finally {
        setLoading(false);
      }
    },
  });

  return { formik, serverErrorMessage, serverSuccessMessage, loading };
};
