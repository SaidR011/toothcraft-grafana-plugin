import { test, expect } from '@grafana/plugin-e2e';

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

test('shows "AI offline" when LM Studio is not running', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  // Make sure nothing answers on LM Studio's port during the test.
  await page.route('http://localhost:1234/**', (route) => route.abort());
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  // Wait for the panel to draw its steps before looking for the AI section.
  await expect(page.getByRole('listitem').first()).toBeVisible();
  // In small panels the advice sits behind an "AI" button.
  const aiButton = page.getByRole('button', { name: /^AI( advice)?$/ });
  if ((await aiButton.count()) > 0) {
    await aiButton.click();
  }
  await expect(page.getByTestId('ai-offline')).toBeVisible({ timeout: 15000 });
  // The rest of the panel keeps working.
  await expect(page.getByTestId('toothcraft-credit').first()).toBeVisible();
});
