'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Star, ArrowRight, BadgeCheck, CalendarCheck } from 'lucide-react';

// Rotating accents in the Aski palette (purple, sunny yellow, sky) so the cards feel lively but on-brand.
const CARD_THEMES = [
  {
    band: 'from-[#7c5cff] via-[#9d84ee] to-[#c4b5fd]',
    avatar: 'from-[#7c5cff] to-[#5a40ff]',
    accentText: 'text-[#7c5cff]',
    chip: 'bg-[#7c5cff]/10 text-[#5a40ff]',
    strip: 'bg-[#7c5cff]/[0.06]',
    button: 'from-[#7c5cff] to-[#5a40ff] focus-visible:ring-[#7c5cff]',
    cardHover: 'hover:shadow-[0_18px_40px_-18px_rgba(124,92,255,0.45)]',
  },
  {
    band: 'from-[#ffbe17] via-[#ffcf4d] to-[#ffe59a]',
    avatar: 'from-[#ffbe17] to-[#ff9f0a]',
    accentText: 'text-[#e6a100]',
    chip: 'bg-[#ffbe17]/20 text-[#a86b00]',
    strip: 'bg-[#ffbe17]/10',
    button: 'from-[#ffb000] to-[#ff8a00] focus-visible:ring-[#ffbe17]',
    cardHover: 'hover:shadow-[0_18px_40px_-18px_rgba(255,170,0,0.5)]',
  },
  {
    band: 'from-[#38bdf8] via-[#60a5fa] to-[#9d84ee]',
    avatar: 'from-[#38bdf8] to-[#6366f1]',
    accentText: 'text-sky-500',
    chip: 'bg-sky-100 text-sky-700',
    strip: 'bg-sky-50',
    button: 'from-[#38bdf8] to-[#6366f1] focus-visible:ring-sky-400',
    cardHover: 'hover:shadow-[0_18px_40px_-18px_rgba(56,189,248,0.5)]',
  },
];

export default function HireTutorsSection() {
  const router = useRouter();
  const [tutors, setTutors] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const fetchTopTutors = async () => {
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const res = await fetch(`${baseUrl}/api/tutors?sortBy=rating&sortOrder=desc`);
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setTutors(data.data.slice(0, 3)); // Display top 3 featured tutors
        }
      } catch (err) {
        console.error('Error fetching top tutors for dashboard:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTopTutors();
  }, []);

  const getInitials = (name: string) =>
    (name || '?')
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

  if (loading) {
    return (
      <div className="@container mb-8 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm md:mb-12 md:p-8">
        <div className="flex justify-between items-center mb-6">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-gray-100 rounded-lg animate-pulse" />
            <div className="h-4 w-72 bg-gray-50 rounded-lg animate-pulse" />
          </div>
          <div className="h-10 w-24 bg-gray-100 rounded-xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:gap-6 @4xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="border border-gray-100 rounded-2xl p-6 space-y-4 animate-pulse">
              <div className="flex gap-4">
                <div className="w-16 h-16 bg-gray-100 rounded-xl" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-24 bg-gray-100 rounded" />
                  <div className="h-3 w-16 bg-gray-50 rounded" />
                </div>
              </div>
              <div className="h-3 w-full bg-gray-100 rounded" />
              <div className="h-10 w-full bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tutors.length === 0) {
    return null; // Silent if no tutors found
  }

  return (
    <section className="@container mb-8 rounded-3xl border border-gray-100 bg-white p-5 sm:p-6 md:mb-12 md:p-8 shadow-sm">
      {/* Section Header */}
      <div className="mb-6 flex flex-col gap-4 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-xl md:text-2xl font-bold tracking-tight text-gray-900">
            Featured Tutors &amp; Experts
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ffbe17]/15 px-2.5 py-0.5 text-xs font-semibold text-[#a86b00]">
              <Star className="h-3 w-3 fill-current" />
              Top Rated
            </span>
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Book 1:1 live guidance sessions or hire top-tier experts to resolve assignments
            instantly.
          </p>
        </div>
        <button
          onClick={() => router.push('/user/tutors')}
          className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#7c5cff]/20 px-4 py-2 text-sm font-semibold text-[#5a40ff] transition-colors hover:bg-[#7c5cff]/5"
        >
          View All Tutors
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {/* Featured Tutors Cards Grid */}
      <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:gap-6 @4xl:grid-cols-3">
        {tutors.map((tutor, index) => {
          const theme = CARD_THEMES[index % CARD_THEMES.length];
          const rating = Number(tutor.publicStats?.averageRating) || 5.0;
          const reviews = tutor.publicStats?.totalReviews || 0;
          const subject = tutor.subjects?.[0] || tutor.skills?.[0] || 'Academic Mentor';
          const tutorId = tutor.id || tutor._id;
          const showPhoto = tutor.avatar && !brokenAvatars[tutorId];

          return (
            <article
              key={tutorId}
              className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 pt-0 transition-all duration-300 hover:-translate-y-1 ${theme.cardHover}`}
            >
              {/* Colour band */}
              <div
                aria-hidden="true"
                className={`-mx-5 mb-[-1.75rem] h-16 bg-gradient-to-r ${theme.band}`}
              />
              {/* Header Info */}
              <div className="relative mb-3 flex flex-col items-start gap-3">
                {showPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- photos come from S3/any host
                  <img
                    src={tutor.avatar}
                    alt={tutor.name}
                    loading="lazy"
                    onError={() => setBrokenAvatars((prev) => ({ ...prev, [tutorId]: true }))}
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-4 ring-white shadow-md"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-lg font-bold text-white shadow-md ring-4 ring-white ${theme.avatar}`}
                  >
                    {getInitials(tutor.name)}
                  </div>
                )}
                <div className="w-full min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-[15px] font-semibold text-gray-900">
                      {tutor.name}
                    </h3>
                    <BadgeCheck
                      className={`h-4 w-4 shrink-0 ${theme.accentText}`}
                      aria-label="Verified tutor"
                    />
                  </div>
                  <span
                    className={`mt-1 inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.chip}`}
                  >
                    {subject}
                  </span>
                </div>
              </div>

              {/* Bio snippet */}
              <p className="mb-4 grow text-sm leading-relaxed text-gray-500 line-clamp-2">
                {tutor.bio ||
                  'High-performing subject matter expert ready to guide you through complex coursework, tasks, and assignments.'}
              </p>

              {/* Stats & Price Row */}
              <div
                className={`mt-auto flex items-center justify-between rounded-xl px-3.5 py-2.5 ${theme.strip}`}
              >
                <div className="flex items-center gap-1.5 text-sm">
                  <Star className="h-4 w-4 fill-[#ffbe17] text-[#ffbe17]" />
                  <span className="font-semibold text-gray-900">{rating.toFixed(1)}</span>
                  <span className="text-xs text-gray-400">
                    ({reviews} {reviews === 1 ? 'review' : 'reviews'})
                  </span>
                </div>
                <div className="text-right text-sm">
                  <span className="font-bold text-gray-900">{tutor.hourlyRate || 400} BDT</span>
                  <span className="text-xs text-gray-400">/hr</span>
                </div>
              </div>

              {/* Call to Action */}
              <button
                onClick={() => router.push(`/user/tutors/tutor-profile/${tutorId}`)}
                className={`mt-4 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r px-4 py-2.5 text-[13px] sm:text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.button}`}
              >
                <CalendarCheck className="h-4 w-4" />
                Book Session &amp; View Profile
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
