import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Flame, Target, TrendingUp } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { analyticsService } from '../services/services';
import { formatNumber, formatPercent } from '../utils/formatters';

interface AnalyticsPayload {
  daily: {
    date: string;
    total: number;
    completed: number;
    pending: number;
    productivity: number;
    completedMinutes: number;
  };
  weekly: {
    totalCompleted: number;
    totalPending: number;
    weeklyProductivity: number;
    series: Array<{ date: string; label: string; completed: number; pending: number; productivity: number }>;
  };
  monthly: {
    rangeDays: number;
    totalCompleted: number;
    totalPending: number;
    monthlyProductivity: number;
    averageCompletionPercentage: number;
    series: Array<{ date: string; shortDate: string; completed: number; pending: number; productivity: number }>;
  };
  goals: {
    totalGoals: number;
    completedGoals: number;
    inProgressGoals: number;
    notStartedGoals: number;
    onHoldGoals: number;
    goals: Array<{ id: number; title: string; category: string; status: string; progress: number }>;
  };
  habits: {
    totalHabits: number;
    completionRate: number;
    currentStreak: number;
    longestStreak: number;
    consistencySeries: Array<{ date: string; shortDate: string; completed: number; scheduled: number; consistency: number }>;
  };
}

const RANGE_OPTIONS = [
  { value: 7, label: '7 Days' },
  { value: 14, label: '14 Days' },
  { value: 30, label: '30 Days' },
  { value: 90, label: '90 Days' },
];

export default function Analytics() {
  const { showToast } = useToast();
  const [range, setRange] = useState(30);
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await analyticsService.getAll(range);
      setData(res);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load analytics.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [range, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const pieData = data
    ? [
        { name: 'Completed', value: data.monthly.totalCompleted, color: '#16A34A' },
        { name: 'Pending', value: data.monthly.totalPending, color: '#E2E8F0' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header + Date Range Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Progress Analytics</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Real-time trends calculated directly from your completed activities, goals, and habits.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg self-start sm:self-auto">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                range === opt.value
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading || !data ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 bg-white border border-[#E2E8F0] rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-80 bg-white border border-[#E2E8F0] rounded-xl" />
            <div className="h-80 bg-white border border-[#E2E8F0] rounded-xl" />
          </div>
        </div>
      ) : (
        <>
          {/* Productivity, Goal & Habit KPI Summary */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Daily / Weekly / Period</span>
                <TrendingUp className="w-4 h-4 text-[#4F46E5]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#1E293B] mt-3">
                {formatPercent(data.monthly.monthlyProductivity)}
              </p>
              <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                Today {formatPercent(data.daily.productivity)} · 7d {formatPercent(data.weekly.weeklyProductivity)}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Activities ({range}d)</span>
                <BarChart3 className="w-4 h-4 text-[#16A34A]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#1E293B] mt-3">
                {formatNumber(data.monthly.totalCompleted)}{' '}
                <span className="text-sm font-normal text-[#64748B]">done</span>
              </p>
              <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                {formatNumber(data.monthly.totalPending)} pending · Avg day {formatPercent(data.monthly.averageCompletionPercentage)}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Goals Overview</span>
                <Target className="w-4 h-4 text-[#6366F1]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#1E293B] mt-3">
                {formatNumber(data.goals.completedGoals)}{' '}
                <span className="text-sm font-normal text-[#64748B]">/ {formatNumber(data.goals.totalGoals)}</span>
              </p>
              <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                {formatNumber(data.goals.inProgressGoals)} currently in progress
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">Habit Consistency</span>
                <Flame className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#1E293B] mt-3">
                {formatPercent(data.habits.completionRate)}
              </p>
              <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                Current best {data.habits.currentStreak}d · Longest {data.habits.longestStreak}d
              </p>
            </div>
          </section>

          {/* Row 1: Weekly Bar Chart + Monthly Productivity Line Chart */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#1E293B]">Weekly Activity Breakdown</h2>
              <p className="text-xs text-[#64748B] mt-0.5 mb-5">
                Completed vs. pending tasks across the last 7 days
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weekly.series} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="completed" name="Completed" fill="#4F46E5" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="pending" name="Pending" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#1E293B]">
                Productivity Trend ({range} Days)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 mb-5">
                Daily completion percentage across your selected date range
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthly.series} margin={{ top: 5, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis dataKey="shortDate" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} minTickGap={16} />
                    <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip
                      formatter={(val: unknown) => [`${val}%`, 'Productivity']}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="productivity"
                      name="Productivity"
                      stroke="#4F46E5"
                      strokeWidth={2.2}
                      dot={{ r: 2.5, fill: '#4F46E5' }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Row 2: Goal Progress Chart + Completed vs Pending Chart */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#1E293B]">Goal Progress Comparison</h2>
              <p className="text-xs text-[#64748B] mt-0.5 mb-5">
                Individual completion percentage for each goal
              </p>
              {data.goals.goals.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-[#64748B]">
                  Create goals to view goal-wise progress analytics.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={data.goals.goals.slice(0, 6)}
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                      <YAxis
                        type="category"
                        dataKey="title"
                        width={140}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#1E293B', fontSize: 12 }}
                        tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
                      />
                      <Tooltip
                        formatter={(val: unknown) => [`${val}%`, 'Progress']}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="progress" fill="#6366F1" radius={[0, 6, 6, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col">
              <h2 className="text-base font-semibold text-[#1E293B]">Completed vs. Pending</h2>
              <p className="text-xs text-[#64748B] mt-0.5 mb-4">
                Activity completion ratio over the last {range} days
              </p>
              {data.monthly.totalCompleted + data.monthly.totalPending === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-[#64748B]">
                  No activities scheduled during this period.
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {pieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            borderColor: '#E2E8F0',
                            borderRadius: '10px',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center gap-6 text-xs text-[#1E293B] mt-2">
                    <span className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
                      Completed: {formatNumber(data.monthly.totalCompleted)}
                    </span>
                    <span className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E2E8F0]" />
                      Pending: {formatNumber(data.monthly.totalPending)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Row 3: Habit Consistency Chart */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <h2 className="text-base font-semibold text-[#1E293B]">Habit Consistency Over Time</h2>
            <p className="text-xs text-[#64748B] mt-0.5 mb-5">
              Percentage of scheduled habits completed each day over the last {range} days
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.habits.consistencySeries}
                  margin={{ top: 5, right: 12, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="shortDate" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} minTickGap={16} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                  <Tooltip
                    formatter={(val: unknown) => [`${val}%`, 'Habit Consistency']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="consistency"
                    stroke="#16A34A"
                    strokeWidth={2}
                    fill="#16A34A"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
