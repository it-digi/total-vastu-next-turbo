import { X } from 'lucide-react';
import type { Task } from '../../lib/tasks';

/** The customer's submission, read-only: property details, compass photos and the plan files. */
export function CustomerPanel({ task, onClose }: { task: Task; onClose: () => void }) {
  return (
    <aside aria-label="Customer submission" className="absolute inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col overflow-y-auto border-l border-[#ebe5df] bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-[#ebe5df] px-5 py-4">
        <h2 className="text-sm font-bold text-slate-900">Customer submission</h2>
        <button onClick={onClose} aria-label="Close" className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-[#fffbf5]">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2.5 px-5 py-4 text-xs">
        <Row k="Order" v={task.orderNumber} />
        <Row k="Client ID" v={task.clientId ? `TV-${task.clientId}` : "—"} />
        <Row k="Client" v={task.client} />
        <Row k="Property" v={task.property} />
        <Row k="Type" v={task.propertyType[0]!.toUpperCase() + task.propertyType.slice(1)} />
        <Row k="Address" v={task.address || '—'} />
      </dl>

      <Section title={`Floor plans (${task.floors.length})`}>
        <ul className="flex flex-col gap-1.5 text-xs">
          {task.floors.map((f) => (
            <li key={f.id}>
              <a href={f.url || undefined} target="_blank" rel="noreferrer" className="font-medium text-orange-600 hover:underline">
                {f.label}
              </a>{' '}
              <span className="text-[#717889]">· {f.fileName}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Compass readings">
        {task.compassCenterDeg === null && task.compassEntranceDeg === null && task.compassLastWallDeg === null && task.photos.length === 0 ? (
          <p className="text-xs text-[#717889]">The customer did not record compass readings.</p>
        ) : (
          <div className="flex flex-col gap-2 text-xs">
            {task.compassCenterDeg !== null && (
              <div className="flex items-center justify-between rounded-lg border border-[#ebe5df] bg-[#faf8f5] px-3 py-2">
                <span className="font-medium text-slate-700">Center (Reference)</span>
                <span className="font-bold text-orange-600">
                  {task.compassCenterDeg}° {task.compassCenterCardinal ?? ''}
                </span>
              </div>
            )}
            {task.compassEntranceDeg !== null && (
              <div className="flex items-center justify-between rounded-lg border border-[#ebe5df] bg-[#faf8f5] px-3 py-2">
                <span className="font-medium text-slate-700">Entrance</span>
                <span className="font-bold text-slate-800">
                  {task.compassEntranceDeg}° {task.compassEntranceCardinal ?? ''}
                </span>
              </div>
            )}
            {task.compassLastWallDeg !== null && (
              <div className="flex items-center justify-between rounded-lg border border-[#ebe5df] bg-[#faf8f5] px-3 py-2">
                <span className="font-medium text-slate-700">Last Wall</span>
                <span className="font-bold text-slate-800">
                  {task.compassLastWallDeg}° {task.compassLastWallCardinal ?? ''}
                </span>
              </div>
            )}
            {task.photos.length > 0 && (
              <ul className="mt-2 grid grid-cols-2 gap-3">
                {task.photos.map((p) => (
                  <li key={p.kind}>
                    <a href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-[#ebe5df]">
                      <img alt={p.label} src={p.url} className="aspect-[4/3] w-full object-cover" />
                    </a>
                    <p className="mt-1 text-[11px] text-[#717889]">{p.label}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Section>
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-[#717889]">{k}</dt>
      <dd className="font-medium text-slate-900">{v}</dd>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-[#f1ece6] px-5 py-4">
      <h3 className="mb-2.5 text-xs font-bold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}
