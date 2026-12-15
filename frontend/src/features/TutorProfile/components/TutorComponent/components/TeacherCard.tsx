import React from 'react';
import Image from 'next/image';
import { Bookmark, CheckCircle, Star, BookOpen, User, GraduationCap } from 'lucide-react';
import { Teacher } from '@/types/TutorsList';
import useCurrency from '@/lib/hooks/useCurrency';

interface TeacherCardProps {
  teacher: Teacher;
  isBookmarked?: boolean;
  onToggleBookmark?: (tutorId: string) => void;
}

export const TeacherCard: React.FC<TeacherCardProps> = ({
  teacher,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const { format: formatAmount } = useCurrency();

  const lessonsLabel = `${teacher.lessons} ${Number(teacher.lessons) === 1 ? 'lesson' : 'lessons'} conducted`;
  const hasBadges =
    teacher.isTopTutor ||
    teacher.isCertified ||
    teacher.isNewTutor ||
    teacher.isHighDemand ||
    Boolean(teacher.badges && teacher.badges.length);

  return (
    <div className="group relative flex h-full flex-col rounded-2xl border border-gray-100 bg-white p-5 text-gray-900 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-100 hover:shadow-md sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-primary-50">
          <Image src={teacher.image} alt={teacher.name} fill className="object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="truncate text-base font-bold">{teacher.name}</h3>
                <CheckCircle className="h-4 w-4 shrink-0 fill-primary-500 stroke-white text-primary-500" />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="flex items-center text-xs font-bold text-amber-500">
                  <Star className="mr-0.5 h-3.5 w-3.5 fill-current" />
                  {teacher.rating}
                </span>
                <span className="inline-flex max-w-full truncate rounded-full border border-primary-100 bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700">
                  {teacher.subject}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleBookmark?.(teacher.id)}
              className={`shrink-0 rounded-full p-1.5 transition-colors ${
                isBookmarked
                  ? 'bg-amber-50 text-amber-600 hover:bg-amber-100'
                  : 'text-gray-400 hover:bg-gray-100'
              }`}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
            >
              <Bookmark className={`h-5 w-5 ${isBookmarked ? 'fill-amber-500' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {hasBadges && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {teacher.isTopTutor && (
            <span className="flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-current"></span>
              Top Tutor
            </span>
          )}
          {teacher.isCertified && (
            <span className="rounded-md bg-primary-50 px-2 py-0.5 text-[10px] font-bold uppercase text-primary-700">
              Certified
            </span>
          )}
          {teacher.isNewTutor && (
            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700">
              New Tutor
            </span>
          )}
          {teacher.isHighDemand && (
            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
              High Demand
            </span>
          )}
          {teacher.badges &&
            teacher.badges.map((badge, idx) => (
              <span
                key={idx}
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  badge === 'IELTS' ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-700'
                }`}
              >
                {badge}
              </span>
            ))}
        </div>
      )}

      <p className="mb-5 line-clamp-3 grow text-[13px] leading-relaxed text-gray-600">{teacher.bio}</p>

      <div className="mb-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <GraduationCap className="h-4 w-4 text-gray-400" />
          {lessonsLabel}
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <BookOpen className="h-4 w-4 text-gray-400" />
          {teacher.courses} courses
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <User className="h-4 w-4 text-gray-400" />
          {teacher.students}+ students
        </span>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <div className="min-w-0">
          {teacher.price > 0 ? (
            <>
              <p className="whitespace-nowrap">
                <span className="text-lg font-bold">{formatAmount(teacher.price)}</span>
                <span className="text-xs text-gray-500"> /hr</span>
              </p>
              {teacher.originalPrice && (
                <p className="text-xs text-gray-400 line-through">{formatAmount(teacher.originalPrice)}/hr</p>
              )}
            </>
          ) : (
            <span className="text-sm font-semibold text-gray-500">Contact for pricing</span>
          )}
        </div>
        <a
          href={`/user/tutors/tutor-profile/${teacher.id}`}
          className="shrink-0 whitespace-nowrap rounded-xl bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-100"
        >
          View More
        </a>
      </div>
    </div>
  );
};
