import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'levelup.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Personal Development',
      start_date TEXT NOT NULL,
      target_date TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'In Progress',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_goals_user_id ON goals(user_id);
    CREATE INDEX IF NOT EXISTS idx_goals_status ON goals(user_id, status);

    CREATE TABLE IF NOT EXISTS milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goal_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      due_date TEXT,
      is_completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_milestones_goal_id ON milestones(goal_id);

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      goal_id INTEGER,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Personal Development',
      scheduled_date TEXT NOT NULL,
      estimated_duration INTEGER NOT NULL DEFAULT 30,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Pending',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activities_user_date ON activities(user_id, scheduled_date);
    CREATE INDEX IF NOT EXISTS idx_activities_goal_id ON activities(goal_id);

    CREATE TABLE IF NOT EXISTS activity_completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      scheduled_date TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (activity_id, scheduled_date),
      FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_activity_completions_user_date ON activity_completions(user_id, scheduled_date);

    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Personal Development',
      frequency TEXT NOT NULL DEFAULT 'DAILY',
      scheduled_days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
      start_date TEXT NOT NULL,
      target_frequency INTEGER NOT NULL DEFAULT 7,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_habits_user_id ON habits(user_id);

    CREATE TABLE IF NOT EXISTS habit_completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      habit_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      completed_date TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (habit_id, completed_date),
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_habit_completions_habit_date ON habit_completions(habit_id, completed_date);

    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      learned_today TEXT NOT NULL DEFAULT '',
      achieved_today TEXT NOT NULL DEFAULT '',
      mistakes_made TEXT NOT NULL DEFAULT '',
      improve_tomorrow TEXT NOT NULL DEFAULT '',
      day_rating TEXT NOT NULL DEFAULT 'Good',
      day_summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_journal_user_date ON journal_entries(user_id, entry_date);

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      goal_id INTEGER,
      activity_id INTEGER,
      mode TEXT NOT NULL DEFAULT 'FOCUS',
      duration_minutes INTEGER NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL,
      FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_focus_user_completed ON focus_sessions(user_id, completed_at);

    CREATE TABLE IF NOT EXISTS achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 50
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      achievement_id INTEGER NOT NULL,
      earned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, achievement_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
    );
  `);

  const defaultAchievements = [
    {
      code: 'FIRST_STEP',
      name: 'First Step',
      description: 'Complete your first daily activity.',
      icon: 'footprints',
      xp_reward: 50,
    },
    {
      code: 'MOMENTUM_3',
      name: 'Building Momentum',
      description: 'Complete activities for 3 consecutive days.',
      icon: 'flame',
      xp_reward: 75,
    },
    {
      code: 'CONSISTENCY_7',
      name: 'Consistency',
      description: 'Complete activities across 7 distinct days.',
      icon: 'calendar-check',
      xp_reward: 150,
    },
    {
      code: 'GOAL_CRUSHER',
      name: 'Goal Crusher',
      description: 'Complete your first personal goal.',
      icon: 'trophy',
      xp_reward: 200,
    },
    {
      code: 'DEEP_WORKER',
      name: 'Deep Worker',
      description: 'Complete your first Pomodoro focus session.',
      icon: 'timer',
      xp_reward: 50,
    },
    {
      code: 'FOCUS_MASTER',
      name: 'Focus Master',
      description: 'Complete 10 Pomodoro focus sessions.',
      icon: 'zap',
      xp_reward: 200,
    },
    {
      code: 'HABIT_BUILDER',
      name: 'Habit Builder',
      description: 'Maintain a 30-day scheduled habit streak.',
      icon: 'award',
      xp_reward: 300,
    },
    {
      code: 'REFLECTIVE_MIND',
      name: 'Reflective Mind',
      description: 'Record 5 daily reflection journal entries.',
      icon: 'book-open',
      xp_reward: 100,
    },
  ];

  const insertAchievement = db.prepare(
    `INSERT OR IGNORE INTO achievements (code, name, description, icon, xp_reward)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const a of defaultAchievements) {
    insertAchievement.run(a.code, a.name, a.description, a.icon, a.xp_reward);
  }
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function getDayOfWeekUtc(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun ... 6 = Sat
}

