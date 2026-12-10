import { notFound } from "next/navigation"
import { signOut } from "../../actions/auth"
import { saveLocation, saveWorkspace, startPreparation, submitReport } from "../../actions/tasks"
import { Workspace } from "../../../components/workspace/workspace"
import { requireGenerator } from "../../../lib/auth/user"
import { getTask } from "../../../lib/queries/tasks"

export const dynamic = "force-dynamic"

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const me = await requireGenerator(`/tasks/${id}`)
  const task = await getTask(id, me.id)
  if (!task) notFound()
  return <Workspace task={task} actions={{ signOut, saveLocation, saveWorkspace, startPreparation, submitReport }} />
}
