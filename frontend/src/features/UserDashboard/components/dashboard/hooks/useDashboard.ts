import { useMemo } from 'react';
import { useGetAssignmentsQuery, useGetAssignmentStatsQuery } from '@/lib/services/assignments';

// The dashboard lists up to this many recent assignments in its sections; the
// counts at the top come from the server and cover every assignment.
const DASHBOARD_LIST_LIMIT = 100;
import { useGetLatestSubmissionStatusByAssignmentsQuery } from '@/lib/services/submissions';
import { skipToken } from '@reduxjs/toolkit/query';

export function useDashboard() {
  const { data: assignmentsData, isLoading } = useGetAssignmentsQuery({
    limit: DASHBOARD_LIST_LIMIT,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
  });
  const { data: statsData } = useGetAssignmentStatsQuery();

  const statusCounts = useMemo(() => {
    const breakdown = statsData?.data?.statusBreakdown;
    if (!Array.isArray(breakdown)) return undefined;
    return breakdown.reduce<Record<string, number>>((acc, entry) => {
      acc[entry._id] = entry.count;
      return acc;
    }, {});
  }, [statsData]);

  const assignments = useMemo(() => assignmentsData?.data || [], [assignmentsData?.data]);

  const assignmentIds = useMemo(() => assignments.map((a) => a._id), [assignments]);

  const { data: latestStatusesData } = useGetLatestSubmissionStatusByAssignmentsQuery(
    assignmentIds.length ? { assignmentIds } : skipToken
  );

  const latestStatuses = latestStatusesData?.data || {};

  const ongoingAssignments = assignments.filter((a) =>
    ['assigned', 'submitted', 'in_progress', 'submission_pending', 'revision_requested'].includes(
      a.status
    )
  );

  const completedAssignments = assignments.filter((a) => a.status === 'completed');

  const pendingAssignments = assignments.filter((a) =>
    ['pending', 'draft', 'created', 'proposal_received', 'proposal_accepted'].includes(a.status)
  );

  return {
    assignments,
    statusCounts,
    ongoingAssignments,
    completedAssignments,
    pendingAssignments,
    latestStatuses,
    isLoading,
  };
}
