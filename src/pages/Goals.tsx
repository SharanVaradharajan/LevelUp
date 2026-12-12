import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { activityService, goalService } from '../services/services';
import {
  GOAL_CATEGORIES,
  GOAL_STATUSES,
  PRIORITIES,
  type Activity,
  type Goal,
  type GoalCategory,
  type GoalStatus,
  type Milestone,
  type Priority,
} from '../types';
import { formatPercent, formatShortDate, getTodayLocalIso } from '../utils/formatters';

interface GoalFormState {
  title: string;
  description: string;
  category: GoalCategory;
  startDate: string;
  targetDate: string;
  priority: Priority;
  status: GoalStatus;
}

const getDefaultGoalForm = (): GoalFormState => {
  const today = getTodayLocalIso();
  const future = new Date();
  future.setDate(future.getDate() + 30);
  const y = future.getFullYear();
  const m = String(future.getMonth() + 1).padStart(2, '0');
  const d = String(future.getDate()).padStart(2, '0');
  return {
    title: '',
    description: '',
    category: 'Personal Development',
    startDate: today,
    targetDate: `${y}-${m}-${d}`,
    priority: 'Medium',
    status: 'In Progress',
  };
};

export default function Goals() {
  const { refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [form, setForm] = useState<GoalFormState>(getDefaultGoalForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail Panel
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{
    goal: Goal;
    milestones: Milestone[];
    activities: Activity[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Add Milestone inline state
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');

  // Quick Add Activity to Goal state
  const [quickActName, setQuickActName] = useState('');
  const [quickActDuration, setQuickActDuration] = useState('30');
  const [quickActDate, setQuickActDate] = useState(getTodayLocalIso());

  const loadGoals = useCallback(async () => {
    try {
      const data = await goalService.list({
        search: search.trim() || undefined,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      });
      setGoals(data.goals);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load goals.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, showToast]);

  const loadGoalDetail = useCallback(
    async (id: number) => {
      setDetailLoading(true);
      try {
        const data = await goalService.getById(id);
        setDetail(data);
      } catch (err) {
        showToast(extractApiError(err, 'Unable to load goal details.'), { variant: 'error' });
        setSelectedGoalId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreateModal();
      setSearchParams({}, { replace: true });
    } else if (searchParams.get('selected')) {
      const id = Number(searchParams.get('selected'));
      if (Number.isInteger(id) && id > 0) {
        setSelectedGoalId(id);
        loadGoalDetail(id);
      }
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, loadGoalDetail]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setForm(getDefaultGoalForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingGoal(goal);
    setForm({
      title: goal.title,
      description: goal.description,
      category: goal.category,
      startDate: goal.startDate,
      targetDate: goal.targetDate,
      priority: goal.priority,
      status: goal.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Goal title cannot be empty.');
      return;
    }
    if (!form.startDate || !form.targetDate) {
      setFormError('Please select valid start and target dates.');
      return;
    }
    if (form.targetDate < form.startDate) {
      setFormError('Target completion date cannot be earlier than start date.');
      return;
    }

    setSaving(true);
    try {
      if (editingGoal) {
        const res = await goalService.update(editingGoal.id, {
          ...form,
          title: form.title.trim(),
          description: form.description.trim(),
        });
        if (res.justCompleted) {
          showToast(`Goal completed: ${res.goal.title}`, {
            variant: 'achievement',
            description: 'Well done! You earned +150 XP for reaching this target.',
          });
        } else {
          showToast('Goal updated');
        }
        notifyAchievements(res.unlockedAchievements);
        if (selectedGoalId === editingGoal.id) {
          await loadGoalDetail(editingGoal.id);
        }
      } else {
        const res = await goalService.create({
          ...form,
          title: form.title.trim(),
          description: form.description.trim(),
        });
        showToast('Goal created', { description: `"${res.goal.title}" added to your goals.` });
        notifyAchievements(res.unlockedAchievements);
      }
      setModalOpen(false);
      await Promise.all([loadGoals(), refreshUser()]);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save goal.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async (goal: Goal, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await goalService.remove(goal.id);
      showToast('Goal deleted', { variant: 'info' });
      if (selectedGoalId === goal.id) {
        setSelectedGoalId(null);
        setDetail(null);
      }
      await loadGoals();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to delete goal.'), { variant: 'error' });
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newMilestoneTitle.trim()) return;
    try {
      await goalService.createMilestone(detail.goal.id, {
        title: newMilestoneTitle.trim(),
        dueDate: newMilestoneDue || null,
      });
      setNewMilestoneTitle('');
      setNewMilestoneDue('');
      showToast('Milestone added');
      await Promise.all([loadGoalDetail(detail.goal.id), loadGoals()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const handleToggleMilestone = async (milestone: Milestone) => {
    if (!detail) return;
    try {
      await goalService.updateMilestone(milestone.id, { isCompleted: !milestone.isCompleted });
      if (!milestone.isCompleted) {
        showToast('Milestone completed', { description: '+40 XP earned.' });
      }
      await Promise.all([loadGoalDetail(detail.goal.id), loadGoals(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const handleDeleteMilestone = async (milestoneId: number) => {
    if (!detail) return;
    try {
      await goalService.deleteMilestone(milestoneId);
      await Promise.all([loadGoalDetail(detail.goal.id), loadGoals()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const handleQuickAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !quickActName.trim()) return;
    const mins = Number(quickActDuration);
    if (!Number.isFinite(mins) || mins <= 0) {
      showToast('Duration must be a positive number of minutes.', { variant: 'error' });
      return;
    }
    try {
      await activityService.create({
        name: quickActName.trim(),
        description: '',
        goalId: detail.goal.id,
        category: detail.goal.category,
        scheduledDate: quickActDate,
        estimatedDuration: mins,
        priority: detail.goal.priority,
      });
      setQuickActName('');
      showToast('Activity linked to goal');
      await Promise.all([loadGoalDetail(detail.goal.id), loadGoals()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const handleToggleLinkedActivity = async (act: Activity) => {
    if (!detail) return;
    try {
      if (act.status === 'Pending') {
        const res = await activityService.markComplete(act.id);
        showToast('Activity completed', { description: `+${res.xpAwarded} XP earned.` });
        notifyAchievements(res.unlockedAchievements);
      } else {
        await activityService.markPending(act.id);
      }
      await Promise.all([loadGoalDetail(detail.goal.id), loadGoals(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const handleMarkGoalComplete = async (goal: Goal) => {
    try {
      const res = await goalService.update(goal.id, { status: 'Completed' });
      showToast(`Goal achieved: ${goal.title}`, {
        variant: 'achievement',
        description: '+150 XP earned! Consistent small steps paid off.',
      });
      notifyAchievements(res.unlockedAchievements);
      await Promise.all([loadGoalDetail(goal.id), loadGoals(), refreshUser()]);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">My Goals</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Define long-term targets, track milestones, and link daily activities to measure steady progress.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create Goal</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search goals by title, description, or category..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#1E293B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#4F46E5]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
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
            {GOAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content Grid: Goals List + Optional Goal Detail Inspector */}
      <div className={`grid gap-6 ${selectedGoalId ? 'lg:grid-cols-12 items-start' : 'grid-cols-1'}`}>
        <div className={selectedGoalId ? 'lg:col-span-7 space-y-4' : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'}>
          {loading ? (
            [1, 2, 3].map((n) => (
              <div key={n} className="h-48 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
            ))
          ) : goals.length === 0 ? (
            <div className="col-span-full bg-white border border-[#E2E8F0] rounded-xl py-16 px-6 text-center">
              <Target className="w-10 h-10 text-[#CBD5E1] mx-auto mb-3" />
              <h2 className="text-base font-semibold text-[#1E293B]">No goals found</h2>
              <p className="text-sm text-[#64748B] mt-1 max-w-sm mx-auto">
                Create your first personal or career goal to start breaking big ambitions into small daily wins.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors"
              >
                Create Goal
              </button>
            </div>
          ) : (
            goals.map((goal) => {
              const isSelected = selectedGoalId === goal.id;
              return (
                <article
                  key={goal.id}
                  onClick={() => {
                    setSelectedGoalId(goal.id);
                    loadGoalDetail(goal.id);
                  }}
                  className={`bg-white border rounded-xl p-5 cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/10'
                      : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-[#64748B]">
                          {goal.category} <span aria-hidden="true">·</span> {goal.priority} Priority
                        </p>
                        <h3 className="text-base font-semibold text-[#1E293B] mt-1 leading-snug">
                          {goal.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditModal(goal, e)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
                          aria-label={`Edit ${goal.title}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteGoal(goal, e)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EF4444] hover:bg-red-50"
                          aria-label={`Delete ${goal.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {goal.description && (
                      <p className="text-xs text-[#64748B] mt-2 line-clamp-2 leading-relaxed">
                        {goal.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span
                        className={`font-medium ${
                          goal.status === 'Completed'
                            ? 'text-[#16A34A]'
                            : goal.status === 'In Progress'
                              ? 'text-[#4F46E5]'
                              : goal.status === 'On Hold'
                                ? 'text-[#F59E0B]'
                                : 'text-[#64748B]'
                        }`}
                      >
                        {goal.status}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#1E293B]">
                        {formatPercent(goal.progress)}
                      </span>
                    </div>

                    <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, goal.progress)}%`,
                          backgroundColor: goal.status === 'Completed' ? '#16A34A' : '#4F46E5',
                        }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-[#64748B]">
                      <span className="tabular-nums">
                        {goal.completedMilestones}/{goal.totalMilestones} milestones ·{' '}
                        {goal.completedActivities}/{goal.totalActivities} tasks
                      </span>
                      <span className="tabular-nums">
                        {goal.status === 'Completed'
                          ? 'Achieved'
                          : goal.remainingDays < 0
                            ? `${Math.abs(goal.remainingDays)}d past due`
                            : `${goal.remainingDays}d remaining`}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Goal Detail Panel */}
        {selectedGoalId && (
          <aside className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-6">
            {detailLoading || !detail ? (
              <div className="py-16 text-center text-sm text-[#64748B]">Loading goal details...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                  <div>
                    <p className="text-xs text-[#64748B]">
                      {detail.goal.category} · {detail.goal.status} · Target {formatShortDate(detail.goal.targetDate)}
                    </p>
                    <h2 className="text-lg font-bold text-[#1E293B] mt-1">{detail.goal.title}</h2>
                    {detail.goal.description && (
                      <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                        {detail.goal.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGoalId(null);
                      setDetail(null);
                    }}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
                    aria-label="Close goal detail"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Progress Overview */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-[#64748B]">
                      Calculated from completed milestones &amp; linked activities
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#1E293B]">
                      {formatPercent(detail.goal.progress)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, detail.goal.progress)}%`,
                        backgroundColor: detail.goal.status === 'Completed' ? '#16A34A' : '#4F46E5',
                      }}
                    />
                  </div>
                  {detail.goal.status !== 'Completed' ? (
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-xs text-[#64748B]">
                        {detail.goal.remainingDays >= 0
                          ? `${detail.goal.remainingDays} days until target date`
                          : `${Math.abs(detail.goal.remainingDays)} days past target date`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleMarkGoalComplete(detail.goal)}
                        className="h-8 px-3 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>Mark Completed</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-[#15803D]">
                      <Trophy className="w-4 h-4 shrink-0" />
                      <span>Goal completed! Great consistency.</span>
                    </div>
                  )}
                </div>

                {/* Milestones Section */}
                <div className="pt-4 border-t border-[#E2E8F0]">
                  <h3 className="text-sm font-semibold text-[#1E293B] mb-3">
                    Milestones ({detail.goal.completedMilestones}/{detail.goal.totalMilestones})
                  </h3>

                  <form onSubmit={handleAddMilestone} className="flex flex-col sm:flex-row gap-2 mb-4">
                    <input
                      type="text"
                      value={newMilestoneTitle}
                      onChange={(e) => setNewMilestoneTitle(e.target.value)}
                      placeholder="Add a milestone..."
                      className="flex-1 h-9 px-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                    />
                    <input
                      type="date"
                      value={newMilestoneDue}
                      onChange={(e) => setNewMilestoneDue(e.target.value)}
                      aria-label="Milestone due date"
                      className="h-9 px-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      Add
                    </button>
                  </form>

                  {detail.milestones.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No milestones added yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {detail.milestones.map((m) => (
                        <li
                          key={m.id}
                          className="flex items-center justify-between gap-2 py-2 px-2.5 rounded-lg hover:bg-[#F8FAFC] transition-colors"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleToggleMilestone(m)}
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                m.isCompleted
                                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                  : 'bg-white border-[#CBD5E1] hover:border-[#4F46E5]'
                              }`}
                              aria-label={m.isCompleted ? 'Uncheck milestone' : 'Complete milestone'}
                            >
                              {m.isCompleted && <Check className="w-3 h-3" strokeWidth={2.5} />}
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-medium ${
                                  m.isCompleted ? 'line-through text-[#94A3B8]' : 'text-[#1E293B]'
                                }`}
                              >
                                {m.title}
                              </p>
                              {m.dueDate && (
                                <p className="text-[11px] text-[#64748B]">
                                  Due {formatShortDate(m.dueDate)}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteMilestone(m.id)}
                            className="p-1 text-[#94A3B8] hover:text-[#EF4444]"
                            aria-label="Delete milestone"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Linked Activities Section */}
                <div className="pt-4 border-t border-[#E2E8F0]">
                  <h3 className="text-sm font-semibold text-[#1E293B] mb-3">
                    Linked Activities ({detail.goal.completedActivities}/{detail.goal.totalActivities})
                  </h3>

                  <form onSubmit={handleQuickAddActivity} className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-4">
                    <input
                      type="text"
                      value={quickActName}
                      onChange={(e) => setQuickActName(e.target.value)}
                      placeholder="Add daily activity for this goal..."
                      className="sm:col-span-6 h-9 px-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={quickActDuration}
                      onChange={(e) => setQuickActDuration(e.target.value)}
                      aria-label="Duration in minutes"
                      className="sm:col-span-2 h-9 px-2 text-xs font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                    />
                    <input
                      type="date"
                      value={quickActDate}
                      onChange={(e) => setQuickActDate(e.target.value)}
                      aria-label="Scheduled date"
                      className="sm:col-span-4 h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-12 h-8 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#1E293B] text-xs font-medium rounded-lg transition-colors"
                    >
                      + Add Linked Activity
                    </button>
                  </form>

                  {detail.activities.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No activities linked to this goal yet.</p>
                  ) : (
                    <ul className="space-y-1.5 max-h-56 overflow-y-auto">
                      {detail.activities.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#F8FAFC]"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleLinkedActivity(a)}
                            className="flex items-center gap-2 min-w-0 text-left"
                          >
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 ${
                                a.status === 'Completed' ? 'text-[#16A34A]' : 'text-[#CBD5E1]'
                              }`}
                            />
                            <span
                              className={`text-xs truncate ${
                                a.status === 'Completed' ? 'line-through text-[#94A3B8]' : 'text-[#1E293B]'
                              }`}
                            >
                              {a.name}
                            </span>
                          </button>
                          <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                            {a.scheduledDate} · {a.estimatedDuration}m
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Create / Edit Goal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Goal' : 'Create New Goal'}
        subtitle="Set clear start and target dates to track progress consistently."
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="goal-title" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Goal Title *
            </label>
            <input
              id="goal-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Master System Design Fundamentals"
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="goal-desc" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Description
            </label>
            <textarea
              id="goal-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Describe what success looks like and why this goal matters..."
              className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-cat" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Category
              </label>
              <select
                id="goal-cat"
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
              <label htmlFor="goal-priority" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Priority
              </label>
              <select
                id="goal-priority"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-start" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Start Date *
              </label>
              <input
                id="goal-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <div>
              <label htmlFor="goal-target" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Target Completion Date *
              </label>
              <input
                id="goal-target"
                type="date"
                value={form.targetDate}
                min={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="goal-status" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Status
            </label>
            <select
              id="goal-status"
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as GoalStatus }))}
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            >
              {GOAL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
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
              {saving ? 'Saving...' : editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
