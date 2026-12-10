import { purgeTestData } from "./cleanup"

export default async function globalTeardown() {
  await purgeTestData()
}