export function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseScheduledDays(raw: string): number[] {
  const days = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return days.length > 0 ? Array.from(new Set(days)).sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
}

export function computeHabitStats(
  startDate: string,
  scheduledDaysRaw: string,
  completionDates: string[],
  todayIso: string
) {
  const scheduledSet = new Set(parseScheduledDays(scheduledDaysRaw));
  const completedSet = new Set(completionDates);

  // Build list of scheduled dates from startDate up to todayIso (never count future days as missed)
  const effectiveStart = startDate <= todayIso ? startDate : todayIso;
  const totalSpanDays = Math.min(diffDaysIso(effectiveStart, todayIso), 365);
  const scheduledDates: string[] = [];

  for (let offset = 0; offset <= totalSpanDays; offset++) {
    const dt = addDaysIso(effectiveStart, offset);
    if (scheduledSet.has(getDayOfWeekUtc(dt))) {
      scheduledDates.push(dt);
    }
  }

  let completedScheduledCount = 0;
  let longestStreak = 0;
  let running = 0;

  for (const dt of scheduledDates) {
    if (completedSet.has(dt)) {
      completedScheduledCount++;
      running++;
      if (running > longestStreak) longestStreak = running;
    } else {
      // Do not break longest streak calc for today if today is still in progress
      if (dt !== todayIso) {
        running = 0;
      }
    }
  }

  // Current streak: walk backwards through scheduled dates up to today.
  // If today is scheduled and not yet completed, forgive today and count from previous scheduled day.
  let currentStreak = 0;
  for (let i = scheduledDates.length - 1; i >= 0; i--) {
    const dt = scheduledDates[i];
    if (completedSet.has(dt)) {
      currentStreak++;
    } else if (dt === todayIso) {
      continue;
    } else {
      break;
    }
  }

  // Completion percentage excludes uncompleted today so users aren't penalized mid-day
  const elapsedScheduled = scheduledDates.filter(
    (dt) => dt < todayIso || completedSet.has(dt)
  );
  const completionRate =
    elapsedScheduled.length > 0
      ? Math.round((completedScheduledCount / elapsedScheduled.length) * 100)
      : 0;

  // Last 7 calendar days summary
  const weeklyLog: Array<{
    date: string;
    dayOfWeek: number;
    scheduled: boolean;
    completed: boolean;
    missed: boolean;
    isToday: boolean;
  }> = [];

  for (let i = 6; i >= 0; i--) {
    const dt = addDaysIso(todayIso, -i);
    const scheduled = dt >= startDate && scheduledSet.has(getDayOfWeekUtc(dt));
    const completed = completedSet.has(dt);
    const missed = scheduled && !completed && dt < todayIso;
    weeklyLog.push({
      date: dt,
      dayOfWeek: getDayOfWeekUtc(dt),
      scheduled,
      completed,
      missed,
      isToday: dt === todayIso,
    });
  }

  return {
    currentStreak,
    longestStreak,
    completionRate,
    completedToday: completedSet.has(todayIso),
    scheduledToday: scheduledSet.has(getDayOfWeekUtc(todayIso)) && todayIso >= startDate,
    totalCompletions: completionDates.length,
    missedDaysThisWeek: weeklyLog.filter((d) => d.missed).length,
    weeklyLog,
  };
}

export function computeUserActivityStreak(userId: number, todayIso: string): {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
} {
  const rows = db
    .prepare(
      `SELECT DISTINCT scheduled_date AS dt
       FROM activity_completions
       WHERE user_id = ? AND scheduled_date <= ?
       ORDER BY scheduled_date ASC`
    )
    .all(userId, todayIso) as Array<{ dt: string }>;

  const dates = rows.map((r) => r.dt);
  if (dates.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalActiveDays: 0 };
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < dates.length; i++) {
    if (diffDaysIso(dates[i - 1], dates[i]) === 1) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const dateSet = new Set(dates);
  let cursor = dateSet.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  let current = 0;
  while (dateSet.has(cursor)) {
    current++;
    cursor = addDaysIso(cursor, -1);
  }

  return {
    currentStreak: current,
    longestStreak: longest,
    totalActiveDays: dates.length,
  };
}

