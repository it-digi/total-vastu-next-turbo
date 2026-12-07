import { useState } from 'react';
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react';
import { PrimaryButton, SecondaryButton } from './parts';

export type FloorReadiness = { id: string; label: string; problems: string[] };

/** Final check before the report is delivered to the customer: every floor must be complete. */
export function SubmitDialog({
  floors,
  busy,
  error,
  onSubmit,
  onClose,
  onOpenFloor,
}: {
  floors: FloorReadiness[];
  busy: string | null;
  error: string | null;
  onSubmit: (notes: string) => void;
  onClose: () => void;
  onOpenFloor: (id: string) => void;
}) {
  const [notes, setNotes] = useState('');
  const ready = floors.every((f) => f.problems.length === 0);
  return (
    <div role="dialog" aria-modal="true" aria-label="Deliver report" className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-slate-900">Deliver report</h2>
        <p className="mt-1 text-xs text-[#717889]">
          The report PDF is built from your work on every floor and delivered to the customer right away. You can&apos;t edit it afterwards.
        </p>

        <ul className="mt-4 flex flex-col gap-2">
          {floors.map((f) => (
            <li key={f.id} className="rounded-xl border border-[#ebe5df] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-slate-900">
                  {f.problems.length === 0 ? (
                    <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
                  ) : (
                    <CircleAlert className="size-4 text-amber-600" aria-hidden />
                  )}
                  {f.label}
                </span>
                {f.problems.length > 0 && (
                  <button onClick={() => onOpenFloor(f.id)} className="cursor-pointer font-semibold text-orange-600 hover:underline">
                    Open
                  </button>
                )}
              </div>
              {f.problems.length > 0 && <p className="mt-1 pl-6 text-[#717889]">{f.problems.join(' · ')}</p>}
            </li>
          ))}
        </ul>

        <label className="mt-4 block text-xs font-semibold text-slate-900">
          Internal note <span className="font-normal text-[#717889]">(optional)</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-1.5 w-full resize-none rounded-xl border border-[#ebe5df] p-3 text-xs font-normal outline-none focus:border-orange-300"
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-3">
          {busy && (
            <span className="mr-auto flex items-center gap-2 text-xs text-slate-600">
              <Loader2 className="size-4 animate-spin text-orange-600" aria-hidden /> {busy}
            </span>
          )}
          <SecondaryButton onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </SecondaryButton>
          <PrimaryButton onClick={() => onSubmit(notes)} disabled={!ready || Boolean(busy)}>
            Generate report
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
