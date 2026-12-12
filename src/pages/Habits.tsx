import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Flame,
  Plus,
  Trash2,
  Trophy,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { habitService } from '../services/services';
import {
  GOAL_CATEGORIES,
  type GoalCategory,
  type Habit,
  type HabitFrequency,
  type HabitHistoryDay,
} from '../types';
import { formatMonthDay, formatNumber, formatPercent, getTodayLocalIso, WEEKDAY_SHORT } from '../utils/formatters';

interface HabitFormState {
  name: string;
  description: string;
  category: GoalCategory;
  frequency: HabitFrequency;
  scheduledDays: number[];
  startDate: string;
  targetFrequency: number;
}

const getDefaultHabitForm = (): HabitFormState => ({
  name: '',
  description: '',
  category: 'Personal Development',
  frequency: 'DAILY',
  scheduledDays: [0, 1, 2, 3, 4, 5, 6],
  startDate: getTodayLocalIso(),
  targetFrequency: 7,
});

export default function Habits() {
  const { refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();

  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  // Create/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [form, setForm] = useState<HabitFormState>(getDefaultHabitForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Monthly History Modal
  const [historyHabit, setHistoryHabit] = useState<Habit | null>(null);
  const [historyMonth, setHistoryMonth] = useState(() => getTodayLocalIso().slice(0, 7));
  const [historyDays, setHistoryDays] = useState<HabitHistoryDay[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHabits = useCallback(async () => {
    try {
      const data = await habitService.list();
      setHabits(data.habits);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load habits.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHabits();
  }, [loadHabits]);

  const loadHistory = useCallback(
    async (habitId: number, month: string) => {
      setHistoryLoading(true);
      try {
        const data = await habitService.getHistory(habitId, month);
        setHistoryDays(data.calendar);
        setHistoryHabit(data.habit);
      } catch (err) {
        showToast(extractApiError(err, 'Unable to load monthly calendar.'), { variant: 'error' });
      } finally {
        setHistoryLoading(false);
      }
    },
    [showToast]
  );

  const openCreateModal = () => {
    setEditing(null);
    setForm(getDefaultHabitForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (habit: Habit) => {
    setEditing(habit);
    setForm({
      name: habit.name,
      description: habit.description,
      category: habit.category,
      frequency: habit.frequency,
      scheduledDays: habit.scheduledDays,
      startDate: habit.startDate,
      targetFrequency: habit.targetFrequency,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openMonthlyCalendar = (habit: Habit) => {
    const currentMonth = getTodayLocalIso().slice(0, 7);
    setHistoryHabit(habit);
    setHistoryMonth(currentMonth);
    loadHistory(habit.id, currentMonth);
  };

  const shiftHistoryMonth = (delta: number) => {
    if (!historyHabit) return;
    const [y, m] = historyMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    const nextMonth = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    setHistoryMonth(nextMonth);
    loadHistory(historyHabit.id, nextMonth);
  };

  const handleFrequencyChange = (freq: HabitFrequency) => {
    if (freq === 'DAILY') {
      setForm((f) => ({ ...f, frequency: freq, scheduledDays: [0, 1, 2, 3, 4, 5, 6], targetFrequency: 7 }));
    } else if (freq === 'WEEKDAYS') {
      setForm((f) => ({ ...f, frequency: freq, scheduledDays: [1, 2, 3, 4, 5], targetFrequency: 5 }));
    } else {
      setForm((f) => ({ ...f, frequency: freq }));
    }
  };

  const toggleWeekday = (dow: number) => {
    setForm((f) => {
      const exists = f.scheduledDays.includes(dow);
      const next = exists
        ? f.scheduledDays.filter((d) => d !== dow)
        : [...f.scheduledDays, dow].sort((a, b) => a - b);
      return {
        ...f,
        frequency: 'CUSTOM',
        scheduledDays: next,
        targetFrequency: Math.max(1, next.length),
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError('Habit name cannot be empty.');
      return;
    }
    if (form.scheduledDays.length === 0) {
      setFormError('Select at least one scheduled weekday.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
      };
      if (editing) {
        await habitService.update(editing.id, payload);
        showToast('Habit updated');
      } else {
        await habitService.create(payload);
        showToast('Habit created', { description: 'Stay steady—one scheduled day at a time.' });
      }
      setModalOpen(false);
      await loadHabits();
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save habit.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDate = async (habit: Habit, date: string) => {
    const key = `${habit.id}-${date}`;
    setTogglingKey(key);
    try {
      const res = await habitService.toggleCompletion(habit.id, date);
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? res.habit : h)));
      if (historyHabit?.id === habit.id) {
        await loadHistory(habit.id, historyMonth);
      }
      if (res.completed) {
        showToast(`Logged "${habit.name}"`, { description: '+15 XP earned.' });
        notifyAchievements(res.unlockedAchievements);
      }
      await refreshUser();
    } catch (err) {
      showToast(extractApiError(err, 'Could not toggle habit.'), { variant: 'error' });
    } finally {
      setTogglingKey(null);
    }
  };

  const handleDelete = async (habit: Habit) => {
    try {
      await habitService.remove(habit.id);
      showToast('Habit removed', { variant: 'info' });
      await loadHabits();
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const avgCompletion =
    habits.length > 0
      ? Math.round(habits.reduce((acc, h) => acc + h.completionRate, 0) / habits.length)
      : 0;
  const bestStreak = habits.reduce((m, h) => Math.max(m, h.longestStreak), 0);
  const completedTodayCount = habits.filter((h) => h.completedToday).length;

  const formattedHistoryMonth = (() => {
    const [y, m] = historyMonth.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
      new Date(y, m - 1, 1)
    );
  })();

  const firstDayOffset = historyDays.length > 0 ? historyDays[0].dayOfWeek : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Habit Tracker</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Build positive routines on your schedule. Streaks track scheduled days and encourage steady return.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Habit</span>
        </button>
      </div>

      {/* Top Overview Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Completed Today</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#1E293B] mt-2">
            {formatNumber(completedTodayCount)}{' '}
            <span className="text-sm font-normal text-[#64748B]">/ {formatNumber(habits.length)}</span>
          </p>
          <p className="text-xs text-[#64748B] mt-1">Habits checked in today</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Average Consistency</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#16A34A] mt-2">
            {formatPercent(avgCompletion)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Across all scheduled habit days</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Best Streak</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#F59E0B] mt-2">
            {formatNumber(bestStreak)}{' '}
            <span className="text-sm font-normal text-[#64748B]">days</span>
          </p>
          <p className="text-xs text-[#64748B] mt-1">Longest unbroken scheduled run</p>
        </div>
      </section>

      {/* Habits List with Weekly Calendar */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 bg-white border border-[#E2E8F0] rounded-xl" />
          ))}
        </div>
      ) : habits.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl py-16 px-6 text-center">
          <CalendarCheck className="w-10 h-10 text-[#CBD5E1] mx-auto mb-3" />
          <h2 className="text-base font-semibold text-[#1E293B]">No habits tracked yet</h2>
          <p className="text-sm text-[#64748B] mt-1 max-w-md mx-auto">
            Add daily or weekday habits like &ldquo;Wake up early&rdquo;, &ldquo;Drink water&rdquo;, or &ldquo;Read 15 minutes&rdquo; to track streaks effortlessly.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors"
          >
            Create First Habit
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {habits.map((habit) => (
            <article
              key={habit.id}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
            >
              {/* Left Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[#64748B]">
                      {habit.category} ·{' '}
                      {habit.frequency === 'DAILY'
                        ? 'Every day'
                        : habit.frequency === 'WEEKDAYS'
                          ? 'Weekdays (Mon–Fri)'
                          : habit.scheduledDays.map((d) => WEEKDAY_SHORT[d]).join(', ')}
                    </p>
                    <h2 className="text-base font-semibold text-[#1E293B] mt-0.5">{habit.name}</h2>
                    {habit.description && (
                      <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{habit.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openMonthlyCalendar(habit)}
                      className="h-8 px-2.5 text-xs font-medium text-[#4F46E5] hover:bg-[#EEF2FF] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Monthly</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(habit)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
                      aria-label={`Edit ${habit.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(habit)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EF4444] hover:bg-red-50"
                      aria-label={`Delete ${habit.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Streak & Consistency Stats */}
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1E293B] tabular-nums">
                    <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                    Current Streak: <strong className="font-mono">{habit.currentStreak}d</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#64748B] tabular-nums">
                    <Trophy className="w-3.5 h-3.5 text-[#4F46E5]" />
                    Longest: <strong className="font-mono text-[#1E293B]">{habit.longestStreak}d</strong>
                  </span>
                  <span className="text-[#64748B] tabular-nums">
                    Completion:{' '}
                    <strong className="font-mono text-[#16A34A]">{formatPercent(habit.completionRate)}</strong>
                  </span>
                  {habit.missedDaysThisWeek > 0 && (
                    <span className="text-[#64748B]">
                      {habit.missedDaysThisWeek} skipped this week — keep going today
                    </span>
                  )}
                </div>
              </div>

              {/* Right Weekly Habit Calendar */}
              <div className="shrink-0">
                <p className="text-[11px] font-medium text-[#64748B] mb-2">Last 7 Days</p>
                <div className="grid grid-cols-7 gap-1.5">
                  {habit.weeklyLog.map((day) => {
                    const key = `${habit.id}-${day.date}`;
                    const busy = togglingKey === key;
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-1">
                        <span className="text-[11px] text-[#64748B]">{WEEKDAY_SHORT[day.dayOfWeek]}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleDate(habit, day.date)}
                          title={`${formatMonthDay(day.date)} — ${
                            day.completed
                              ? 'Completed'
                              : day.missed
                                ? 'Missed scheduled day (click to log)'
                                : day.scheduled
                                  ? 'Scheduled (click to complete)'
                                  : 'Rest day (optional)'
                          }`}
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center text-xs font-mono transition-colors ${
                            day.completed
                              ? 'bg-[#16A34A] border-[#16A34A] text-white'
                              : day.missed
                                ? 'bg-amber-50 border-amber-200 text-[#B45309] hover:border-[#4F46E5]'
                                : day.scheduled
                                  ? day.isToday
                                    ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#4F46E5] hover:bg-[#E0E7FF]'
                                    : 'bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#4F46E5]'
                                  : 'bg-[#F8FAFC] border-[#F1F5F9] text-[#CBD5E1] hover:border-[#CBD5E1]'
                          }`}
                        >
                          {day.completed ? (
                            <Check className="w-4 h-4" strokeWidth={2.5} />
                          ) : day.missed ? (
                            <span className="text-[10px] font-semibold">–</span>
                          ) : (
                            <span className="text-[10px]">{day.date.slice(8)}</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Habit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Habit' : 'Create Positive Habit'}
        subtitle="Choose a daily or custom weekday cadence that fits your real routine."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="habit-name" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Habit Name *
            </label>
            <input
              id="habit-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., Drink 2.5L of water"
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="habit-desc" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Description
            </label>
            <textarea
              id="habit-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Keep your cue or tiny rule clear..."
              className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-cat" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Category
              </label>
              <select
                id="habit-cat"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as GoalCategory }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="habit-start" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Start Date
              </label>
              <input
                id="habit-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#1E293B] mb-2">Schedule Frequency</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'DAILY', label: 'Daily' },
                  { id: 'WEEKDAYS', label: 'Weekdays' },
                  { id: 'CUSTOM', label: 'Selected Days' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleFrequencyChange(opt.id)}
                  className={`h-9 text-xs font-medium rounded-lg border transition-colors ${
                    form.frequency === opt.id
                      ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#4F46E5]'
                      : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#1E293B] mb-2">Scheduled Days</span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_SHORT.map((label, idx) => {
                const active = form.scheduledDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                        : 'bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#4F46E5]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 px-4 text-sm font-medium text-[#64748B] hover:text-[#1E293B] border border-[#E2E8F0] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Monthly Habit Calendar Modal */}
      <Modal
        open={Boolean(historyHabit)}
        onClose={() => setHistoryHabit(null)}
        title={historyHabit ? historyHabit.name : 'Monthly Calendar'}
        subtitle="Click any past or current date to toggle completion."
        maxWidthClass="max-w-xl"
      >
        {historyHabit && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftHistoryMonth(-1)}
                className="p-2 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC]"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-[#1E293B]">{formattedHistoryMonth}</span>
              <button
                type="button"
                onClick={() => shiftHistoryMonth(1)}
                className="p-2 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC]"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {historyLoading ? (
              <div className="py-12 text-center text-sm text-[#64748B]">Loading calendar...</div>
            ) : (
              <div>
                <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-[#64748B] mb-2">
                  {WEEKDAY_SHORT.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: firstDayOffset }).map((_, idx) => (
                    <div key={`empty-${idx}`} />
                  ))}
                  {historyDays.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      disabled={day.isFuture}
                      onClick={() => handleToggleDate(historyHabit, day.date)}
                      className={`h-10 rounded-lg border text-xs font-mono tabular-nums flex items-center justify-center transition-colors ${
                        day.completed
                          ? 'bg-[#16A34A] border-[#16A34A] text-white font-semibold'
                          : day.isFuture
                            ? 'bg-[#F8FAFC] border-[#F1F5F9] text-[#CBD5E1] cursor-not-allowed'
                            : day.missed
                              ? 'bg-amber-50 border-amber-200 text-[#B45309] hover:border-[#4F46E5]'
                              : day.isToday
                                ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#4F46E5] font-semibold'
                                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#4F46E5]'
                      }`}
                    >
                      {day.day}
                    </button>
                  ))}
                </div>

                <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#16A34A]" /> Completed
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> Missed scheduled day
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#EEF2FF] border border-[#4F46E5]" /> Today
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
