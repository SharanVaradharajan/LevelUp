import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { activityService, focusService, goalService } from '../services/services';
import type { Activity, FocusMode, FocusSession, Goal } from '../types';
import { formatDateTime, formatNumber } from '../utils/formatters';

const MODE_CONFIG: Record<FocusMode, { label: string; minutes: number; color: string }> = {
  FOCUS: { label: 'Focus Session', minutes: 25, color: '#4F46E5' },
  SHORT_BREAK: { label: 'Short Break', minutes: 5, color: '#16A34A' },
  LONG_BREAK: { label: 'Long Break', minutes: 15, color: '#6366F1' },
};

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export default function FocusTimer() {
  const { refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();

  const [mode, setMode] = useState<FocusMode>('FOCUS');
  const [secondsLeft, setSecondsLeft] = useState(MODE_CONFIG.FOCUS.minutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const startedAtRef = useRef<string | null>(null);

  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [selectedActivityId, setSelectedActivityId] = useState('');
  const [notes, setNotes] = useState('');

  const [goals, setGoals] = useState<Goal[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [stats, setStats] = useState({ totalFocusSessions: 0, totalFocusMinutes: 0 });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [focusData, goalsData, actsData] = await Promise.all([
        focusService.list(),
        goalService.list(),
        activityService.list({ status: 'Pending' }),
      ]);
      setSessions(focusData.sessions);
      setStats(focusData.stats);
      setGoals(goalsData.goals);
      setActivities(actsData.activities);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load focus history.'), { variant: 'error' });
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const persistSession = useCallback(
    async (minutesCompleted: number, currentMode: FocusMode) => {
      setSaving(true);
      try {
        const res = await focusService.create({
          goalId: selectedGoalId ? Number(selectedGoalId) : null,
          activityId: selectedActivityId ? Number(selectedActivityId) : null,
          mode: currentMode,
          durationMinutes: Math.max(1, minutesCompleted),
          startedAt: startedAtRef.current ?? new Date(Date.now() - minutesCompleted * 60000).toISOString(),
          notes: notes.trim(),
        });
        setSessions(res.sessions);
        setStats(res.stats);
        setNotes('');
        if (currentMode === 'FOCUS') {
          showToast('Focus session completed!', {
            description: `Saved ${minutesCompleted} min session (+${res.xpAwarded} XP).`,
          });
        } else {
          showToast('Break finished', {
            variant: 'info',
            description: 'Ready for your next calm focus block.',
          });
        }
        notifyAchievements(res.unlockedAchievements);
        await refreshUser();
      } catch (err) {
        showToast(extractApiError(err, 'Could not save focus session.'), { variant: 'error' });
      } finally {
        setSaving(false);
      }
    },
    [selectedGoalId, selectedActivityId, notes, showToast, notifyAchievements, refreshUser]
  );

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setIsRunning(false);
          setHasStarted(false);
          playCompletionChime();
          persistSession(MODE_CONFIG[mode].minutes, mode);
          return MODE_CONFIG[mode].minutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning, mode, persistSession]);

  const handleModeSwitch = (nextMode: FocusMode) => {
    setIsRunning(false);
    setHasStarted(false);
    startedAtRef.current = null;
    setMode(nextMode);
    setSecondsLeft(MODE_CONFIG[nextMode].minutes * 60);
  };

  const handleStartOrResume = () => {
    if (!startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
    }
    setHasStarted(true);
    setIsRunning(true);
  };

  const handlePause = () => {
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setHasStarted(false);
    startedAtRef.current = null;
    setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
  };

  const handleCompleteNow = async () => {
    const totalSeconds = MODE_CONFIG[mode].minutes * 60;
    const elapsedSeconds = totalSeconds - secondsLeft;
    const elapsedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    setIsRunning(false);
    setHasStarted(false);
    await persistSession(elapsedSeconds >= 60 ? elapsedMinutes : MODE_CONFIG[mode].minutes, mode);
    startedAtRef.current = null;
    setSecondsLeft(totalSeconds);
  };

  const totalDurationSec = MODE_CONFIG[mode].minutes * 60;
  const progressPct = Math.min(100, Math.round(((totalDurationSec - secondsLeft) / totalDurationSec) * 100));
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  // SVG progress circle math
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressPct / 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Focus Timer</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Work in distraction-free Pomodoro blocks and automatically save completed sessions to your history.
          </p>
        </div>
        <div className="flex items-center gap-6 text-xs text-[#64748B] bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5 shrink-0">
          <div>
            <span className="block text-[11px]">Focus Sessions</span>
            <strong className="text-base font-mono tabular-nums text-[#1E293B]">
              {formatNumber(stats.totalFocusSessions)}
            </strong>
          </div>
          <div className="h-7 w-px bg-[#E2E8F0]" />
          <div>
            <span className="block text-[11px]">Total Focused</span>
            <strong className="text-base font-mono tabular-nums text-[#4F46E5]">
              {formatNumber(stats.totalFocusMinutes)} min
            </strong>
          </div>
        </div>
      </div>

      {/* Main Split: Timer Console + Session Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-8 flex flex-col items-center">
          {/* Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg mb-8">
            {(Object.keys(MODE_CONFIG) as FocusMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeSwitch(m)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-white text-[#1E293B] shadow-sm'
                    : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                {MODE_CONFIG[m].label} ({MODE_CONFIG[m].minutes}m)
              </button>
            ))}
          </div>

          {/* Circular Countdown */}
          <div className="relative w-64 h-64 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 256 256">
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="8"
              />
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke={MODE_CONFIG[mode].color}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-bold font-mono tabular-nums tracking-tight text-[#1E293B]">
                {mins}:{secs}
              </span>
              <span className="text-xs font-medium text-[#64748B] mt-2">
                {isRunning
                  ? `${MODE_CONFIG[mode].label} in progress`
                  : hasStarted
                    ? 'Paused'
                    : 'Ready to begin'}
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStartOrResume}
                className="h-11 px-6 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>{hasStarted ? 'Resume' : 'Start Session'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="h-11 px-6 bg-[#F59E0B] hover:bg-[#D97706] text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="h-11 px-4 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B] text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-[#64748B]" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleCompleteNow}
              className="h-11 px-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Log Completed'}</span>
            </button>
          </div>
        </section>

        {/* Session Context Form */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">Link Session to a Goal or Activity</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Optional context saved with each completed focus block (+30 XP per focus session).
            </p>
          </div>

          <div>
            <label htmlFor="focus-goal" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Goal
            </label>
            <select
              id="focus-goal"
              value={selectedGoalId}
              onChange={(e) => setSelectedGoalId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="">No specific goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="focus-act" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Pending Activity
            </label>
            <select
              id="focus-act"
              value={selectedActivityId}
              onChange={(e) => setSelectedActivityId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="">No specific activity</option>
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.scheduledDate})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="focus-notes" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Session Intention / Notes
            </label>
            <textarea
              id="focus-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What single outcome will you finish in this block?"
              className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>
        </section>
      </div>

      {/* Focus Session History Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">Focus Session History</h2>
            <p className="text-xs text-[#64748B] mt-0.5">Recent completed Pomodoro sessions</p>
          </div>
          <Timer className="w-4 h-4 text-[#64748B]" />
        </div>

        {sessions.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#64748B]">
            Complete your first Pomodoro session to start tracking deep work history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                  <th className="py-3 pl-6 pr-3">Session Type</th>
                  <th className="py-3 px-3">Goal / Activity</th>
                  <th className="py-3 px-3">Notes</th>
                  <th className="py-3 px-3 text-right">Duration</th>
                  <th className="py-3 pl-3 pr-6 text-right">Completed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pl-6 pr-3 font-medium text-[#1E293B] whitespace-nowrap">
                      {MODE_CONFIG[s.mode]?.label ?? s.mode}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#64748B]">
                      {s.activityName || s.goalTitle || 'General Focus'}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#64748B] max-w-xs truncate">
                      {s.notes || '—'}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right text-[#1E293B] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 justify-end">
                        <Clock className="w-3 h-3 text-[#94A3B8]" />
                        {s.durationMinutes} min
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-6 text-xs font-mono tabular-nums text-right text-[#64748B] whitespace-nowrap">
                      {formatDateTime(s.completedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
