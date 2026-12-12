import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import {
  addDaysIso,
  awardXp,
  computeGoalProgress,
  computeHabitStats,
  computeLevelInfo,
  computeUserActivityStreak,
  db,
  diffDaysIso,
  evaluateAchievements,
  getDailyQuote,
  getDayOfWeekUtc,
  getTodayIso,
  isValidIsoDate,
  parseScheduledDays,
  seedSampleDataForUser,
} from './db.ts';
import {
  clearSessionCookie,
  hashPassword,
  requireAuth,
  sendError,
  setSessionCookie,
  signToken,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';

export const apiRouter = Router();

const VALID_CATEGORIES = new Set([
  'Education',
  'Career',
  'Fitness',
  'Personal Development',
  'Communication',
  'Finance',
  'Other',
]);
const VALID_PRIORITIES = new Set(['Low', 'Medium', 'High']);
const VALID_GOAL_STATUSES = new Set(['Not Started', 'In Progress', 'Completed', 'On Hold']);
const VALID_DAY_RATINGS = new Set(['Great', 'Good', 'Okay', 'Challenging', 'Tough']);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function buildUserResponse(userRow: {
  id: number;
  full_name: string;
  email: string;
  xp: number;
  created_at?: string;
}) {
  const levelInfo = computeLevelInfo(Number(userRow.xp ?? 0));
  return {
    id: Number(userRow.id),
    fullName: userRow.full_name,
    email: userRow.email,
    createdAt: userRow.created_at ?? null,
    ...levelInfo,
  };
}

// ============================================================================
// MODULE 1: AUTHENTICATION & PROFILE
// ============================================================================

apiRouter.post('/auth/register', async (req: Request, res: Response) => {
  try {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;

    if (fullName.length < 2 || fullName.length > 80) {
      sendError(res, req, 400, 'Full name must be between 2 and 80 characters.');
      return;
    }
    if (!isValidEmail(email)) {
      sendError(res, req, 400, 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      sendError(res, req, 400, 'Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      sendError(res, req, 400, 'Passwords do not match.');
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      sendError(res, req, 409, 'An account with this email already exists.');
      return;
    }

    const passwordHash = await hashPassword(password);
    const info = db
      .prepare('INSERT INTO users (full_name, email, password_hash, xp) VALUES (?, ?, ?, 0)')
      .run(fullName, email, passwordHash);

    const userId = Number(info.lastInsertRowid);
    const created = db
      .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
      .get(userId) as { id: number; full_name: string; email: string; xp: number; created_at: string };

    const token = signToken(userId);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: buildUserResponse(created) });
  } catch (err) {
    console.error('Register error:', err);
    sendError(res, req, 500, 'Unable to create account right now. Please try again.');
  }
});

apiRouter.post('/auth/login', async (req: Request, res: Response) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      sendError(res, req, 400, 'Please enter both your email and password.');
      return;
    }

    const userRow = db
      .prepare('SELECT id, full_name, email, password_hash, xp, created_at FROM users WHERE email = ?')
      .get(email) as
      | {
          id: number;
          full_name: string;
          email: string;
          password_hash: string;
          xp: number;
          created_at: string;
        }
      | undefined;

    if (!userRow) {
      sendError(res, req, 401, 'Invalid email or password.');
      return;
    }

    const ok = await verifyPassword(password, userRow.password_hash);
    if (!ok) {
      sendError(res, req, 401, 'Invalid email or password.');
      return;
    }

    const token = signToken(Number(userRow.id));
    setSessionCookie(res, token);
    res.json({ token, user: buildUserResponse(userRow) });
  } catch (err) {
    console.error('Login error:', err);
    sendError(res, req, 500, 'Unable to sign in right now. Please try again.');
  }
});

apiRouter.post('/auth/demo', async (req: Request, res: Response) => {
  try {
    const demoEmail = 'demo@levelup.app';
    let userRow = db
      .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE email = ?')
      .get(demoEmail) as
      | { id: number; full_name: string; email: string; xp: number; created_at: string }
      | undefined;

    if (!userRow) {
      const passwordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const info = db
        .prepare('INSERT INTO users (full_name, email, password_hash, xp) VALUES (?, ?, ?, 0)')
        .run('Alex Rivera', demoEmail, passwordHash);
      const userId = Number(info.lastInsertRowid);
      seedSampleDataForUser(userId);
      userRow = db
        .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
        .get(userId) as { id: number; full_name: string; email: string; xp: number; created_at: string };
    }

    const token = signToken(Number(userRow.id));
    setSessionCookie(res, token);
    res.json({ token, user: buildUserResponse(userRow) });
  } catch (err) {
    console.error('Demo login error:', err);
    sendError(res, req, 500, 'Unable to open demo workspace.');
  }
});

apiRouter.post('/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  const userRow = db
    .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
    .get(req.user!.id) as { id: number; full_name: string; email: string; xp: number; created_at: string };
  const token = signToken(req.user!.id);
  res.json({ token, user: buildUserResponse(userRow) });
});

// Profile routes
apiRouter.get('/users/profile', requireAuth, (req: AuthRequest, res: Response) => {
  const userRow = db
    .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
    .get(req.user!.id) as { id: number; full_name: string; email: string; xp: number; created_at: string };
  res.json(buildUserResponse(userRow));
});

