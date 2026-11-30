import { expect, test } from "@playwright/test";

test.describe("CaseCue Critical Intake Flows", () => {
  test("Flow 1: Incomplete intake -> capture details -> review -> approve", async ({
    page,
  }) => {
    await page.goto("/");

    // Create a new case
    await page.getByRole("button", { name: "New Case" }).first().click();
    await page
      .getByLabel(/Case Title/i)
      .fill("Ramesh Naik — E2E Incomplete Intake");
    await page.getByLabel(/Primary Intake Language/i).selectOption("te-en");
    await page.getByRole("button", { name: /Create & Open Intake/i }).click();

    await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+$/i, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "Ramesh Naik — E2E Incomplete Intake" })
    ).toBeVisible({ timeout: 15_000 });

    // Consent gate locks manual transcript entry initially
    const transcriptTextarea = page.getByLabel("Manual transcript entry");
    await expect(transcriptTextarea).toBeDisabled();

    // Record caller consent
    await page
      .getByRole("switch", {
        name: "Caller has consented to intake documentation",
      })
      .click();
    await expect(transcriptTextarea).toBeEnabled();

    // Enter and save manual transcript
    await transcriptTextarea.fill(
      "My name is Ramesh Naik, working as construction mason in Madhapur, Hyderabad under contractor Venkat Rao since 10 August 2026. Promised wage ₹15,000, unpaid wages complaint."
    );
    await page.getByRole("button", { name: "Save Transcript" }).click();
    await expect(
      page.getByText("Transcript segment saved to SQLite.")
    ).toBeVisible();

    // Run extraction & verify completeness in Intake sidebar
    await page.getByRole("button", { name: "Extract Facts" }).click();
    await expect(page.getByText("Required: 7/7")).toBeVisible();

    // Unsaved draft text stays intact when switching workspace tabs
    await transcriptTextarea.fill("Unsaved follow-up note");
    await page.getByRole("tab", { name: /Case Details/i }).click();
    await page.getByRole("tab", { name: /Intake/i }).click();
    await expect(transcriptTextarea).toHaveValue("Unsaved follow-up note");
    await transcriptTextarea.fill("");

    // Switch to Case Details and verify Worker Name with explicit basis
    await page.getByRole("tab", { name: /Case Details/i }).click();
    await page.getByRole("button", { name: "Verify Worker Name" }).click();
    await page
      .getByLabel("Verification basis for Worker Name")
      .fill("Caller confirmed full name verbally");
    await page.getByRole("button", { name: "Confirm Verified" }).click();
    await expect(
      page.getByText("Basis: Caller confirmed full name verbally")
    ).toBeVisible();

    // Reload page (?tab=details deep-link) and confirm persistence
    await page.reload();
    await expect(page.getByText(/Required fields: 7\/7/i)).toBeVisible();
    await expect(
      page.getByText("Basis: Caller confirmed full name verbally")
    ).toBeVisible();

    // Switch to Review & Approval tab and approve case
    await page.getByRole("tab", { name: /Review & Approval/i }).click();
    await page
      .getByLabel("Approver Name")
      .fill("Priya Sharma");
    await page
      .getByRole("checkbox", { name: /I confirm that I have reviewed/i })
      .check();
    await page.getByRole("button", { name: "Confirm & Approve" }).click();

    await expect(page.getByText("Approved (Read-only)")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Reopen" }).first()
    ).toBeVisible();

    // Export modal unlocks after approval with privacy notice & audited JSON / Print PDF actions
    await page.getByRole("button", { name: "Export" }).first().click();
    await expect(
      page.getByText("Privacy & Confidentiality Notice")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download JSON" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Print / Save PDF Report" })
    ).toBeVisible();
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.getByRole("button", { name: "Print / Save PDF Report" }).click();
    await expect(
      page.getByText(/Audit event recorded\./i)
    ).toBeVisible();
  });

  test("Flow 2: Wage conflict -> resolve -> audit -> approve", async ({
    page,
  }) => {
    await page.goto("/");

    // Load seeded demo cases
    await page.getByRole("button", { name: "Load Demo Cases" }).first().click();
    await expect(
      page.getByText(/Raju Verma — Construction Site Wage Claim/i)
    ).toBeVisible();

    // Open conflicting demo case
    await page.getByText(/Raju Verma — Construction Site Wage Claim/i).click();
    await expect(page).toHaveURL(/\/cases\/11111111-1111-4111-8111-111111111102/);

    // Compact conflict alert appears on Intake and navigates cleanly to Case Details
    await expect(page.getByText(/1 unresolved conflict/i)).toBeVisible();
    await page.getByRole("button", { name: /Resolve in Case Details/i }).click();

    // Verify conflict card displays competing claims in Case Details
    await expect(page.getByText("Unresolved Conflicts (1)")).toBeVisible();
    await expect(page.getByText(/Required fields: 6\/7/i)).toBeVisible();

    // Resolve conflict with explicit reason
    await page
      .getByLabel("Resolution reason for Promised Wage")
      .fill("Caller confirmed ₹15,000 was agreed initially before contractor offered ₹12,000");
    await page.getByRole("button", { name: "Resolve Conflict" }).click();

    await expect(page.getByText(/Unresolved Conflicts \(/i)).toHaveCount(0);
    await expect(
      page.getByText("No unresolved conflicts across extracted claims.")
    ).toBeVisible();
    await expect(page.getByText(/Required fields: 7\/7/i)).toBeVisible();

    // Check Audit Trail records conflict_resolve inside Case Details
    await page
      .getByRole("tabpanel", { name: "Case Details" })
      .getByRole("button", { name: /Audit Trail/i })
      .click();
    await expect(page.getByText("conflict_resolve")).toBeVisible();

    // Switch to Review & Approval, approve case, and confirm audit logs approval
    await page.getByRole("tab", { name: /Review & Approval/i }).click();
    await page
      .getByRole("checkbox", { name: /I confirm that I have reviewed/i })
      .check();
    await page.getByRole("button", { name: "Confirm & Approve" }).click();

    await expect(page.getByText("Approved (Read-only)")).toBeVisible();
    await page
      .getByRole("tabpanel", { name: "Review & Approval" })
      .getByRole("button", { name: /Audit Trail/i })
      .click();
    await expect(
      page
        .getByRole("tabpanel", { name: "Review & Approval" })
        .getByText("approve", { exact: true })
    ).toBeVisible();

    // Reopen transitions cleanly to derived "Reopened" status
    await page.getByRole("button", { name: "Reopen" }).first().click();
    await expect(page.getByText("Reopened", { exact: true })).toBeVisible();
  });

  test("Flow 3: Work queue filters & interactive follow-up capture updates completeness", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Load Demo Cases" }).first().click();

    await expect(page.getByRole("heading", { name: "Casework" })).toBeVisible();

    // Filter to Ready for review -> shows Kavita Devi
    await page.getByRole("tab", { name: /Ready for review/i }).click();
    await expect(page.getByText(/Kavita Devi — Domestic Work Unpaid Wages/i)).toBeVisible();
    await expect(page.getByText(/Ramesh Naik — Construction Mason Wage Claim/i)).toHaveCount(0);

    // Filter to Needs follow-up -> shows Ramesh Naik
    await page.getByRole("tab", { name: /Needs follow-up/i }).click();
    await expect(page.getByText(/Ramesh Naik — Construction Mason Wage Claim/i)).toBeVisible();

    // Open Ramesh Naik workspace
    await page.getByText(/Ramesh Naik — Construction Mason Wage Claim/i).click();
    await expect(page).toHaveURL(/\/cases\/11111111-1111-4111-8111-111111111101/);

    // Compact consent indicator in header (banner hidden because consented)
    await expect(page.getByRole("button", { name: "View caller consent details" })).toBeVisible();
    await expect(page.getByText("Caller Consent Required to Start Intake")).toHaveCount(0);
    await expect(page.getByText("Required: 4/7")).toBeVisible();
    await expect(page.getByText("2 saved segments")).toBeVisible();

    // Capture answer via prominent follow-up card -> saves segment & re-runs extraction
    await page.getByRole("button", { name: "Type Answer & Re-analyze" }).click();
    await page
      .getByLabel("Follow-up answer")
      .fill("Started 10 August 2026, promised wage ₹18,000 for unpaid wages.");
    await page.getByRole("button", { name: "Save Answer & Update Facts" }).click();

    await expect(page.getByText("3 saved segments")).toBeVisible();
    await expect(
      page.getByText("Answer saved to transcript and facts, completeness, and follow-ups updated.")
    ).toBeVisible();
    await expect(page.getByText("Required: 6/7")).toBeVisible();
    await expect(page.getByText(/Unresolved Conflicts \(/i)).toHaveCount(0);
    await expect(page.getByText(/Suggested next question · P3/i)).toBeVisible();
  });
});
