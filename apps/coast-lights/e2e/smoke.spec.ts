import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const KEEPER = 'demo-keeper';
const ORGANISER = 'demo-organiser';

test.describe('Coast Lights smoke & acceptance criteria', () => {
  test('centrepiece renders, switches lenses, focuses Today item, toggles list view, and has zero console errors', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await openApp(page, '/', KEEPER);
    await expect(page.getByRole('heading', { name: 'The lit coastline' })).toBeVisible();

    // Switch lens to Format
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Format/ }).click();

    // Click a Today item (open drawer on phone first)
    if (info.project.name === 'phone') {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /no-show/i }).first().click();
    await expect(page.getByTestId('coast-inspector')).toBeVisible();

    // Switch to List view and confirm seeded events render
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByRole('button', { name: 'Winter Harbour Kickoff' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('?nowebgl renders the complete SVG coastline fallback', async ({ page }) => {
    await openApp(page, '/?nowebgl', KEEPER);
    await expect(page.getByTestId('coastline-svg')).toBeVisible();
    await expect(page.getByRole('img', { name: /Lit coastline/i })).toBeVisible();
  });

  test('AC1 & Lamp room: logs a new event and previews suggested registration cap', async ({ page }) => {
    await openApp(page, '/lamp-room', ORGANISER);
    await expect(page.getByRole('heading', { name: 'Lamp room' })).toBeVisible();
    await expect(page.getByText(/Suggested registration cap:/)).toBeVisible();

    await page.getByLabel('Event title').fill('Harbour Solstice Demo Night');
    await page.getByLabel('Venue capacity').fill('100');
    await page.getByLabel('Registered').fill('110');
    await page.getByLabel('Attended').fill('92');
    await page.getByLabel('Newcomers').fill('18');
    await page.getByRole('button', { name: 'Log event' }).click();

    await expect(page.getByText('Harbour Solstice Demo Night')).toBeVisible();
  });

  test('AC2 & AC4: Chart room shows "too small" for cohort < 5 and never names unconsented contributors', async ({ page }) => {
    await openApp(page, '/chart-room', KEEPER);
    await expect(page.getByRole('heading', { name: 'Chart room' })).toBeVisible();
    // Seeded H1 Hybrid cohort has 4 newcomers (< 5) -> "too small"
    await expect(page.getByText('too small')).toBeVisible();
    // Consented member appears, unconsented seed name "Member 10" must never appear
    await expect(page.getByText(/Nora Lindholm \(/)).toBeVisible();
    await expect(page.getByText('Member 10')).toHaveCount(0);
  });

  test('AC4 (Buoys): imports CSV with row errors and masks unconsented contributors as "a member"', async ({ page }) => {
    await openApp(page, '/buoys', ORGANISER);
    await expect(page.getByRole('heading', { name: 'Buoys', exact: true })).toBeVisible();
    await expect(page.getByText('a member').first()).toBeVisible();
    await expect(page.getByText('Member 10')).toHaveCount(0);

    await page.getByRole('button', { name: 'Load sample CSV' }).click();
    await page.getByRole('button', { name: 'Import rows' }).click();
    await expect(page.getByText(/1 row error skipped/)).toBeVisible();
  });

  test('AC5: sealing Keeper’s chest hides captions before openOn and disables editing', async ({ page }) => {
    await openApp(page, '/chest', KEEPER);
    await expect(page.getByRole('heading', { name: "Keeper's chest" })).toBeVisible();
    await expect(page.getByText(/Spring Coastal Hackathon/)).toBeVisible();

    await page.getByRole('button', { name: 'Seal capsule' }).click();
    await expect(page.getByTestId('sealed-caption').first()).toBeVisible();
    await expect(page.getByText(/Spring Coastal Hackathon/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add to chest' })).toHaveCount(0);
  });
});
