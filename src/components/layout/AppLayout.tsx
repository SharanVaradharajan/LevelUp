import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckSquare,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Target,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatFullDate, formatNumber } from '../../utils/formatters';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/goals', label: 'My Goals', icon: Target },
  { to: '/activities', label: 'Daily Activities', icon: CheckSquare },
  { to: '/habits', label: 'Habit Tracker', icon: CalendarCheck },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/journal', label: 'Journal', icon: BookOpen },
  { to: '/focus', label: 'Focus Timer', icon: Timer },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const todayFormatted = useMemo(() => formatFullDate(new Date()), []);

  const currentPageLabel = useMemo(() => {
    const found = NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
    return found ? found.label : 'Dashboard';
  }, [location.pathname]);

  const initials = useMemo(() => {
    if (!user?.fullName) return 'LU';
    return user.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [user?.fullName]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = quickSearch.trim();
    if (!query) return;
    navigate(`/activities?search=${encodeURIComponent(query)}`);
    setQuickSearch('');
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] z-30">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-[#E2E8F0] shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#4F46E5] flex items-center justify-center text-white shrink-0">
            <TrendingUp className="w-4 h-4" strokeWidth={2.4} />
          </div>
          <span className="font-[Plus_Jakarta_Sans] text-lg font-bold tracking-tight text-[#1E293B] whitespace-nowrap">
            LevelUp
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-[#EEF2FF] text-[#4F46E5]'
                    : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* User Profile & Level Summary at bottom of Sidebar */}
        {user && (
          <div className="p-4 border-t border-[#E2E8F0] bg-white">
            <div className="mb-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#1E293B]">Level {user.level}</span>
                <span className="font-mono tabular-nums text-[#64748B]">
                  {formatNumber(user.xp)} XP
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, user.levelProgress)}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="w-full flex items-center gap-3 p-2 -mx-2 rounded-lg hover:bg-[#F8FAFC] transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#4F46E5] font-semibold text-xs flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1E293B] truncate">{user.fullName}</p>
                <p className="text-xs text-[#64748B] truncate">{user.email}</p>
              </div>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#E2E8F0] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#4F46E5] flex items-center justify-center text-white">
                  <TrendingUp className="w-4 h-4" strokeWidth={2.4} />
                </div>
                <span className="font-[Plus_Jakarta_Sans] text-lg font-bold tracking-tight text-[#1E293B]">
                  LevelUp
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EEF2FF] text-[#4F46E5]'
                        : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                    }`
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#EF4444] border border-[#E2E8F0] rounded-lg hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-[#64748B] whitespace-nowrap">
              <span className="font-medium text-[#1E293B]">{currentPageLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-xs text-[#64748B]">{todayFormatted}</span>
            </div>
            <span className="sm:hidden font-[Plus_Jakarta_Sans] font-bold text-[#1E293B] truncate">
              {currentPageLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleGlobalSearch} className="hidden md:block relative w-64">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search activities..."
                aria-label="Search activities"
                className="w-full h-9 pl-9 pr-3 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#1E293B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#4F46E5] transition-colors"
              />
            </form>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
                aria-label="Daily reminders"
              >
                <Bell className="w-4 h-4" />
              </button>

              {notificationsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setNotificationsOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-4 z-20">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
                      <p className="text-sm font-semibold text-[#1E293B]">Daily Focus Reminders</p>
                      <span className="text-xs text-[#64748B]">Level {user?.level ?? 1}</span>
                    </div>
                    <div className="py-3 space-y-3 text-xs text-[#64748B]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="leading-relaxed">
                          Small steps every day build lasting momentum. Check off one activity today to protect your streak.
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between">
                        <span>Current XP</span>
                        <span className="font-mono tabular-nums font-medium text-[#1E293B]">
                          {formatNumber(user?.xp ?? 0)} / {formatNumber(user?.nextLevelXp ?? 250)} XP
                        </span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#E2E8F0] flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          navigate('/activities');
                        }}
                        className="flex-1 px-3 py-1.5 text-xs font-medium bg-[#4F46E5] text-white rounded-lg hover:bg-[#4338CA] transition-colors"
                      >
                        View Today&apos;s Tasks
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          navigate('/focus');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-[#1E293B] border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] transition-colors"
                      >
                        Focus Timer
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-[#EEF2FF] text-[#4F46E5] text-xs font-semibold flex items-center justify-center">
                  {initials}
                </div>
                <span className="hidden sm:inline text-sm font-medium text-[#1E293B] max-w-[120px] truncate">
                  {user?.fullName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1.5 z-20">
                    <div className="px-4 py-2.5 border-b border-[#E2E8F0]">
                      <p className="text-sm font-semibold text-[#1E293B] truncate">{user?.fullName}</p>
                      <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2.5"
                    >
                      <Settings className="w-4 h-4 text-[#64748B]" />
                      <span>Account &amp; Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-4 py-2 text-left text-sm text-[#EF4444] hover:bg-red-50 flex items-center gap-2.5"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Compact Mobile Bottom Bar (well under 15% viewport height) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#E2E8F0] z-30 flex items-center justify-around h-14 px-2"
      >
        {[
          { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
          { to: '/goals', label: 'Goals', icon: Target },
          { to: '/activities', label: 'Tasks', icon: CheckSquare },
          { to: '/habits', label: 'Habits', icon: CalendarCheck },
          { to: '/focus', label: 'Focus', icon: Timer },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#4F46E5]' : 'text-[#64748B]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
