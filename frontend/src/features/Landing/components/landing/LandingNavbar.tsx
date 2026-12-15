import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X } from 'lucide-react';

export const LandingNavbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const toggleMenu = () => setIsMenuOpen(!isMenuOpen);

  const navLinks = [
    { name: 'Find Tutors', href: '/account/register?role=user' },
    { name: 'How it Works', href: '#how-it-works' },
    { name: 'Use Cases', href: '#success-stories' },
    { name: 'FAQ', href: '#resources' },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed top-0 left-0 right-0 bg-white/80 backdrop-blur-md z-50 border-b border-gray-100"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 sm:h-20">
          <Link href="/" aria-label="Aski home" className="flex items-center gap-2">
            <Image
              src="/assets/main-logo.svg"
              alt="Aski"
              width={120}
              height={30}
              className="h-auto w-24 object-contain sm:w-[120px]"
              priority
            />
          </Link>

          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) =>
              link.href.startsWith('#') ? (
                <a
                  key={link.name}
                  href={link.href}
                  className="text-gray-600 hover:text-black font-medium text-sm transition-colors"
                >
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  href={link.href}
                  className="text-gray-600 hover:text-black font-medium text-sm transition-colors"
                >
                  {link.name}
                </Link>
              )
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden sm:flex items-center gap-4">
              <Link
                href="/account/login?role=user"
                className="text-gray-900 hover:text-primary-600 font-medium text-sm transition-colors"
              >
                Log In
              </Link>
              <Link
                href="/account/register?role=user"
                className="bg-primary-600 text-white px-5 py-2.5 rounded-full font-medium text-sm hover:bg-primary-700 transition-all shadow-lg shadow-primary-600/20"
              >
                Get Started
              </Link>
            </div>

            {/* Mobile menu button */}
            <button
              className="lg:hidden p-2 text-gray-600 hover:text-black transition-colors"
              onClick={toggleMenu}
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
            >
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div
          id="mobile-menu"
          className="lg:hidden bg-white border-b border-gray-100 animate-in slide-in-from-top duration-300"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-2 pb-6 space-y-1">
            {navLinks.map((link) =>
              link.href.startsWith('#') ? (
                <a
                  key={link.name}
                  href={link.href}
                  className="block px-3 py-3 text-base font-medium text-gray-700 hover:text-primary-600 hover:bg-primary-50/60 rounded-lg transition-colors"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  href={link.href}
                  className="block px-3 py-3 text-base font-medium text-gray-700 hover:text-primary-600 hover:bg-primary-50/60 rounded-lg transition-colors"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {link.name}
                </Link>
              )
            )}
            <div className="pt-4 flex flex-col gap-3">
              <Link
                href="/account/login?role=user"
                className="flex items-center justify-center px-4 py-3 text-base font-medium text-gray-700 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                onClick={() => setIsMenuOpen(false)}
              >
                Log In
              </Link>
              <Link
                href="/account/register?role=user"
                className="flex items-center justify-center px-4 py-3 text-base font-medium text-white bg-primary-600 rounded-xl hover:bg-primary-700 transition-colors shadow-lg shadow-primary-600/20"
                onClick={() => setIsMenuOpen(false)}
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};
