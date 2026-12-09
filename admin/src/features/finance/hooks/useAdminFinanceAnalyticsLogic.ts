import { useMemo } from 'react';
import useSWR from 'swr';
import { adminApi } from '@/lib/adminApi';

export const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export const buildMonthSeries = (months: number) => {
  const series: string[] = [];
  const today = new Date();
  for (let i = months - 1; i >= 0; i -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
    series.push(monthKey(date));
  }
  return series;
};

export const monthLabel = (key: string) => {
  const [year, month] = key.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleString('en-US', { month: 'short', year: 'numeric' });
};

const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

// Charts are built from server totals over every completed transaction; they
// used to add up only the newest 200 rows and disagreed with the finance
// summary (M17). Months are grouped in the admin's time zone.
export const useAdminFinanceAnalyticsLogic = () => {
  const timezone = useMemo(() => browserTimeZone(), []);
  const { data, error, isLoading } = useSWR(['admin-finance-analytics', timezone], () =>
    adminApi.finance.getAnalytics({ timezone })
  );

  const analytics = data?.data;
  const monthly = useMemo(() => analytics?.monthly ?? [], [analytics?.monthly]);

  const monthlyRevenue = useMemo(
    () =>
      monthly
        .filter((entry) => entry.platformFee > 0)
        .map((entry) => ({ month: monthLabel(entry.month), amount: entry.platformFee })),
    [monthly]
  );

  const typeBreakdown = useMemo(
    () => (analytics?.byType ?? []).map(({ type, amount }) => ({ type, amount })),
    [analytics?.byType]
  );

  const escrowTrend = useMemo(() => {
    const months = buildMonthSeries(12);
    const firstShown = months[0];
    const byMonth = new Map(monthly.map((entry) => [entry.month, entry]));

    // Start from everything before the 12 months shown, so the line does not
    // begin at zero when there is older history.
    let escrowBalance = 0;
    let revenueTotal = 0;
    for (const entry of monthly) {
      if (entry.month >= firstShown) continue;
      escrowBalance += entry.escrowHold - entry.escrowRelease - entry.refund;
      revenueTotal += entry.platformFee;
    }

    const points: { month: string; escrow: number; revenue: number }[] = [];
    for (const key of months) {
      const entry = byMonth.get(key);
      if (entry) {
        escrowBalance += entry.escrowHold - entry.escrowRelease - entry.refund;
        revenueTotal += entry.platformFee;
      }
      points.push({
        month: monthLabel(key),
        // Escrow is student money held for assignments; platform revenue is
        // the fees the platform has earned. They are separate, so neither is
        // taken off the other.
        escrow: Math.max(0, escrowBalance),
        revenue: Math.max(0, revenueTotal),
      });
    }
    return points;
  }, [monthly]);

  const topTutors = useMemo(
    () => (analytics?.topTutors ?? []).map(({ name, amount }) => ({ name, amount })),
    [analytics?.topTutors]
  );

  return {
    monthlyRevenue,
    typeBreakdown,
    escrowTrend,
    topTutors,
    isLoading,
    error,
  };
};