apiRouter.put('/users/profile', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (fullName.length < 2 || fullName.length > 80) {
      sendError(res, req, 400, 'Full name must be between 2 and 80 characters.');
      return;
    }
    if (!isValidEmail(email)) {
      sendError(res, req, 400, 'Please enter a valid email address.');
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
      .get(email, req.user!.id);
    if (duplicate) {
      sendError(res, req, 409, 'That email address is already in use by another account.');
      return;
    }

    db.prepare(
      `UPDATE users SET full_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(fullName, email, req.user!.id);

    const updated = db
      .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
      .get(req.user!.id) as { id: number; full_name: string; email: string; xp: number; created_at: string };

    res.json({ user: buildUserResponse(updated) });
  } catch (err) {
    console.error('Update profile error:', err);
    sendError(res, req, 500, 'Failed to update profile.');
  }
});

apiRouter.put('/users/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : newPassword;

    if (!currentPassword || !newPassword) {
      sendError(res, req, 400, 'Please provide your current and new passwords.');
      return;
    }
    if (newPassword.length < 8) {
      sendError(res, req, 400, 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      sendError(res, req, 400, 'New passwords do not match.');
      return;
    }

    const userRow = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as { password_hash: string };

    const valid = await verifyPassword(currentPassword, userRow.password_hash);
    if (!valid) {
      sendError(res, req, 400, 'Current password is incorrect.');
      return;
    }

    const newHash = await hashPassword(newPassword);
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      newHash,
      req.user!.id
    );

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    sendError(res, req, 500, 'Failed to change password.');
  }
});

apiRouter.post('/users/seed-sample', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    seedSampleDataForUser(req.user!.id);
    const updated = db
      .prepare('SELECT id, full_name, email, xp, created_at FROM users WHERE id = ?')
      .get(req.user!.id) as { id: number; full_name: string; email: string; xp: number; created_at: string };
    res.json({ message: 'Sample goals, habits, and activities loaded.', user: buildUserResponse(updated) });
  } catch (err) {
    console.error('Seed sample error:', err);
    sendError(res, req, 500, 'Failed to load sample data.');
  }
});

// ============================================================================
// MODULE 3: GOALS & MILESTONES
// ============================================================================

function formatGoalRow(row: Record<string, unknown>, userId: number, todayIso: string) {
  const goalId = Number(row.id);
  const status = String(row.status);
  const stats = computeGoalProgress(goalId, userId, status);
  const targetDate = String(row.target_date);
  const remainingDays = diffDaysIso(todayIso, targetDate);

  return {
    id: goalId,
    title: String(row.title),
    description: String(row.description ?? ''),
    category: String(row.category),
    startDate: String(row.start_date),
    targetDate,
    priority: String(row.priority),
    status,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    remainingDays,
    ...stats,
  };
}

apiRouter.get('/goals', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    let sql = 'SELECT * FROM goals WHERE user_id = ?';
    const params: (string | number)[] = [userId];

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (status && status !== 'All') {
      sql += ' AND status = ?';
      params.push(status);
    }
    sql += ' ORDER BY CASE status WHEN \'In Progress\' THEN 1 WHEN \'Not Started\' THEN 2 WHEN \'On Hold\' THEN 3 ELSE 4 END, target_date ASC';

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    let formatted = rows.map((r) => formatGoalRow(r, userId, todayIso));

    if (search) {
      formatted = formatted.filter(
        (g) =>
          g.title.toLowerCase().includes(search) ||
          g.description.toLowerCase().includes(search) ||
          g.category.toLowerCase().includes(search)
      );
    }

    res.json({ goals: formatted });
  } catch (err) {
    console.error('Get goals error:', err);
    sendError(res, req, 500, 'Failed to load goals.');
  }
});

apiRouter.post('/goals', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Personal Development';
    const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : getTodayIso();
    const targetDate = typeof req.body?.targetDate === 'string' ? req.body.targetDate.trim() : '';
    const priority = typeof req.body?.priority === 'string' ? req.body.priority.trim() : 'Medium';
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : 'In Progress';

    if (!title) {
      sendError(res, req, 400, 'Goal title cannot be empty.');
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      sendError(res, req, 400, 'Invalid goal category.');
      return;
    }
    if (!VALID_PRIORITIES.has(priority)) {
      sendError(res, req, 400, 'Invalid goal priority.');
      return;
    }
    if (!VALID_GOAL_STATUSES.has(status)) {
      sendError(res, req, 400, 'Invalid goal status.');
      return;
    }
    if (!isValidIsoDate(startDate) || !isValidIsoDate(targetDate)) {
      sendError(res, req, 400, 'Start date and target completion date must be valid dates.');
      return;
    }
    if (targetDate < startDate) {
      sendError(res, req, 400, 'Target completion date cannot be earlier than start date.');
      return;
    }

    const completedAt = status === 'Completed' ? new Date().toISOString() : null;
    const info = db
      .prepare(
        `INSERT INTO goals (user_id, title, description, category, start_date, target_date, priority, status, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, title, description, category, startDate, targetDate, priority, status, completedAt);

    let unlocked: unknown[] = [];
    if (status === 'Completed') {
      awardXp(userId, 150);
      unlocked = evaluateAchievements(userId);
    }

    const created = db.prepare('SELECT * FROM goals WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<
      string,
      unknown
    >;

    res.status(201).json({
      goal: formatGoalRow(created, userId, getTodayIso()),
      unlockedAchievements: unlocked,
    });
  } catch (err) {
    console.error('Create goal error:', err);
    sendError(res, req, 500, 'Failed to create goal.');
  }
});

apiRouter.get('/goals/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId)) {
      sendError(res, req, 400, 'Invalid goal ID.');
      return;
    }

    const row = db
      .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
      .get(goalId, userId) as Record<string, unknown> | undefined;

    if (!row) {
      sendError(res, req, 404, 'Goal not found.');
      return;
    }

    const milestones = db
      .prepare(
        'SELECT id, goal_id, title, due_date, is_completed, completed_at, created_at FROM milestones WHERE goal_id = ? AND user_id = ? ORDER BY is_completed ASC, id ASC'
      )
      .all(goalId, userId) as Array<Record<string, unknown>>;

    const activities = db
      .prepare(
        'SELECT * FROM activities WHERE goal_id = ? AND user_id = ? ORDER BY scheduled_date DESC, id DESC'
      )
      .all(goalId, userId) as Array<Record<string, unknown>>;

    res.json({
      goal: formatGoalRow(row, userId, getTodayIso()),
      milestones: milestones.map((m) => ({
        id: Number(m.id),
        goalId: Number(m.goal_id),
        title: String(m.title),
        dueDate: m.due_date ? String(m.due_date) : null,
        isCompleted: Boolean(m.is_completed),
        completedAt: m.completed_at ? String(m.completed_at) : null,
      })),
      activities: activities.map((a) => ({
        id: Number(a.id),
        goalId: a.goal_id ? Number(a.goal_id) : null,
        name: String(a.name),
        description: String(a.description ?? ''),
        category: String(a.category),
        scheduledDate: String(a.scheduled_date),
        estimatedDuration: Number(a.estimated_duration),
        priority: String(a.priority),
        status: String(a.status),
        completedAt: a.completed_at ? String(a.completed_at) : null,
      })),
    });
  } catch (err) {
    console.error('Get goal detail error:', err);
    sendError(res, req, 500, 'Failed to load goal details.');
  }
});

