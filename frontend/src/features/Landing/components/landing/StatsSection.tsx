import React from 'react';

export const StatsSection = () => {
  return (
    <section className="py-8 sm:py-10 border-y border-gray-50 bg-gray-50/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap justify-center sm:justify-between items-center gap-6 sm:gap-4 ">
        {/* Popular subjects */}
        {['Mathematics', 'Computer Science', 'Physics', 'Business', 'Engineering'].map((brand) => (
          <span key={brand} className="text-base sm:text-lg font-semibold text-gray-400">
            {brand}
          </span>
        ))}
      </div>
    </section>
  );
};
