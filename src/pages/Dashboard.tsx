import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Plus,
  Quote,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { activityService, authService, dashboardService } from '../services/services';
import type { Activity, DashboardSummary, Goal, WeeklyProgressDay } from '../types';
import {
  formatFullDate,
  formatMonthDay,
  formatNumber,
  formatPercent,
  getTimeOfDayGreeting,
} from '../utils/formatters';

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [weekly, setWeekly] = useState<WeeklyProgressDay[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [todayActs, setTodayActs] = useState<Activity[]>([]);
  const [upcomingActs, setUpcomingActs] = useState<Activity[]>([]);
  const [activeTab, setActiveTab] = useState<'today' | 'pending' | 'completed' | 'upcoming'>('today');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const [sumData, weekData, goalData, actData] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getWeeklyProgress(),
        dashboardService.getGoalProgress(),
        dashboardService.getTodayActivities(),
      ]);
      setSummary(sumData);
      setWeekly(weekData.days);
      setGoals(goalData.goals);
      setTodayActs(actData.today);
      setUpcomingActs(actData.upcoming);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleToggleActivity = async (activity: Activity) => {
    setTogglingId(activity.id);
    try {
      if (activity.status === 'Pending') {
        const res = await activityService.markComplete(activity.id);
        showToast('Activity completed', {
          description: `+${res.xpAwarded} XP earned for "${activity.name}".`,
        });
        notifyAchievements(res.unlockedAchievements);
      } else {
        await activityService.markPending(activity.id);
        showToast('Moved back to pending', { variant: 'info' });
      }
      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err, 'Could not update activity.'), { variant: 'error' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSeedStarter = async () => {
    setSeeding(true);
    try {
      await authService.seedSampleData();
      showToast('Starter workspace loaded', {
        description: 'Sample goals, daily activities, habits, and reflections are ready to explore.',
      });
      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    } finally {
      setSeeding(false);
    }
  };

  const firstName = user?.fullName?.split(' ')[0] ?? 'there';
  const greeting = getTimeOfDayGreeting();
  const formattedToday = formatFullDate(new Date());

  const displayedActivities =
    activeTab === 'today'
      ? todayActs
      : activeTab === 'pending'
        ? todayActs.filter((a) => a.status === 'Pending')
        : activeTab === 'completed'
          ? todayActs.filter((a) => a.status === 'Completed')
          : upcomingActs;

  const isBrandNewWorkspace =
    !loading &&
    summary &&
    summary.activeGoals === 0 &&
    summary.completedGoals === 0 &&
    summary.totalToday === 0 &&
    upcomingActs.length === 0;

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 bg-white border border-[#E2E8F0] rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white border border-[#E2E8F0] rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 bg-white border border-[#E2E8F0] rounded-xl" />
          <div className="lg:col-span-5 h-80 bg-white border border-[#E2E8F0] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#64748B]">{formattedToday}</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E293B] mt-1">
            {greeting}, {firstName}! Ready to improve yourself today?
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/activities?new=1')}
            className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Activity</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/goals?new=1')}
            className="h-10 px-4 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            New Goal
          </button>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-[#DC2626] flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadDashboard}
            className="text-xs font-semibold underline hover:no-underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Helpful Onboarding Prompt for Brand-New Empty Accounts */}
      {isBrandNewWorkspace && (
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">
              Welcome to your personal growth workspace
            </h2>
            <p className="text-sm text-[#64748B] mt-1 max-w-2xl">
              Start by creating your first goal and daily activity, or load a starter set of goals, habits, and reflections to see analytics right away.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSeedStarter}
              disabled={seeding}
              className="h-10 px-4 bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4F46E5] text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Loading...' : 'Load Starter Data'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Top 4 Summary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Key Metrics">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#64748B]">Active Goals</span>
            <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-3xl font-bold font-mono tabular-nums text-[#1E293B]">
              {formatNumber(summary?.activeGoals ?? 0)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {formatNumber(summary?.completedGoals ?? 0)} completed overall
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#64748B]">Completed Today</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#16A34A] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-3xl font-bold font-mono tabular-nums text-[#1E293B]">
              {formatNumber(summary?.completedToday ?? 0)}
              <span className="text-base font-normal text-[#64748B]">
                {' '}
                / {formatNumber(summary?.totalToday ?? 0)}
              </span>
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Daily activities finished today
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#64748B]">Today&apos;s Productivity</span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-[#6366F1] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-3xl font-bold font-mono tabular-nums text-[#1E293B]">
              {formatPercent(summary?.todayProductivity ?? 0)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Completion rate for scheduled tasks
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#64748B]">Current Streak</span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-[#F59E0B] flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-3xl font-bold font-mono tabular-nums text-[#1E293B]">
              {formatNumber(summary?.currentStreak ?? 0)}
              <span className="text-base font-normal text-[#64748B]"> days</span>
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Longest streak: {formatNumber(summary?.longestStreak ?? 0)} days
            </p>
          </div>
        </div>
      </section>

      {/* Middle 2-Column Section: Weekly Productivity + Goal Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Weekly Productivity Chart */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">Weekly Productivity</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Completed versus pending daily activities over the past 7 days
              </p>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] flex items-center gap-1 whitespace-nowrap"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-5 text-xs text-[#64748B] mb-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#4F46E5]" />
              Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#E2E8F0]" />
              Pending
            </span>
          </div>

          <div className="flex-1 min-h-[250px] w-full">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={weekly} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                />
                <Bar dataKey="completed" name="Completed" stackId="a" fill="#4F46E5" radius={[0, 0, 4, 4]} maxBarSize={36} />
                <Bar dataKey="pending" name="Pending" stackId="a" fill="#E2E8F0" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Active Goal Progress */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">Goal Progress</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Active goals &amp; upcoming deadlines</p>
            </div>
            <Link
              to="/goals"
              className="text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] flex items-center gap-1 whitespace-nowrap"
            >
              <span>All Goals</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {goals.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <Target className="w-8 h-8 text-[#CBD5E1] mb-3" />
              <p className="text-sm font-medium text-[#1E293B]">No active goals yet</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-xs">
                Set a meaningful long-term goal and break it down into milestones and daily activities.
              </p>
              <button
                type="button"
                onClick={() => navigate('/goals?new=1')}
                className="mt-4 h-9 px-4 bg-[#4F46E5] text-white text-xs font-semibold rounded-lg hover:bg-[#4338CA] transition-colors"
              >
                Create First Goal
              </button>
            </div>
          ) : (
            <div className="space-y-5 flex-1">
              {goals.slice(0, 4).map((goal) => (
                <div
                  key={goal.id}
                  onClick={() => navigate(`/goals?selected=${goal.id}`)}
                  className="cursor-pointer group"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#1E293B] group-hover:text-[#4F46E5] transition-colors truncate">
                      {goal.title}
                    </h3>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#1E293B] shrink-0">
                      {formatPercent(goal.progress)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#64748B] mt-1">
                    <span>{goal.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Due {formatMonthDay(goal.targetDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        goal.remainingDays < 0
                          ? 'text-[#EF4444] font-medium'
                          : goal.remainingDays <= 7
                            ? 'text-[#F59E0B] font-medium'
                            : ''
                      }
                    >
                      {goal.remainingDays < 0
                        ? `${Math.abs(goal.remainingDays)}d past target`
                        : `${goal.remainingDays}d left`}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, goal.progress)}%`,
                        backgroundColor: goal.progress >= 100 ? '#16A34A' : '#4F46E5',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Bottom Section: Today's Activities + Achievements & Daily Quote */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Activities List */}
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">Daily Activities</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Check off small steps to update your goal progress and streak
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg self-start">
              {(
                [
                  { id: 'today', label: `Today (${todayActs.length})` },
                  {
                    id: 'pending',
                    label: `Pending (${todayActs.filter((a) => a.status === 'Pending').length})`,
                  },
                  {
                    id: 'completed',
                    label: `Done (${todayActs.filter((a) => a.status === 'Completed').length})`,
                  },
                  { id: 'upcoming', label: `Upcoming (${upcomingActs.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {displayedActivities.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2.5" />
              <p className="text-sm font-medium text-[#1E293B]">
                {activeTab === 'pending'
                  ? 'All scheduled activities for today are completed!'
                  : activeTab === 'upcoming'
                    ? 'No upcoming activities scheduled yet.'
                    : 'No activities in this view.'}
              </p>
              <button
                type="button"
                onClick={() => navigate('/activities?new=1')}
                className="mt-3 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA]"
              >
                + Schedule a daily activity
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {displayedActivities.map((act) => {
                const done = act.status === 'Completed';
                return (
                  <li
                    key={act.id}
                    className="py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] -mx-3 px-3 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={togglingId === act.id}
                        onClick={() => handleToggleActivity(act)}
                        aria-label={done ? `Mark ${act.name} as pending` : `Mark ${act.name} as completed`}
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-[#16A34A] border-[#16A34A] text-white'
                            : 'bg-white border-[#CBD5E1] hover:border-[#4F46E5]'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            done ? 'line-through text-[#94A3B8]' : 'text-[#1E293B]'
                          }`}
                        >
                          {act.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] mt-0.5">
                          <span>{act.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3 h-3" />
                            {act.estimatedDuration}m
                          </span>
                          {act.goalTitle && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#4F46E5] truncate max-w-[180px]">{act.goalTitle}</span>
                            </>
                          )}
                          {activeTab === 'upcoming' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatMonthDay(act.scheduledDate)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        act.priority === 'High'
                          ? 'text-[#EF4444]'
                          : act.priority === 'Medium'
                            ? 'text-[#F59E0B]'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {act.priority}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="pt-4 mt-2 border-t border-[#F1F5F9] flex items-center justify-between">
            <span className="text-xs text-[#64748B]">
              Each completed activity awards <strong className="text-[#1E293B]">+25 XP</strong>
            </span>
            <Link
              to="/activities"
              className="text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] flex items-center gap-1"
            >
              <span>Manage All Activities</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Right Stack: Daily Quote + Recent Achievements */}
        <div className="lg:col-span-4 space-y-6">
          {/* Motivational Quote */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#4F46E5] mb-3">
              <Quote className="w-4 h-4" />
              <span>Daily Reflection</span>
            </div>
            <blockquote className="text-base font-medium text-[#1E293B] leading-relaxed">
              &ldquo;{summary?.dailyQuote?.text ?? 'Small steps every day. Big achievements over time.'}&rdquo;
            </blockquote>
            <p className="text-xs text-[#64748B] mt-3">
              — {summary?.dailyQuote?.author ?? 'LevelUp Philosophy'}
            </p>
          </div>

          {/* Recent Achievements & XP Progress */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#1E293B]">Recent Achievements</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Level {summary?.level ?? 1} · {formatNumber(summary?.xpNeededForNext ?? 250)} XP to next level
                </p>
              </div>
              <Award className="w-5 h-5 text-[#F59E0B]" />
            </div>

            {summary && summary.recentAchievements.length > 0 ? (
              <ul className="divide-y divide-[#F1F5F9]">
                {summary.recentAchievements.map((ach) => (
                  <li key={ach.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1E293B]">{ach.name}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{ach.description}</p>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-medium text-[#16A34A] whitespace-nowrap">
                      +{ach.xpReward} XP
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#64748B] leading-relaxed">
                Complete your first daily activity, focus session, or goal milestone to unlock badges and earn bonus XP.
              </p>
            )}

            <Link
              to="/settings"
              className="mt-4 pt-3 border-t border-[#F1F5F9] text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] flex items-center justify-between"
            >
              <span>View all badges &amp; rewards</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