apiRouter.put('/goals/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId)) {
      sendError(res, req, 400, 'Invalid goal ID.');
      return;
    }

    const existing = db
      .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
      .get(goalId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      sendError(res, req, 404, 'Goal not found.');
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : String(existing.title);
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : String(existing.description ?? '');
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : String(existing.category);
    const startDate =
      typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : String(existing.start_date);
    const targetDate =
      typeof req.body?.targetDate === 'string' ? req.body.targetDate.trim() : String(existing.target_date);
    const priority =
      typeof req.body?.priority === 'string' ? req.body.priority.trim() : String(existing.priority);
    const status =
      typeof req.body?.status === 'string' ? req.body.status.trim() : String(existing.status);

    if (!title) {
      sendError(res, req, 400, 'Goal title cannot be empty.');
      return;
    }
    if (!VALID_CATEGORIES.has(category) || !VALID_PRIORITIES.has(priority) || !VALID_GOAL_STATUSES.has(status)) {
      sendError(res, req, 400, 'Invalid category, priority, or status.');
      return;
    }
    if (!isValidIsoDate(startDate) || !isValidIsoDate(targetDate) || targetDate < startDate) {
      sendError(res, req, 400, 'Target completion date must be valid and on or after start date.');
      return;
    }

    const wasCompleted = existing.status === 'Completed';
    const isNowCompleted = status === 'Completed';
    const completedAt = isNowCompleted
      ? (existing.completed_at ? String(existing.completed_at) : new Date().toISOString())
      : null;

    db.prepare(
      `UPDATE goals
       SET title = ?, description = ?, category = ?, start_date = ?, target_date = ?, priority = ?, status = ?, completed_at = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(title, description, category, startDate, targetDate, priority, status, completedAt, goalId, userId);

    let unlocked: unknown[] = [];
    if (!wasCompleted && isNowCompleted) {
      awardXp(userId, 150);
      unlocked = evaluateAchievements(userId);
    }

    const updated = db.prepare('SELECT * FROM goals WHERE id = ?').get(goalId) as Record<string, unknown>;
    res.json({
      goal: formatGoalRow(updated, userId, getTodayIso()),
      unlockedAchievements: unlocked,
      justCompleted: !wasCompleted && isNowCompleted,
    });
  } catch (err) {
    console.error('Update goal error:', err);
    sendError(res, req, 500, 'Failed to update goal.');
  }
});

apiRouter.delete('/goals/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const goalId = Number(req.params.id);
  if (!Number.isInteger(goalId)) {
    sendError(res, req, 400, 'Invalid goal ID.');
    return;
  }
  const info = db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(goalId, req.user!.id);
  if (Number(info.changes) === 0) {
    sendError(res, req, 404, 'Goal not found.');
    return;
  }
  res.json({ message: 'Goal deleted.' });
});

// Milestones
apiRouter.get('/goals/:goalId/milestones', requireAuth, (req: AuthRequest, res: Response) => {
  const goalId = Number(req.params.goalId);
  const goal = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, req.user!.id);
  if (!goal) {
    sendError(res, req, 404, 'Goal not found.');
    return;
  }
  const rows = db
    .prepare('SELECT * FROM milestones WHERE goal_id = ? AND user_id = ? ORDER BY is_completed ASC, id ASC')
    .all(goalId, req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    milestones: rows.map((m) => ({
      id: Number(m.id),
      goalId: Number(m.goal_id),
      title: String(m.title),
      dueDate: m.due_date ? String(m.due_date) : null,
      isCompleted: Boolean(m.is_completed),
      completedAt: m.completed_at ? String(m.completed_at) : null,
    })),
  });
});

apiRouter.post('/goals/:goalId/milestones', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const goalId = Number(req.params.goalId);
    const goal = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
    if (!goal) {
      sendError(res, req, 404, 'Goal not found.');
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const dueDate =
      typeof req.body?.dueDate === 'string' && req.body.dueDate.trim() ? req.body.dueDate.trim() : null;

    if (!title) {
      sendError(res, req, 400, 'Milestone title cannot be empty.');
      return;
    }
    if (dueDate && !isValidIsoDate(dueDate)) {
      sendError(res, req, 400, 'Invalid milestone due date.');
      return;
    }

    const info = db
      .prepare('INSERT INTO milestones (goal_id, user_id, title, due_date) VALUES (?, ?, ?, ?)')
      .run(goalId, userId, title, dueDate);

    res.status(201).json({
      milestone: {
        id: Number(info.lastInsertRowid),
        goalId,
        title,
        dueDate,
        isCompleted: false,
        completedAt: null,
      },
    });
  } catch (err) {
    console.error('Create milestone error:', err);
    sendError(res, req, 500, 'Failed to create milestone.');
  }
});

apiRouter.put('/milestones/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const milestoneId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM milestones WHERE id = ? AND user_id = ?')
      .get(milestoneId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      sendError(res, req, 404, 'Milestone not found.');
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : String(existing.title);
    const dueDate =
      req.body?.dueDate === undefined
        ? (existing.due_date ? String(existing.due_date) : null)
        : req.body.dueDate
          ? String(req.body.dueDate).trim()
          : null;
    const isCompleted =
      typeof req.body?.isCompleted === 'boolean' ? req.body.isCompleted : Boolean(existing.is_completed);

    if (!title) {
      sendError(res, req, 400, 'Milestone title cannot be empty.');
      return;
    }

    const wasCompleted = Boolean(existing.is_completed);
    const completedAt = isCompleted
      ? (existing.completed_at ? String(existing.completed_at) : new Date().toISOString())
      : null;

    db.prepare(
      'UPDATE milestones SET title = ?, due_date = ?, is_completed = ?, completed_at = ? WHERE id = ? AND user_id = ?'
    ).run(title, dueDate, isCompleted ? 1 : 0, completedAt, milestoneId, userId);

    if (!wasCompleted && isCompleted) {
      awardXp(userId, 40);
    } else if (wasCompleted && !isCompleted) {
      awardXp(userId, -40);
    }

    res.json({
      milestone: {
        id: milestoneId,
        goalId: Number(existing.goal_id),
        title,
        dueDate,
        isCompleted,
        completedAt,
      },
    });
  } catch (err) {
    console.error('Update milestone error:', err);
    sendError(res, req, 500, 'Failed to update milestone.');
  }
});

apiRouter.delete('/milestones/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const milestoneId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM milestones WHERE id = ? AND user_id = ?')
    .run(milestoneId, req.user!.id);
  if (Number(info.changes) === 0) {
    sendError(res, req, 404, 'Milestone not found.');
    return;
  }
  res.json({ message: 'Milestone deleted.' });
});

// ============================================================================
// MODULE 4: DAILY ACTIVITY TRACKER
// ============================================================================

function formatActivityRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    goalId: row.goal_id ? Number(row.goal_id) : null,
    goalTitle: row.goal_title ? String(row.goal_title) : null,
    name: String(row.name),
    description: String(row.description ?? ''),
    category: String(row.category),
    scheduledDate: String(row.scheduled_date),
    estimatedDuration: Number(row.estimated_duration),
    priority: String(row.priority),
    status: String(row.status),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
  };
}

apiRouter.get('/activities', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const goalId = typeof req.query.goalId === 'string' && req.query.goalId ? Number(req.query.goalId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let sql = `
      SELECT a.*, g.title AS goal_title
      FROM activities a
      LEFT JOIN goals g ON g.id = a.goal_id AND g.user_id = a.user_id
      WHERE a.user_id = ?
    `;
    const params: (string | number)[] = [userId];

    if (date && isValidIsoDate(date)) {
      sql += ' AND a.scheduled_date = ?';
      params.push(date);
    }
    if (category && category !== 'All') {
      sql += ' AND a.category = ?';
      params.push(category);
    }
    if (status && status !== 'All') {
      sql += ' AND a.status = ?';
      params.push(status);
    }
    if (goalId && Number.isInteger(goalId)) {
      sql += ' AND a.goal_id = ?';
      params.push(goalId);
    }

    sql += ` ORDER BY a.scheduled_date DESC, CASE a.status WHEN 'Pending' THEN 1 ELSE 2 END, CASE a.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, a.id DESC`;

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    let activities = rows.map(formatActivityRow);

    if (search) {
      activities = activities.filter(
        (a) =>
          a.name.toLowerCase().includes(search) ||
          a.description.toLowerCase().includes(search) ||
          a.category.toLowerCase().includes(search) ||
          (a.goalTitle && a.goalTitle.toLowerCase().includes(search))
      );
    }

    const completedCount = activities.filter((a) => a.status === 'Completed').length;
    const completionPercentage =
      activities.length > 0 ? Math.round((completedCount / activities.length) * 100) : 0;

    res.json({
      activities,
      summary: {
        total: activities.length,
        completed: completedCount,
        pending: activities.length - completedCount,
        completionPercentage,
      },
    });
  } catch (err) {
    console.error('Get activities error:', err);
    sendError(res, req, 500, 'Failed to load activities.');
  }
});

apiRouter.post('/activities', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const goalId = req.body?.goalId ? Number(req.body.goalId) : null;
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Personal Development';
    const scheduledDate =
      typeof req.body?.scheduledDate === 'string' ? req.body.scheduledDate.trim() : getTodayIso();
    const estimatedDuration = Number(req.body?.estimatedDuration ?? 30);
    const priority = typeof req.body?.priority === 'string' ? req.body.priority.trim() : 'Medium';

    if (!name) {
      sendError(res, req, 400, 'Activity name cannot be empty.');
      return;
    }
    if (!Number.isFinite(estimatedDuration) || estimatedDuration <= 0 || estimatedDuration > 720) {
      sendError(res, req, 400, 'Estimated duration must be a positive number of minutes (1–720).');
      return;
    }
    if (!isValidIsoDate(scheduledDate)) {
      sendError(res, req, 400, 'Scheduled date must be a valid date.');
      return;
    }
    if (!VALID_CATEGORIES.has(category) || !VALID_PRIORITIES.has(priority)) {
      sendError(res, req, 400, 'Invalid category or priority.');
      return;
    }

    if (goalId !== null) {
      const ownedGoal = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
      if (!ownedGoal) {
        sendError(res, req, 400, 'Selected goal was not found.');
        return;
      }
    }

    const info = db
      .prepare(
        `INSERT INTO activities (user_id, goal_id, name, description, category, scheduled_date, estimated_duration, priority, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
      )
      .run(userId, goalId, name, description, category, scheduledDate, Math.round(estimatedDuration), priority);

    const created = db
      .prepare(
        `SELECT a.*, g.title AS goal_title FROM activities a LEFT JOIN goals g ON g.id = a.goal_id WHERE a.id = ?`
      )
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;

    res.status(201).json({ activity: formatActivityRow(created) });
  } catch (err) {
    console.error('Create activity error:', err);
    sendError(res, req, 500, 'Failed to create activity.');
  }
});

