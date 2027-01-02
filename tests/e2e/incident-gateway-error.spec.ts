import { expect, test } from "@playwright/test";

test("an HTML gateway error preserves the draft and allows retry", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Declare incident" }).click();
  const dialog = page.getByRole("dialog");
  const title = "Gateway outage during incident creation";
  const description =
    "The draft must survive an HTML response from the gateway.";
  await dialog.getByLabel("Incident title").fill(title);
  await dialog.getByLabel("Initial update").fill(description);
  await page.route(
    "**/api/incidents",
    (route) =>
      route.fulfill({
        status: 502,
        contentType: "text/html",
        body: "<html><body>Bad Gateway</body></html>",
      }),
    { times: 1 },
  );
  const submit = dialog.getByRole("button", { name: "Create incident" });
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Request failed. Please try again.",
  );
  await expect(dialog.getByLabel("Incident title")).toHaveValue(title);
  await expect(dialog.getByLabel("Initial update")).toHaveValue(description);
  await submit.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(1);
});
