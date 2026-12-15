import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';

export const metadata = {
  title: 'Page not found',
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#f7f6fb] px-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[420px] w-[680px] max-w-[140vw] -translate-x-1/2 rounded-full bg-primary-100/70 blur-3xl"
      />
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between py-5 sm:py-7">
        <Link href="/" aria-label="Aski home">
          <Image
            src="/assets/main-logo.svg"
            alt="Aski"
            width={120}
            height={30}
            className="h-auto w-24 sm:w-[110px]"
            priority
          />
        </Link>
        <Link
          href="/account/login?role=user"
          className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-800 transition-colors hover:border-primary-200 hover:text-primary-700"
        >
          Log in
        </Link>
      </header>

      <div className="relative flex flex-1 items-center justify-center pb-16">
        <div className="w-full max-w-md text-center">
          <p className="bg-gradient-to-r from-[#7c5cff] to-[#4f35e8] bg-clip-text text-7xl font-bold tracking-tight text-transparent sm:text-8xl">
            404
          </p>
          <h1 className="mt-4 text-2xl font-bold text-gray-900 sm:text-3xl">Page not found</h1>
          <p className="mt-3 text-gray-500">
            The page you are looking for doesn&apos;t exist or has been moved.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-6 text-sm font-semibold text-white shadow-sm shadow-primary-600/25 transition hover:bg-primary-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </Link>
            <Link
              href="/faq"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-6 text-sm font-semibold text-gray-800 transition hover:bg-gray-50"
            >
              <Search className="h-4 w-4" />
              Browse the FAQ
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
