'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import TutorProfileContent from './TutorProfileContent';

export const PublicTutorProfileClient = () => {
  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      {/* Simple header for the public, shareable view */}
      <header className="fixed top-0 z-50 w-full border-b border-gray-100 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2" aria-label="Aski home">
            <Image
              src="/assets/main-logo.svg"
              alt="Aski"
              width={120}
              height={32}
              className="h-8 w-auto"
            />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/account/login?role=user"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-gray-700 transition-colors hover:text-primary-700"
            >
              Sign in
            </Link>
            <Link
              href="/account/register?role=user"
              className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-bold text-white shadow-sm shadow-primary-600/20 transition-colors hover:bg-primary-700"
            >
              Join Aski
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl pt-16">
        <TutorProfileContent publicView />
      </main>

      <footer className="border-t border-gray-100 bg-white px-4 py-6 text-center text-xs text-gray-500">
        Shared from <Link href="/" className="font-semibold text-primary-600 hover:text-primary-700">aski.study</Link>
        {' '}· Get help from verified tutors with secure escrow payments.
      </footer>
    </div>
  );
};
