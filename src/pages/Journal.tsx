import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import Modal from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { journalService } from '../services/services';
import { DAY_RATINGS, type DayRating, type JournalEntry } from '../types';
import { formatFullDate, getTodayLocalIso } from '../utils/formatters';

interface JournalFormState {
  entryDate: string;
  learnedToday: string;
  achievedToday: string;
  mistakesMade: string;
  improveTomorrow: string;
  dayRating: DayRating;
  daySummary: string;
}

const getDefaultJournalForm = (): JournalFormState => ({
  entryDate: getTodayLocalIso(),
  learnedToday: '',
  achievedToday: '',
  mistakesMade: '',
  improveTomorrow: '',
  dayRating: 'Good',
  daySummary: '',
});

export default function Journal() {
  const { refreshUser } = useAuth();
  const { showToast, notifyAchievements } = useToast();

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [form, setForm] = useState<JournalFormState>(getDefaultJournalForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadEntries = useCallback(async () => {
    try {
      const data = await journalService.list({
        date: dateFilter || undefined,
        search: search.trim() || undefined,
      });
      setEntries(data.entries);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load journal entries.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [dateFilter, search, showToast]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(getDefaultJournalForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (entry: JournalEntry) => {
    setEditing(entry);
    setForm({
      entryDate: entry.entryDate,
      learnedToday: entry.learnedToday,
      achievedToday: entry.achievedToday,
      mistakesMade: entry.mistakesMade,
      improveTomorrow: entry.improveTomorrow,
      dayRating: entry.dayRating,
      daySummary: entry.daySummary,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (
      !form.learnedToday.trim() &&
      !form.achievedToday.trim() &&
      !form.mistakesMade.trim() &&
      !form.improveTomorrow.trim() &&
      !form.daySummary.trim()
    ) {
      setFormError('Please write a reflection in at least one field.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await journalService.update(editing.id, form);
        showToast('Journal entry updated');
      } else {
        const res = await journalService.create(form);
        showToast('Daily reflection saved', { description: '+20 XP earned for reflecting today.' });
        notifyAchievements(res.unlockedAchievements);
      }
      setModalOpen(false);
      await Promise.all([loadEntries(), refreshUser()]);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save journal entry.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: JournalEntry) => {
    try {
      await journalService.remove(entry.id);
      showToast('Journal entry deleted', { variant: 'info' });
      await loadEntries();
    } catch (err) {
      showToast(extractApiError(err), { variant: 'error' });
    }
  };

  const ratingColor = (rating: DayRating) => {
    if (rating === 'Great' || rating === 'Good') return 'text-[#16A34A]';
    if (rating === 'Okay') return 'text-[#4F46E5]';
    return 'text-[#F59E0B]';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">Daily Journal</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Capture daily lessons, wins, honest reflections, and one small improvement for tomorrow.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Reflection</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search journal reflections..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Filter journal by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#4F46E5]"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="h-10 px-3 text-xs font-medium text-[#64748B] hover:text-[#1E293B] border border-[#E2E8F0] rounded-lg whitespace-nowrap"
            >
              Clear Date
            </button>
          )}
        </div>
      </div>

      {/* Journal History */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-52 bg-white border border-[#E2E8F0] rounded-xl" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl py-16 px-6 text-center">
          <BookOpen className="w-10 h-10 text-[#CBD5E1] mx-auto mb-3" />
          <h2 className="text-base font-semibold text-[#1E293B]">No journal entries yet</h2>
          <p className="text-sm text-[#64748B] mt-1 max-w-md mx-auto">
            Spend 3 minutes at the end of your day noting what you learned, achieved, and want to refine tomorrow.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium rounded-lg transition-colors"
          >
            Write Today&apos;s Reflection
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <article key={entry.id} className="bg-white border border-[#E2E8F0] rounded-xl p-6">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1F5F9]">
                <div>
                  <h2 className="text-base font-semibold text-[#1E293B]">
                    {formatFullDate(entry.entryDate)}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    How was my day:{' '}
                    <span className={`font-semibold ${ratingColor(entry.dayRating)}`}>
                      {entry.dayRating}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F8FAFC]"
                    aria-label="Edit reflection"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EF4444] hover:bg-red-50"
                    aria-label="Delete reflection"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {entry.daySummary && (
                <p className="text-sm text-[#1E293B] mt-4 leading-relaxed">{entry.daySummary}</p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
                {entry.learnedToday && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#4F46E5] mb-1">What did I learn today?</h3>
                    <p className="text-sm text-[#1E293B] leading-relaxed">{entry.learnedToday}</p>
                  </div>
                )}
                {entry.achievedToday && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#16A34A] mb-1">What did I achieve today?</h3>
                    <p className="text-sm text-[#1E293B] leading-relaxed">{entry.achievedToday}</p>
                  </div>
                )}
                {entry.mistakesMade && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#F59E0B] mb-1">What mistakes did I make?</h3>
                    <p className="text-sm text-[#1E293B] leading-relaxed">{entry.mistakesMade}</p>
                  </div>
                )}
                {entry.improveTomorrow && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#6366F1] mb-1">
                      What should I improve tomorrow?
                    </h3>
                    <p className="text-sm text-[#1E293B] leading-relaxed">{entry.improveTomorrow}</p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Reflection Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Daily Reflection' : 'New Daily Reflection'}
        subtitle="Honest reflection turns daily experience into lasting personal growth."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="j-date" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Date
              </label>
              <input
                id="j-date"
                type="date"
                value={form.entryDate}
                onChange={(e) => setForm((f) => ({ ...f, entryDate: e.target.value }))}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                How was my day?
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DAY_RATINGS.map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, dayRating: rating }))}
                    className={`px-2.5 h-10 text-xs font-medium rounded-lg border transition-colors ${
                      form.dayRating === rating
                        ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#4F46E5]'
                        : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#1E293B]'
                    }`}
                  >
                    {rating}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="j-summary" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
              Overall Summary of the Day
            </label>
            <input
              id="j-summary"
              type="text"
              value={form.daySummary}
              onChange={(e) => setForm((f) => ({ ...f, daySummary: e.target.value }))}
              placeholder="A brief headline or feeling from today..."
              className="w-full h-10 px-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="j-learned" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                1. What did I learn today?
              </label>
              <textarea
                id="j-learned"
                rows={3}
                value={form.learnedToday}
                onChange={(e) => setForm((f) => ({ ...f, learnedToday: e.target.value }))}
                placeholder="New concepts, insights, or skills practiced..."
                className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="j-achieved" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                2. What did I achieve today?
              </label>
              <textarea
                id="j-achieved"
                rows={3}
                value={form.achievedToday}
                onChange={(e) => setForm((f) => ({ ...f, achievedToday: e.target.value }))}
                placeholder="Small or big wins worth acknowledging..."
                className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="j-mistakes" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                3. What mistakes did I make?
              </label>
              <textarea
                id="j-mistakes"
                rows={3}
                value={form.mistakesMade}
                onChange={(e) => setForm((f) => ({ ...f, mistakesMade: e.target.value }))}
                placeholder="Distractions or friction points—without self-judgment..."
                className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="j-improve" className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                4. What should I improve tomorrow?
              </label>
              <textarea
                id="j-improve"
                rows={3}
                value={form.improveTomorrow}
                onChange={(e) => setForm((f) => ({ ...f, improveTomorrow: e.target.value }))}
                placeholder="One clear adjustment for tomorrow..."
                className="w-full p-3 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 px-4 text-sm font-medium text-[#64748B] hover:text-[#1E293B] border border-[#E2E8F0] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Reflection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
