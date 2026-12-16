'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Search,
  Briefcase,
  Clock,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { useGetAssignmentsQuery, Assignment } from '@/lib/services/assignments';
import { format } from 'date-fns';
import useCurrency from '@/lib/hooks/useCurrency';
import useRowLink from '@/lib/hooks/useRowLink';
import { TutorDashboardContentSkeleton } from '@/features/UserDashboard/components/dashboard/DashboardSkeletons';

const TutorDashboard = ({ user }: { user: any }) => {
  // 1. Fetch Assignments
  // We want "Ongoing Projects" (assigned to me) and "Available Assignments" (market)
  // Assuming strict filtering might not be available on 'getAssignments', we fetch and filter client-side for now
  // or pass params if the API supports it. We'll try passing status.

  const { data: ongoingData, isLoading: ongoingLoading } = useGetAssignmentsQuery({
    status:
      'in_progress,submission_pending,revision_requested,assigned,submitted,overdue',
    paymentStatus: 'paid',
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    limit: 20,
  });
  const { data: availableData, isLoading: availableLoading } = useGetAssignmentsQuery({
    status: 'pending,created,proposal_received',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    limit: 20,
  });

  const ongoingProjects = ongoingData?.data || [];
  const { format: formatAmount } = useCurrency();
  const rowLink = useRowLink();

  // "Top Paying" lists the best budgets first; "Recent" keeps the newest first.
  const [marketSort, setMarketSort] = useState<'top' | 'recent'>('top');
  const availableAssignments = useMemo(() => {
    const list = [...(availableData?.data || [])];
    if (marketSort === 'top') {
      list.sort(
        (a, b) => (b.budget ?? b.estimatedCost ?? 0) - (a.budget ?? a.estimatedCost ?? 0)
      );
    }
    return list;
  }, [availableData, marketSort]);

  const activeBudgetTotal = ongoingProjects.reduce(
    (sum, assignment) => sum + (assignment.budget ?? assignment.estimatedCost ?? 0),
    0
  );

  const StatCard = ({
    title,
    value,
    subtitle,
    trend,
  }: {
    title: string;
    value: string;
    subtitle: string;
    trend?: string;
  }) => (
    <div className="relative overflow-hidden rounded-3xl border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-white p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm shadow-primary-600/20">
          <Briefcase size={16} />
        </div>
        <span className="font-semibold text-gray-700">{title}</span>
      </div>
      <h3 className="text-3xl font-bold text-gray-900">{value}</h3>
      <p className="mt-1 text-sm text-gray-500">{subtitle}</p>

      {trend && (
        <div className="mt-3 flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
          <TrendingUp size={12} />
          <span>{trend}</span>
        </div>
      )}
    </div>
  );

  // Same steps as the assignment page: payment 40%, work 60%, review 80%.
  const getProgressPercent = (status: Assignment['status']) => {
    switch (status) {
      case 'proposal_accepted':
        return 40;
      case 'in_progress':
      case 'assigned':
      case 'submission_pending':
      case 'revision_requested':
      case 'overdue':
        return 60;
      case 'submitted':
        return 80;
      case 'completed':
        return 100;
      default:
        return 20;
    }
  };

  const ProjectCard = ({ assignment }: { assignment: Assignment }) => {
    const progress = getProgressPercent(assignment.status);
    return (
      <Link
        href={`/user/assignments/view-details/${assignment._id}`}
        className="group block rounded-3xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-primary-100 hover:shadow-md sm:p-6"
      >
        <div className="flex justify-between items-start gap-2 mb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-primary-50 flex items-center justify-center text-primary-700 font-bold text-sm">
              {assignment.title.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h4 className="line-clamp-2 break-words font-bold text-gray-900">{assignment.title}</h4>
              <p className="truncate text-xs text-gray-500">{assignment.subject}</p>
            </div>
          </div>
          <ArrowUpRight size={18} className="shrink-0 text-gray-300 transition-colors group-hover:text-primary-600" />
        </div>

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <p className="text-xs text-gray-400">Budget</p>
            <p className="font-bold text-gray-900">
              {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-400">Deadline</p>
            <p className="whitespace-nowrap font-bold text-gray-900 text-sm">
              {format(new Date(assignment.deadline), 'MMM d, yyyy')}
            </p>
          </div>
        </div>

        <div className="w-full bg-gray-100 rounded-full h-2 mb-2">
          <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${progress}%` }}></div>
        </div>
        <div className="flex justify-between items-center text-xs text-gray-500">
          <span>Progress</span>
          <span className="font-semibold text-gray-700">{progress}%</span>
        </div>
      </Link>
    );
  };

  return (
    // Layout follows the width this panel actually gets (container queries),
    // since the sidebar and calendar take part of the screen.
    <div className="@container py-2 sm:p-4 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col @xl:flex-row justify-between items-start @xl:items-center mb-6 sm:mb-8 gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="break-words text-gray-500">Welcome back, {user?.name}</p>
          </div>
          <Link
            href="/user/assignments"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition-colors hover:border-primary-200 hover:text-primary-700"
          >
            <Search size={16} />
            Find assignments
          </Link>
        </div>

        {/* Ongoing Projects Section */}
        <div className="mb-10">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-gray-900">Ongoing Projects</h2>
            <Link
              href="/user/projects"
              className="text-sm font-semibold text-primary-700 hover:text-primary-800 flex items-center gap-1"
            >
              View All <ChevronRight size={16} />
            </Link>
          </div>

          <div className="grid grid-cols-1 @xl:grid-cols-2 @5xl:grid-cols-3 gap-4 sm:gap-6">
            {/* Stat Card as a summary */}
            <StatCard
              title="Active Projects"
              value={`${ongoingProjects.length}`}
              subtitle={`Active budget ${formatAmount(activeBudgetTotal)}`}
              trend={ongoingProjects.length > 0 ? 'Active now' : undefined}
            />

            {/* Dynamic Project Cards */}
            {ongoingProjects.slice(0, 2).map((assignment) => (
              <ProjectCard key={assignment._id} assignment={assignment} />
            ))}

            {(ongoingLoading || availableLoading) && ongoingProjects.length === 0 && (
              <div className="col-span-1 @xl:col-span-2 flex flex-col items-center justify-center p-8 bg-white rounded-3xl border border-dashed border-gray-200">
                <div className="text-sm text-gray-500">Loading projects...</div>
              </div>
            )}

            {!ongoingLoading && ongoingProjects.length === 0 && (
              <div className="col-span-1 @xl:col-span-2 flex flex-col items-center justify-center p-8 text-center bg-white rounded-3xl border border-dashed border-gray-200">
                <div className="w-12 h-12 bg-primary-50 rounded-2xl flex items-center justify-center mb-3">
                  <Briefcase className="text-primary-500" />
                </div>
                <p className="text-gray-700 font-semibold">No ongoing projects</p>
                <p className="text-sm text-gray-500">
                  Send proposals on open assignments to get started.
                </p>
                <Link
                  href="/user/assignments"
                  className="mt-4 inline-flex h-10 items-center rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition-colors hover:bg-primary-700"
                >
                  Browse assignments
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Market / Available Assignments Section */}
        <div>
          <div className="flex flex-col @xl:flex-row justify-between items-start @xl:items-center mb-6 gap-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Available Assignments</h2>
              <p className="text-sm text-gray-500">Latest opportunities for you</p>
            </div>
            <div className="flex gap-1 rounded-xl border border-gray-200 bg-white p-1">
              {([
                { id: 'top', label: 'Top Paying' },
                { id: 'recent', label: 'Recent' },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMarketSort(option.id)}
                  aria-pressed={marketSort === option.id}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                    marketSort === option.id
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {/* Narrow panels (phones, tablets): one row per assignment, no sideways scrolling. */}
            <ul className="divide-y divide-gray-100 @2xl:hidden">
              {availableAssignments.slice(0, 10).map((assignment) => (
                <li key={assignment._id}>
                  <Link
                    href={`/user/assignments/view-details/${assignment._id}`}
                    className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-primary-50/40"
                  >
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs group-hover:bg-primary-600 group-hover:text-white transition-colors">
                      {assignment.title.substring(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 break-words text-sm font-bold text-gray-900 transition-colors group-hover:text-primary-700">
                        {assignment.title}
                      </div>
                      <div className="truncate text-xs text-gray-500">
                        {assignment.subject} · <span className="capitalize">{assignment.priority}</span> Priority
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-bold text-green-600">
                          {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
                        </span>
                        <span className="flex items-center text-gray-500">
                          <Clock size={12} className="mr-1" />
                          {format(new Date(assignment.deadline), 'MMM d')}
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight size={20} className="shrink-0 text-gray-400 group-hover:text-primary-600" />
                  </Link>
                </li>
              ))}

              {availableLoading && (
                <li className="px-4 py-8 text-center text-gray-500">Loading available assignments...</li>
              )}

              {!availableLoading && availableAssignments.length === 0 && (
                <li className="px-4 py-8 text-center text-gray-500">No available assignments found.</li>
              )}
            </ul>

            {/* Wider panels: the table. */}
            <div className="hidden overflow-x-auto @2xl:block">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="px-4 @4xl:px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Assignment
                    </th>
                    <th className="px-4 @4xl:px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Subject
                    </th>
                    <th className="px-4 @4xl:px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Budget
                    </th>
                    <th className="px-4 @4xl:px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Deadline
                    </th>
                    <th className="px-4 @4xl:px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {availableAssignments.slice(0, 10).map((assignment) => (
                    // The whole row opens the assignment; the arrow link stays for keyboards.
                    <tr
                      key={assignment._id}
                      {...rowLink(`/user/assignments/view-details/${assignment._id}`)}
                      className="group cursor-pointer transition-colors hover:bg-primary-50/40 focus-within:bg-primary-50/40"
                    >
                      <td className="px-4 @4xl:px-6 py-4">
                        <div className="flex min-w-[12rem] items-center gap-3">
                          <div className="w-10 h-10 shrink-0 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs group-hover:bg-primary-600 group-hover:text-white transition-colors">
                            {assignment.title.substring(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="line-clamp-2 break-words text-sm font-bold text-gray-900 transition-colors group-hover:text-primary-700">
                              {assignment.title}
                            </div>
                            <div className="text-xs text-gray-500">
                              <span className="capitalize">{assignment.priority}</span> Priority
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 @4xl:px-6 py-4">
                        <span className="text-sm font-medium text-gray-700">
                          {assignment.subject}
                        </span>
                      </td>
                      <td className="px-4 @4xl:px-6 py-4 whitespace-nowrap">
                        <span className="text-sm font-bold text-green-600">
                          {formatAmount(assignment.budget ?? assignment.estimatedCost ?? 0)}
                        </span>
                      </td>
                      <td className="px-4 @4xl:px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center text-sm text-gray-500">
                          <Clock size={14} className="mr-1" />
                          {format(new Date(assignment.deadline), 'MMM d')}
                        </div>
                      </td>
                      <td className="px-4 @4xl:px-6 py-4 whitespace-nowrap text-right">
                        <Link
                          href={`/user/assignments/view-details/${assignment._id}`}
                          aria-label={`Open ${assignment.title}`}
                          className="inline-block rounded-lg p-1 text-gray-400 transition-colors group-hover:text-primary-600 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          <ArrowUpRight size={20} />
                        </Link>
                      </td>
                    </tr>
                  ))}

                  {availableLoading && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                        Loading available assignments...
                      </td>
                    </tr>
                  )}

                  {!availableLoading && availableAssignments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                        No available assignments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TutorDashboard;
