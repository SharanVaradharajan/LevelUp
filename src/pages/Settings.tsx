import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock, Shield, Sparkles, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { achievementService, authService } from '../services/services';
import type { Achievement } from '../types';
import { formatDateTime, formatNumber } from '../utils/formatters';

export default function Settings() {
  const { user, setUser, refreshUser } = useAuth();
  const { showToast } = useToast();

  // Profile form
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileSaving, setProfileSaving] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Achievements
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    achievementService
      .list()
      .then((res) => setAchievements(res.achievements))
      .catch(() => {});
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', { variant: 'error' });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await authService.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
      });
      setUser(res.user);
      showToast('Profile updated');
    } catch (err) {
      showToast(extractApiError(err, 'Failed to update profile.'), { variant: 'error' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', { variant: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', { variant: 'error' });
      return;
    }
    setPasswordSaving(true);
    try {
      await authService.changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully');
    } catch (err) {
      showToast(extractApiError(err, 'Failed to change password.'), { variant: 'error' });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLoadStarter = async () => {
    setSeeding(true);
    try {
      await authService.seedSampleData();
      showToast('Starter data added', {
        description: 'Goals, activities, habits, and reflections are ready if your workspace was empty.',
      });
      await refreshUser();
      const res = await achievementService.list();
      setAchievements(res.achievements);
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    } finally {
      setSeeding(false);
    }
  };

  const earnedCount = achievements.filter((a) => a.earned).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Settings &amp; Achievements</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Manage your profile, account security, and review your LevelUp milestones and badges.
        </p>
      </div>

      {/* Profile & Password Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
            <UserIcon className="w-4 h-4 text-[#4F46E5]" />
            <h2 className="text-base font-semibold text-[#1E293B]">Profile Details</h2>
          </div>

          <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Email Address
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={profileSaving}
                className="h-10 px-5 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
              >
                {profileSaving ? 'Saving...' : 'Update Profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
            <Shield className="w-4 h-4 text-[#4F46E5]" />
            <h2 className="text-base font-semibold text-[#1E293B]">Change Password</h2>
          </div>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <div>
              <label htmlFor="cur-pw" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Current Password
              </label>
              <input
                id="cur-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="new-pw" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                New Password
              </label>
              <input
                id="new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="conf-pw" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Confirm New Password
              </label>
              <input
                id="conf-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={passwordSaving}
                className="h-10 px-5 bg-[#1E293B] hover:bg-[#0F172A] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
              >
                {passwordSaving ? 'Updating...' : 'Change Password'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Rewards & Achievements Gallery */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#F59E0B]" />
              <h2 className="text-base font-semibold text-[#1E293B]">
                Rewards &amp; Achievement Badges
              </h2>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              Level {user?.level ?? 1} · {formatNumber(user?.xp ?? 0)} Total XP · {earnedCount} of{' '}
              {achievements.length} badges unlocked
            </p>
          </div>

          <div className="w-full sm:w-64">
            <div className="flex items-center justify-between text-xs text-[#64748B] mb-1.5">
              <span>Level {user?.level ?? 1} Progress</span>
              <span className="font-mono tabular-nums font-medium text-[#1E293B]">
                {user?.levelProgress ?? 0}%
              </span>
            </div>
            <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, user?.levelProgress ?? 0)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={`rounded-xl border p-4 flex flex-col justify-between ${
                ach.earned
                  ? 'bg-white border-[#E2E8F0]'
                  : 'bg-[#F8FAFC] border-[#F1F5F9] opacity-75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  {ach.earned ? (
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#94A3B8]" />
                  )}
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#4F46E5]">
                    +{ach.xpReward} XP
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#1E293B]">{ach.name}</h3>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{ach.description}</p>
              </div>
              <p className="text-[11px] text-[#64748B] mt-3 pt-2.5 border-t border-[#F1F5F9]">
                {ach.earned && ach.earnedAt ? `Earned ${formatDateTime(ach.earnedAt)}` : 'In progress'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Optional Starter Data Helper */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">Sample Starter Workspace</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            If your account has no goals yet, load realistic starter goals, daily activities, habits, and reflections.
          </p>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={handleLoadStarter}
          className="h-9 px-4 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#4F46E5]" />
          <span>{seeding ? 'Loading...' : 'Populate Starter Data'}</span>
        </button>
      </section>
    </div>
  );
}
