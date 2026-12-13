'use client';

import React from 'react';
import Link from 'next/link';
import {
  MoreVertical,
  ArrowUpRight,
  Search,
  Filter,
  Briefcase,
  Clock,
  DollarSign,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { useGetAssignmentsQuery, Assignment } from '@/lib/services/assignments';
import { format } from 'date-fns';
import useCurrency from '@/lib/hooks/useCurrency';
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
  const availableAssignments = availableData?.data || [];
  const { format: formatAmount } = useCurrency();

  const activeBudgetTotal = ongoingProjects.reduce(
    (sum, assignment) => sum + (assignment.budget ?? assignment.estimatedCost ?? 0),
    0
  );

  const StatCard = ({
    title,
    value,
    subtitle,
    colorClass,
    iconClass,
    trend,
  }: {
    title: string;
    value: string;
    subtitle: string;
    colorClass: string;
    iconClass: string;
    trend?: string;
  }) => (
    <div className={`rounded-[2rem] p-5 sm:p-6 relative overflow-hidden ${colorClass}`}>
      <div className="flex justify-between items-start gap-2 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <div className={`p-2 rounded-full ${iconClass} bg-opacity-20`}>
              <DollarSign size={16} className={iconClass.replace('bg-', 'text-')} />
            </div>
            <span className="font-semibold text-gray-700">{title}</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
        </div>
        <button className="shrink-0 p-1 hover:bg-black/5 rounded-full transition-colors">
          <MoreVertical size={20} className="text-gray-500" />
        </button>
      </div>

      <p className="text-sm text-gray-500 mb-2">{subtitle}</p>

      {trend && (
        <div className="flex items-center gap-1 text-xs font-medium bg-white/50 w-fit px-2 py-1 rounded-full">
          <TrendingUp size={12} className="text-green-600" />
          <span className="text-green-600">{trend}</span>
        </div>
      )}
    </div>
  );

  const getProgressPercent = (status: Assignment['status']) => {
    switch (status) {
      case 'proposal_accepted':
        return 20;
      case 'in_progress':
      case 'assigned':
        return 40;
      case 'submission_pending':
        return 55;
      case 'revision_requested':
        return 50;
      case 'submitted':
        return 80;
      case 'completed':
        return 100;
      case 'overdue':
        return 65;
      default:
        return 10;
    }
  };

  const ProjectCard = ({ assignment }: { assignment: Assignment }) => {
    const progress = getProgressPercent(assignment.status);
    return (
      <div className="bg-white rounded-[2rem] p-5 sm:p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start gap-2 mb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
              {assignment.title.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h4 className="line-clamp-2 break-words font-bold text-gray-900">{assignment.title}</h4>
              <p className="truncate text-xs text-gray-500">{assignment.subject}</p>
            </div>
          </div>
          <button className="shrink-0 p-1 text-gray-400 hover:text-gray-600">
            <MoreVertical size={18} />
          </button>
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
          <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${progress}%` }}></div>
        </div>
        <div className="flex justify-between items-center text-xs text-gray-500">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
      </div>
    );
  };

  return (
    // Layout follows the width this panel actually gets (container queries),
    // since the sidebar and calendar take part of the screen.
    <div className="@container bg-gray-50 py-2 sm:p-4 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col @xl:flex-row justify-between items-start @xl:items-center mb-6 sm:mb-8 gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="break-words text-gray-500">Welcome back, {user?.name}</p>
          </div>
          <div className="flex items-center gap-3">
            <button className="p-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50">
              <Search size={20} className="text-gray-500" />
            </button>
            <button className="p-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50">
              <Filter size={20} className="text-gray-500" />
            </button>
          </div>
        </div>

        {/* Ongoing Projects Section */}
        <div className="mb-10">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-gray-900">Ongoing Projects</h2>
            <button className="text-sm font-medium text-gray-500 hover:text-gray-900 flex items-center gap-1">
              View All <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 @xl:grid-cols-2 @5xl:grid-cols-3 gap-4 sm:gap-6">
            {/* Stat Card as a summary */}
            <StatCard
              title="Active Projects"
              value={`${ongoingProjects.length}`}
              subtitle={`Active budget ${formatAmount(activeBudgetTotal)}`}
              colorClass="bg-[#E3F2FD]"
              iconClass="bg-blue-500 text-blue-500"
              trend={ongoingProjects.length > 0 ? 'Active now' : undefined}
            />

            {/* Dynamic Project Cards */}
            {ongoingProjects.slice(0, 2).map((assignment) => (
              <ProjectCard key={assignment._id} assignment={assignment} />
            ))}

            {(ongoingLoading || availableLoading) && ongoingProjects.length === 0 && (
              <div className="col-span-1 @xl:col-span-2 flex flex-col items-center justify-center p-8 bg-white rounded-[2rem] border border-dashed border-gray-200">
                <div className="text-sm text-gray-500">Loading projects...</div>
              </div>
            )}

            {!ongoingLoading && ongoingProjects.length === 0 && (
              <div className="col-span-1 @xl:col-span-2 flex flex-col items-center justify-center p-8 text-center bg-white rounded-[2rem] border border-dashed border-gray-300">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-3">
                  <Briefcase className="text-gray-400" />
                </div>
                <p className="text-gray-500 font-medium">No ongoing projects</p>
                <p className="text-sm text-gray-400">
                  Start bidding on assignments to get simplified!
                </p>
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
            <div className="flex gap-2">
              <button className="px-4 py-2 bg-black text-white rounded-xl text-sm font-medium">
                Top Gainers
              </button>
              <button className="px-4 py-2 bg-white text-gray-600 border border-gray-200 rounded-xl text-sm font-medium">
                Recent
              </button>
            </div>
          </div>

          <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden">
            {/* Narrow panels (phones, tablets): one row per assignment, no sideways scrolling. */}
            <ul className="divide-y divide-gray-100 @2xl:hidden">
              {availableAssignments.slice(0, 10).map((assignment) => (
                <li key={assignment._id}>
                  <Link
                    href={`/user/assignments/view-details/${assignment._id}`}
                    className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-gray-50"
                  >
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs group-hover:bg-black group-hover:text-white transition-colors">
                      {assignment.title.substring(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 break-words text-sm font-bold text-gray-900">
                        {assignment.title}
                      </div>
                      <div className="truncate text-xs text-gray-500">
                        {assignment.subject} · {assignment.priority} Priority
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
                    <ArrowUpRight size={20} className="shrink-0 text-gray-400 group-hover:text-black" />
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
                    <tr key={assignment._id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-4 @4xl:px-6 py-4">
                        <div className="flex min-w-[12rem] items-center gap-3">
                          <div className="w-10 h-10 shrink-0 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs group-hover:bg-black group-hover:text-white transition-colors">
                            {assignment.title.substring(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="line-clamp-2 break-words text-sm font-bold text-gray-900">
                              {assignment.title}
                            </div>
                            <div className="text-xs text-gray-500">
                              {assignment.priority} Priority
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
                          className="text-gray-400 hover:text-black transition-colors inline-block"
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
