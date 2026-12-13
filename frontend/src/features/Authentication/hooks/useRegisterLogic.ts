import { useState, useEffect } from 'react';
import { useFormik } from 'formik';
import { registerSchema } from '@/validation/schemas';
import { useCreateUserMutation } from '@/lib/services/auth';
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'nextjs-toploader/app';
import { useGetStudentFormQuery } from '@/lib/services/student';
import type { RegisteredAs } from './useLoginLogic';

const initialValues = {
  name: '',
  email: '',
  password: '',
  password_confirmation: '',
  role: 'user', // Add role to initial values
};

export const useRegisterLogic = () => {
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [serverSuccessMessage, setServerSuccessMessage] = useState('');
  const [roleConflict, setRoleConflict] = useState<RegisteredAs | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [userRole, setUserRole] = useState('user');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pendingSessionId, setPendingSessionId] = useState<string>('');
  const [showFormNotification, setShowFormNotification] = useState(false);
  const [createUser] = useCreateUserMutation();

  // Check for pending form data
  const { data: formData } = useGetStudentFormQuery(pendingSessionId, {
    skip: !pendingSessionId,
  });

  // A form saved before signing up is restored on the dashboard after the
  // email is verified (useUserDashboardLogic), so it is not converted here.
  const handleFormConversion = async () => {};

  const formik = useFormik({
    initialValues,
    validationSchema: registerSchema,
    onSubmit: async (values, action) => {
      setLoading(true);
      try {
        // Include the role in the submission
        const dataToSubmit = {
          ...values,
          role: userRole, // Ensure role is included
        };

        const response: any = await createUser(dataToSubmit);

        if (response.data && response.data.status === 'success') {
          setServerSuccessMessage(response.data.message);
          setServerErrorMessage('');
          action.resetForm();
          setLoading(false);

          // Redirect based on role. The email is URL-encoded, so addresses
          // with "+" (which would otherwise turn into a space) can be verified.
          const encodedEmail = encodeURIComponent(values.email);
          if (userRole === 'tutor') {
            router.push(`/account/verify-email?email=${encodedEmail}&role=tutor`);
          } else {
            // Convert pending form if exists
            await handleFormConversion();
            router.push(`/account/verify-email?email=${encodedEmail}`);
          }
        }

        if (response.error && response.error.data.status === 'failed') {
          // If email exists but not verified, redirect to verify-email page
          if (response.error.data.message.includes('not verified')) {
            setServerSuccessMessage('A new verification code has been sent to your email');
            setServerErrorMessage('');
            setLoading(false);
            // Convert pending form if exists
            await handleFormConversion();
            // Pass email to verify page through router state
            const roleParam = userRole === 'tutor' ? '&role=tutor' : '';
            router.push(`/account/verify-email?email=${encodeURIComponent(values.email)}${roleParam}`);
          } else {
            // Handle other errors
            const registeredAs = response.error.data?.registeredAs;
            setRoleConflict(
              response.error.data?.code === 'email_role_conflict' &&
                (registeredAs === 'tutor' || registeredAs === 'student')
                ? registeredAs
                : null
            );
            setServerErrorMessage(response.error.data.message);
            setServerSuccessMessage('');
            setLoading(false);
          }
        }
      } catch (error) {
        setServerErrorMessage('Something went wrong. Please try again.');
        setLoading(false);
      }
    },
  });

  // Get role from search params
  useEffect(() => {
    const role = searchParams.get('role');
    if (role === 'tutor') {
      setUserRole('tutor');
      formik.setFieldValue('role', 'tutor');
    }

    // Check for pending form session ID
    const storedSessionId = localStorage.getItem('pendingFormSessionId');
    if (storedSessionId) {
      setPendingSessionId(storedSessionId);
      setShowFormNotification(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleGoogleLogin = async () => {
    // Go through the website's /auth proxy (same as the login page) so this
    // also works when the backend is on an internal address in production.
    const googleRole = userRole === 'tutor' ? 'tutor' : 'user';
    window.open(`/auth/google?role=${googleRole}`, '_self');
  };

  return {
    formik,
    serverErrorMessage,
    serverSuccessMessage,
    roleConflict,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    termsAccepted,
    setTermsAccepted,
    setShowConfirmPassword,
    loading,
    userRole,
    showFormNotification,
    formData,
    handleGoogleLogin,
  };
};