apiRouter.get('/activities/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const actId = Number(req.params.id);
  const row = db
    .prepare(
      `SELECT a.*, g.title AS goal_title FROM activities a LEFT JOIN goals g ON g.id = a.goal_id WHERE a.id = ? AND a.user_id = ?`
    )
    .get(actId, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    sendError(res, req, 404, 'Activity not found.');
    return;
  }
  res.json({ activity: formatActivityRow(row) });
});

apiRouter.put('/activities/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const actId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM activities WHERE id = ? AND user_id = ?')
      .get(actId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      sendError(res, req, 404, 'Activity not found.');
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : String(existing.name);
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : String(existing.description ?? '');
    const goalId =
      req.body?.goalId === undefined
        ? (existing.goal_id ? Number(existing.goal_id) : null)
        : req.body.goalId
          ? Number(req.body.goalId)
          : null;
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : String(existing.category);
    const scheduledDate =
      typeof req.body?.scheduledDate === 'string'
        ? req.body.scheduledDate.trim()
        : String(existing.scheduled_date);
    const estimatedDuration =
      req.body?.estimatedDuration !== undefined
        ? Number(req.body.estimatedDuration)
        : Number(existing.estimated_duration);
    const priority =
      typeof req.body?.priority === 'string' ? req.body.priority.trim() : String(existing.priority);

    if (!name) {
      sendError(res, req, 400, 'Activity name cannot be empty.');
      return;
    }
    if (!Number.isFinite(estimatedDuration) || estimatedDuration <= 0 || estimatedDuration > 720) {
      sendError(res, req, 400, 'Estimated duration must be between 1 and 720 minutes.');
      return;
    }
    if (!isValidIsoDate(scheduledDate)) {
      sendError(res, req, 400, 'Scheduled date must be valid.');
      return;
    }
    if (!VALID_CATEGORIES.has(category) || !VALID_PRIORITIES.has(priority)) {
      sendError(res, req, 400, 'Invalid category or priority.');
      return;
    }
    if (goalId !== null) {
      const ownedGoal = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
      if (!ownedGoal) {
        sendError(res, req, 400, 'Selected goal was not found.');
        return;
      }
    }

    db.prepare(
      `UPDATE activities
       SET goal_id = ?, name = ?, description = ?, category = ?, scheduled_date = ?, estimated_duration = ?, priority = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(goalId, name, description, category, scheduledDate, Math.round(estimatedDuration), priority, actId, userId);

    const updated = db
      .prepare(
        `SELECT a.*, g.title AS goal_title FROM activities a LEFT JOIN goals g ON g.id = a.goal_id WHERE a.id = ?`
      )
      .get(actId) as Record<string, unknown>;

    res.json({ activity: formatActivityRow(updated) });
  } catch (err) {
    console.error('Update activity error:', err);
    sendError(res, req, 500, 'Failed to update activity.');
  }
});

apiRouter.delete('/activities/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const actId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM activities WHERE id = ? AND user_id = ?')
    .run(actId, req.user!.id);
  if (Number(info.changes) === 0) {
    sendError(res, req, 404, 'Activity not found.');
    return;
  }
  res.json({ message: 'Activity deleted.' });
});

apiRouter.patch('/activities/:id/complete', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const actId = Number(req.params.id);
    const activity = db
      .prepare('SELECT * FROM activities WHERE id = ? AND user_id = ?')
      .get(actId, userId) as Record<string, unknown> | undefined;

    if (!activity) {
      sendError(res, req, 404, 'Activity not found.');
      return;
    }

    const scheduledDate = String(activity.scheduled_date);

    // Prevent duplicate completion for the same scheduled occurrence
    const existingCompletion = db
      .prepare('SELECT id FROM activity_completions WHERE activity_id = ? AND scheduled_date = ?')
      .get(actId, scheduledDate);

    if (existingCompletion || activity.status === 'Completed') {
      sendError(res, req, 409, 'This activity has already been completed for its scheduled date.');
      return;
    }

    const nowIso = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO activity_completions (activity_id, user_id, scheduled_date, completed_at)
         VALUES (?, ?, ?, ?)`
      ).run(actId, userId, scheduledDate, nowIso);

      db.prepare(
        `UPDATE activities SET status = 'Completed', completed_at = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`
      ).run(nowIso, actId, userId);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const newXp = awardXp(userId, 25);
    const unlockedAchievements = evaluateAchievements(userId);

    const updated = db
      .prepare(
        `SELECT a.*, g.title AS goal_title FROM activities a LEFT JOIN goals g ON g.id = a.goal_id WHERE a.id = ?`
      )
      .get(actId) as Record<string, unknown>;

    res.json({
      activity: formatActivityRow(updated),
      xpAwarded: 25,
      levelInfo: computeLevelInfo(newXp),
      unlockedAchievements,
    });
  } catch (err) {
    console.error('Complete activity error:', err);
    sendError(res, req, 500, 'Failed to complete activity.');
  }
});

apiRouter.patch('/activities/:id/pending', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const actId = Number(req.params.id);
    const activity = db
      .prepare('SELECT * FROM activities WHERE id = ? AND user_id = ?')
      .get(actId, userId) as Record<string, unknown> | undefined;

    if (!activity) {
      sendError(res, req, 404, 'Activity not found.');
      return;
    }

    const scheduledDate = String(activity.scheduled_date);
    const wasCompleted = activity.status === 'Completed';

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM activity_completions WHERE activity_id = ? AND scheduled_date = ?').run(
        actId,
        scheduledDate
      );
      db.prepare(
        `UPDATE activities SET status = 'Pending', completed_at = NULL, updated_at = datetime('now') WHERE id = ? AND user_id = ?`
      ).run(actId, userId);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    if (wasCompleted) {
      awardXp(userId, -25);
    }

    const updated = db
      .prepare(
        `SELECT a.*, g.title AS goal_title FROM activities a LEFT JOIN goals g ON g.id = a.goal_id WHERE a.id = ?`
      )
      .get(actId) as Record<string, unknown>;

    res.json({ activity: formatActivityRow(updated) });
  } catch (err) {
    console.error('Pending activity error:', err);
    sendError(res, req, 500, 'Failed to mark activity as pending.');
  }
});

// ============================================================================
// MODULE 5: HABIT TRACKER
// ============================================================================

function formatHabitWithStats(row: Record<string, unknown>, userId: number, todayIso: string) {
  const habitId = Number(row.id);
  const compRows = db
    .prepare('SELECT completed_date FROM habit_completions WHERE habit_id = ? AND user_id = ?')
    .all(habitId, userId) as Array<{ completed_date: string }>;

  const stats = computeHabitStats(
    String(row.start_date),
    String(row.scheduled_days),
    compRows.map((c) => c.completed_date),
    todayIso
  );

  return {
    id: habitId,
    name: String(row.name),
    description: String(row.description ?? ''),
    category: String(row.category),
    frequency: String(row.frequency),
    scheduledDays: parseScheduledDays(String(row.scheduled_days)),
    startDate: String(row.start_date),
    targetFrequency: Number(row.target_frequency),
    createdAt: String(row.created_at),
    ...stats,
  };
}

apiRouter.get('/habits', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();
    const rows = db
      .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Array<Record<string, unknown>>;

    res.json({
      today: todayIso,
      habits: rows.map((r) => formatHabitWithStats(r, userId, todayIso)),
    });
  } catch (err) {
    console.error('Get habits error:', err);
    sendError(res, req, 500, 'Failed to load habits.');
  }
});

