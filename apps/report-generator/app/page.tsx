import { claimTask } from "./actions/tasks"
import { AppHeader } from "../components/tasks/app-header"
import { TaskList } from "../components/tasks/task-list"
import { requireGenerator } from "../lib/auth/user"
import { listTasks } from "../lib/queries/tasks"

export const dynamic = "force-dynamic"

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireGenerator("/")
  const sp = await searchParams
  const tasks = await listTasks()
  return (
    <div className="min-h-screen bg-[#fdfcf9] text-slate-900">
      <AppHeader phoneLabel={me.phoneLabel} />
      <main className="mx-auto w-full max-w-[1136px] px-4 py-8 sm:px-8">
        <h1 className="text-4xl font-semibold leading-[44px] tracking-[-0.9px]">Tasks</h1>
        <p className="mt-2 text-sm text-slate-500">Paid orders waiting for a report, and the ones you are working on.</p>
        {sp.error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {sp.error}
          </p>
        )}
        <div className="mt-8">
          <TaskList tasks={tasks} claimAction={claimTask} />
        </div>
      </main>
    </div>
  )
}
