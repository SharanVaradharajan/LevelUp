import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { activityService, goalService } from '../services/services';
import {
  GOAL_CATEGORIES,
  PRIORITIES,
  type Activity,
  type Goal,
  type GoalCategory,
  type Priority,
} from '../types';
import { formatPercent, formatShortDate, formatTimeFromIso, getTodayLocalIso } from '../utils/formatters';

interface ActivityFormState {
  name: string;
  description: string;
  goalId: string;
  category: GoalCategory;
  scheduledDate: string;
  estimatedDuration: string;
  priority: Priority;
}

const getDefaultActivityForm = (defaultDate: string): ActivityFormState => ({
  name: '',
  description: '',
  goalId: '',
  category: 'Personal Development',
  scheduledDate: defaultDate,
  estimatedDuration: '30',
  priority: 'Medium',
});

const PAGE_SIZE = 10;

export default function Activities() {
  const { refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activities, setActivities] = useState<Activity[]>([]);
  const [summary, setSummary] = useState({ total: 0, completed: 0, pending: 0, completionPercentage: 0 });
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [dateFilter, setDateFilter] = useState(getTodayLocalIso());
  const [showAllDates, setShowAllDates] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [page, setPage] = useState(1);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState<ActivityFormState>(() => getDefaultActivityForm(getTodayLocalIso()));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const loadActivities = useCallback(async () => {
    try {
      const data = await activityService.list({
        date: showAllDates ? undefined : dateFilter,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        search: search.trim() || undefined,
      });
      setActivities(data.activities);
      setSummary(data.summary);
      setPage(1);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load activities.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [dateFilter, showAllDates, categoryFilter, statusFilter, search, showToast]);

  useEffect(() => {
    goalService
      .list()
      .then((res) => setGoals(res.goals))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreateModal();
      setSearchParams({}, { replace: true });
    } else if (searchParams.get('search')) {
      setShowAllDates(true);
      setSearch(searchParams.get('search') ?? '');
    }
  }, [searchParams, setSearchParams]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(getDefaultActivityForm(showAllDates ? getTodayLocalIso() : dateFilter));
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (act: Activity) => {
    setEditing(act);
    setForm({
      name: act.name,
      description: act.description,
      goalId: act.goalId ? String(act.goalId) : '',
      category: act.category,
      scheduledDate: act.scheduledDate,
      estimatedDuration: String(act.estimatedDuration),
      priority: act.priority,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const durationNum = Number(form.estimatedDuration);

    if (!form.name.trim()) {
      setFormError('Activity name cannot be empty.');
      return;
    }
    if (!Number.isFinite(durationNum) || durationNum <= 0 || durationNum > 720) {
      setFormError('Estimated duration must be between 1 and 720 minutes.');
      return;
    }
    if (!form.scheduledDate) {
      setFormError('Please select a valid scheduled date.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        goalId: form.goalId ? Number(form.goalId) : null,
        category: form.category,
        scheduledDate: form.scheduledDate,
        estimatedDuration: Math.round(durationNum),
        priority: form.priority,
      };

      if (editing) {
        await activityService.update(editing.id, payload);
        showToast('Activity updated');
      } else {
        await activityService.create(payload);
        showToast('Activity added', { description: `Scheduled for ${formatShortDate(payload.scheduledDate)}.` });
      }
      setModalOpen(false);
      await loadActivities();
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save activity.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (act: Activity) => {
    setTogglingId(act.id);
    try {
      if (act.status === 'Pending') {
        const res = await activityService.markComplete(act.id);
        showToast('Activity completed', {
          description: `+${res.xpAwarded} XP earned. Progress and streak updated.`,
        });
        notifyAchievements(res.unlockedAchievements);
      } else {
        await activityService.markPending(act.id);
        showToast('Marked as pending', { variant: 'info' });
      }
      await Promise.all([loadActivities(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err, 'Could not update activity status.'), { variant: 'error' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (act: Activity) => {
    try {
      await activityService.remove(act.id);
      showToast('Activity deleted', { variant: 'info' });
      await loadActivities();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to delete activity.'), { variant: 'error' });
    }
  };

  const totalPages = Math.max(1, Math.ceil(activities.length / PAGE_SIZE));
  const paginated = activities.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Daily Activities</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Break big goals into small, focused daily steps and track completion effortlessly.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Activity</span>
        </button>
      </div>

      {/* Completion Summary Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-sm font-semibold text-[#1E293B]">
              {showAllDates ? 'Filtered Activities Progress' : `Progress for ${formatShortDate(dateFilter)}`}
            </p>
            <p className="text-xs text-[#64748B] tabular-nums">
              {summary.completed} completed · {summary.pending} pending · {summary.total} total
            </p>
          </div>
          <span className="text-2xl font-bold font-mono tabular-nums text-[#4F46E5]">
            {formatPercent(summary.completionPercentage)}
          </span>
        </div>
        <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.min(100, summary.completionPercentage)}%`,
              backgroundColor: summary.completionPercentage === 100 && summary.total > 0 ? '#16A34A' : '#4F46E5',
            }}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search activities or linked goals..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setShowAllDates(false);
                setDateFilter(getTodayLocalIso());
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !showAllDates && dateFilter === getTodayLocalIso()
                  ? 'bg-white text-[#1E293B] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setShowAllDates(true)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                showAllDates
                  ? 'bg-white text-[#1E293B] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              All Dates
            </button>
          </div>

          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setShowAllDates(false);
            }}
            className="h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#4F46E5]"
          />

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#4F46E5]"
          >
            <option value="All">All Categories</option>
            {GOAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#4F46E5]"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Activities Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-[#F8FAFC] rounded" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <CheckSquare className="w-10 h-10 text-[#CBD5E1] mx-auto mb-3" />
            <h2 className="text-base font-semibold text-[#1E293B]">No activities scheduled</h2>
            <p className="text-sm text-[#64748B] mt-1 max-w-sm mx-auto">
              Add a small, concrete activity (like &ldquo;Practice DSA for 30 mins&rdquo; or &ldquo;Read 10 pages&rdquo;) to start building momentum.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors"
            >
              Add Activity
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 pl-5 pr-3 w-12">Done</th>
                    <th className="py-3 px-3">Activity</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3 text-right">Duration</th>
                    <th className="py-3 px-3">Priority</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {paginated.map((act) => {
                    const isDone = act.status === 'Completed';
                    return (
                      <tr key={act.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 pl-5 pr-3">
                          <button
                            type="button"
                            disabled={togglingId === act.id}
                            onClick={() => handleToggle(act)}
                            aria-label={isDone ? `Mark ${act.name} pending` : `Mark ${act.name} completed`}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                              isDone
                                ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                : 'bg-white border-[#CBD5E1] hover:border-[#4F46E5]'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                          </button>
                        </td>
                        <td className="py-3.5 px-3 min-w-[220px]">
                          <p
                            className={`font-medium ${
                              isDone ? 'line-through text-[#94A3B8]' : 'text-[#1E293B]'
                            }`}
                          >
                            {act.name}
                          </p>
                          {(act.goalTitle || act.description) && (
                            <p className="text-xs text-[#64748B] mt-0.5 truncate max-w-md">
                              {act.goalTitle ? `Goal: ${act.goalTitle}` : act.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#64748B] whitespace-nowrap">
                          {act.category}
                        </td>
                        <td className="py-3.5 px-3 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatShortDate(act.scheduledDate)}
                        </td>
                        <td className="py-3.5 px-3 text-xs font-mono tabular-nums text-[#1E293B] text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 justify-end">
                            <Clock className="w-3 h-3 text-[#94A3B8]" />
                            {act.estimatedDuration} min
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              act.priority === 'High'
                                ? 'text-[#EF4444]'
                                : act.priority === 'Medium'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#64748B]'
                            }
                          >
                            {act.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                          {isDone ? (
                            <span className="text-[#16A34A] font-medium">
                              Completed{act.completedAt ? ` · ${formatTimeFromIso(act.completedAt)}` : ''}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">Pending</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(act)}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-white"
                              aria-label={`Edit ${act.name}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(act)}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EF4444] hover:bg-red-50"
                              aria-label={`Delete ${act.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
                <span className="tabular-nums">
                  Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, activities.length)} of{' '}
                  {activities.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-mono tabular-nums text-[#1E293B]">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Activity Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Activity' : 'Add Daily Activity'}
        subtitle="Keep daily activities small, measurable, and realistic to complete."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="act-name" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Activity Name *
            </label>
            <input
              id="act-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., Practice DSA — 2 problems"
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="act-desc" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Description
            </label>
            <textarea
              id="act-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Optional notes or target details..."
              className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-goal" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Associated Goal (Optional)
              </label>
              <select
                id="act-goal"
                value={form.goalId}
                onChange={(e) => setForm((f) => ({ ...f, goalId: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              >
                <option value="">None (Standalone)</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="act-cat" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Category
              </label>
              <select
                id="act-cat"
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="act-date" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Scheduled Date *
              </label>
              <input
                id="act-date"
                type="date"
                value={form.scheduledDate}
                onChange={(e) => setForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <div>
              <label htmlFor="act-duration" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Duration (mins) *
              </label>
              <input
                id="act-duration"
                type="number"
                min={1}
                max={720}
                value={form.estimatedDuration}
                onChange={(e) => setForm((f) => ({ ...f, estimatedDuration: e.target.value }))}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <div>
              <label htmlFor="act-priority" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Priority
              </label>
              <select
                id="act-priority"
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as Priority }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Activity'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
