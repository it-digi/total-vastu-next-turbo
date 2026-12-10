import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-orange-600/90 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    />
  );
}

export function SecondaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#ebe5df] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-[#fffbf5] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    />
  );
}

const ALERT_STYLE = {
  error: 'border-red-200 bg-red-50 text-red-700',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-sky-200 bg-sky-50 text-sky-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
} as const;

export function Alert({ tone, children, action }: { tone: keyof typeof ALERT_STYLE; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-center justify-between rounded-xl border p-3.5 text-xs ${ALERT_STYLE[tone]}`}>
      <div className="flex items-center gap-2">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        <span>{children}</span>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="m-auto flex max-w-lg flex-col items-center rounded-2xl border border-[#ebe5df] bg-white p-10 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-2xl border border-orange-200 bg-orange-50 text-orange-600">{icon}</div>
      <h3 className="mb-2 text-lg font-bold text-slate-900">{title}</h3>
      <p className="mb-6 text-xs leading-relaxed text-[#717889]">{body}</p>
      {action && <div className="flex flex-wrap items-center justify-center gap-3">{action}</div>}
    </div>
  );
}
