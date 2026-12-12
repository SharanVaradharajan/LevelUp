import { api } from './api';
import type {
  Achievement,
  Activity,
  DashboardSummary,
  DayRating,
  FocusMode,
  FocusSession,
  Goal,
  GoalCategory,
  GoalStatus,
  Habit,
  HabitFrequency,
  HabitHistoryDay,
  JournalEntry,
  Milestone,
  Priority,
  User,
  WeeklyProgressDay,
} from '../types';

export const authService = {
  async register(payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ token: string; user: User }> {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },
  async login(payload: { email: string; password: string }): Promise<{ token: string; user: User }> {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },
  async loginDemo(): Promise<{ token: string; user: User }> {
    const { data } = await api.post('/auth/demo');
    return data;
  },
  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },
  async me(): Promise<{ token: string; user: User }> {
    const { data } = await api.get('/auth/me');
    return data;
  },
  async updateProfile(payload: { fullName: string; email: string }): Promise<{ user: User }> {
    const { data } = await api.put('/users/profile', payload);
    return data;
  },
  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    const { data } = await api.put('/users/change-password', payload);
    return data;
  },
  async seedSampleData(): Promise<{ message: string; user: User }> {
    const { data } = await api.post('/users/seed-sample');
    return data;
  },
};

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    const { data } = await api.get('/dashboard/summary');
    return data;
  },
  async getWeeklyProgress(): Promise<{ days: WeeklyProgressDay[] }> {
    const { data } = await api.get('/dashboard/weekly-progress');
    return data;
  },
  async getGoalProgress(): Promise<{ goals: Goal[] }> {
    const { data } = await api.get('/dashboard/goal-progress');
    return data;
  },
  async getTodayActivities(): Promise<{
    date: string;
    today: Activity[];
    pending: Activity[];
    completed: Activity[];
    upcoming: Activity[];
  }> {
    const { data } = await api.get('/dashboard/today-activities');
    return data;
  },
};

export const goalService = {
  async list(params?: { search?: string; category?: string; status?: string }): Promise<{ goals: Goal[] }> {
    const { data } = await api.get('/goals', { params });
    return data;
  },
  async getById(id: number): Promise<{ goal: Goal; milestones: Milestone[]; activities: Activity[] }> {
    const { data } = await api.get(`/goals/${id}`);
    return data;
  },
  async create(payload: {
    title: string;
    description: string;
    category: GoalCategory;
    startDate: string;
    targetDate: string;
    priority: Priority;
    status: GoalStatus;
  }): Promise<{ goal: Goal; unlockedAchievements: Achievement[] }> {
    const { data } = await api.post('/goals', payload);
    return data;
  },
  async update(
    id: number,
    payload: Partial<{
      title: string;
      description: string;
      category: GoalCategory;
      startDate: string;
      targetDate: string;
      priority: Priority;
      status: GoalStatus;
    }>
  ): Promise<{ goal: Goal; unlockedAchievements: Achievement[]; justCompleted?: boolean }> {
    const { data } = await api.put(`/goals/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/goals/${id}`);
  },
  async createMilestone(
    goalId: number,
    payload: { title: string; dueDate?: string | null }
  ): Promise<{ milestone: Milestone }> {
    const { data } = await api.post(`/goals/${goalId}/milestones`, payload);
    return data;
  },
  async updateMilestone(
    milestoneId: number,
    payload: Partial<{ title: string; dueDate: string | null; isCompleted: boolean }>
  ): Promise<{ milestone: Milestone }> {
    const { data } = await api.put(`/milestones/${milestoneId}`, payload);
    return data;
  },
  async deleteMilestone(milestoneId: number): Promise<void> {
    await api.delete(`/milestones/${milestoneId}`);
  },
};

export const activityService = {
  async list(params?: {
    date?: string;
    category?: string;
    status?: string;
    goalId?: number | string;
    search?: string;
  }): Promise<{
    activities: Activity[];
    summary: { total: number; completed: number; pending: number; completionPercentage: number };
  }> {
    const { data } = await api.get('/activities', { params });
    return data;
  },
  async create(payload: {
    name: string;
    description: string;
    goalId: number | null;
    category: GoalCategory;
    scheduledDate: string;
    estimatedDuration: number;
    priority: Priority;
  }): Promise<{ activity: Activity }> {
    const { data } = await api.post('/activities', payload);
    return data;
  },
  async update(
    id: number,
    payload: Partial<{
      name: string;
      description: string;
      goalId: number | null;
      category: GoalCategory;
      scheduledDate: string;
      estimatedDuration: number;
      priority: Priority;
    }>
  ): Promise<{ activity: Activity }> {
    const { data } = await api.put(`/activities/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/activities/${id}`);
  },
  async markComplete(id: number): Promise<{
    activity: Activity;
    xpAwarded: number;
    unlockedAchievements: Achievement[];
  }> {
    const { data } = await api.patch(`/activities/${id}/complete`);
    return data;
  },
  async markPending(id: number): Promise<{ activity: Activity }> {
    const { data } = await api.patch(`/activities/${id}/pending`);
    return data;
  },
};

