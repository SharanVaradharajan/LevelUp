import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'levelup_session';
const TOKEN_TTL = '7d';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  xp: number;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function sendError(
  res: Response,
  req: Request,
  status: number,
  message: string
): void {
  res.status(status).json({
    timestamp: new Date().toISOString(),
    status,
    error: message,
    path: req.originalUrl,
  });
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(userId: number): string {
  return jwt.sign({ sub: String(userId) }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

export function verifyToken(token: string): { sub: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string };
    if (!decoded || typeof decoded.sub !== 'string') return null;
    return { sub: decoded.sub };
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const isHttps = process.env.APP_URL?.startsWith('https://') || process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isHttps = process.env.APP_URL?.startsWith('https://') || process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getUserById(id: number): AuthUser | null {
  const row = db
    .prepare('SELECT id, full_name, email, xp FROM users WHERE id = ?')
    .get(id) as { id: number; full_name: string; email: string; xp: number } | undefined;
  if (!row) return null;
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    xp: Number(row.xp),
  };
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else if (req.cookies && typeof req.cookies[COOKIE_NAME] === 'string') {
    token = req.cookies[COOKIE_NAME];
    usedCookie = true;
  }

  if (!token) {
    sendError(res, req, 401, 'Authentication required. Please sign in.');
    return;
  }

  // CSRF defense for cookie-authenticated mutations
  if (usedCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    const xRequestedWith = req.headers['x-requested-with'];
    if (xRequestedWith !== 'XMLHttpRequest') {
      sendError(res, req, 403, 'Missing required request verification header.');
      return;
    }
  }

  const payload = verifyToken(token);
  if (!payload) {
    sendError(res, req, 401, 'Your session has expired. Please sign in again.');
    return;
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    sendError(res, req, 401, 'Invalid session credentials.');
    return;
  }

  const user = getUserById(userId);
  if (!user) {
    sendError(res, req, 401, 'User account not found.');
    return;
  }

  req.user = user;
  next();
}
