'use client';

import { useEffect } from 'react';
import Link from 'next/link';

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
    <main className="min-h-screen flex items-center justify-center px-4 bg-white">
      <div className="max-w-md text-center">
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">Something went wrong</h1>
        <p className="mt-4 text-gray-500">
          Sorry, this page hit an unexpected error. Please try again.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={reset}
            className="rounded-full bg-black px-6 py-3 text-sm font-medium text-white hover:bg-gray-800 transition-colors"
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-full border border-gray-200 px-6 py-3 text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
