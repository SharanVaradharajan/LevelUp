import React, { createContext, useCallback, useContext, useState } from 'react';
import { Award, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type { Achievement } from '../types';

type ToastVariant = 'success' | 'error' | 'info' | 'achievement';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (title: string, options?: { variant?: ToastVariant; description?: string }) => void;
  notifyAchievements: (achievements?: Achievement[]) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, options?: { variant?: ToastVariant; description?: string }) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      const variant = options?.variant ?? 'success';
      setToasts((prev) => [...prev.slice(-3), { id, variant, title, description: options?.description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const notifyAchievements = useCallback(
    (achievements?: Achievement[]) => {
      if (!achievements || achievements.length === 0) return;
      achievements.forEach((a) => {
        showToast(`Badge Unlocked: ${a.name}`, {
          variant: 'achievement',
          description: `${a.description} (+${a.xpReward} XP)`,
        });
      });
    },
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, notifyAchievements }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto bg-white border border-[#E2E8F0] rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 transition-all duration-150"
          >
            <div className="mt-0.5 shrink-0">
              {toast.variant === 'success' && <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />}
              {toast.variant === 'error' && <AlertCircle className="w-4 h-4 text-[#EF4444]" />}
              {toast.variant === 'info' && <Info className="w-4 h-4 text-[#4F46E5]" />}
              {toast.variant === 'achievement' && <Award className="w-4 h-4 text-[#F59E0B]" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#1E293B]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="text-[#64748B] hover:text-[#1E293B] p-0.5 rounded transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
