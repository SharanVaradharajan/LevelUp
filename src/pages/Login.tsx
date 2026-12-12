import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';

const AUTH_IMAGE = '/src/assets/images/levelup_auth_backdrop_1797055538317.jpg';

export default function Login() {
  const { login, loginDemo } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    setDemoLoading(true);
    try {
      await loginDemo();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Unable to open demo workspace.'));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white grid lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-8">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#4F46E5] flex items-center justify-center text-white">
            <TrendingUp className="w-4 h-4" strokeWidth={2.4} />
          </div>
          <span className="font-[Plus_Jakarta_Sans] text-lg font-bold tracking-tight text-[#1E293B]">
            LevelUp
          </span>
        </div>

        <div className="w-full max-w-md mx-auto my-12">
          <h1 className="text-3xl font-bold tracking-tight text-[#1E293B]">Welcome back</h1>
          <p className="text-sm text-[#64748B] mt-2">
            Sign in to continue your daily progress and personal growth habits.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-sm text-[#DC2626]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#1E293B] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-[#1E293B] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 pl-3.5 pr-10 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E293B]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="w-full h-11 px-5 bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E2E8F0]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-[#64748B]">Or explore right away</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading || submitting}
            className="w-full h-11 px-5 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#1E293B] text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
          >
            {demoLoading ? 'Opening demo workspace...' : 'Explore Demo Workspace (Pre-populated)'}
          </button>

          <p className="mt-6 text-center text-sm text-[#64748B]">
            New to LevelUp?{' '}
            <Link to="/register" className="font-semibold text-[#4F46E5] hover:text-[#4338CA]">
              Create an account
            </Link>
          </p>
        </div>

        <p className="text-xs text-[#64748B]">
          LevelUp · Improve Yourself, One Day at a Time.
        </p>
      </div>

      {/* Right Visual Column */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#F8FAFC] border-l border-[#E2E8F0] overflow-hidden">
        {!imgFailed ? (
          <img
            src={AUTH_IMAGE}
            alt="Sunlit minimal workspace with grid notebook and pen"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#F8FAFC] to-[#EEF2FF]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent flex flex-col justify-end p-12 text-white">
          <p className="text-xs font-medium tracking-wide text-indigo-200 mb-3">
            Personal Growth System
          </p>
          <h2 className="text-3xl font-bold leading-tight max-w-md">
            Small steps every day. Big achievements over time.
          </h2>
          <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Break ambitious goals into calm, achievable daily activities</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Track scheduled habits, streaks, focus sessions, and reflections</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Measure real improvement with live productivity analytics</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
