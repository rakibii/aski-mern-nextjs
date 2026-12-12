import React from 'react';
import { SectionTitle } from './LandingPageComponents';

export const TestimonialsSection = () => {
  const testimonials = [
    {
      name: 'Coding projects',
      role: 'Computer Science',
      text: 'Stuck on a bug before a deadline? Get a tutor to walk through your code and fix it with you.',
    },
    {
      name: 'Concepts explained',
      role: 'Business & Accounting',
      text: 'Book a 1-on-1 session and have tricky topics explained step by step until they click.',
    },
    {
      name: 'Fast responses',
      role: 'Any subject',
      text: 'Post your assignment in minutes and compare offers from tutors before you choose.',
    },
  ];

  return (
    <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <SectionTitle
          title="How Students Use Aski"
          subtitle="A few of the ways tutors on Aski can help you reach your academic goals."
        />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {testimonials.map((t, i) => (
            <div key={i} className="p-6 bg-yellow-50/50 rounded-2xl border border-yellow-100">
              <p className="text-gray-600 text-sm mb-6 leading-relaxed">{t.text}</p>
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center text-gray-500 font-bold"
                >
                  {t.name[0]}
                </div>
                <div>
                  <div className="font-bold text-sm text-gray-900">{t.name}</div>
                  <div className="text-xs text-gray-500">{t.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
