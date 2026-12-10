import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileDown, LogOut, Users } from 'lucide-react';
import { STATUS_LABEL, type Task } from '../../lib/tasks';

export type StepId = 'editor' | 'location' | 'analysis' | 'review' | 'report';
export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export const STEPS: { id: StepId; label: string }[] = [
  { id: 'editor', label: 'Geometry & Rooms' },
  { id: 'location', label: 'Maps & Orientation' },
  { id: 'analysis', label: 'Zones & Balance' },
  { id: 'review', label: 'Review & Remedies' },
  { id: 'report', label: 'Report' },
];

const SAVE_LABEL: Record<SaveState, string> = {
  idle: '',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'All changes saved',
  error: 'Save failed — retry',
};

export function WorkspaceHeader({
  task,
  step,
  onStep,
  activeFloorId,
  onFloor,
  page,
  pageCount,
  onPage,
  saveState,
  onRetrySave,
  canExport,
  onExport,
  onToggleCustomer,
  workflow,
  signOutAction,
}: {
  task: Task;
  step: StepId;
  onStep: (s: StepId) => void;
  activeFloorId: string;
  onFloor: (id: string) => void;
  page: number;
  pageCount: number;
  onPage: (p: number) => void;
  saveState: SaveState;
  onRetrySave: () => void;
  canExport: boolean;
  onExport: () => void;
  onToggleCustomer: () => void;
  workflow: ReactNode;
  signOutAction: () => Promise<void>;
}) {
  return (
    <header className="z-20 grid h-16 min-h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-[#ebe5df] bg-white px-4">
      <div className="flex min-w-0 items-center gap-3 overflow-x-auto">
        <Link
          href="/"
          aria-label="Back to tasks"
          className="flex size-9 items-center justify-center rounded-lg border border-[#ebe5df] text-slate-600 hover:bg-[#fffbf5]"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
        <div className="leading-tight">
          <h1 className="text-sm font-bold text-slate-900">{task.property}</h1>
          <p className="text-[11px] text-[#717889]">
            {task.client}{task.clientId ? ` (TV-${task.clientId})` : ""} · {task.orderNumber} · {STATUS_LABEL[task.status] ?? task.status}
          </p>
        </div>
      </div>

      <nav aria-label="Report steps" className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-xl border border-[#ebe5df] bg-[#fffbf5] p-1 text-xs">
        {STEPS.map((s, i) => (
          <button
            key={s.id}
            onClick={() => onStep(s.id)}
            aria-current={step === s.id ? 'step' : undefined}
            className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition ${
              step === s.id ? 'bg-orange-600 font-bold text-white' : 'text-[#717889] hover:bg-white hover:text-slate-900'
            }`}
          >
            {i + 1}. {s.label}
          </button>
        ))}
      </nav>

      <div className="flex min-w-0 items-center justify-end gap-2 overflow-x-auto">
        {SAVE_LABEL[saveState] &&
          (saveState === 'error' ? (
            <button onClick={onRetrySave} className="shrink-0 cursor-pointer text-[11px] font-semibold text-red-600 underline">
              {SAVE_LABEL[saveState]}
            </button>
          ) : (
            <span role="status" className="shrink-0 whitespace-nowrap text-[11px] text-[#717889]">
              {SAVE_LABEL[saveState]}
            </span>
          ))}
        {task.floors.length > 1 && (
          <div className="flex items-center rounded-lg border border-[#ebe5df] bg-white p-1 text-xs">
            {task.floors.map((f) => (
              <button
                key={f.id}
                onClick={() => onFloor(f.id)}
                title={f.fileName}
                className={`cursor-pointer rounded px-2.5 py-1 font-medium transition ${
                  activeFloorId === f.id ? 'bg-orange-600 font-bold text-white' : 'text-[#717889] hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        {pageCount > 1 && (
          <label className="flex items-center gap-1.5 text-[11px] text-[#717889]">
            Page
            <select
              value={page}
              onChange={(e) => onPage(Number(e.target.value))}
              className="cursor-pointer rounded-lg border border-[#ebe5df] bg-white px-2 py-1.5 text-xs text-slate-900"
            >
              {Array.from({ length: pageCount }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1} of {pageCount}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          onClick={onToggleCustomer}
          title="Customer submission"
          className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#ebe5df] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fffbf5]"
        >
          <Users className="size-3.5" aria-hidden /> Customer
        </button>
        {/* <button
          onClick={onExport}
          disabled={!canExport}
          className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#ebe5df] px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#fffbf5] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileDown className="size-3.5" aria-hidden /> Export PDF
        </button> */}
        {workflow}
        <form action={signOutAction}>
          <button
            type="submit"
            title="Sign out"
            aria-label="Sign out"
            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-[#ebe5df] text-slate-600 hover:bg-[#fffbf5]"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </form>
      </div>
    </header>
  );
}
