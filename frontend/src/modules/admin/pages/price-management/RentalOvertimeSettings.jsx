import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/adminService';

const RentalOvertimeSettings = () => {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState({ amount: '', minutes: '' });
  const [saving, setSaving] = useState(false);

  const applySettings = (response) => {
    const data = response?.data?.data || response?.data || response || {};
    const next = { amount: String(data.amount ?? ''), minutes: String(data.minutes ?? '') };
    setSaved(next);
    setDraft(next);
  };

  useEffect(() => {
    let mounted = true;
    adminService
      .getRentalOvertime()
      .then((response) => {
        if (mounted) applySettings(response);
      })
      .catch((error) => toast.error(error?.message || 'Could not load the extra time charge'));
    return () => {
      mounted = false;
    };
  }, []);

  const hasChanges = saved && (draft.amount !== saved.amount || draft.minutes !== saved.minutes);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      applySettings(await adminService.updateRentalOvertime({ amount: draft.amount, minutes: Number(draft.minutes) }));
      toast.success('Extra time charge saved');
    } catch (error) {
      toast.error(error?.message || 'Could not save the extra time charge');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'h-10 w-20 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500';

  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white px-6 py-5">
      <h2 className="text-base font-semibold text-slate-900">Extra time charge</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
        <label htmlFor="overtime-amount">After the booked time ends, add ₹</label>
        <input
          id="overtime-amount"
          type="number"
          min="0"
          step="0.01"
          required
          disabled={!saved}
          value={draft.amount}
          onChange={(event) => setDraft((current) => ({ ...current, amount: event.target.value }))}
          className={inputClass}
        />
        <label htmlFor="overtime-minutes">every</label>
        <input
          id="overtime-minutes"
          type="number"
          min="1"
          max="1440"
          step="1"
          required
          disabled={!saved}
          value={draft.minutes}
          onChange={(event) => setDraft((current) => ({ ...current, minutes: event.target.value }))}
          className={inputClass}
        />
        <span>minute(s)</span>
        <button
          type="submit"
          disabled={!hasChanges || saving}
          className="ml-2 h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        A new rate applies to bookings approved after you save it. Running rentals keep their old rate.
      </p>
    </form>
  );
};

export default RentalOvertimeSettings;