apiRouter.post('/habits', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Personal Development';
    const frequency = req.body?.frequency === 'WEEKDAYS' || req.body?.frequency === 'CUSTOM' ? req.body.frequency : 'DAILY';
    const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : getTodayIso();

    let scheduledDaysArr: number[] = [0, 1, 2, 3, 4, 5, 6];
    if (frequency === 'WEEKDAYS') {
      scheduledDaysArr = [1, 2, 3, 4, 5];
    } else if (frequency === 'CUSTOM' && Array.isArray(req.body?.scheduledDays)) {
      const cleaned = req.body.scheduledDays
        .map(Number)
        .filter((n: number) => Number.isInteger(n) && n >= 0 && n <= 6);
      if (cleaned.length === 0) {
        sendError(res, req, 400, 'Please select at least one scheduled weekday.');
        return;
      }
      scheduledDaysArr = Array.from(new Set<number>(cleaned)).sort((a, b) => a - b);
    }

    const targetFrequency = Number(req.body?.targetFrequency ?? scheduledDaysArr.length);

    if (!name) {
      sendError(res, req, 400, 'Habit name cannot be empty.');
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      sendError(res, req, 400, 'Invalid habit category.');
      return;
    }
    if (!isValidIsoDate(startDate)) {
      sendError(res, req, 400, 'Start date must be a valid date.');
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO habits (user_id, name, description, category, frequency, scheduled_days, start_date, target_frequency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        name,
        description,
        category,
        frequency,
        scheduledDaysArr.join(','),
        startDate,
        Math.max(1, Math.min(7, targetFrequency))
      );

    const created = db.prepare('SELECT * FROM habits WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<
      string,
      unknown
    >;

    res.status(201).json({ habit: formatHabitWithStats(created, userId, getTodayIso()) });
  } catch (err) {
    console.error('Create habit error:', err);
    sendError(res, req, 500, 'Failed to create habit.');
  }
});

apiRouter.put('/habits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const habitId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
      .get(habitId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      sendError(res, req, 404, 'Habit not found.');
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : String(existing.name);
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : String(existing.description ?? '');
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : String(existing.category);
    const frequency =
      typeof req.body?.frequency === 'string' ? req.body.frequency : String(existing.frequency);
    const startDate =
      typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : String(existing.start_date);

    let scheduledDaysArr = parseScheduledDays(String(existing.scheduled_days));
    if (frequency === 'DAILY') {
      scheduledDaysArr = [0, 1, 2, 3, 4, 5, 6];
    } else if (frequency === 'WEEKDAYS') {
      scheduledDaysArr = [1, 2, 3, 4, 5];
    } else if (Array.isArray(req.body?.scheduledDays)) {
      const cleaned = req.body.scheduledDays
        .map(Number)
        .filter((n: number) => Number.isInteger(n) && n >= 0 && n <= 6);
      if (cleaned.length > 0) {
        scheduledDaysArr = Array.from(new Set<number>(cleaned)).sort((a, b) => a - b);
      }
    }

    const targetFrequency = Number(req.body?.targetFrequency ?? scheduledDaysArr.length);

    if (!name || !VALID_CATEGORIES.has(category) || !isValidIsoDate(startDate)) {
      sendError(res, req, 400, 'Please provide valid habit details.');
      return;
    }

    db.prepare(
      `UPDATE habits
       SET name = ?, description = ?, category = ?, frequency = ?, scheduled_days = ?, start_date = ?, target_frequency = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(
      name,
      description,
      category,
      frequency,
      scheduledDaysArr.join(','),
      startDate,
      Math.max(1, Math.min(7, targetFrequency)),
      habitId,
      userId
    );

    const updated = db.prepare('SELECT * FROM habits WHERE id = ?').get(habitId) as Record<string, unknown>;
    res.json({ habit: formatHabitWithStats(updated, userId, getTodayIso()) });
  } catch (err) {
    console.error('Update habit error:', err);
    sendError(res, req, 500, 'Failed to update habit.');
  }
});

apiRouter.delete('/habits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const habitId = Number(req.params.id);
  const info = db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(habitId, req.user!.id);
  if (Number(info.changes) === 0) {
    sendError(res, req, 404, 'Habit not found.');
    return;
  }
  res.json({ message: 'Habit deleted.' });
});

apiRouter.post('/habits/:id/completions', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const habitId = Number(req.params.id);
    const todayIso = getTodayIso();
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : todayIso;
    const toggle = req.body?.toggle !== false;

    if (!isValidIsoDate(date)) {
      sendError(res, req, 400, 'Invalid completion date.');
      return;
    }
    if (date > todayIso) {
      sendError(res, req, 400, 'Cannot mark future dates as completed.');
      return;
    }

    const habit = db
      .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
      .get(habitId, userId) as Record<string, unknown> | undefined;
    if (!habit) {
      sendError(res, req, 404, 'Habit not found.');
      return;
    }

    const existing = db
      .prepare('SELECT id FROM habit_completions WHERE habit_id = ? AND completed_date = ?')
      .get(habitId, date);

    let completed = false;
    let unlockedAchievements: unknown[] = [];

    if (existing) {
      if (!toggle) {
        sendError(res, req, 409, 'Habit is already completed for this date.');
        return;
      }
      db.prepare('DELETE FROM habit_completions WHERE habit_id = ? AND completed_date = ?').run(habitId, date);
      awardXp(userId, -15);
      completed = false;
    } else {
      db.prepare(
        `INSERT INTO habit_completions (habit_id, user_id, completed_date, completed_at)
         VALUES (?, ?, ?, ?)`
      ).run(habitId, userId, date, new Date().toISOString());
      awardXp(userId, 15);
      unlockedAchievements = evaluateAchievements(userId);
      completed = true;
    }

    res.json({
      completed,
      date,
      habit: formatHabitWithStats(habit, userId, todayIso),
      unlockedAchievements,
    });
  } catch (err) {
    console.error('Toggle habit completion error:', err);
    sendError(res, req, 500, 'Failed to update habit completion.');
  }
});

apiRouter.get('/habits/:id/history', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const habitId = Number(req.params.id);
    const todayIso = getTodayIso();

    const habit = db
      .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
      .get(habitId, userId) as Record<string, unknown> | undefined;
    if (!habit) {
      sendError(res, req, 404, 'Habit not found.');
      return;
    }

    const monthParam =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : todayIso.slice(0, 7);

    const [year, month] = monthParam.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const scheduledSet = new Set(parseScheduledDays(String(habit.scheduled_days)));
    const startDate = String(habit.start_date);

    const completions = db
      .prepare(
        `SELECT completed_date FROM habit_completions
         WHERE habit_id = ? AND user_id = ? AND completed_date LIKE ?`
      )
      .all(habitId, userId, `${monthParam}-%`) as Array<{ completed_date: string }>;
    const compSet = new Set(completions.map((c) => c.completed_date));

    const calendar = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${monthParam}-${String(day).padStart(2, '0')}`;
      const dow = getDayOfWeekUtc(dateStr);
      const scheduled = dateStr >= startDate && scheduledSet.has(dow);
      const completed = compSet.has(dateStr);
      const isFuture = dateStr > todayIso;
      const missed = scheduled && !completed && dateStr < todayIso;

      calendar.push({
        date: dateStr,
        day,
        dayOfWeek: dow,
        scheduled,
        completed,
        missed,
        isFuture,
        isToday: dateStr === todayIso,
      });
    }

    res.json({
      month: monthParam,
      habit: formatHabitWithStats(habit, userId, todayIso),
      calendar,
    });
  } catch (err) {
    console.error('Get habit history error:', err);
    sendError(res, req, 500, 'Failed to load habit history.');
  }
});

// ============================================================================
// MODULE 2: DASHBOARD
// ============================================================================