export function computeGoalProgress(goalId: number, userId: number, status: string) {
  const msRow = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) AS completed
       FROM milestones
       WHERE goal_id = ? AND user_id = ?`
    )
    .get(goalId, userId) as { total: number; completed: number | null };

  const actRow = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
       FROM activities
       WHERE goal_id = ? AND user_id = ?`
    )
    .get(goalId, userId) as { total: number; completed: number | null };

  const totalMilestones = Number(msRow?.total ?? 0);
  const completedMilestones = Number(msRow?.completed ?? 0);
  const totalActivities = Number(actRow?.total ?? 0);
  const completedActivities = Number(actRow?.completed ?? 0);

  const totalUnits = totalMilestones + totalActivities;
  const completedUnits = completedMilestones + completedActivities;

  let progress = 0;
  if (status === 'Completed') {
    progress = 100;
  } else if (totalUnits > 0) {
    progress = Math.round((completedUnits / totalUnits) * 100);
  }

  return {
    progress,
    totalMilestones,
    completedMilestones,
    totalActivities,
    completedActivities,
  };
}

export function awardXp(userId: number, deltaXp: number): number {
  const user = db.prepare('SELECT xp FROM users WHERE id = ?').get(userId) as { xp: number } | undefined;
  const currentXp = Number(user?.xp ?? 0);
  const nextXp = Math.max(0, currentXp + deltaXp);
  db.prepare(`UPDATE users SET xp = ?, updated_at = datetime('now') WHERE id = ?`).run(nextXp, userId);
  return nextXp;
}

export function computeLevelInfo(xp: number) {
  const safeXp = Math.max(0, xp);
  const xpPerLevel = 250;
  const level = Math.floor(safeXp / xpPerLevel) + 1;
  const currentLevelStart = (level - 1) * xpPerLevel;
  const nextLevelXp = level * xpPerLevel;
  const levelProgress = Math.round(((safeXp - currentLevelStart) / xpPerLevel) * 100);
  return {
    xp: safeXp,
    level,
    nextLevelXp,
    xpIntoLevel: safeXp - currentLevelStart,
    xpNeededForNext: nextLevelXp - safeXp,
    levelProgress,
  };
}

export interface UnlockedAchievement {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  xpReward: number;
}

