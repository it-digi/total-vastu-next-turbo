import { purgeTestData } from "./cleanup"

/** Heal leftovers of a run that died before its teardown. */
export default async function globalSetup() {
  await purgeTestData()
}