apiRouter.get('/dashboard/summary', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();

    const activeGoalsRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status IN ('In Progress', 'Not Started')`)
      .get(userId) as { cnt: number };

    const completedGoalsRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'Completed'`)
      .get(userId) as { cnt: number };

    const todayActsRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM activities
         WHERE user_id = ? AND scheduled_date = ?`
      )
      .get(userId, todayIso) as { total: number; completed: number | null };

    const totalToday = Number(todayActsRow?.total ?? 0);
    const completedToday = Number(todayActsRow?.completed ?? 0);
    const todayProductivity = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

    const streak = computeUserActivityStreak(userId, todayIso);
    const userRow = db.prepare('SELECT xp FROM users WHERE id = ?').get(userId) as { xp: number };
    const levelInfo = computeLevelInfo(Number(userRow?.xp ?? 0));

    const recentAchievements = db
      .prepare(
        `SELECT a.id, a.code, a.name, a.description, a.icon, a.xp_reward, ua.earned_at
         FROM user_achievements ua
         INNER JOIN achievements a ON a.id = ua.achievement_id
         WHERE ua.user_id = ?
         ORDER BY ua.earned_at DESC
         LIMIT 4`
      )
      .all(userId) as Array<Record<string, unknown>>;

    res.json({
      date: todayIso,
      activeGoals: Number(activeGoalsRow?.cnt ?? 0),
      completedGoals: Number(completedGoalsRow?.cnt ?? 0),
      completedToday,
      totalToday,
      todayProductivity,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      ...levelInfo,
      dailyQuote: getDailyQuote(todayIso),
      recentAchievements: recentAchievements.map((a) => ({
        id: Number(a.id),
        code: String(a.code),
        name: String(a.name),
        description: String(a.description),
        icon: String(a.icon),
        xpReward: Number(a.xp_reward),
        earnedAt: String(a.earned_at),
      })),
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    sendError(res, req, 500, 'Failed to load dashboard summary.');
  }
});

apiRouter.get('/dashboard/weekly-progress', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();
    const startIso = addDaysIso(todayIso, -6);

    const rows = db
      .prepare(
        `SELECT scheduled_date,
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM activities
         WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?
         GROUP BY scheduled_date`
      )
      .all(userId, startIso, todayIso) as Array<{
      scheduled_date: string;
      total: number;
      completed: number | null;
    }>;

    const map = new Map(rows.map((r) => [r.scheduled_date, r]));
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const days = [];

    for (let i = 6; i >= 0; i--) {
      const dt = addDaysIso(todayIso, -i);
      const row = map.get(dt);
      const total = Number(row?.total ?? 0);
      const completed = Number(row?.completed ?? 0);
      const pending = Math.max(0, total - completed);
      const productivity = total > 0 ? Math.round((completed / total) * 100) : 0;
      days.push({
        date: dt,
        label: dayNames[getDayOfWeekUtc(dt)],
        completed,
        pending,
        total,
        productivity,
      });
    }

    res.json({ days });
  } catch (err) {
    console.error('Weekly progress error:', err);
    sendError(res, req, 500, 'Failed to load weekly progress.');
  }
});

apiRouter.get('/dashboard/goal-progress', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();
    const rows = db
      .prepare(
        `SELECT * FROM goals
         WHERE user_id = ? AND status IN ('In Progress', 'Not Started')
         ORDER BY target_date ASC
         LIMIT 6`
      )
      .all(userId) as Array<Record<string, unknown>>;

    res.json({ goals: rows.map((r) => formatGoalRow(r, userId, todayIso)) });
  } catch (err) {
    console.error('Goal progress error:', err);
    sendError(res, req, 500, 'Failed to load goal progress.');
  }
});

apiRouter.get('/dashboard/today-activities', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const todayIso = getTodayIso();

    const todayRows = db
      .prepare(
        `SELECT a.*, g.title AS goal_title
         FROM activities a
         LEFT JOIN goals g ON g.id = a.goal_id AND g.user_id = a.user_id
         WHERE a.user_id = ? AND a.scheduled_date = ?
         ORDER BY CASE a.status WHEN 'Pending' THEN 1 ELSE 2 END, CASE a.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END`
      )
      .all(userId, todayIso) as Array<Record<string, unknown>>;

    const upcomingRows = db
      .prepare(
        `SELECT a.*, g.title AS goal_title
         FROM activities a
         LEFT JOIN goals g ON g.id = a.goal_id AND g.user_id = a.user_id
         WHERE a.user_id = ? AND a.scheduled_date > ? AND a.status = 'Pending'
         ORDER BY a.scheduled_date ASC, CASE a.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END
         LIMIT 8`
      )
      .all(userId, todayIso) as Array<Record<string, unknown>>;

    const today = todayRows.map(formatActivityRow);
    const upcoming = upcomingRows.map(formatActivityRow);

    res.json({
      date: todayIso,
      today,
      pending: today.filter((a) => a.status === 'Pending'),
      completed: today.filter((a) => a.status === 'Completed'),
      upcoming,
    });
  } catch (err) {
    console.error('Today activities error:', err);
    sendError(res, req, 500, 'Failed to load today activities.');
  }
});

// ============================================================================
// MODULE 6: PROGRESS ANALYTICS
// ============================================================================

function getRangeDays(req: Request, defaultDays: number): number {
  const raw = Number(req.query.range);
  if ([7, 14, 30, 90].includes(raw)) return raw;
  return defaultDays;
}

apiRouter.get('/analytics/daily', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const todayIso = getTodayIso();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'Completed' THEN estimated_duration ELSE 0 END) AS completed_minutes
       FROM activities
       WHERE user_id = ? AND scheduled_date = ?`
    )
    .get(userId, todayIso) as { total: number; completed: number | null; completed_minutes: number | null };

  const total = Number(row?.total ?? 0);
  const completed = Number(row?.completed ?? 0);

  res.json({
    date: todayIso,
    total,
    completed,
    pending: total - completed,
    productivity: total > 0 ? Math.round((completed / total) * 100) : 0,
    completedMinutes: Number(row?.completed_minutes ?? 0),
  });
});

apiRouter.get('/analytics/weekly', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const todayIso = getTodayIso();
  const startIso = addDaysIso(todayIso, -6);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const rows = db
    .prepare(
      `SELECT scheduled_date,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
       FROM activities
       WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?
       GROUP BY scheduled_date`
    )
    .all(userId, startIso, todayIso) as Array<{ scheduled_date: string; total: number; completed: number | null }>;

  const map = new Map(rows.map((r) => [r.scheduled_date, r]));
  let totalCompleted = 0;
  let totalPending = 0;
  const series = [];

  for (let i = 6; i >= 0; i--) {
    const dt = addDaysIso(todayIso, -i);
    const r = map.get(dt);
    const total = Number(r?.total ?? 0);
    const completed = Number(r?.completed ?? 0);
    const pending = total - completed;
    totalCompleted += completed;
    totalPending += pending;
    series.push({
      date: dt,
      label: dayNames[getDayOfWeekUtc(dt)],
      completed,
      pending,
      productivity: total > 0 ? Math.round((completed / total) * 100) : 0,
    });
  }

  const grandTotal = totalCompleted + totalPending;
  res.json({
    startDate: startIso,
    endDate: todayIso,
    totalCompleted,
    totalPending,
    weeklyProductivity: grandTotal > 0 ? Math.round((totalCompleted / grandTotal) * 100) : 0,
    series,
  });
});

