import React from 'react';
import Link from 'next/link';
import { Zap, Globe, ShieldCheck, Users, ArrowRight } from 'lucide-react';

export const AttractTutorsSection = () => {
  return (
    <section className="px-4 sm:px-6 lg:px-8 my-8 sm:my-12">
      <div className="max-w-7xl mx-auto py-16 sm:py-24 px-5 sm:px-10 lg:px-16 bg-gradient-to-br from-[#6b4eff] via-[#5a40ff] to-[#4f35e8] relative overflow-hidden rounded-3xl sm:rounded-[3rem]">
        {/* Background decorative elements */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 w-32 sm:w-64 h-32 sm:h-64 bg-white/10 rounded-full blur-2xl sm:blur-3xl -translate-x-1/2 -translate-y-1/2"
        ></div>
        <div
          aria-hidden="true"
          className="absolute bottom-0 right-0 w-48 sm:w-96 h-48 sm:h-96 bg-[#9d84ee]/25 rounded-full blur-2xl sm:blur-3xl translate-x-1/3 translate-y-1/3"
        ></div>

        <div className="relative z-10 text-center text-white">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[10px] sm:text-sm font-semibold mb-6 sm:mb-8">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-yellow-400 animate-pulse"
            ></span>
            Now Hiring Expert Tutors & Solvers
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-6 tracking-tight px-2">
            Turn Your Knowledge <br className="hidden sm:block" />
            <span className="text-primary-100">Into Income</span>
          </h2>

          <p className="text-lg sm:text-xl text-white/75 mb-10 sm:mb-12 max-w-2xl mx-auto leading-relaxed px-4">
            Join our community of elite educators and help students globally. Flexible hours,
            competitive pay, and the tools you need to succeed.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-12 sm:mb-16 text-left">
            <div className="bg-white/10 backdrop-blur-md border border-white/10 p-5 sm:p-6 rounded-2xl sm:rounded-3xl hover:bg-white/15 transition-colors group">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Zap className="text-yellow-400 w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="font-bold text-base sm:text-lg mb-2">Instant Payments</h3>
              <p className="text-white/75 text-xs sm:text-sm">
                Get paid immediately after project completion and approval.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/10 p-5 sm:p-6 rounded-2xl sm:rounded-3xl hover:bg-white/15 transition-colors group">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Globe className="text-green-400 w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="font-bold text-base sm:text-lg mb-2">Global Impact</h3>
              <p className="text-white/75 text-xs sm:text-sm">
                Help students from universities around the world.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/10 p-5 sm:p-6 rounded-2xl sm:rounded-3xl hover:bg-white/15 transition-colors group">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <ShieldCheck className="text-primary-100 w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="font-bold text-base sm:text-lg mb-2">Verified Experts</h3>
              <p className="text-white/75 text-xs sm:text-sm">
                Join a trusted network of high-quality professionals.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/10 p-5 sm:p-6 rounded-2xl sm:rounded-3xl hover:bg-white/15 transition-colors group">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Users className="text-purple-300 w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="font-bold text-base sm:text-lg mb-2">Expert Community</h3>
              <p className="text-white/75 text-xs sm:text-sm">
                Connect and grow with fellow tutors and subject experts.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center px-4">
            <Link
              href="/account/register?role=tutor"
              className="w-full sm:w-auto bg-white text-primary-700 px-8 py-3.5 sm:py-4 rounded-full font-bold text-base sm:text-lg hover:bg-primary-50 transition-all shadow-xl flex items-center justify-center gap-2 group"
            >
              Apply as a Tutor{' '}
              <ArrowRight className="group-hover:translate-x-1 transition-transform w-5 h-5" />
            </Link>
            <Link
              href="#how-it-works"
              className="w-full sm:w-auto text-white border border-white/30 px-8 py-3.5 sm:py-4 rounded-full font-bold text-base sm:text-lg hover:bg-white/10 transition-all flex justify-center"
            >
              Learn More
            </Link>
          </div>

          <div className="mt-12 sm:mt-16 pt-8 border-t border-white/10 flex flex-wrap justify-center gap-6 sm:gap-12 opacity-80">
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
              <span className="font-bold text-xl sm:text-2xl">Flexible</span>
              <span className="text-[10px] sm:text-xs uppercase tracking-wider text-white/75">
                Hours
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
              <span className="font-bold text-xl sm:text-2xl">Secure</span>
              <span className="text-[10px] sm:text-xs uppercase tracking-wider text-white/75">
                Payouts
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
              <span className="font-bold text-xl sm:text-2xl">Remote</span>
              <span className="text-[10px] sm:text-xs uppercase tracking-wider text-white/75">
                Work Anywhere
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
