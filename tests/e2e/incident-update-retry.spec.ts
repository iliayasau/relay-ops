import { expect, test } from "@playwright/test";

test("retry saves the latest edits after an incident update fails", async ({
  page,
}) => {
  const incident = page.getByRole("button").filter({
    hasText: "Elevated latency on core endpoints",
  });
  const originalNote = "Investigating the elevated error rate.";
  const revisedNote = "The queue is draining after the worker restart.";
  const isIncidentUpdate = (request: { method(): string; url(): string }) =>
    request.method() === "PATCH" &&
    /^\/api\/incidents\/\d+$/.test(new URL(request.url()).pathname);
  let releaseFailure!: () => void;
  const failureGate = new Promise<void>((resolve) => {
    releaseFailure = resolve;
  });

  await page.goto("/");
  await incident.click();
  const dialog = page.getByRole("dialog");
  const note = dialog.getByLabel("Response update");
  const status = dialog.getByLabel("Status", { exact: true });
  const lead = dialog.getByLabel("Incident lead");
  const save = dialog.getByRole("button", { name: "Save update" });
  await note.fill(originalNote);
  await page.route(
    "**/api/incidents/*",
    async (route) => {
      await failureGate;
      await route.fulfill({
        status: 503,
        json: { error: "Update unavailable. Please retry." },
      });
    },
    { times: 1 },
  );
  try {
    const firstRequest = page.waitForRequest(isIncidentUpdate);
    await save.click();
    expect((await firstRequest).postDataJSON()).toMatchObject({
      note: originalNote,
    });
    await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await note.fill(revisedNote);
    await status.selectOption("Monitoring");
    await lead.selectOption("Theo Martin");
  } finally {
    releaseFailure();
  }

  await expect(dialog.getByRole("alert")).toHaveText(
    "Update unavailable. Please retry.",
  );
  await expect(note).toHaveValue(revisedNote);
  await expect(status).toHaveValue("Monitoring");
  await expect(lead).toHaveValue("Theo Martin");

  const retry = page.waitForRequest(isIncidentUpdate);
  await save.click();
  expect((await retry).postDataJSON()).toMatchObject({
    note: revisedNote,
    status: "Monitoring",
    assignee: "Theo Martin",
  });
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await incident.click();
  const timeline = dialog.locator(".timeline");
  await expect(timeline.getByText(revisedNote)).toHaveCount(1);
  await expect(timeline.getByText(originalNote, { exact: true })).toHaveCount(0);
  await expect(status).toHaveValue("Monitoring");
  await expect(lead).toHaveValue("Theo Martin");
});