apiRouter.get('/analytics/monthly', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const todayIso = getTodayIso();
  const rangeDays = getRangeDays(req, 30);
  const startIso = addDaysIso(todayIso, -(rangeDays - 1));

  const rows = db
    .prepare(
      `SELECT scheduled_date,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
       FROM activities
       WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?
       GROUP BY scheduled_date`
    )
    .all(userId, startIso, todayIso) as Array<{ scheduled_date: string; total: number; completed: number | null }>;

  const map = new Map(rows.map((r) => [r.scheduled_date, r]));
  let totalCompleted = 0;
  let totalPending = 0;
  let activeDays = 0;
  let sumProd = 0;
  const series = [];

  for (let i = rangeDays - 1; i >= 0; i--) {
    const dt = addDaysIso(todayIso, -i);
    const r = map.get(dt);
    const total = Number(r?.total ?? 0);
    const completed = Number(r?.completed ?? 0);
    const pending = total - completed;
    const productivity = total > 0 ? Math.round((completed / total) * 100) : 0;
    totalCompleted += completed;
    totalPending += pending;
    if (total > 0) {
      activeDays++;
      sumProd += productivity;
    }
    series.push({
      date: dt,
      shortDate: dt.slice(5),
      completed,
      pending,
      total,
      productivity,
    });
  }

  const grandTotal = totalCompleted + totalPending;
  res.json({
    rangeDays,
    startDate: startIso,
    endDate: todayIso,
    totalCompleted,
    totalPending,
    monthlyProductivity: grandTotal > 0 ? Math.round((totalCompleted / grandTotal) * 100) : 0,
    averageCompletionPercentage: activeDays > 0 ? Math.round(sumProd / activeDays) : 0,
    series,
  });
});

apiRouter.get('/analytics/goals', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const todayIso = getTodayIso();
  const rows = db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC').all(userId) as Array<
    Record<string, unknown>
  >;

  const goals = rows.map((r) => formatGoalRow(r, userId, todayIso));
  const completedGoals = goals.filter((g) => g.status === 'Completed').length;
  const inProgressGoals = goals.filter((g) => g.status === 'In Progress').length;
  const notStartedGoals = goals.filter((g) => g.status === 'Not Started').length;
  const onHoldGoals = goals.filter((g) => g.status === 'On Hold').length;

  res.json({
    totalGoals: goals.length,
    completedGoals,
    inProgressGoals,
    notStartedGoals,
    onHoldGoals,
    goals: goals.map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      status: g.status,
      progress: g.progress,
      targetDate: g.targetDate,
    })),
  });
});

apiRouter.get('/analytics/habits', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const todayIso = getTodayIso();
  const rangeDays = getRangeDays(req, 14);

  const habitRows = db.prepare('SELECT * FROM habits WHERE user_id = ?').all(userId) as Array<
    Record<string, unknown>
  >;
  const formattedHabits = habitRows.map((h) => formatHabitWithStats(h, userId, todayIso));

  const avgCompletionRate =
    formattedHabits.length > 0
      ? Math.round(
          formattedHabits.reduce((acc, h) => acc + h.completionRate, 0) / formattedHabits.length
        )
      : 0;
  const bestCurrentStreak = formattedHabits.reduce((max, h) => Math.max(max, h.currentStreak), 0);
  const longestStreak = formattedHabits.reduce((max, h) => Math.max(max, h.longestStreak), 0);

  // Daily habit consistency over rangeDays
  const startIso = addDaysIso(todayIso, -(rangeDays - 1));
  const compRows = db
    .prepare(
      `SELECT completed_date, COUNT(*) AS cnt
       FROM habit_completions
       WHERE user_id = ? AND completed_date >= ? AND completed_date <= ?
       GROUP BY completed_date`
    )
    .all(userId, startIso, todayIso) as Array<{ completed_date: string; cnt: number }>;
  const compMap = new Map(compRows.map((r) => [r.completed_date, Number(r.cnt)]));

  const consistencySeries = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    const dt = addDaysIso(todayIso, -i);
    const dow = getDayOfWeekUtc(dt);
    let scheduledCount = 0;
    for (const h of formattedHabits) {
      if (dt >= h.startDate && h.scheduledDays.includes(dow)) {
        scheduledCount++;
      }
    }
    const completedCount = compMap.get(dt) ?? 0;
    const rate = scheduledCount > 0 ? Math.min(100, Math.round((completedCount / scheduledCount) * 100)) : 0;
    consistencySeries.push({
      date: dt,
      shortDate: dt.slice(5),
      completed: completedCount,
      scheduled: scheduledCount,
      consistency: rate,
    });
  }

  res.json({
    totalHabits: formattedHabits.length,
    completionRate: avgCompletionRate,
    currentStreak: bestCurrentStreak,
    longestStreak,
    consistencySeries,
    habits: formattedHabits.map((h) => ({
      id: h.id,
      name: h.name,
      category: h.category,
      completionRate: h.completionRate,
      currentStreak: h.currentStreak,
      longestStreak: h.longestStreak,
    })),
  });
});

// ============================================================================
// MODULE 7: DAILY JOURNAL
// ============================================================================

apiRouter.get('/journal', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let sql = 'SELECT * FROM journal_entries WHERE user_id = ?';
    const params: (string | number)[] = [userId];

    if (date && isValidIsoDate(date)) {
      sql += ' AND entry_date = ?';
      params.push(date);
    }
    sql += ' ORDER BY entry_date DESC, id DESC';

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    let entries = rows.map((e) => ({
      id: Number(e.id),
      entryDate: String(e.entry_date),
      learnedToday: String(e.learned_today ?? ''),
      achievedToday: String(e.achieved_today ?? ''),
      mistakesMade: String(e.mistakes_made ?? ''),
      improveTomorrow: String(e.improve_tomorrow ?? ''),
      dayRating: String(e.day_rating ?? 'Good'),
      daySummary: String(e.day_summary ?? ''),
      createdAt: String(e.created_at),
      updatedAt: String(e.updated_at),
    }));

    if (search) {
      entries = entries.filter(
        (e) =>
          e.learnedToday.toLowerCase().includes(search) ||
          e.achievedToday.toLowerCase().includes(search) ||
          e.mistakesMade.toLowerCase().includes(search) ||
          e.improveTomorrow.toLowerCase().includes(search) ||
          e.daySummary.toLowerCase().includes(search)
      );
    }

    res.json({ entries });
  } catch (err) {
    console.error('Get journal error:', err);
    sendError(res, req, 500, 'Failed to load journal entries.');
  }
});

apiRouter.post('/journal', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const entryDate =
      typeof req.body?.entryDate === 'string' ? req.body.entryDate.trim() : getTodayIso();
    const learnedToday = typeof req.body?.learnedToday === 'string' ? req.body.learnedToday.trim() : '';
    const achievedToday = typeof req.body?.achievedToday === 'string' ? req.body.achievedToday.trim() : '';
    const mistakesMade = typeof req.body?.mistakesMade === 'string' ? req.body.mistakesMade.trim() : '';
    const improveTomorrow =
      typeof req.body?.improveTomorrow === 'string' ? req.body.improveTomorrow.trim() : '';
    const dayRating = typeof req.body?.dayRating === 'string' ? req.body.dayRating.trim() : 'Good';
    const daySummary = typeof req.body?.daySummary === 'string' ? req.body.daySummary.trim() : '';

    if (!isValidIsoDate(entryDate)) {
      sendError(res, req, 400, 'Entry date must be valid.');
      return;
    }
    if (!VALID_DAY_RATINGS.has(dayRating)) {
      sendError(res, req, 400, 'Invalid day rating.');
      return;
    }
    if (!learnedToday && !achievedToday && !mistakesMade && !improveTomorrow && !daySummary) {
      sendError(res, req, 400, 'Please fill in at least one reflection field.');
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO journal_entries (user_id, entry_date, learned_today, achieved_today, mistakes_made, improve_tomorrow, day_rating, day_summary)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, entryDate, learnedToday, achievedToday, mistakesMade, improveTomorrow, dayRating, daySummary);

    awardXp(userId, 20);
    const unlockedAchievements = evaluateAchievements(userId);

    const created = db
      .prepare('SELECT * FROM journal_entries WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;

    res.status(201).json({
      entry: {
        id: Number(created.id),
        entryDate: String(created.entry_date),
        learnedToday: String(created.learned_today),
        achievedToday: String(created.achieved_today),
        mistakesMade: String(created.mistakes_made),
        improveTomorrow: String(created.improve_tomorrow),
        dayRating: String(created.day_rating),
        daySummary: String(created.day_summary),
        createdAt: String(created.created_at),
        updatedAt: String(created.updated_at),
      },
      unlockedAchievements,
    });
  } catch (err) {
    console.error('Create journal error:', err);
    sendError(res, req, 500, 'Failed to save journal entry.');
  }
});

