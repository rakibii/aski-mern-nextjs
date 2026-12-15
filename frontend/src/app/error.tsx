'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f7f6fb] px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-[0_24px_60px_-28px_rgba(45,28,200,0.28)] ring-1 ring-gray-900/5 sm:p-10">
        <Link href="/" aria-label="Aski home" className="inline-flex">
          <Image src="/assets/main-logo.svg" alt="Aski" width={110} height={28} className="h-auto w-24" />
        </Link>
        <h1 className="mt-8 text-2xl font-bold text-gray-900 sm:text-3xl">Something went wrong</h1>
        <p className="mt-3 text-gray-500">
          Sorry, this page hit an unexpected error. Please try again.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            onClick={reset}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-6 text-sm font-semibold text-white shadow-sm shadow-primary-600/25 transition hover:bg-primary-700"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-gray-200 px-6 text-sm font-semibold text-gray-800 transition hover:bg-gray-50"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
