import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LandingFooter } from '@/features/Landing/components/landing/LandingFooter';

export const CONTACT_EMAIL = 'askistudy@gmail.com';

type LegalPageProps = {
  title: string;
  lastUpdated: string;
  intro: React.ReactNode;
  children: React.ReactNode;
};

// Shared layout for the Privacy Policy and Terms pages. These pages are public
// (anyone can read them without signing in), so Google and other services can
// check them.
export const LegalPage = ({ title, lastUpdated, intro, children }: LegalPageProps) => (
  <div className="min-h-screen bg-white font-sans text-gray-900">
    <header className="border-b border-gray-100 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16 sm:h-20">
        <Link href="/" aria-label="Aski home">
          <Image
            src="/assets/main-logo.svg"
            alt="Aski"
            width={120}
            height={30}
            className="h-auto w-24 object-contain sm:w-[120px]"
            priority
          />
        </Link>
        <nav className="flex items-center gap-4 sm:gap-6 text-sm font-medium">
          <Link href="/privacy" className="text-gray-600 hover:text-black transition-colors">
            Privacy
          </Link>
          <Link href="/terms" className="text-gray-600 hover:text-black transition-colors">
            Terms
          </Link>
          <Link
            href="/account/login?role=user"
            className="text-gray-900 hover:text-primary-600 transition-colors"
          >
            Log In
          </Link>
        </nav>
      </div>
    </header>

    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-gray-900">{title}</h1>
      <p className="mt-2 text-sm text-gray-500">Last updated: {lastUpdated}</p>
      <div className="mt-6 space-y-4 text-gray-700 leading-relaxed">{intro}</div>

      <div className="mt-10 space-y-10">{children}</div>

      <div className="mt-12 rounded-2xl border border-gray-200 bg-gray-50 p-6">
        <h2 className="text-lg font-semibold text-gray-900">Questions?</h2>
        <p className="mt-2 text-gray-700 leading-relaxed">
          Email us at <MailLink /> and we&apos;ll get back to you.
        </p>
      </div>
    </main>

    <LandingFooter />
  </div>
);

export const LegalSection = ({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) => (
  <section id={id} className="scroll-mt-24">
    <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">{title}</h2>
    <div className="mt-3 space-y-3 text-gray-700 leading-relaxed">{children}</div>
  </section>
);

export const LegalList = ({ children }: { children: React.ReactNode }) => (
  <ul className="list-disc pl-6 space-y-2">{children}</ul>
);

export const MailLink = () => (
  <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary-600 underline underline-offset-2 hover:text-primary-800">
    {CONTACT_EMAIL}
  </a>
);

export const ExternalLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="text-primary-600 underline underline-offset-2 hover:text-primary-800"
  >
    {children}
  </a>
);