apiRouter.put('/journal/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const entryId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM journal_entries WHERE id = ? AND user_id = ?')
      .get(entryId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      sendError(res, req, 404, 'Journal entry not found.');
      return;
    }

    const entryDate =
      typeof req.body?.entryDate === 'string' ? req.body.entryDate.trim() : String(existing.entry_date);
    const learnedToday =
      typeof req.body?.learnedToday === 'string'
        ? req.body.learnedToday.trim()
        : String(existing.learned_today);
    const achievedToday =
      typeof req.body?.achievedToday === 'string'
        ? req.body.achievedToday.trim()
        : String(existing.achieved_today);
    const mistakesMade =
      typeof req.body?.mistakesMade === 'string'
        ? req.body.mistakesMade.trim()
        : String(existing.mistakes_made);
    const improveTomorrow =
      typeof req.body?.improveTomorrow === 'string'
        ? req.body.improveTomorrow.trim()
        : String(existing.improve_tomorrow);
    const dayRating =
      typeof req.body?.dayRating === 'string' ? req.body.dayRating.trim() : String(existing.day_rating);
    const daySummary =
      typeof req.body?.daySummary === 'string' ? req.body.daySummary.trim() : String(existing.day_summary);

    if (!isValidIsoDate(entryDate) || !VALID_DAY_RATINGS.has(dayRating)) {
      sendError(res, req, 400, 'Invalid date or day rating.');
      return;
    }

    db.prepare(
      `UPDATE journal_entries
       SET entry_date = ?, learned_today = ?, achieved_today = ?, mistakes_made = ?, improve_tomorrow = ?, day_rating = ?, day_summary = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(
      entryDate,
      learnedToday,
      achievedToday,
      mistakesMade,
      improveTomorrow,
      dayRating,
      daySummary,
      entryId,
      userId
    );

    const updated = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(entryId) as Record<
      string,
      unknown
    >;

    res.json({
      entry: {
        id: Number(updated.id),
        entryDate: String(updated.entry_date),
        learnedToday: String(updated.learned_today),
        achievedToday: String(updated.achieved_today),
        mistakesMade: String(updated.mistakes_made),
        improveTomorrow: String(updated.improve_tomorrow),
        dayRating: String(updated.day_rating),
        daySummary: String(updated.day_summary),
        createdAt: String(updated.created_at),
        updatedAt: String(updated.updated_at),
      },
    });
  } catch (err) {
    console.error('Update journal error:', err);
    sendError(res, req, 500, 'Failed to update journal entry.');
  }
});

apiRouter.delete('/journal/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const entryId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM journal_entries WHERE id = ? AND user_id = ?')
    .run(entryId, req.user!.id);
  if (Number(info.changes) === 0) {
    sendError(res, req, 404, 'Journal entry not found.');
    return;
  }
  res.json({ message: 'Journal entry deleted.' });
});

// ============================================================================
// MODULE 8: FOCUS TIMER
// ============================================================================

function listFocusSessions(userId: number) {
  const rows = db
    .prepare(
      `SELECT fs.*, g.title AS goal_title, a.name AS activity_name
       FROM focus_sessions fs
       LEFT JOIN goals g ON g.id = fs.goal_id AND g.user_id = fs.user_id
       LEFT JOIN activities a ON a.id = fs.activity_id AND a.user_id = fs.user_id
       WHERE fs.user_id = ?
       ORDER BY fs.completed_at DESC
       LIMIT 50`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(duration_minutes), 0) AS total_minutes
       FROM focus_sessions
       WHERE user_id = ? AND mode = 'FOCUS'`
    )
    .get(userId) as { count: number; total_minutes: number };

  return {
    sessions: rows.map((s) => ({
      id: Number(s.id),
      goalId: s.goal_id ? Number(s.goal_id) : null,
      goalTitle: s.goal_title ? String(s.goal_title) : null,
      activityId: s.activity_id ? Number(s.activity_id) : null,
      activityName: s.activity_name ? String(s.activity_name) : null,
      mode: String(s.mode),
      durationMinutes: Number(s.duration_minutes),
      startedAt: String(s.started_at),
      completedAt: String(s.completed_at),
      notes: String(s.notes ?? ''),
    })),
    stats: {
      totalFocusSessions: Number(totals?.count ?? 0),
      totalFocusMinutes: Number(totals?.total_minutes ?? 0),
    },
  };
}

apiRouter.get('/focus-sessions', requireAuth, (req: AuthRequest, res: Response) => {
  res.json(listFocusSessions(req.user!.id));
});

apiRouter.get('/focus-sessions/history', requireAuth, (req: AuthRequest, res: Response) => {
  res.json(listFocusSessions(req.user!.id));
});

apiRouter.post('/focus-sessions', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const goalId = req.body?.goalId ? Number(req.body.goalId) : null;
    const activityId = req.body?.activityId ? Number(req.body.activityId) : null;
    const mode = ['FOCUS', 'SHORT_BREAK', 'LONG_BREAK'].includes(req.body?.mode)
      ? String(req.body.mode)
      : 'FOCUS';
    const durationMinutes = Number(req.body?.durationMinutes ?? 25);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const startedAt =
      typeof req.body?.startedAt === 'string'
        ? req.body.startedAt
        : new Date(Date.now() - durationMinutes * 60000).toISOString();

    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
      sendError(res, req, 400, 'Session duration must be between 1 and 180 minutes.');
      return;
    }

    if (goalId !== null) {
      const g = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
      if (!g) {
        sendError(res, req, 400, 'Linked goal not found.');
        return;
      }
    }
    if (activityId !== null) {
      const a = db.prepare('SELECT id FROM activities WHERE id = ? AND user_id = ?').get(activityId, userId);
      if (!a) {
        sendError(res, req, 400, 'Linked activity not found.');
        return;
      }
    }

    const completedAt = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO focus_sessions (user_id, goal_id, activity_id, mode, duration_minutes, started_at, completed_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, goalId, activityId, mode, Math.round(durationMinutes), startedAt, completedAt, notes);

    let unlockedAchievements: unknown[] = [];
    let xpAwarded = 0;
    if (mode === 'FOCUS') {
      xpAwarded = 30;
      awardXp(userId, xpAwarded);
      unlockedAchievements = evaluateAchievements(userId);
    }

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      xpAwarded,
      unlockedAchievements,
      ...listFocusSessions(userId),
    });
  } catch (err) {
    console.error('Create focus session error:', err);
    sendError(res, req, 500, 'Failed to save focus session.');
  }
});

// ============================================================================
// MODULE 9: ACHIEVEMENTS & GAMIFICATION
// ============================================================================

apiRouter.get('/achievements', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  evaluateAchievements(userId);

  const rows = db
    .prepare(
      `SELECT a.id, a.code, a.name, a.description, a.icon, a.xp_reward, ua.earned_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY CASE WHEN ua.earned_at IS NOT NULL THEN 0 ELSE 1 END, a.id ASC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const userRow = db.prepare('SELECT xp FROM users WHERE id = ?').get(userId) as { xp: number };

  res.json({
    levelInfo: computeLevelInfo(Number(userRow?.xp ?? 0)),
    achievements: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      name: String(r.name),
      description: String(r.description),
      icon: String(r.icon),
      xpReward: Number(r.xp_reward),
      earned: Boolean(r.earned_at),
      earnedAt: r.earned_at ? String(r.earned_at) : null,
    })),
  });
});
