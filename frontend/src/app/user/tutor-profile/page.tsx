'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Award,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  GraduationCap,
  Laptop,
  MapPin,
  Pencil,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetUserQuery } from '@/lib/services/auth';
import { DEFAULT_CURRENCY, formatCurrency } from '@/lib/currency';
import { getPublicTutorProfilePath } from '@/features/TutorProfile/components/ShareTutorProfileCard';

interface AvailabilitySlot {
  day: string;
  slots: string[];
}

export default function TutorProfilePage() {
  const { data, isLoading } = useGetUserQuery();
  const user = data?.user;
  const currency = user?.wallet?.currency || DEFAULT_CURRENCY;
  const formatAmount = (value?: number) => formatCurrency(value, currency);

  const availability = useMemo<AvailabilitySlot[]>(() => {
    const days = user?.tutorProfile?.availableDays || [];
    const timeSlots = user?.tutorProfile?.availableTimeSlots || [];
    const slotsByDay = new Map<string, string[]>();

    timeSlots.forEach((entry: any) => {
      const day = typeof entry?.day === 'string' ? entry.day : '';
      const slots = Array.isArray(entry?.slots) ? entry.slots.filter(Boolean) : [];
      if (day) {
        slotsByDay.set(day, slots);
      }
    });

    days.forEach((day: string) => {
      if (!slotsByDay.has(day)) {
        slotsByDay.set(day, []);
      }
    });

    return Array.from(slotsByDay.entries()).map(([day, slots]) => ({
      day,
      slots,
    }));
  }, [user]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="space-y-4">
          <Skeleton className="h-12 w-1/2" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!user || !user.roles?.includes('tutor')) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <p className="text-sm text-gray-500">Tutor profile is not available.</p>
      </div>
    );
  }

  const tutorProfile = user.tutorProfile || {};
  const expertise = tutorProfile.expertiseSubjects || [];
  const skills = tutorProfile.skills || [];
  const tags = Array.from(new Set([...expertise, ...skills]));
  const location = [user.city, user.country].filter(Boolean).join(', ');
  const verification: string | undefined = tutorProfile.verificationStatus;
  const verificationTone =
    verification === 'Verified'
      ? 'bg-emerald-50 text-emerald-700'
      : verification === 'Rejected'
        ? 'bg-rose-50 text-rose-700'
        : 'bg-amber-50 text-amber-700';
  const experienceYears =
    typeof tutorProfile.experienceYears === 'number' && tutorProfile.experienceYears > 0
      ? tutorProfile.experienceYears
      : null;
  const publicPath = getPublicTutorProfilePath(String(user.publicSlug || user._id));

  const details = [
    { label: 'Qualification', value: tutorProfile.qualification, icon: GraduationCap },
    { label: 'Institution', value: tutorProfile.currentInstitution, icon: Building2 },
    { label: 'Teaching mode', value: tutorProfile.teachingMode, icon: Laptop },
    { label: 'Experience', value: experienceYears ? `${experienceYears}+ years` : '', icon: Award },
    { label: 'Achievements', value: tutorProfile.achievements, icon: Trophy, wide: true },
  ].filter((item) => Boolean(item.value));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-8">
        {/* Header: photo, name and status, then rate and actions */}
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-gray-100">
              <Image
                src={user.profileImage || '/assets/tutor-profile.svg'}
                alt={user.name}
                fill
                className="object-cover"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-words text-2xl font-bold text-gray-900">{user.name}</h1>
                {verification && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${verificationTone}`}
                  >
                    {verification === 'Verified' && <ShieldCheck className="h-3.5 w-3.5" />}
                    {verification}
                  </span>
                )}
              </div>
              <p className="text-gray-600">{tutorProfile.professionalTitle || 'Tutor'}</p>
              {location && (
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <MapPin className="h-4 w-4 shrink-0" />
                  {location}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 md:items-end">
            <div className="md:text-right">
              {typeof tutorProfile.hourlyRate === 'number' && tutorProfile.hourlyRate > 0 ? (
                <>
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Hourly rate
                  </div>
                  <div className="whitespace-nowrap text-2xl font-bold text-gray-900">
                    {formatAmount(tutorProfile.hourlyRate ?? 0)}
                    <span className="text-sm font-medium text-gray-400"> /hr</span>
                  </div>
                </>
              ) : (
                <div className="text-sm text-gray-500">Hourly rate not set</div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/user/settings"
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition-colors hover:bg-primary-700"
              >
                <Pencil className="h-4 w-4" />
                Edit profile
              </Link>
              <Link
                href={publicPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-100"
              >
                <ExternalLink className="h-4 w-4" />
                Public page
              </Link>
            </div>
          </div>
        </div>

        {(tutorProfile.bio || user.about) && (
          <section className="mt-8">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">About</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-gray-600">
              {tutorProfile.bio || user.about}
            </p>
          </section>
        )}

        {tags.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Expertise</h2>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>
        )}

        {availability.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-gray-900">Availability</h2>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <Calendar className="h-4 w-4" />
                Local time
              </div>
            </div>
            <div className="space-y-3">
              {availability.map((slot) => (
                <div
                  key={slot.day}
                  className="flex flex-col gap-2 rounded-2xl border border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <span className="text-sm font-semibold text-gray-900">{slot.day}</span>
                    <span className="text-xs text-gray-500 sm:hidden">
                      {slot.slots.length
                        ? `${slot.slots.length} ${slot.slots.length === 1 ? 'slot' : 'slots'}`
                        : 'No slots listed'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    {slot.slots.length > 0 ? (
                      slot.slots.map((time) => (
                        <span
                          key={`${slot.day}-${time}`}
                          className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700"
                        >
                          {time}
                        </span>
                      ))
                    ) : (
                      <div className="text-xs text-gray-400">
                        Update your schedule to show available times.
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {details.length > 0 && (
          <section className="mt-8 grid gap-3 sm:grid-cols-2">
            {details.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`flex items-start gap-3 rounded-2xl border border-gray-100 p-4 ${
                    item.wide ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="rounded-xl bg-primary-50 p-2 text-primary-600">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs uppercase tracking-wide text-gray-400">{item.label}</div>
                    <div className="mt-1 whitespace-pre-line break-words text-sm font-semibold text-gray-900">
                      {item.value}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        <div className="mt-8 flex items-center gap-2 border-t border-gray-100 pt-5 text-sm text-gray-500">
          <Clock className="h-4 w-4 shrink-0" />
          Keep your profile updated to attract more students.
        </div>
      </div>
    </div>
  );
}
