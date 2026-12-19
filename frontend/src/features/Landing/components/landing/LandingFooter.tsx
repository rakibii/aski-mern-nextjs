import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
const CONTACT_EMAIL = 'askistudy@gmail.com';

export const LandingFooter = () => {
  return (
    <footer
      id="contact"
      className="bg-black text-white pt-16 sm:pt-20 pb-10 px-4 sm:px-6 lg:px-8 rounded-t-3xl sm:rounded-t-[3rem] mt-16 sm:mt-20"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row justify-between items-start gap-12 mb-16">
          <div className="max-w-md w-full">
            <p className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight mb-3">
              Ask Aski,{' '}
              <span className="whitespace-nowrap">
                when your AI{' '}
                <span className="underline decoration-wavy decoration-rose-400/70 decoration-2 underline-offset-[0.2em] [text-decoration-skip-ink:none]">
                  fails
                </span>
                <span className="text-primary-400">.</span>
              </span>
            </p>
            <p className="text-sm text-gray-400 leading-relaxed mb-6">
              Verified human tutors for assignment help, project support and 1-on-1 learning.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/account/register?role=user"
                className="inline-flex items-center justify-center bg-white text-black rounded-full px-6 py-2.5 text-sm font-bold hover:bg-gray-200 transition-colors"
              >
                Get Started
              </Link>
              <Link
                href="/account/register?role=tutor"
                className="inline-flex items-center justify-center border border-gray-700 text-white rounded-full px-6 py-2.5 text-sm font-bold hover:bg-gray-900 transition-colors"
              >
                Become a Tutor
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 sm:gap-16 text-sm text-gray-400 w-full lg:w-auto">
            <div className="space-y-4">
              <h3 className="text-white font-bold">Platform</h3>
              <Link
                href="/account/register?role=user"
                className="block hover:text-white transition-colors"
              >
                Find Tutors
              </Link>
              <Link href="/#post-task" className="block hover:text-white transition-colors">
                Post Assignment
              </Link>
              <Link href="/#how-it-works" className="block hover:text-white transition-colors">
                How it Works
              </Link>
            </div>
            <div className="space-y-4">
              <h3 className="text-white font-bold">Company</h3>
              <Link href="/#why-aski" className="block hover:text-white transition-colors">
                About Us
              </Link>
              <Link
                href="/account/register?role=tutor"
                className="block hover:text-white transition-colors"
              >
                Become a Tutor
              </Link>
              <Link
                href="/account/login?role=user"
                className="block hover:text-white transition-colors"
              >
                Log In
              </Link>
            </div>
            <div className="space-y-4">
              <h3 className="text-white font-bold">Support</h3>
              <Link href="/faq" className="block hover:text-white transition-colors">
                FAQ
              </Link>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="block hover:text-white transition-colors"
              >
                Contact Us
              </a>
              <Link href="/terms" className="block hover:text-white transition-colors">
                Terms
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-center pt-8 border-t border-gray-900 text-[10px] sm:text-xs text-gray-500 gap-6">
          <div className="flex items-center gap-2 order-2 md:order-1">
            <Image
              src="/assets/main-logo-light.svg"
              alt="Aski"
              width={120}
              height={30}
              className="h-auto w-24 object-contain sm:w-[120px]"
              priority
            />
          </div>
          <div className="order-1 md:order-2 text-center">
            © {new Date().getFullYear()} Aski Inc. All rights reserved.
          </div>
          <div className="flex gap-4 order-3">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/privacy#cookies" className="hover:text-white transition-colors">
              Cookie Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
