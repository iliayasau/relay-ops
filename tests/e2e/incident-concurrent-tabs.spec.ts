import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("a stale incident update preserves the draft and can be reapplied after refresh", async ({
  page,
  context,
}) => {
  const otherTab = await context.newPage();
  const title = `Conflicting updates to a webhook incident ${randomUUID().slice(0, 8)}`;
  const firstUpdate = "Webhook deliveries recovered after clearing the queue.";
  const staleUpdate = "Webhook failures still need investigation.";

  await page.goto("/");
  await page.getByRole("button", { name: "Declare incident" }).click();
  const currentDialog = page.getByRole("dialog");
  await currentDialog.getByLabel("Incident title").fill(title);
  await currentDialog
    .getByLabel("Initial update")
    .fill("Webhook deliveries are failing for the demo service.");
  await currentDialog.getByRole("button", { name: "Create incident" }).click();
  await expect(currentDialog).not.toBeVisible();

  const openIncident = (tab: typeof page) =>
    tab.getByRole("button").filter({ hasText: title }).click();
  await otherTab.goto("/");
  await Promise.all([openIncident(page), openIncident(otherTab)]);

  const staleDialog = otherTab.getByRole("dialog");
  const staleNote = staleDialog.getByLabel("Response update");
  const staleLead = staleDialog.getByLabel("Incident lead");
  await staleNote.fill(staleUpdate);
  await staleLead.selectOption("Alex Rivera");

  await currentDialog
    .getByLabel("Status", { exact: true })
    .selectOption("Monitoring");
  await currentDialog.getByLabel("Incident lead").selectOption("Theo Martin");
  await currentDialog.getByLabel("Response update").fill(firstUpdate);
  await currentDialog.getByRole("button", { name: "Save update" }).click();
  await expect(currentDialog).not.toBeVisible();

  const conflict = otherTab.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      /^\/api\/incidents\/\d+$/.test(new URL(response.url()).pathname),
  );
  await staleDialog.getByRole("button", { name: "Save update" }).click();
  expect((await conflict).status()).toBe(409);
  await expect(staleDialog.getByRole("alert")).toHaveText(
    "This incident changed in another session. Refresh before saving.",
  );
  await expect(staleDialog.getByRole("alert")).toBeFocused();
  await expect(staleNote).toHaveValue(staleUpdate);
  await expect(staleLead).toHaveValue("Alex Rivera");

  await otherTab.reload();
  await openIncident(otherTab);
  await expect(staleDialog.getByLabel("Status", { exact: true })).toHaveValue(
    "Monitoring",
  );
  await expect(staleLead).toHaveValue("Theo Martin");
  await expect(
    staleDialog.getByText(firstUpdate, { exact: false }),
  ).toHaveCount(1);
  await expect(staleDialog.getByText(staleUpdate)).toHaveCount(0);

  await staleDialog.getByLabel("Response update").fill(staleUpdate);
  await staleDialog.getByRole("button", { name: "Save update" }).click();
  await expect(staleDialog).not.toBeVisible();

  await page.reload();
  await openIncident(page);
  await expect(currentDialog.getByLabel("Status", { exact: true })).toHaveValue(
    "Monitoring",
  );
  await expect(currentDialog.getByLabel("Incident lead")).toHaveValue(
    "Theo Martin",
  );
  await expect(
    currentDialog.getByText(firstUpdate, { exact: false }),
  ).toHaveCount(1);
  await expect(
    currentDialog.getByText(staleUpdate, { exact: true }),
  ).toHaveCount(1);
});
