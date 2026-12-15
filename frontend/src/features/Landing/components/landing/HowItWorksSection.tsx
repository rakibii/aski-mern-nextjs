import React from 'react';
import Link from 'next/link';
import { CheckCircle2, BookOpen, Users, ArrowRight, CalendarCheck } from 'lucide-react';

export const HowItWorksSection = () => {
  return (
    <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-gray-50 overflow-hidden">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-14 lg:gap-20 items-center">
        <div className="flex-1 w-full max-w-xl lg:max-w-none">
          {/* Sample dashboard preview (decorative) */}
          <div aria-hidden="true" className="relative">
            <div className="pointer-events-none absolute -inset-6 rounded-[3rem] bg-gradient-to-br from-[#7c5cff]/15 via-transparent to-[#ffbe17]/15 blur-2xl" />
            <div className="relative rounded-3xl sm:rounded-[2.5rem] border border-gray-100 bg-white p-5 pb-16 sm:p-8 sm:pb-20 shadow-[0_24px_60px_-24px_rgba(16,24,40,0.25)]">
              <div className="mb-6 sm:mb-8 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-400">Dashboard</p>
                  <p className="text-xl sm:text-2xl font-bold text-gray-900">My assignments</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#7c5cff]/10 px-3 py-1 text-xs font-semibold text-[#5a40ff]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#7c5cff]" />3 active
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#7c5cff] to-[#9d84ee] text-sm font-bold text-white shadow-md shadow-[#7c5cff]/30">
                    S
                  </span>
                </div>
              </div>

              <ul className="space-y-3 sm:space-y-4">
                {[
                  {
                    icon: BookOpen,
                    tile: 'bg-[#7c5cff]/10 text-[#6b4eff]',
                    title: 'Calculus II problem set',
                    meta: 'Mathematics · Due Fri',
                    status: '4 offers',
                    chip: 'bg-[#ffbe17]/15 text-[#a86b00]',
                    progress: 'w-1/4 bg-[#ffbe17]',
                  },
                  {
                    icon: Users,
                    tile: 'bg-sky-100 text-sky-600',
                    title: 'React portfolio app',
                    meta: 'Computer Science · 1:1 session',
                    status: 'In progress',
                    chip: 'bg-[#7c5cff]/10 text-[#5a40ff]',
                    progress: 'w-2/3 bg-[#7c5cff]',
                  },
                  {
                    icon: CheckCircle2,
                    tile: 'bg-emerald-100 text-emerald-600',
                    title: 'Financial accounting report',
                    meta: 'Business · Delivered',
                    status: 'Completed',
                    chip: 'bg-emerald-100 text-emerald-700',
                    progress: 'w-full bg-emerald-500',
                  },
                ].map(({ icon: Icon, tile, title, meta, status, chip, progress }) => (
                  <li
                    key={title}
                    className="flex items-center gap-3 sm:gap-4 rounded-2xl border border-gray-100 bg-gray-50/70 p-3 sm:p-4"
                  >
                    <span
                      className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl ${tile}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={2.2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{title}</p>
                      <p className="truncate text-xs text-gray-500">{meta}</p>
                      <div className="mt-2 h-1.5 w-full max-w-[10rem] overflow-hidden rounded-full bg-gray-200/70">
                        <div className={`h-full rounded-full ${progress}`} />
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] sm:text-xs font-semibold ${chip}`}
                    >
                      {status}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Floating highlight */}
              <div className="absolute -bottom-7 right-3 sm:-right-6 rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#5a40ff] p-4 sm:p-5 text-white shadow-xl shadow-[#7c5cff]/30">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                    <CalendarCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-[11px] sm:text-xs text-white/70">Your assignments</div>
                    <div className="text-base sm:text-xl font-bold leading-tight">
                      All in one place
                    </div>
                    <div className="text-[11px] sm:text-xs text-[#ffd666]">
                      Track every deadline
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 w-full max-w-xl lg:max-w-none">
          <h2 className="text-3xl sm:text-4xl font-bold mb-6 text-gray-900">How Aski Works</h2>
          <p className="text-gray-500 mb-8 leading-relaxed">
            Our streamlined process makes getting help simple and stress-free. Focus on learning
            while we handle the logistics.
          </p>

          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 shrink-0 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 mt-1">
                <span className="font-bold">1</span>
              </div>
              <div>
                <h3 className="font-bold text-lg text-gray-900">Post Your Assignment</h3>
                <p className="text-gray-500 text-sm">
                  Share details about your project, deadline, and budget.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 shrink-0 rounded-full bg-yellow-100 flex items-center justify-center text-yellow-600 mt-1">
                <span className="font-bold">2</span>
              </div>
              <div>
                <h3 className="font-bold text-lg text-gray-900">Choose a Tutor</h3>
                <p className="text-gray-500 text-sm">
                  Review bids and profiles to select the best match for you.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 shrink-0 rounded-full bg-cyan-100 flex items-center justify-center text-cyan-600 mt-1">
                <span className="font-bold">3</span>
              </div>
              <div>
                <h3 className="font-bold text-lg text-gray-900">Get Results</h3>
                <p className="text-gray-500 text-sm">
                  Receive your solution, review it, and release payment.
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/account/register?role=user"
            className="mt-10 w-full sm:w-auto justify-center bg-black text-white px-8 py-3 rounded-full font-medium hover:bg-gray-800 transition-colors inline-flex items-center gap-2"
          >
            Get Started Now <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};
