import UploadProjectForm from '@/features/UserDashboard/components/uploadForm/UploadProjectForm';
import React from 'react';
import { ArrowRight, BadgeCheck, BotOff, ShieldCheck, Video } from 'lucide-react';

const TRUST_POINTS = [
  {
    icon: BadgeCheck,
    title: 'Verified',
    sub: 'Human tutors',
    tile: 'bg-primary-500/10 text-primary-600',
  },
  {
    icon: ShieldCheck,
    title: 'Escrow',
    sub: 'Secure payments',
    tile: 'bg-[#ffbe17]/15 text-[#c98a00]',
  },
  {
    icon: Video,
    title: '1-on-1',
    sub: 'Live sessions',
    tile: 'bg-primary-500/10 text-primary-600',
  },
];

export const HeroSection = () => {
  return (
    <section className="pt-28 sm:pt-36 lg:pt-40 short:lg:pt-32 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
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
          <p className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full bg-white/80 text-gray-700 text-xs sm:text-sm font-medium mb-6 sm:mb-7 border border-gray-200/80 shadow-sm backdrop-blur-sm mx-auto lg:mx-0">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-50 text-primary-600"
            >
              <BotOff className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            Human tutors, not another chatbot
          </p>

          {/* The tagline is the headline, on three lines at every size so
              "fails." lands on its own. It carries a spell-check style
              squiggle: the one place the hero hints at an error. */}
          <h1 className="text-[2.6rem] min-[400px]:text-5xl sm:text-6xl lg:text-[3.6rem] xl:text-7xl font-bold leading-[1.1] sm:leading-[1.05] tracking-tight mb-6 text-gray-900">
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-[#7c5cff] to-[#4f35e8] pb-1">
              Ask Aski,
            </span>
            <span className="block">when your AI</span>
            <span className="block">
              <span className="underline decoration-wavy decoration-rose-400/80 decoration-[2px] sm:decoration-[3px] underline-offset-[0.18em] [text-decoration-skip-ink:none]">
                fails
              </span>
              <span className="text-primary-500">.</span>
            </span>
          </h1>

          <p className="text-base sm:text-xl text-gray-500 mb-8 leading-relaxed max-w-lg mx-auto lg:mx-0 text-pretty">
            AI got it wrong, or the explanation didn&apos;t click? Post your assignment and get help
            from verified human tutors. Your payment stays in escrow until you approve the work.
          </p>

          <form
            action="/account/register"
            method="get"
            role="search"
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 bg-white border border-gray-200 rounded-2xl sm:rounded-full max-w-lg shadow-sm mb-10 mx-auto lg:mx-0 transition-shadow focus-within:border-primary-200 focus-within:ring-4 focus-within:ring-primary-500/15"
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
              placeholder="Which subject is your AI stuck on?"
              className="flex-1 min-w-0 px-4 py-2.5 sm:py-2 bg-transparent outline-none text-gray-700 placeholder:text-gray-400 text-sm sm:text-base"
            />
            <button
              type="submit"
              className="group bg-gray-950 text-white pl-6 pr-5 py-2.5 rounded-xl sm:rounded-full font-medium hover:bg-primary-600 transition-colors text-sm sm:text-base inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              Ask Aski
              <ArrowRight
                aria-hidden="true"
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
              />
            </button>
          </form>

          {/* Three small tiles in a row on phones, pills from tablet up */}
          <ul className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3 sm:items-center sm:justify-center lg:justify-start">
            {TRUST_POINTS.map(({ icon: Icon, title, sub, tile }) => (
              <li
                key={title}
                className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 rounded-2xl border border-gray-100 bg-white/80 backdrop-blur-sm px-2 py-3 sm:py-2.5 sm:pl-2.5 sm:pr-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_20px_-12px_rgba(16,24,40,0.15)] transition-all duration-300 hover:-translate-y-0.5 hover:border-primary-500/25 hover:shadow-[0_12px_28px_-14px_rgba(124,92,255,0.35)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ${tile}`}
                >
                  <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.2} />
                </span>
                <span className="text-center sm:text-left leading-tight">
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
