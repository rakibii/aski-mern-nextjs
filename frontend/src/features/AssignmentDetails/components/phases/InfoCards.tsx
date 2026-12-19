'use client';

import React from 'react';
import {
  Award,
  CheckCircle,
  FileText,
  Paperclip,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Assignment } from '@/types/assignment';

/*
 * Small cards for the assignment page side column, shared by every phase
 * (bidding, payment, work, review), so they all look the same: white card,
 * soft border, one purple icon chip in the heading.
 */

/** A budget of 0 is "no budget". */
export const assignmentBudget = (assignment: Assignment) =>
  Number(assignment.budget || assignment.estimatedCost || 0);

const PRIORITY_LABELS: Record<string, { label: string; dot: string }> = {
  low: { label: 'Low', dot: 'bg-emerald-300' },
  medium: { label: 'Medium', dot: 'bg-amber-300' },
  high: { label: 'High', dot: 'bg-rose-300' },
  urgent: { label: 'Urgent', dot: 'bg-rose-400' },
};

const priorityFor = (priority?: string) =>
  PRIORITY_LABELS[String(priority || 'medium').toLowerCase()] ?? PRIORITY_LABELS.medium;

interface BudgetCardProps {
  /** The budget, already formatted with its currency. */
  amount: string;
  priority?: string;
  /**
   * "wide" lays the card out in one row from 640px up, for the full-width
   * spot above the description on phones and tablets. The side column uses
   * the default stacked layout.
   */
  layout?: 'stacked' | 'wide';
  className?: string;
}

/** The student's budget and the assignment's priority, in one compact card. */
export const BudgetCard: React.FC<BudgetCardProps> = ({
  amount,
  priority,
  layout = 'stacked',
  className = '',
}) => {
  const tone = priorityFor(priority);
  const wide = layout === 'wide';

  return (
    <section
      aria-label="Budget"
      className={`@container relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-600 to-[#4f35e8] p-4 text-white shadow-sm shadow-primary-600/20 sm:p-5 ${
        wide ? 'sm:flex sm:items-center sm:justify-between sm:gap-6' : ''
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 right-14 h-24 w-24 rounded-full bg-white/[0.06]"
      />

      <div className="relative flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
          <Wallet size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-white/75">
            Estimated budget
          </p>
          <p className="text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] @[17rem]:text-2xl">
            {amount}
          </p>
        </div>
      </div>

      <div
        className={`relative mt-4 flex items-center justify-between gap-3 border-t border-white/15 pt-3 text-xs ${
          wide ? 'sm:mt-0 sm:shrink-0 sm:justify-end sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0' : ''
        }`}
      >
        <span className="text-white/75">Priority</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-semibold ring-1 ring-white/15">
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
          {tone.label}
        </span>
      </div>
    </section>
  );
};

interface SideCardProps {
  icon: LucideIcon;
  title: string;
  /** Shown as a small grey count beside the title. */
  count?: number;
  children: React.ReactNode;
  className?: string;
}

/** White side-column card with a small purple icon chip in the heading. */
export const SideCard: React.FC<SideCardProps> = ({ icon: Icon, title, count, children, className = '' }) => (
  <section className={`rounded-2xl border border-gray-100 bg-white p-5 shadow-sm ${className}`}>
    <div className="mb-3.5 flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
        <Icon size={15} />
      </span>
      <h4 className="text-sm font-bold text-gray-900">{title}</h4>
      {typeof count === 'number' && count > 0 && (
        <span className="ml-auto rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">
          {count}
        </span>
      )}
    </div>
    {children}
  </section>
);

/** What the tutor has to deliver besides the work itself. Renders nothing when there is nothing extra. */
export const DeliverablesCard: React.FC<{ assignment: Assignment; viewerIsStudent: boolean }> = ({
  assignment,
  viewerIsStudent,
}) => {
  const items: { icon: LucideIcon; label: string }[] = [];
  if (assignment.requestOneToOneSession) {
    items.push({
      icon: Users,
      label: viewerIsStudent ? '1:1 session with your tutor' : '1:1 session with the student',
    });
  }
  if (assignment.videoExplanation) {
    items.push({ icon: Video, label: 'Video explanation' });
  }
  if (items.length === 0) return null;

  return (
    <SideCard icon={CheckCircle} title="Required Deliverables">
      <ul className="space-y-2">
        {items.map(({ icon: Icon, label }) => (
          <li
            key={label}
            className="flex items-center gap-2.5 rounded-xl bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
          >
            <Icon size={15} className="shrink-0 text-primary-600" />
            <span className="min-w-0">{label}</span>
          </li>
        ))}
      </ul>
    </SideCard>
  );
};

/** The files the student attached. `children` adds extra rows under the list (e.g. tutor actions). */
export const ResourcesCard: React.FC<{ assignment: Assignment; children?: React.ReactNode }> = ({
  assignment,
  children,
}) => {
  const attachments = assignment.attachments ?? [];

  return (
    <SideCard icon={FileText} title="Resources" count={attachments.length}>
      {attachments.length > 0 ? (
        <div className="space-y-2">
          {attachments.map((attachment, index) => (
            <a
              key={index}
              href={attachment.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-2 transition-colors hover:border-primary-100 hover:bg-primary-50/60"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-white">
                <FileText size={14} className="text-primary-600" />
              </span>
              <span className="truncate text-xs font-medium text-gray-700 transition-colors group-hover:text-primary-700">
                {attachment.originalName}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-gray-200 px-3 py-2.5 text-xs text-gray-400">
          <Paperclip size={13} className="shrink-0" />
          No files attached.
        </p>
      )}
      {children}
    </SideCard>
  );
};

/** Tip for the student who posted the assignment, while tutors are still sending proposals. */
export const PricingTipCard: React.FC = () => (
  <section className="flex gap-3 rounded-2xl border border-primary-100 bg-gradient-to-br from-primary-50/80 to-white p-4">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-primary-600 shadow-sm">
      <Award size={15} />
    </span>
    <div className="min-w-0">
      <h4 className="text-sm font-bold text-gray-900">Secure Best Pricing</h4>
      <p className="mt-1 text-xs leading-relaxed text-gray-600">
        Early assignment posting allows more tutors to bid, giving you a wider range of academic experts at competitive rates.
      </p>
    </div>
  </section>
);
