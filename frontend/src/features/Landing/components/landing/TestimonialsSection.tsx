import React from 'react';
import { Code2, Lightbulb, Zap, type LucideIcon } from 'lucide-react';
import { SectionTitle } from './LandingPageComponents';

type UseCase = {
  name: string;
  role: string;
  text: string;
  icon: LucideIcon;
  /** Tailwind classes for the icon tile and the subject chip */
  iconBg: string;
  chip: string;
  glow: string;
};

export const TestimonialsSection = () => {
  const useCases: UseCase[] = [
    {
      name: 'Coding projects',
      role: 'Computer Science',
      text: 'Stuck on a bug before a deadline? Get a tutor to walk through your code and fix it with you.',
      icon: Code2,
      iconBg: 'bg-gradient-to-br from-[#7c5cff] to-[#5a40ff] shadow-[#7c5cff]/30',
      chip: 'bg-[#7c5cff]/10 text-[#5a40ff]',
      glow: 'from-[#7c5cff]/15',
    },
    {
      name: 'Concepts explained',
      role: 'Business & Accounting',
      text: 'Book a 1-on-1 session and have tricky topics explained step by step until they click.',
      icon: Lightbulb,
      iconBg: 'bg-gradient-to-br from-[#ffbe17] to-[#ff9f0a] shadow-[#ffbe17]/40',
      chip: 'bg-[#ffbe17]/15 text-[#a86b00]',
      glow: 'from-[#ffbe17]/20',
    },
    {
      name: 'Fast responses',
      role: 'Any subject',
      text: 'Post your assignment in minutes and compare offers from tutors before you choose.',
      icon: Zap,
      iconBg: 'bg-gradient-to-br from-[#9d84ee] to-[#7c5cff] shadow-[#9d84ee]/30',
      chip: 'bg-[#9d84ee]/15 text-[#5a40ff]',
      glow: 'from-[#9d84ee]/20',
    },
  ];

  return (
    <section className="relative py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-white via-[#faf8ff] to-white overflow-hidden">
      {/* Soft brand blobs in the background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-[42rem] max-w-full rounded-full bg-[#7c5cff]/10 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto">
        <SectionTitle
          title="How Students Use Aski"
          subtitle="A few of the ways tutors on Aski can help you reach your academic goals."
        />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 lg:gap-8">
          {useCases.map((u) => {
            const Icon = u.icon;
            return (
              <article
                key={u.name}
                className="group relative flex flex-col overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 sm:p-7 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.12)] transition-all duration-300 hover:-translate-y-1 hover:border-[#7c5cff]/30 hover:shadow-[0_20px_40px_-16px_rgba(124,92,255,0.35)] sm:last:col-span-2 sm:last:max-w-md sm:last:mx-auto sm:last:w-full lg:last:col-span-1 lg:last:max-w-none"
              >
                {/* Corner glow that brightens on hover */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-gradient-to-br ${u.glow} to-transparent opacity-70 blur-2xl transition-opacity duration-300 group-hover:opacity-100`}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div
                    aria-hidden="true"
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 ${u.iconBg}`}
                  >
                    <Icon className="h-6 w-6" strokeWidth={2.2} />
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${u.chip}`}>
                    {u.role}
                  </span>
                </div>

                <h3 className="relative mt-6 text-lg font-bold text-gray-900">{u.name}</h3>
                <p className="relative mt-2 text-sm sm:text-[15px] leading-relaxed text-gray-600">
                  {u.text}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
