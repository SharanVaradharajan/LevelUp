export type GoalCategory =
  | 'Education'
  | 'Career'
  | 'Fitness'
  | 'Personal Development'
  | 'Communication'
  | 'Finance'
  | 'Other';

export type Priority = 'Low' | 'Medium' | 'High';
export type GoalStatus = 'Not Started' | 'In Progress' | 'Completed' | 'On Hold';
export type ActivityStatus = 'Pending' | 'Completed';
export type HabitFrequency = 'DAILY' | 'WEEKDAYS' | 'CUSTOM';
export type DayRating = 'Great' | 'Good' | 'Okay' | 'Challenging' | 'Tough';
export type FocusMode = 'FOCUS' | 'SHORT_BREAK' | 'LONG_BREAK';

export const GOAL_CATEGORIES: GoalCategory[] = [
  'Education',
  'Career',
  'Fitness',
  'Personal Development',
  'Communication',
  'Finance',
  'Other',
];

export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];
export const GOAL_STATUSES: GoalStatus[] = ['Not Started', 'In Progress', 'Completed', 'On Hold'];
export const DAY_RATINGS: DayRating[] = ['Great', 'Good', 'Okay', 'Challenging', 'Tough'];

export interface User {
  id: number;
  fullName: string;
  email: string;
  xp: number;
  level: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  levelProgress: number;
  createdAt?: string | null;
}

export interface Achievement {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  xpReward: number;
  earned?: boolean;
  earnedAt?: string | null;
}

export interface Goal {
  id: number;
  title: string;
  description: string;
  category: GoalCategory;
  startDate: string;
  targetDate: string;
  priority: Priority;
  status: GoalStatus;
  completedAt: string | null;
  createdAt: string;
  remainingDays: number;
  progress: number;
  totalMilestones: number;
  completedMilestones: number;
  totalActivities: number;
  completedActivities: number;
}

export interface Milestone {
  id: number;
  goalId: number;
  title: string;
  dueDate: string | null;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface Activity {
  id: number;
  goalId: number | null;
  goalTitle?: string | null;
  name: string;
  description: string;
  category: GoalCategory;
  scheduledDate: string;
  estimatedDuration: number;
  priority: Priority;
  status: ActivityStatus;
  completedAt: string | null;
  createdAt?: string;
}

export interface HabitDayLog {
  date: string;
  dayOfWeek: number;
  scheduled: boolean;
  completed: boolean;
  missed: boolean;
  isToday: boolean;
}

export interface Habit {
  id: number;
  name: string;
  description: string;
  category: GoalCategory;
  frequency: HabitFrequency;
  scheduledDays: number[];
  startDate: string;
  targetFrequency: number;
  createdAt: string;
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  completedToday: boolean;
  scheduledToday: boolean;
  totalCompletions: number;
  missedDaysThisWeek: number;
  weeklyLog: HabitDayLog[];
}

export interface HabitHistoryDay {
  date: string;
  day: number;
  dayOfWeek: number;
  scheduled: boolean;
  completed: boolean;
  missed: boolean;
  isFuture: boolean;
  isToday: boolean;
}

export interface JournalEntry {
  id: number;
  entryDate: string;
  learnedToday: string;
  achievedToday: string;
  mistakesMade: string;
  improveTomorrow: string;
  dayRating: DayRating;
  daySummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: number;
  goalId: number | null;
  goalTitle: string | null;
  activityId: number | null;
  activityName: string | null;
  mode: FocusMode;
  durationMinutes: number;
  startedAt: string;
  completedAt: string;
  notes: string;
}

export interface DashboardSummary {
  date: string;
  activeGoals: number;
  completedGoals: number;
  completedToday: number;
  totalToday: number;
  todayProductivity: number;
  currentStreak: number;
  longestStreak: number;
  xp: number;
  level: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  levelProgress: number;
  dailyQuote: { text: string; author: string };
  recentAchievements: Achievement[];
}

export interface WeeklyProgressDay {
  date: string;
  label: string;
  completed: number;
  pending: number;
  total: number;
  productivity: number;
}
