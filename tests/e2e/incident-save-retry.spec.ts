import { expect, test } from "@playwright/test";

test("a pending incident submission can be retried without losing the draft", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Declare incident" }).click();
  const dialog = page.getByRole("dialog");
  const title = "Delayed incident submission";
  const update = "Confirm the draft survives a delayed response.";
  await dialog.getByLabel("Incident title").fill(title);
  await dialog.getByLabel("Initial update").fill(update);

  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  const incidentEndpoint = "**/api/incidents";
  await page.route(
    incidentEndpoint,
    async (route) => {
      await responseGate;
      await route.fulfill({
        status: 503,
        json: { error: "Save unavailable. Please retry." },
      });
    },
    { times: 1 },
  );

  const submit = dialog.getByRole("button", { name: "Create incident" });
  try {
    const started = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/incidents",
    );
    await submit.click();
    await started;
    await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  } finally {
    releaseResponse();
  }

  await expect(dialog.getByRole("alert")).toHaveText(
    "Save unavailable. Please retry.",
  );
  await expect(dialog.getByLabel("Incident title")).toHaveValue(title);
  await expect(dialog.getByLabel("Initial update")).toHaveValue(update);
  await expect(submit).toBeEnabled();

  await submit.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(1);
});
