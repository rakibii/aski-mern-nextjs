import React from 'react';
import Link from 'next/link';
import { ArrowRight, Bot, Check, X } from 'lucide-react';
import { AskiMark } from '@/components/common/AskiMark';

// "Ask Aski, when your AI fails": the section right under the hero that says
// what that means. Every line on the Aski side is something the product does
// today (see the FAQ), so keep it that way when editing.
const ROWS: { ai: string; aski: string }[] = [
  {
    ai: 'Sounds sure, even when the answer is wrong.',
    aski: 'A verified tutor works through the problem and shows each step.',
  },
  {
    ai: "Doesn't know your course, brief or marking guide.",
    aski: 'Your tutor reads your brief and files before making an offer.',
  },
  {
    ai: "Can't sit with you when a topic won't click.",
    aski: 'Book a 1-on-1 session, or ask for a video explanation.',
  },
  {
    ai: 'Nobody to answer to when it gets it wrong.',
    aski: 'Your payment stays in escrow until you approve the work.',
  },
];

export const WhenAiFailsSection = () => {
  return (
    <section
      id="when-ai-fails"
      aria-labelledby="when-ai-fails-title"
      className="scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-white"
    >
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
          <p className="mb-3 text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] text-primary-600">
            When your AI fails
          </p>
          <h2
            id="when-ai-fails-title"
            className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 text-balance"
          >
            What can an Aski tutor do that an AI chatbot can&apos;t?
          </h2>
          <p className="text-gray-500 leading-relaxed text-pretty">
            AI chatbots are quick, but they can be wrong without saying so and they don&apos;t know
            what your course expects. On Aski, a verified human tutor reads your brief, works
            through it with you and answers your follow-up questions.
          </p>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_24px_48px_-28px_rgba(45,28,200,0.22)]">
          {/* Column headings (tablet and up) */}
          <div className="hidden md:grid md:grid-cols-2 border-b border-gray-100">
            <div className="flex items-center gap-3 px-8 py-5 text-gray-500">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-semibold">Your AI chatbot</span>
            </div>
            <div className="flex items-center gap-3 px-8 py-5 bg-primary-50/50 border-l border-primary-100/60">
              <AskiMark className="h-9 w-9 rounded-xl shadow-sm shadow-primary-500/20" />
              <span className="font-semibold text-gray-900">Ask Aski</span>
            </div>
          </div>

          <ul className="divide-y divide-gray-100">
            {ROWS.map((row) => (
              <li key={row.aski} className="grid md:grid-cols-2">
                <div className="flex items-start gap-3 px-5 pt-5 pb-2 md:px-8 md:py-6">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </span>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-gray-500">
                    <span className="sr-only">AI chatbot: </span>
                    <span aria-hidden="true" className="md:hidden font-semibold text-gray-400">
                      AI:{' '}
                    </span>
                    {row.ai}
                  </p>
                </div>
                <div className="flex items-start gap-3 px-5 pt-2 pb-5 md:px-8 md:py-6 md:bg-primary-50/50 md:border-l md:border-primary-100/60">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-600 text-white shadow-sm shadow-primary-600/30"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <p className="text-sm sm:text-[15px] leading-relaxed font-medium text-gray-900">
                    <span className="sr-only">Aski: </span>
                    <span aria-hidden="true" className="md:hidden font-semibold text-primary-600">
                      Aski:{' '}
                    </span>
                    {row.aski}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5">
          <a
            href="#post-task"
            className="group inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary-600 px-7 py-3 font-medium text-white shadow-lg shadow-primary-600/20 transition-colors hover:bg-primary-700"
          >
            Ask Aski
            <ArrowRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            />
          </a>
          <Link
            href="/faq#ai-chatbot"
            className="text-sm font-semibold text-gray-700 underline decoration-gray-300 decoration-2 underline-offset-4 transition-colors hover:text-primary-700 hover:decoration-primary-200"
          >
            Aski or an AI chatbot? Read the FAQ
          </Link>
        </div>
      </div>
    </section>
  );
};