export function evaluateAchievements(userId: number): UnlockedAchievement[] {
  const todayIso = getTodayIso();
  const newlyUnlocked: UnlockedAchievement[] = [];

  const allAchievements = db
    .prepare('SELECT id, code, name, description, icon, xp_reward FROM achievements')
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    icon: string;
    xp_reward: number;
  }>;

  const earnedRows = db
    .prepare('SELECT achievement_id FROM user_achievements WHERE user_id = ?')
    .all(userId) as Array<{ achievement_id: number }>;
  const earnedIds = new Set(earnedRows.map((r) => r.achievement_id));

  const actCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM activity_completions WHERE user_id = ?')
    .get(userId) as { cnt: number };
  const activityCompletionsCount = Number(actCountRow?.cnt ?? 0);

  const streakInfo = computeUserActivityStreak(userId, todayIso);

  const completedGoalsRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'Completed'`)
    .get(userId) as { cnt: number };
  const completedGoalsCount = Number(completedGoalsRow?.cnt ?? 0);

  const focusRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM focus_sessions WHERE user_id = ? AND mode = 'FOCUS'`)
    .get(userId) as { cnt: number };
  const focusSessionsCount = Number(focusRow?.cnt ?? 0);

  const journalRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM journal_entries WHERE user_id = ?')
    .get(userId) as { cnt: number };
  const journalCount = Number(journalRow?.cnt ?? 0);

  // Max habit streak
  const userHabits = db
    .prepare('SELECT id, start_date, scheduled_days FROM habits WHERE user_id = ?')
    .all(userId) as Array<{ id: number; start_date: string; scheduled_days: string }>;
  let maxHabitStreak = 0;
  for (const h of userHabits) {
    const hc = db
      .prepare('SELECT completed_date FROM habit_completions WHERE habit_id = ? AND user_id = ?')
      .all(h.id, userId) as Array<{ completed_date: string }>;
    const st = computeHabitStats(
      h.start_date,
      h.scheduled_days,
      hc.map((r) => r.completed_date),
      todayIso
    );
    if (st.longestStreak > maxHabitStreak) maxHabitStreak = st.longestStreak;
  }

  const criteria: Record<string, boolean> = {
    FIRST_STEP: activityCompletionsCount >= 1,
    MOMENTUM_3: streakInfo.longestStreak >= 3,
    CONSISTENCY_7: streakInfo.totalActiveDays >= 7,
    GOAL_CRUSHER: completedGoalsCount >= 1,
    DEEP_WORKER: focusSessionsCount >= 1,
    FOCUS_MASTER: focusSessionsCount >= 10,
    HABIT_BUILDER: maxHabitStreak >= 30,
    REFLECTIVE_MIND: journalCount >= 5,
  };

  const insertEarned = db.prepare(
    `INSERT OR IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)`
  );

  for (const ach of allAchievements) {
    if (!earnedIds.has(ach.id) && criteria[ach.code]) {
      const info = insertEarned.run(userId, ach.id);
      if (Number(info.changes) > 0) {
        awardXp(userId, ach.xp_reward);
        newlyUnlocked.push({
          id: ach.id,
          code: ach.code,
          name: ach.name,
          description: ach.description,
          icon: ach.icon,
          xpReward: ach.xp_reward,
        });
      }
    }
  }

  return newlyUnlocked;
}

const DAILY_QUOTES = [
  {
    text: 'Small steps every day. Big achievements over time.',
    author: 'LevelUp Philosophy',
  },
  {
    text: 'Success is the product of daily habits—not once-in-a-lifetime transformations.',
    author: 'James Clear',
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
  },
  {
    text: 'You do not need to be extreme; you simply need to be consistent.',
    author: 'Daily Growth Journal',
  },
  {
    text: 'A year from now you will wish you had started today.',
    author: 'Karen Lamb',
  },
  {
    text: 'Focus on making today 1% better than yesterday.',
    author: 'Kaizen Principle',
  },
  {
    text: 'Progress is never lost when you stumble—pick up gently and continue tomorrow.',
    author: 'LevelUp Guide',
  },
];

export function getDailyQuote(isoDate: string) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dayIndex = (y * 365 + m * 31 + d) % DAILY_QUOTES.length;
  return DAILY_QUOTES[dayIndex];
}

