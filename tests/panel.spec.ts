import { test, expect } from '@grafana/plugin-e2e';
import type { Page } from '@playwright/test';

// The Claude advice service on the Toothcraft website. The tests never call the real one
// (that would use up AI credits): by default it answers 503, and AI tests set their own answer.
const ADVICE = '**/api/advice';

test.beforeEach(async ({ page }) => {
  await page.route(ADVICE, (route) => route.fulfill({ status: 503, json: { error: 'not used in tests' } }));
  await page.route('http://localhost:1234/**', (route) => route.abort());
});

// Panel 1 of the provisioned dashboard has sample step funnel data,
// panel 2 has no data.

test('shows a hint and the credit when there is no step data', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '2' });
  await expect(panelEditPage.panel.locator).toContainText('No step data');
  await expect(page.getByTestId('toothcraft-credit')).toHaveText('Developed by Said Rustamov');
});

test('highlights problem steps and explains the rule', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  // In the sample data, "narrow-palatal" (many quit) and "fossa" (slow) are problems.
  await expect(page.getByTestId('problem-count')).toContainText('2 problem steps');
  // sample CSV data does not update by itself, so the badge says so
  await expect(page.getByTestId('live-badge')).toHaveAttribute('data-state', 'not-live-data');
  await expect(page.getByTestId('live-badge')).toContainText('Not live');
  await expect(page.getByRole('listitem', { name: /narrow-palatal, problem step/ })).toBeVisible();
  await expect(page.getByTestId('toothcraft-credit')).toHaveText('Developed by Said Rustamov');

  await page.getByRole('button', { name: 'How are problem steps decided?' }).click();
  await expect(page.getByTestId('rule-explanation')).toContainText('at least 1.5× as often as average');
});

test('clicking a step opens its details', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  await page.getByRole('listitem', { name: /fossa/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Step 7: fossa');
  await expect(dialog).toContainText('Problem step');
});

/** Opens panel 1 and shows its AI section (in small panels it sits behind an "AI" button). */
async function openAiAdvice(page: Page, gotoPanelEditPage: any, readProvisionedDashboard: any) {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  // Wait for the panel to draw its steps before looking for the AI section.
  await expect(page.getByRole('listitem').first()).toBeVisible();
  const aiButton = page.getByRole('button', { name: /^AI( advice)?$/ });
  if ((await aiButton.count()) > 0) {
    await aiButton.click();
  }
}

test('shows Claude\'s advice and says which AI answered', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  let sent: any = null;
  await page.route(ADVICE, async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({
      json: { advice: '- Split step 5 into two.\n- Add a picture to step 7.', model: 'claude-haiku-5-5', cached: false },
    });
  });
  await openAiAdvice(page, gotoPanelEditPage, readProvisionedDashboard);
  const ai = page.getByTestId('ai-advice').first();
  await expect(ai).toContainText('Split step 5 into two.', { timeout: 15000 });
  await expect(page.getByTestId('ai-source').first()).toContainText('Answered by Claude (claude-haiku-5-5)');
  // Only numbers and ids are sent.
  expect(sent.steps[0]).toMatchObject({ tooth: 'maxillary-central-incisor', step: 1, step_id: 'prepare' });
});

test('shows a clear error when the advice service cannot be reached', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  await page.route(ADVICE, (route) => route.abort());
  await openAiAdvice(page, gotoPanelEditPage, readProvisionedDashboard);
  await expect(page.getByTestId('ai-offline').first()).toContainText('Could not reach the Claude advice service', {
    timeout: 15000,
  });
  // The rest of the panel keeps working.
  await expect(page.getByTestId('problem-count')).toContainText('2 problem steps');
  await expect(page.getByTestId('toothcraft-credit').first()).toBeVisible();
});
