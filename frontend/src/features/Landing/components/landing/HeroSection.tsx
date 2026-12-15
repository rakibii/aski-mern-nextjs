import UploadProjectForm from '@/features/UserDashboard/components/uploadForm/UploadProjectForm';
import React from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';

export const HeroSection = () => {
  return (
    <section className="pt-28 sm:pt-36 lg:pt-40 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background blobs */}
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 w-[300px] sm:w-[500px] h-[300px] sm:h-[500px] bg-purple-100/50 rounded-full blur-[80px] sm:blur-[100px] -z-10 translate-x-1/3 -translate-y-1/4"
      ></div>
      <div
        aria-hidden="true"
        className="absolute top-20 left-0 w-[250px] sm:w-[400px] h-[250px] sm:h-[400px] bg-primary-100/40 rounded-full blur-[60px] sm:blur-[80px] -z-10 -translate-x-1/3"
      ></div>

      <div className="max-w-7xl mx-auto grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-12 xl:gap-20 items-center">
        <div className="max-w-2xl mx-auto lg:mx-0 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-50 text-primary-700 text-[10px] sm:text-xs font-semibold mb-6 border border-primary-100 mx-auto lg:mx-0">
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-primary-500 animate-pulse"
            ></span>
            Now open for students and tutors
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] xl:text-6xl font-bold leading-[1.1] mb-6 tracking-tight text-balance">
            Master Your <br className="hidden sm:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7c5cff] to-[#4f35e8]">
              Academic Journey
            </span>{' '}
            <br className="hidden sm:block" />
            with Expert Guidance
          </h1>
          <p className="text-lg sm:text-xl text-gray-500 mb-8 leading-relaxed max-w-lg mx-auto lg:mx-0">
            Connect with top-rated tutors for personalized assignment help, project support, and
            1-on-1 learning.
          </p>

          <form
            action="/account/register"
            method="get"
            role="search"
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 bg-white border border-gray-200 rounded-2xl sm:rounded-full max-w-lg shadow-sm mb-10 mx-auto lg:mx-0"
          >
            <input type="hidden" name="role" value="user" />
            <label htmlFor="hero-subject" className="sr-only">
              Subject you need help with
            </label>
            <input
              id="hero-subject"
              name="subject"
              type="text"
              autoComplete="off"
              placeholder="What subject do you need help with?"
              className="flex-1 min-w-0 px-4 py-2.5 sm:py-2 bg-transparent outline-none text-gray-700 placeholder:text-gray-400 text-sm sm:text-base"
            />
            <button
              type="submit"
              className="bg-black text-white px-6 py-2.5 rounded-xl sm:rounded-full font-medium hover:bg-gray-800 transition-colors text-sm sm:text-base inline-flex items-center justify-center whitespace-nowrap"
            >
              Find Tutors
            </button>
          </form>

          <ul className="flex flex-wrap gap-3 sm:gap-4 items-center justify-center lg:justify-start">
            {[
              {
                icon: BadgeCheck,
                title: 'Verified',
                sub: 'Expert Tutors',
                tile: 'bg-[#7c5cff]/10 text-[#6b4eff]',
              },
              {
                icon: ShieldCheck,
                title: 'Escrow',
                sub: 'Secure Payments',
                tile: 'bg-[#ffbe17]/15 text-[#c98a00]',
              },
            ].map(({ icon: Icon, title, sub, tile }) => (
              <li
                key={title}
                className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white/80 backdrop-blur-sm py-2.5 pl-2.5 pr-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_20px_-12px_rgba(16,24,40,0.15)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#7c5cff]/25 hover:shadow-[0_12px_28px_-14px_rgba(124,92,255,0.35)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tile}`}
                >
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-sm sm:text-base font-semibold text-gray-900">
                    {title}
                  </span>
                  <span className="block text-xs sm:text-[13px] text-gray-500">{sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div id="post-task" className="relative w-full max-w-xl mx-auto lg:max-w-none scroll-mt-28">
          {/* Component Injection */}
          <div className="relative z-10">
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-gray-100">
              <UploadProjectForm />
            </div>
          </div>

          {/* Decorative elements behind the form */}
          <div
            aria-hidden="true"
            className="absolute -inset-4 bg-gradient-to-r from-[#7c5cff]/20 to-[#4f35e8]/15 rounded-[2rem] blur-xl -z-10"
          ></div>
        </div>
      </div>
    </section>
  );
};