export function seedSampleDataForUser(userId: number): void {
  const today = getTodayIso();

  // Check if user already has goals
  const existing = db
    .prepare('SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ?')
    .get(userId) as { cnt: number };
  if (Number(existing?.cnt ?? 0) > 0) {
    return;
  }

  // Insert 4 realistic goals
  const insertGoal = db.prepare(
    `INSERT INTO goals (user_id, title, description, category, start_date, target_date, priority, status, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const g1 = Number(
    insertGoal.run(
      userId,
      'Master Data Structures & Algorithms',
      'Solve structured algorithm problems daily to build strong problem-solving fluency for technical interviews.',
      'Education',
      addDaysIso(today, -20),
      addDaysIso(today, 40),
      'High',
      'In Progress',
      null
    ).lastInsertRowid
  );

  const g2 = Number(
    insertGoal.run(
      userId,
      'Run a Sub-25 Minute 5K',
      'Build aerobic endurance and pace discipline with progressive morning runs and mobility work.',
      'Fitness',
      addDaysIso(today, -15),
      addDaysIso(today, 30),
      'Medium',
      'In Progress',
      null
    ).lastInsertRowid
  );

  const g3 = Number(
    insertGoal.run(
      userId,
      'Elevate Public Speaking & Communication',
      'Practice structured storytelling, concise technical explanations, and confident vocal delivery.',
      'Communication',
      addDaysIso(today, -10),
      addDaysIso(today, 45),
      'Medium',
      'In Progress',
      null
    ).lastInsertRowid
  );

  const g4 = Number(
    insertGoal.run(
      userId,
      'Build a 3-Month Emergency Fund',
      'Automate weekly savings transfers and audit recurring subscriptions to reach full target reserve.',
      'Finance',
      addDaysIso(today, -45),
      addDaysIso(today, -2),
      'High',
      'Completed',
      `${addDaysIso(today, -2)}T18:00:00Z`
    ).lastInsertRowid
  );

  // Milestones
  const insertMilestone = db.prepare(
    `INSERT INTO milestones (goal_id, user_id, title, due_date, is_completed, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertMilestone.run(g1, userId, 'Complete Arrays, Strings & Two-Pointer Patterns', addDaysIso(today, -5), 1, `${addDaysIso(today, -6)}T19:00:00Z`);
  insertMilestone.run(g1, userId, 'Finish Trees, Graphs & BFS/DFS Essentials', addDaysIso(today, 10), 1, `${addDaysIso(today, -1)}T20:15:00Z`);
  insertMilestone.run(g1, userId, 'Solve 30 Dynamic Programming Classics', addDaysIso(today, 25), 0, null);
  insertMilestone.run(g1, userId, 'Complete 5 Timed Mock Assessments', addDaysIso(today, 38), 0, null);

  insertMilestone.run(g2, userId, 'Run 3K continuously at comfortable cadence', addDaysIso(today, -4), 1, `${addDaysIso(today, -5)}T07:30:00Z`);
  insertMilestone.run(g2, userId, 'Hit 5K distance under 28 minutes', addDaysIso(today, 12), 0, null);
  insertMilestone.run(g2, userId, 'Time trial 5K under 25 minutes', addDaysIso(today, 29), 0, null);

  insertMilestone.run(g3, userId, 'Record 5 two-minute technical summaries', addDaysIso(today, 7), 1, `${addDaysIso(today, -2)}T17:45:00Z`);
  insertMilestone.run(g3, userId, 'Present lighting talk to peer group', addDaysIso(today, 28), 0, null);

  insertMilestone.run(g4, userId, 'Audit monthly expenses & set savings target', addDaysIso(today, -30), 1, `${addDaysIso(today, -31)}T12:00:00Z`);
  insertMilestone.run(g4, userId, 'Transfer final reserve milestone', addDaysIso(today, -2), 1, `${addDaysIso(today, -2)}T18:00:00Z`);

  // Activities over past 7 days + today + upcoming
  const insertActivity = db.prepare(
    `INSERT INTO activities (user_id, goal_id, name, description, category, scheduled_date, estimated_duration, priority, status, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertActCompletion = db.prepare(
    `INSERT OR IGNORE INTO activity_completions (activity_id, user_id, scheduled_date, completed_at)
     VALUES (?, ?, ?, ?)`
  );

  const pastTemplates = [
    { name: 'Practice DSA — 2 Graph Problems', goalId: g1, category: 'Education', duration: 45, priority: 'High' },
    { name: 'Morning Tempo Run', goalId: g2, category: 'Fitness', duration: 25, priority: 'Medium' },
    { name: 'Read 15 Pages of Non-Fiction', goalId: g3, category: 'Personal Development', duration: 20, priority: 'Low' },
    { name: 'English Speaking & Articulation Drill', goalId: g3, category: 'Communication', duration: 15, priority: 'Medium' },
  ];

  // Populate past 6 days with realistic completion patterns
  for (let offset = 6; offset >= 1; offset--) {
    const dt = addDaysIso(today, -offset);
    pastTemplates.forEach((tpl, idx) => {
      // Make most completed, leave 1 pending on two days for realistic charts
      const isCompleted = !(offset === 4 && idx === 3) && !(offset === 2 && idx === 2);
      const completedAt = isCompleted ? `${dt}T${String(9 + idx * 2).padStart(2, '0')}:30:00Z` : null;
      const actId = Number(
        insertActivity.run(
          userId,
          tpl.goalId,
          tpl.name,
          'Focused daily step toward long-term mastery.',
          tpl.category,
          dt,
          tpl.duration,
          tpl.priority,
          isCompleted ? 'Completed' : 'Pending',
          completedAt
        ).lastInsertRowid
      );
      if (isCompleted && completedAt) {
        insertActCompletion.run(actId, userId, dt, completedAt);
      }
    });
  }

  // Today's activities (mix of completed and pending)
  const todayActivities = [
    {
      name: 'Practice DSA — 2 Dynamic Programming Problems',
      desc: 'Work through Knapsack and Coin Change variations with clean complexity notes.',
      goalId: g1,
      category: 'Education',
      duration: 45,
      priority: 'High',
      completed: true,
    },
    {
      name: 'Morning 4K Easy Pace Run',
      desc: 'Keep heart rate in Zone 2 and finish with 5 minutes of calf stretching.',
      goalId: g2,
      category: 'Fitness',
      duration: 25,
      priority: 'Medium',
      completed: true,
    },
    {
      name: 'Improve English — 15 Min Articulation Exercise',
      desc: 'Summarize an engineering article aloud in 3 crisp takeaways.',
      goalId: g3,
      category: 'Communication',
      duration: 15,
      priority: 'Medium',
      completed: false,
    },
    {
      name: 'Read 10 Pages — Deep Work',
      desc: 'Take brief margin notes on distraction-free scheduling.',
      goalId: null,
      category: 'Personal Development',
      duration: 20,
      priority: 'Low',
      completed: false,
    },
    {
      name: 'Review System Design Notes',
      desc: 'Sketch caching and rate-limiting trade-offs from memory.',
      goalId: g1,
      category: 'Career',
      duration: 30,
      priority: 'High',
      completed: false,
    },
  ];

  for (const a of todayActivities) {
    const completedAt = a.completed ? `${today}T08:45:00Z` : null;
    const actId = Number(
      insertActivity.run(
        userId,
        a.goalId,
        a.name,
        a.desc,
        a.category,
        today,
        a.duration,
        a.priority,
        a.completed ? 'Completed' : 'Pending',
        completedAt
      ).lastInsertRowid
    );
    if (a.completed && completedAt) {
      insertActCompletion.run(actId, userId, today, completedAt);
    }
  }

  // Upcoming activities
  insertActivity.run(
    userId,
    g1,
    'Timed LeetCode Weekly Contest Practice',
    'Complete 3 medium problems under 60 minutes.',
    'Education',
    addDaysIso(today, 1),
    60,
    'High',
    'Pending',
    null
  );
  insertActivity.run(
    userId,
    g2,
    'Interval Sprint Track Session',
    '6 x 400m repeats with 90s jogging recovery.',
    'Fitness',
    addDaysIso(today, 1),
    35,
    'Medium',
    'Pending',
    null
  );
  insertActivity.run(
    userId,
    g3,
    'Draft 5-Minute Presentation Outline',
    'Focus on hook, concrete demo example, and crisp closing.',
    'Communication',
    addDaysIso(today, 2),
    30,
    'Medium',
    'Pending',
    null
  );

  // Habits
  const insertHabit = db.prepare(
    `INSERT INTO habits (user_id, name, description, category, frequency, scheduled_days, start_date, target_frequency)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertHabitComp = db.prepare(
    `INSERT OR IGNORE INTO habit_completions (habit_id, user_id, completed_date, completed_at)
     VALUES (?, ?, ?, ?)`
  );

  const h1 = Number(
    insertHabit.run(
      userId,
      'Wake Up at 6:30 AM',
      'Start the morning calmly without checking phone notifications for the first 30 minutes.',
      'Personal Development',
      'DAILY',
      '0,1,2,3,4,5,6',
      addDaysIso(today, -14),
      7
    ).lastInsertRowid
  );
  const h2 = Number(
    insertHabit.run(
      userId,
      'Drink 2.5L of Water',
      'Keep a refillable glass bottle at the desk and hydrate consistently.',
      'Fitness',
      'DAILY',
      '0,1,2,3,4,5,6',
      addDaysIso(today, -14),
      7
    ).lastInsertRowid
  );
  const h3 = Number(
    insertHabit.run(
      userId,
      'Practice Coding (45 mins)',
      'Dedicated distraction-free algorithms or project building block on weekdays.',
      'Career',
      'WEEKDAYS',
      '1,2,3,4,5',
      addDaysIso(today, -14),
      5
    ).lastInsertRowid
  );
  const h4 = Number(
    insertHabit.run(
      userId,
      'Read 15 Pages Before Sleep',
      'Replace late-night scrolling with calm reading.',
      'Education',
      'DAILY',
      '0,1,2,3,4,5,6',
      addDaysIso(today, -12),
      7
    ).lastInsertRowid
  );

  // Seed habit completions
  for (let i = 13; i >= 0; i--) {
    const dt = addDaysIso(today, -i);
    const dow = getDayOfWeekUtc(dt);
    if (i !== 9) insertHabitComp.run(h1, userId, dt, `${dt}T06:40:00Z`);
    if (i !== 6 && i !== 0) insertHabitComp.run(h2, userId, dt, `${dt}T20:00:00Z`);
    if ([1, 2, 3, 4, 5].includes(dow) && i !== 8) {
      insertHabitComp.run(h3, userId, dt, `${dt}T18:30:00Z`);
    }
    if (i <= 12 && i !== 5 && i !== 0) {
      insertHabitComp.run(h4, userId, dt, `${dt}T22:15:00Z`);
    }
  }

  // Journal entries
  const insertJournal = db.prepare(
    `INSERT INTO journal_entries (user_id, entry_date, learned_today, achieved_today, mistakes_made, improve_tomorrow, day_rating, day_summary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertJournal.run(
    userId,
    addDaysIso(today, -2),
    'Learned how memoization transforms exponential recursion into clean linear-time DP.',
    'Completed all planned study tasks and ran 4K without checking pace every minute.',
    'Spent 20 minutes switching tabs between documentation and messages.',
    'Keep phone in another room during the first Pomodoro block.',
    'Great',
    'Strong energy and steady momentum from morning through late afternoon.'
  );

  insertJournal.run(
    userId,
    addDaysIso(today, -1),
    'Practiced structuring explanations using Context -> Action -> Outcome.',
    'Wrapped up the Trees & Graphs milestone ahead of target date.',
    'Started evening reading a bit too late.',
    'Begin wind-down routine 20 minutes earlier so sleep stays consistent.',
    'Good',
    'Productive weekday with a solid finish on the milestone.'
  );

  // Focus sessions
  const insertFocus = db.prepare(
    `INSERT INTO focus_sessions (user_id, goal_id, activity_id, mode, duration_minutes, started_at, completed_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertFocus.run(userId, g1, null, 'FOCUS', 25, `${addDaysIso(today, -2)}T09:00:00Z`, `${addDaysIso(today, -2)}T09:25:00Z`, 'Graph traversal patterns review');
  insertFocus.run(userId, g1, null, 'FOCUS', 25, `${addDaysIso(today, -1)}T10:00:00Z`, `${addDaysIso(today, -1)}T10:25:00Z`, 'DFS recursion tree walkthrough');
  insertFocus.run(userId, g3, null, 'FOCUS', 25, `${addDaysIso(today, -1)}T16:00:00Z`, `${addDaysIso(today, -1)}T16:25:00Z`, 'Prepared speaking notes');
  insertFocus.run(userId, g1, null, 'FOCUS', 25, `${today}T08:00:00Z`, `${today}T08:25:00Z`, 'Dynamic programming morning sprint');

  // Set realistic XP and evaluate achievements
  db.prepare('UPDATE users SET xp = 685 WHERE id = ?').run(userId);
  evaluateAchievements(userId);
}
