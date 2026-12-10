'use client';

import { useState } from 'react';

type Props = {
  lat?: number | null;
  lng?: number | null;
  /** Returns the error to show, or null once saved. Without it the location is read-only. */
  onSave?: (input: string) => Promise<string | null>;
};

const BUTTON = 'text-xs px-2.5 py-1.5 bg-white hover:bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded font-medium text-[#0F172A] shadow-sm cursor-pointer disabled:opacity-60';

export function LocationField({ lat, lng, onSave }: Props) {
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stored = lat != null && lng != null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!onSave || draft === null || busy) return;
    setBusy(true);
    const failed = await onSave(draft);
    setBusy(false);
    setError(failed);
    if (!failed) setDraft(null);
  }

  if (draft !== null) {
    return (
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Property location"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Lat, Long or Google Maps link"
          className="w-56 rounded border border-[#A8A8A8]/30 bg-white px-2 py-1 text-xs text-[#0F172A] outline-none focus:border-orange-600"
        />
        <button type="submit" disabled={busy || !draft.trim()} className={BUTTON}>
          Save location
        </button>
        <button type="button" onClick={() => { setDraft(null); setError(null); }} className={BUTTON}>
          Cancel
        </button>
        {error && (
          <span role="alert" className="text-xs text-red-600">
            {error}
          </span>
        )}
      </form>
    );
  }

  return (
    <>
      {stored && (
        <span className="text-xs font-medium text-[#717889] whitespace-nowrap" title="Stored property location">
          Lat {lat.toFixed(6)}, Long {lng.toFixed(6)}
        </span>
      )}
      {onSave && (
        <button type="button" onClick={() => setDraft(stored ? `${lat}, ${lng}` : '')} className={BUTTON}>
          {stored ? 'Edit location' : 'Add location'}
        </button>
      )}
    </>
  );
}
