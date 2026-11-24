import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';

import { adminApi } from '@/lib/adminApi';
import { PlatformSettings } from '@/types/admin';

export type SettingsForm = Omit<PlatformSettings, 'platformFeeRate' | 'minTransactionFee'> & {
  platformFeeRate?: string | number;
  minTransactionFee?: string | number;
};

export const useAdminSettingsLogic = () => {
  const { data, error, isLoading, mutate } = useSWR('admin-settings', () =>
    adminApi.settings.get()
  );

  const [form, setForm] = useState<SettingsForm>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // True once the admin changes something on this page and has not saved it,
  // so the page can say the change is not live yet.
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (data?.data) {
      setForm(data.data);
      setIsDirty(false);
    }
  }, [data]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [isDirty]);

  const handleChange = (key: keyof PlatformSettings, value: any) => {
    setIsDirty(true);
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleAnnouncementChange = (key: string, value: any) => {
    setIsDirty(true);
    setForm((prev) => ({
      ...prev,
      announcement: {
        ...prev.announcement,
        [key]: value,
      },
    }));
  };

  const handleMaintenanceChange = (key: string, value: any) => {
    setIsDirty(true);
    setForm((prev) => ({
      ...prev,
      maintenance: {
        ...prev.maintenance,
        [key]: value,
      },
    }));
  };

  const handleRegistrationChange = (key: string, value: any) => {
    setIsDirty(true);
    setForm((prev) => ({
      ...prev,
      registration: {
        ...prev.registration,
        [key]: value,
      },
    }));
  };

  const handleFeatureChange = (key: string, value: boolean) => {
    setIsDirty(true);
    setForm((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: value,
      },
    }));
  };

  const handleSave = async () => {
    setIsSubmitting(true);
    try {
      const parsedFee =
        form.platformFeeRate === '' || form.platformFeeRate === undefined
          ? undefined
          : Number(form.platformFeeRate);
      const parsedMinFee =
        form.minTransactionFee === '' || form.minTransactionFee === undefined
          ? undefined
          : Number(form.minTransactionFee);

      const payload: PlatformSettings = {
        ...form,
        platformFeeRate: parsedFee,
        minTransactionFee: parsedMinFee,
      };

      await adminApi.settings.update(payload);
      toast.success('Settings updated');
      setIsDirty(false);
      mutate();
    } catch (submitError: any) {
      toast.error(submitError?.message || 'Unable to update settings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDiscard = () => {
    if (data?.data) {
      setForm(data.data);
    }
    setIsDirty(false);
  };

  return {
    form,
    isSubmitting,
    isDirty,
    handleDiscard,
    handleChange,
    handleAnnouncementChange,
    handleMaintenanceChange,
    handleRegistrationChange,
    handleFeatureChange,
    handleSave,
    isLoading,
    error,
  };
};