export const habitService = {
  async list(): Promise<{ today: string; habits: Habit[] }> {
    const { data } = await api.get('/habits');
    return data;
  },
  async create(payload: {
    name: string;
    description: string;
    category: GoalCategory;
    frequency: HabitFrequency;
    scheduledDays: number[];
    startDate: string;
    targetFrequency: number;
  }): Promise<{ habit: Habit }> {
    const { data } = await api.post('/habits', payload);
    return data;
  },
  async update(
    id: number,
    payload: Partial<{
      name: string;
      description: string;
      category: GoalCategory;
      frequency: HabitFrequency;
      scheduledDays: number[];
      startDate: string;
      targetFrequency: number;
    }>
  ): Promise<{ habit: Habit }> {
    const { data } = await api.put(`/habits/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/habits/${id}`);
  },
  async toggleCompletion(
    id: number,
    date: string
  ): Promise<{ completed: boolean; date: string; habit: Habit; unlockedAchievements: Achievement[] }> {
    const { data } = await api.post(`/habits/${id}/completions`, { date, toggle: true });
    return data;
  },
  async getHistory(
    id: number,
    month: string
  ): Promise<{ month: string; habit: Habit; calendar: HabitHistoryDay[] }> {
    const { data } = await api.get(`/habits/${id}/history`, { params: { month } });
    return data;
  },
};

export const analyticsService = {
  async getAll(range: number) {
    const [daily, weekly, monthly, goals, habits] = await Promise.all([
      api.get('/analytics/daily'),
      api.get('/analytics/weekly'),
      api.get('/analytics/monthly', { params: { range } }),
      api.get('/analytics/goals'),
      api.get('/analytics/habits', { params: { range } }),
    ]);
    return {
      daily: daily.data,
      weekly: weekly.data,
      monthly: monthly.data,
      goals: goals.data,
      habits: habits.data,
    };
  },
};

export const journalService = {
  async list(params?: { date?: string; search?: string }): Promise<{ entries: JournalEntry[] }> {
    const { data } = await api.get('/journal', { params });
    return data;
  },
  async create(payload: {
    entryDate: string;
    learnedToday: string;
    achievedToday: string;
    mistakesMade: string;
    improveTomorrow: string;
    dayRating: DayRating;
    daySummary: string;
  }): Promise<{ entry: JournalEntry; unlockedAchievements: Achievement[] }> {
    const { data } = await api.post('/journal', payload);
    return data;
  },
  async update(
    id: number,
    payload: Partial<{
      entryDate: string;
      learnedToday: string;
      achievedToday: string;
      mistakesMade: string;
      improveTomorrow: string;
      dayRating: DayRating;
      daySummary: string;
    }>
  ): Promise<{ entry: JournalEntry }> {
    const { data } = await api.put(`/journal/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/journal/${id}`);
  },
};

export const focusService = {
  async list(): Promise<{
    sessions: FocusSession[];
    stats: { totalFocusSessions: number; totalFocusMinutes: number };
  }> {
    const { data } = await api.get('/focus-sessions/history');
    return data;
  },
  async create(payload: {
    goalId: number | null;
    activityId: number | null;
    mode: FocusMode;
    durationMinutes: number;
    startedAt: string;
    notes: string;
  }): Promise<{
    id: number;
    xpAwarded: number;
    unlockedAchievements: Achievement[];
    sessions: FocusSession[];
    stats: { totalFocusSessions: number; totalFocusMinutes: number };
  }> {
    const { data } = await api.post('/focus-sessions', payload);
    return data;
  },
};

export const achievementService = {
  async list(): Promise<{
    levelInfo: {
      xp: number;
      level: number;
      nextLevelXp: number;
      xpIntoLevel: number;
      xpNeededForNext: number;
      levelProgress: number;
    };
    achievements: Achievement[];
  }> {
    const { data } = await api.get('/achievements');
    return data;
  },
};
