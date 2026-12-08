import { expect, test } from "../../fixtures"
import { GeneratorQueuePage } from "../../pages/generator-queue.page"
import { GeneratorSignInPage } from "../../pages/generator-sign-in.page"
import { URLS } from "../../support/env"
import { unique } from "../../support/factories"

test.describe("report generator: sign-in and queue", () => {
  test("a generator signs in with email and password, lands on the queue and can sign out", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorSignInPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, "not-the-password")
    await expect(signIn.wrongCredentialsMessage).toBeVisible()
    await signIn.signIn(generator.email, generator.password)
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
    await page.getByRole("button", { name: /Sign out/ }).click()
    await expect(page).toHaveURL(/sign-in/)
    await page.goto(URLS.generator)
    await expect(page).toHaveURL(/sign-in/)
  })

  test("the queue lists what is available and what is mine, and filters", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const openName = unique("Open Villa")
    const available = await factory.createOrder({ propertyName: openName })
    const myName = unique("My Villa")
    const mine = await factory.createOrder({ propertyName: myName, status: "data_verification", generator })
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await expect(queue.taskCard(openName).getByRole("button", { name: /Claim/ })).toBeVisible()
    await expect(queue.taskCard(myName).getByRole("link", { name: /Continue/ })).toBeVisible()

    await page.getByRole("tab", { name: /In progress/ }).click()
    await expect(queue.taskCard(openName)).toHaveCount(0)
    await expect(queue.taskCard(myName)).toBeVisible()
    await page.getByRole("tab", { name: /Available/ }).click()
    await expect(queue.taskCard(myName)).toHaveCount(0)
    await expect(queue.taskCard(openName)).toBeVisible()
    await page.getByRole("tab", { name: /Delivered/ }).click()
    await expect(queue.taskCard(openName)).toHaveCount(0)
    void available
    void mine
  })

  test("claiming an order someone else just took says so and leaves the queue usable", async ({ factory, openAs, db }) => {
    const contestedName = unique("Contested Villa")
    const order = await factory.createOrder({ propertyName: contestedName })
    const [a, b] = [await factory.createGenerator(), await factory.createGenerator()]
    const pageA = await openAs(a)
    const pageB = await openAs(b)
    const queueA = new GeneratorQueuePage(pageA)
    const queueB = new GeneratorQueuePage(pageB)
    await queueA.open()
    await queueB.open() // B's page still lists the order as available
    await queueA.claim(contestedName)
    await queueB.taskCard(contestedName).getByRole("button", { name: /Claim/ }).click()
    await expect(pageB.getByText("Another report generator already took this order.")).toBeVisible()
    expect((await db.from("order_assignments").select("user_id").eq("order_id", order.id)).data).toEqual([{ user_id: a.id }])
    await expect(queueB.taskCard(contestedName)).toHaveCount(0) // it left B's queue
  })

  test("a delivered order shows under Delivered with a View link", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ propertyName: "Finished Villa" })
    await factory.deliverReport(order, generator)
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await page.getByRole("tab", { name: /Delivered/ }).click()
    await queue.taskCard("Finished Villa").getByRole("link", { name: /View/ }).click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${order.id}`))
    await expect(page.getByText("This report has been delivered to the customer.").first()).toBeVisible()
  })
})
