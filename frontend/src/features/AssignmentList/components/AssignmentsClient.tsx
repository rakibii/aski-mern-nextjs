'use client';

import React, { useState, useMemo } from 'react';
import {
  AlertCircle,
  BookOpen,
  ArrowUpDown,
  Grid,
  List
} from 'lucide-react';
import SendProposalModal from './SendProposalModal';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssignmentsLogic } from '@/lib/hooks/useAssignmentsLogic';
import AssignmentCard from './AssignmentCard';
import { AdvancedFilter, FilterField } from '@/components/common/AdvancedFilter';

export const AssignmentsClient = () => {
  const {
    searchTerm: actualSearchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    priorityFilter,
    setPriorityFilter,
    selectedAssignment,
    isProposalModalOpen,
    currentUser,
    isTutor,
    currency,
    formatAmount,
    loading,
    error,
    refetch,
    assignments,
    latestStatuses,
    statusCounts,
    handleViewDetails,
    handleSendProposal,
    handleProposalModalClose,
    page,
    setPage,
    totalPages,
  } = useAssignmentsLogic();

  const [searchInput, setSearchInput] = useState(actualSearchTerm);
  const [sortOrder, setSortOrder] = useState('newest');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const filterFields: FilterField[] = [
    {
      id: 'priority',
      label: 'Priority',
      type: 'select',
      options: [
        { value: 'urgent', label: 'Urgent' },
        { value: 'high', label: 'High' },
        { value: 'medium', label: 'Medium' },
        { value: 'low', label: 'Low' },
      ],
    },
  ];

  const sortedAssignments = useMemo(() => {
    const sorted = [...assignments];
    if (sortOrder === 'newest') {
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sortOrder === 'oldest') {
      sorted.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (sortOrder === 'deadline_soon') {
      sorted.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
    }
    return sorted;
  }, [assignments, sortOrder]);

  const tabs = [
    { id: 'all', label: 'All', value: 'all', count: statusCounts?.all || 0 },
    { id: 'pending', label: 'Pending', value: 'created,proposal_received,pending,draft', count: statusCounts?.pending || 0 },
    { id: 'approved', label: 'Approved', value: 'proposal_accepted,in_progress,assigned,submission_pending,revision_requested,submitted,overdue', count: statusCounts?.approved || 0 },
    { id: 'rejected', label: 'Rejected', value: 'cancelled,disputed,resolved', count: statusCounts?.rejected || 0 },
    { id: 'paid', label: 'Paid', value: 'completed', count: statusCounts?.paid || 0 },
  ];

  const activeTabId = useMemo(() => {
    if (statusFilter === 'all') return 'all';
    if (statusFilter.includes('created')) return 'pending';
    if (statusFilter.includes('proposal_accepted')) return 'approved';
    if (statusFilter.includes('cancelled')) return 'rejected';
    if (statusFilter === 'completed') return 'paid';
    return 'all';
  }, [statusFilter]);

  const handleTabClick = (value: string) => {
    setStatusFilter(value);
  };

  // Helper to get active page range around current page
  const getPageNumbers = (current: number, total: number) => {
    const range = 2; // Number of pages to show before and after current
    const pages = [];
    for (let i = Math.max(1, current - range); i <= Math.min(total, current + range); i++) {
      pages.push(i);
    }
    return pages;
  };
  const pageNumbers = getPageNumbers(page, totalPages);

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="mx-auto w-full max-w-400 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <Skeleton className="h-10 w-64 rounded-lg" />
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-48 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center p-8 bg-white rounded-2xl shadow-sm border border-red-100 max-w-md">
          <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="h-8 w-8 text-red-500" />
          </div>
          <p className="text-gray-900 font-medium mb-6 text-lg">
            {error && 'data' in error
              ? (error.data as any)?.message || 'Failed to load assignments'
              : 'Failed to load assignments'}
          </p>
          <button
            onClick={() => refetch()}
            className="bg-primary-600 text-white px-6 py-2.5 rounded-xl hover:bg-primary-700 transition-colors font-semibold shadow-sm"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto w-full max-w-400 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1.5 tracking-tight">Assignment Board</h1>
          <p className="text-gray-500 text-sm sm:text-base">Discover and manage assignment opportunities.</p>
        </div>

        {/* Status Tabs: one swipeable row on phones (the fade on the right shows
            there is more), wrapping from 640px. */}
        <div className="no-scrollbar -mx-4 mb-6 flex items-center gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:[mask-image:none]">
          {tabs.map((tab) => {
            const isActive = activeTabId === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.value)}
                aria-pressed={isActive}
                className={`flex shrink-0 items-center gap-2 px-3.5 py-2 border rounded-full text-sm font-semibold transition-all duration-200 outline-none focus-visible:ring-4 focus-visible:ring-primary-500/15
                  ${
                    isActive
                      ? 'bg-primary-600 border-primary-600 text-white shadow-sm shadow-primary-600/20'
                      : 'bg-white border-gray-200 text-gray-600 hover:border-primary-200 hover:text-primary-700'
                  }
                `}
              >
                <span>{tab.label}</span>
                <span
                  className={`min-w-6 h-6 px-1.5 flex items-center justify-center rounded-full text-xs font-bold transition-all duration-200
                    ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}
                  `}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
          {/* Lets the last tab scroll clear of the fade. */}
          <span aria-hidden="true" className="w-8 shrink-0 sm:hidden" />
        </div>

        <div className="mb-6">
          <AdvancedFilter
            searchPlaceholder="Search assignments by title or topics..."
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            onSearchSubmit={() => setSearchTerm(searchInput)}
            fields={filterFields}
            filterValues={{
              priority: priorityFilter,
            }}
            onFilterChange={(id, value) => {
              if (id === 'priority') setPriorityFilter(value);
            }}
            onReset={() => {
              setSearchInput('');
              setSearchTerm('');
              setStatusFilter('all');
              setPriorityFilter('all');
            }}
            onApply={() => setSearchTerm(searchInput)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <p className="whitespace-nowrap text-sm font-medium text-gray-500">
            Showing <span className="text-gray-900 font-bold">{assignments.length}</span> assignments
          </p>

          <div className="flex items-center gap-3">
            {/* View Mode Switcher */}
            <div className="flex items-center gap-1 bg-white border border-gray-200 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:text-gray-900'}`}
                title="List View"
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
              >
                <List size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:text-gray-900'}`}
                title="Grid View"
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
              >
                <Grid size={16} />
              </button>
            </div>

            {/* Sorting */}
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap text-sm text-gray-500 font-medium hidden sm:inline">Sort by:</span>
              <div className="relative">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  aria-label="Sort assignments"
                  className="h-9 pl-3 pr-8 bg-white border border-gray-200 rounded-xl focus:ring-4 focus:ring-primary-500/15 focus:border-primary-500 transition-all outline-none text-sm text-gray-700 font-medium appearance-none cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="deadline_soon">Deadline: Ending Soon</option>
                </select>
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Layout list or grid */}
        <div className="@container">
        <div className={viewMode === 'grid' ? "grid grid-cols-1 gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3 sm:gap-6" : "space-y-4"}>
          {sortedAssignments.length === 0 ? (
            <div className={`bg-white rounded-2xl px-6 py-12 sm:p-16 shadow-sm border border-gray-100 text-center ${viewMode === 'grid' ? 'col-span-full' : ''}`}>
              <div className="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-5">
                <BookOpen className="h-8 w-8 text-primary-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">No assignments found</h3>
              <p className="text-gray-500 max-w-md mx-auto">
                {actualSearchTerm || statusFilter !== 'all' || priorityFilter !== 'all'
                  ? 'We couldn\'t find any assignments matching your current filters. Try adjusting them for better results.'
                  : 'There are no assignments available right now. Check back later!'}
              </p>
              {(actualSearchTerm || statusFilter !== 'all' || priorityFilter !== 'all') && (
                <button 
                  onClick={() => {
                    setSearchTerm('');
                    setSearchInput('');
                    setStatusFilter('all');
                    setPriorityFilter('all');
                  }}
                  className="mt-6 text-primary-700 font-semibold hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            sortedAssignments.map((assignment) => (
              <AssignmentCard
                key={assignment._id}
                assignment={assignment}
                latestStatus={latestStatuses[assignment._id]}
                isTutor={isTutor}
                currentUser={currentUser}
                formatAmount={formatAmount}
                handleViewDetails={handleViewDetails}
                handleSendProposal={handleSendProposal}
                viewMode={viewMode}
              />
            ))
          )}
        </div>
        </div>

        {/* Pagination buttons */}
        {!loading && !error && totalPages > 1 && (
          <div className="flex items-center justify-center gap-1.5 mt-10">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(1)}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
              title="First Page"
            >
              &laquo;
            </button>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 h-9 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Prev
            </button>

            {pageNumbers.map((pageNum) => {
              const isCurrent = pageNum === page;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setPage(pageNum)}
                  className={`w-9 h-9 flex items-center justify-center rounded-lg text-xs font-bold transition-all duration-200 ${
                    isCurrent
                      ? 'bg-primary-600 text-white shadow-sm shadow-primary-600/20'
                      : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 h-9 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Next
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(totalPages)}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
              title="Last Page"
            >
              &raquo;
            </button>
          </div>
        )}
      </div>

      {selectedAssignment && (
        <SendProposalModal
          isOpen={isProposalModalOpen}
          onClose={handleProposalModalClose}
          assignment={selectedAssignment}
          currency={currency}
        />
      )}
    </div>
  );
};

export default AssignmentsClient;
