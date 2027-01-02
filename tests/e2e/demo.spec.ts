import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { CountCommand, VerifyResult } from '../../src/modules/inventory/model';

async function enter(page: Page, role = 'Personal') {
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(`^${role}`) }).click();
  await expect(page.getByRole('heading', { name: role === 'Personal' ? 'Mitt arbete' : 'Översikt' })).toBeVisible();
}

async function verify(page: Page, code = 'A-01-03') {
  await page.getByRole('button', { name: 'Verifiera nästa plats' }).click();
  await page.getByRole('textbox', { name: 'Platskod' }).fill(code);
  await page.getByRole('button', { name: 'Verifiera kod' }).click();
  await expect(page.getByRole('heading', { name: code })).toBeVisible();
}

async function enterCounts(page: Page) {
  await page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' }).fill('24');
  await page.getByRole('textbox', { name: 'Antal Mutter M8-01' }).fill('0');
  await page.getByRole('textbox', { name: 'Antal Bricka BR-08' }).fill('12');
}

async function chooseFault(page: Page, fault: string) {
  await page.getByText('Felsimulering för demon', { exact: true }).click();
  await page.getByLabel('Nästa sparförsök').selectOption(fault);
}

const profile = (page: Page) => page.locator('summary').filter({ hasText: 'Min profil' });

test('personal måste verifiera en plats, kan räkna noll och återställa ett utkast', async ({ page }) => {
  await enter(page);
  expect((await page.request.get('/demo/photo/bolt.jpg')).status()).toBe(404);
  await page.getByRole('button', { name: 'Verifiera nästa plats' }).click();
  await expect(page.getByRole('textbox', { name: 'Platskod' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Platskod' }).fill('B-01-03');
  await page.getByRole('textbox', { name: 'Platskod' }).press('Enter');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Platskoden finns inte');
  await expect(page.getByRole('textbox', { name: /Antal/ })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Platskod' }).fill('A-01-03');
  await page.getByRole('textbox', { name: 'Platskod' }).press('Enter');
  await page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' }).fill('24');
  expect((await page.request.get('/demo/photo/bolt.jpg')).status()).toBe(200);
  await page.getByRole('textbox', { name: 'Antal Mutter M8-01' }).fill('0');
  await page.getByRole('button', { name: 'Nästa oräknade' }).click();
  await expect(page.getByRole('textbox', { name: 'Antal Bricka BR-08' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Antal Bricka BR-08' }).fill('1,5');
  await expect(page.getByText('Ange ett heltal', { exact: false })).toBeVisible();
  await page.getByRole('textbox', { name: 'Antal Bricka BR-08' }).clear();
  await expect(page.getByText('2 av 3 räknade')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bekräfta och spara plats' })).toBeDisabled();
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await verify(page);
  await expect(page.getByRole('textbox', { name: 'Antal Mutter M8-01' })).toHaveValue('0');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Antal Mutter M8-01' })).toHaveValue('0');
  await expect(page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' })).toHaveValue('24');
  await expect(page.getByRole('textbox', { name: 'Antal Bricka BR-08' })).toHaveValue('');
});

test('ett tappat svar ger okänt resultat tills användaren kontrollerar kvittot', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  await chooseFault(page, 'lost');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByText('Okänt resultat', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plats sparad' })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Kontrollera kvitto' }).click();
  await expect(page.getByRole('heading', { name: 'Plats sparad' })).toBeVisible();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
  await verify(page, 'A-01-04');
  for (const field of await page.getByRole('textbox', { name: /Antal/ }).all()) await expect(field).toHaveValue('');
  await expect(page.getByText('0 av 3 räknade')).toBeVisible();
});

test('omförsök efter ett saknat kvitto använder samma operations-id', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  const attempts: string[] = [];
  await page.route('**/demo/api', async (route) => {
    const body = route.request().postDataJSON();
    if (body?.action !== 'save') return route.continue();
    attempts.push(body.command.operationId);
    return attempts.length === 1 ? route.abort('connectionreset') : route.continue();
  });
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await page.getByRole('button', { name: 'Kontrollera kvitto' }).click();
  await expect(page.getByText('Inget kvitto hittades')).toBeVisible();
  await page.getByRole('button', { name: 'Försök spara igen' }).click();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toBe(attempts[0]);
});

test('dubbeltryck och samtidiga direktanrop ger bara ett kvitto', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  let submissions = 0;
  page.on('request', (request) => { if (request.url().endsWith('/demo/api') && request.postDataJSON()?.action === 'save') submissions++; });
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).dblclick();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
  expect(submissions).toBe(1);
  await page.request.post('/demo/api', { data: { action: 'verify', code: 'A-01-04' } });
  const data = { action: 'save', command: { operationId: '00000000-0000-4000-8000-000000000005', code: 'A-01-04', revision: 1, quantities: { 'FJ-12': 0, 'KL-04': 1, 'KN-16': 2 } } };
  const [first, second] = await Promise.all([page.request.post('/demo/api', { data }), page.request.post('/demo/api', { data })]);
  const receipt = await first.json();
  expect(receipt.kind).toBe('saved');
  expect(await second.json()).toEqual(receipt);
  expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 14 });
});

test('versionskonflikt bevarar utkast och kräver en ny kontroll', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  await chooseFault(page, 'conflict');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Platsen har ändrats');
  await expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 12 });
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Antal Mutter M8-01' })).toHaveValue('0');
  await expect(page.getByRole('button', { name: 'Bekräfta och spara plats' })).toBeDisabled();
  await page.getByRole('button', { name: 'Kontrollera platsen igen' }).click();
  await expect(page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' })).toHaveValue('24');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
});

test('ett sent svar från den förra platsen tar inte över den nya vyn', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  await chooseFault(page, 'late');
  const late = page.waitForResponse((response) => response.url().endsWith('/demo/api') && response.request().postDataJSON()?.action === 'save');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByText('Sparar räkningen …')).toBeVisible();
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await verify(page, 'A-01-04');
  await late;
  await expect(page.getByRole('heading', { name: 'A-01-04' })).toBeVisible();
  await expect(page.getByText('0 av 3 räknade')).toBeVisible();
});

test('personal får ingen administration via profilen, direktlänk eller dataanrop', async ({ page }) => {
  await enter(page);
  await profile(page).click();
  await expect(page.getByText('Demo · exempeldata')).toBeVisible();
  await expect(page.getByText('Lagervärde')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /administration/i })).toHaveCount(0);
  expect(await page.content()).not.toContain('15\u00a0608,4000');
  const forbidden = await page.request.get('/demo/api?view=admin');
  expect(forbidden.status()).toBe(403);
  expect(await forbidden.json()).toEqual({ kind: 'forbidden' });
  expect((await page.goto('/demo?mode=admin'))?.status()).toBe(404);
  await page.request.post('/demo/session', { form: { role: 'admin' } });
  expect((await page.request.get('/demo/api?view=admin')).status()).toBe(403);
});

test('administratören växlar i båda riktningarna med bibehållen roll, progress och tema', async ({ page }) => {
  await enter(page, 'Administratör');
  await expect(page.getByText('Lagervärde')).toBeVisible();
  await profile(page).click();
  await page.getByRole('radio', { name: 'Mörkt' }).check();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Öppna lagerarbete' }).click();
  await expect(page.getByText('Lagervärde')).toHaveCount(0);
  await verify(page);
  await enterCounts(page);
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await page.getByRole('link', { name: 'Byt till administration' }).click();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
  await expect(page.getByText('A-01-03', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Byt till lagerarbete' }).click();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect((await page.request.get('/demo/api?view=admin')).status()).toBe(200);
});

test('utkast fungerar med varning när lagring nekas och rensas vid avslut', async ({ page }) => {
  await enter(page);
  await verify(page);
  await enterCounts(page);
  await profile(page).click();
  await page.getByRole('button', { name: 'Avsluta demosession' }).click();
  await expect(page.getByRole('heading', { name: 'Prova inventering' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('storageviewr:drafts:')))).toEqual([]);
  await page.addInitScript(() => { Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('test'); } }); });
  await enter(page);
  await verify(page);
  await expect(page.getByText('Lokal lagring är otillgänglig', { exact: false })).toBeVisible();
  await enterCounts(page);
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByRole('heading', { name: 'Plats sparad' })).toBeVisible();
});

test('byggd app kräver uttryckligt demoläge', async ({ request }) => {
  const origin = 'http://127.0.0.1:3101';
  const landing = await request.get(origin);
  expect(await landing.text()).toContain('Demon är avstängd.');
  expect((await request.get(`${origin}/demo`)).status()).toBe(404);
  expect((await request.get(`${origin}/demo/api?view=admin`)).status()).toBe(404);
  expect((await request.get(`${origin}/demo/photo/bolt.jpg`)).status()).toBe(404);
  expect((await request.post(`${origin}/demo/session`, { form: { role: 'admin' } })).status()).toBe(404);
  expect((await request.get(`${origin}/api/auth/providers`)).status()).toBe(404);
  expect((await request.post(`${origin}/api/auth/callback/local-fixture`)).status()).toBe(404);
  expect((await request.post(`${origin}/api/auth/callback/existing-account`)).status()).toBe(404);
  expect((await request.get(`${origin}/api/pilot`)).status()).toBe(404);
  expect((await request.post(`${origin}/api/pilot`)).status()).toBe(404);
  expect((await request.get(`${origin}/api/company`)).status()).toBe(404);
});

test('temat kan styras med tangentbordet, följer systemet och bevaras vid omladdning', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await enter(page);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await profile(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Följ systemet' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await profile(page).click();
  await page.getByRole('radio', { name: 'Följ systemet' }).check();
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await profile(page).click();
  await page.getByRole('radio', { name: 'Mörkt' }).check();
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});

for (const theme of ['light', 'dark'] as const) {
  test(`responsiva vyer med ${theme === 'light' ? 'ljust' : 'mörkt'} tema`, async ({ page }) => {
    const themeLabel = theme === 'light' ? 'Ljust' : 'Mörkt';
    await page.setViewportSize({ width: 1440, height: 1000 });
    await enter(page, 'Administratör');
    await profile(page).click();
    await page.getByRole('radio', { name: themeLabel }).check();
    await page.keyboard.press('Escape');
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    if (process.env.PLAYWRIGHT_SCREENSHOTS === '1') await page.screenshot({ path: `docs/screenshots/overview-${theme}.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await profile(page).click();
    await page.getByRole('link', { name: 'Byt till lagerarbete' }).click();
    await expect(page.getByRole('heading', { name: 'Mitt arbete' })).toBeVisible();
    await verify(page);
    await enterCounts(page);
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }, { width: 320, height: 750 }, { width: 720, height: 500 }]) {
      await page.setViewportSize(viewport);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await expect(page.getByRole('button', { name: 'Bekräfta och spara plats' })).toBeEnabled();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.locator('.products img').evaluateAll((images) => images.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    if (process.env.PLAYWRIGHT_SCREENSHOTS === '1') await page.screenshot({ path: `docs/screenshots/count-${theme}.png`, fullPage: true });
  });
}

const pendingReceipts = (page: Page) => page.getByRole('region', { name: 'Väntande kvitton' });
const expiration = (page: Page) => page.getByRole('heading', { name: 'Demosessionen har upphört' });
const recoveryScreenshots = process.env.PLAYWRIGHT_RECOVERY_SCREENSHOTS === '1';

async function postInventory(page: Page, data: object) {
  const response = await page.request.post('/demo/api', { data });
  expect(response.ok()).toBe(true);
  return response.json();
}

async function prepareCount(page: Page, code: string): Promise<CountCommand> {
  const result: VerifyResult = await postInventory(page, { action: 'verify', code });
  expect(result.kind).toBe('verified');
  if (result.kind !== 'verified') throw new Error(`Platsen ${code} kunde inte verifieras`);
  return {
    code,
    operationId: crypto.randomUUID(),
    revision: result.location.revision,
    quantities: Object.fromEntries(result.location.products.map(({ id }) => [id, 0])),
  };
}

async function beginUncertainSave(page: Page, code: string, loseResponse = true): Promise<CountCommand> {
  await verify(page, code);
  const fields = page.getByRole('textbox', { name: /Antal/ });
  await expect(fields).toHaveCount(3);
  for (const [index, value] of ['24', '0', '12'].entries()) await fields.nth(index).fill(value);
  if (loseResponse) await chooseFault(page, 'lost');
  const save = page.waitForRequest((request) => request.url().endsWith('/demo/api') && request.postDataJSON()?.action === 'save');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  const command: CountCommand = (await save).postDataJSON().command;
  await expect(page.getByText('Okänt resultat', { exact: true })).toBeVisible();
  return command;
}

async function openPending(page: Page, code: string) {
  await expect(pendingReceipts(page)).toBeVisible();
  await pendingReceipts(page).getByRole('button', { name: new RegExp(code) }).click();
  await expect(page.getByRole('heading', { name: code })).toBeVisible();
}

async function checkPending(page: Page, operationId: string) {
  const lookup = page.waitForRequest((request) => request.url().endsWith('/demo/api') && request.postDataJSON()?.action === 'receipt');
  await page.getByRole('button', { name: 'Kontrollera kvitto', exact: true }).click();
  expect((await lookup).postDataJSON().operationId).toBe(operationId);
  await expect(page.getByRole('heading', { name: 'Plats sparad' })).toBeVisible();
}

async function expireDemo(page: Page) {
  const response = await page.request.post('/demo/session', { form: { intent: 'end' }, maxRedirects: 0 });
  expect(response.status()).toBe(303);
}

test('etapp 1B · sista platsens väntande kvitto kan öppnas efter omladdning vid 100 procent', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await enter(page);
  for (let index = 3; index <= 9; index++) {
    const command = await prepareCount(page, `A-01-0${index}`);
    expect(await postInventory(page, { action: 'save', command })).toMatchObject({ kind: 'saved' });
  }
  await page.reload();
  await expect(page.getByText('19 av 20 platser klara')).toBeVisible();
  const last = await beginUncertainSave(page, 'A-01-10');
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await page.reload();
  await expect(page.getByText('20 av 20 platser klara')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verifiera nästa plats' })).toHaveCount(0);
  await expect(pendingReceipts(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  if (recoveryScreenshots) await page.screenshot({ path: 'docs/screenshots/pending-final-dark.png' });
  await openPending(page, last.code);
  await checkPending(page, last.operationId);
  await expect(page.getByText('20 av 20 platser klara')).toBeVisible();
  await page.getByRole('button', { name: 'Till mitt arbete' }).click();
  await expect(pendingReceipts(page)).toHaveCount(0);
  expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 20, nextCode: null });
});

test('etapp 1B · två väntande kvitton behåller sina id:n och det äldre kvittot sänker inte framstegen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: 'light' });
  await enter(page);
  const first = await beginUncertainSave(page, 'A-01-03');
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  const second = await beginUncertainSave(page, 'A-01-04');
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await page.reload();
  await expect(page.getByText('14 av 20 platser klara')).toBeVisible();
  await expect(pendingReceipts(page).getByRole('button')).toHaveCount(2);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  if (recoveryScreenshots) await page.screenshot({ path: 'docs/screenshots/pending-two-light.png' });
  await page.setViewportSize({ width: 320, height: 750 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await openPending(page, first.code);
  await checkPending(page, first.operationId);
  await expect(page.getByText('14 av 20 platser klara')).toBeVisible();
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await expect(pendingReceipts(page).getByRole('button')).toHaveCount(1);
  const recent = await prepareCount(page, 'A-01-05');
  expect(await postInventory(page, { action: 'save', command: recent })).toMatchObject({ kind: 'saved' });
  await openPending(page, second.code);
  await checkPending(page, second.operationId);
  await expect(page.getByText('15 av 20 platser klara')).toBeVisible();
  expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 15, nextCode: 'A-01-06' });
});

test('etapp 1B · administratörens väntande kvitto finns kvar efter byte av arbetsläge', async ({ page }) => {
  await enter(page, 'Administratör');
  await page.getByRole('link', { name: 'Öppna lagerarbete' }).click();
  const command = await beginUncertainSave(page, 'A-01-03');
  await page.getByRole('link', { name: 'Byt till administration' }).click();
  await expect(page.getByRole('heading', { name: 'Översikt' })).toBeVisible();
  await page.getByRole('link', { name: 'Byt till lagerarbete' }).click();
  await expect(page.getByText('Okänt resultat', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await openPending(page, command.code);
  await checkPending(page, command.operationId);
});

test('etapp 1B · 401 vid sparning leder till rollval och lämnar inga gamla utkast', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: 'light' });
  await enter(page);
  await verify(page);
  await enterCounts(page);
  await expireDemo(page);
  const rejected = page.waitForResponse((response) => response.url().endsWith('/demo/api') && response.status() === 401);
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await rejected;
  await expect(expiration(page)).toBeVisible();
  await expect(page.getByText('Okänt resultat', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Antal/ })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('storageviewr:drafts:')))).toEqual([]);
  if (recoveryScreenshots) await page.screenshot({ path: 'docs/screenshots/session-expired-light.png' });
  await page.getByRole('button', { name: 'Till demosessionens start' }).click();
  await expect(page.getByRole('heading', { name: 'Prova inventering' })).toBeVisible();
  await page.getByRole('button', { name: /^Personal/ }).click();
  await expect(page.getByText('12 av 20 platser klara')).toBeVisible();
  await verify(page);
  await expect(page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' })).toHaveValue('');
});

test('etapp 1B · 401 vid kvittokontroll skiljs från ett tappat svar', async ({ page }) => {
  await enter(page);
  await beginUncertainSave(page, 'A-01-03');
  await expireDemo(page);
  const rejected = page.waitForResponse((response) => response.url().endsWith('/demo/api') && response.status() === 401);
  await page.getByRole('button', { name: 'Kontrollera kvitto', exact: true }).click();
  await rejected;
  await expect(expiration(page)).toBeVisible();
  await expect(page.getByText('Det gick inte att bekräfta om räkningen sparades.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kontrollera kvitto', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Försök spara igen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Till demosessionens start' }).click();
  await expect(page.getByRole('heading', { name: 'Prova inventering' })).toBeVisible();
});

test('etapp 1B · en gammal flik kan inte upprepa sparningen i en ny demosession', async ({ page }) => {
  await enter(page);
  await page.route('**/demo/api', (route) => route.request().postDataJSON()?.action === 'save'
    ? route.abort('connectionreset') : route.continue());
  const command = await beginUncertainSave(page, 'A-01-03', false);
  await page.unroute('**/demo/api');
  await page.getByRole('button', { name: 'Kontrollera kvitto', exact: true }).click();
  await expect(page.getByText('Inget kvitto hittades')).toBeVisible();
  await expireDemo(page);
  await page.request.post('/demo/session', { form: { role: 'staff' }, maxRedirects: 0 });
  const current = await prepareCount(page, command.code);
  expect(current.revision).toBe(command.revision);
  await page.getByRole('button', { name: 'Försök spara igen' }).click();
  await expect(expiration(page)).toBeVisible();
  expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 12 });
  expect(await postInventory(page, { action: 'receipt', operationId: command.operationId })).toEqual({ kind: 'missing' });
  await page.getByRole('button', { name: 'Till demosessionens start' }).click();
  await expect(page.getByRole('heading', { name: 'Mitt arbete' })).toBeVisible();
  await expect(pendingReceipts(page)).toHaveCount(0);
  await verify(page);
  await expect(page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' })).toHaveValue('');
});

test('etapp 1B · konflikt vid omförsök behåller det gamla utkastet för ny kontroll', async ({ page }) => {
  await enter(page);
  await page.route('**/demo/api', (route) => route.request().postDataJSON()?.action === 'save'
    ? route.abort('connectionreset') : route.continue());
  const command = await beginUncertainSave(page, 'A-01-03', false);
  await page.unroute('**/demo/api');
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await openPending(page, command.code);
  await page.getByRole('button', { name: 'Kontrollera kvitto', exact: true }).click();
  await expect(page.getByText('Inget kvitto hittades')).toBeVisible();
  const change = { ...command, operationId: crypto.randomUUID() };
  expect(await postInventory(page, { action: 'save', command: change, simulation: 'conflict' })).toEqual({ kind: 'conflict' });
  const retry = page.waitForRequest((request) => request.url().endsWith('/demo/api') && request.postDataJSON()?.action === 'save');
  await page.getByRole('button', { name: 'Försök spara igen' }).click();
  expect((await retry).postDataJSON().command).toEqual(command);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Platsen har ändrats');
  expect(await (await page.request.get('/demo/api')).json()).toMatchObject({ completed: 12 });
  await page.getByRole('button', { name: 'Kontrollera platsen igen' }).click();
  await expect(page.getByRole('textbox', { name: 'Antal Sexkantsbult M8-40' })).toHaveValue('24');
  await expect(page.getByRole('textbox', { name: 'Antal Mutter M8-01' })).toHaveValue('0');
  await page.getByRole('button', { name: 'Bekräfta och spara plats' }).click();
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
});

test('etapp 1B · väntande kvitto kan kontrolleras från Mitt arbete med nekad lokal lagring', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('test'); } }); });
  await enter(page);
  const command = await beginUncertainSave(page, 'A-01-03');
  await page.getByRole('button', { name: 'Mitt arbete' }).click();
  await expect(page.getByText('Lokal lagring är otillgänglig', { exact: false })).toBeVisible();
  await openPending(page, command.code);
  await checkPending(page, command.operationId);
  await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
});

for (const action of ['save', 'receipt'] as const) {
  for (const key of ['operationId', 'code'] as const) {
    test(`${action} ska avvisa kvitto med fel ${key}`, async ({ page }) => {
      await enter(page);
      if (action === 'receipt') {
        await beginUncertainSave(page, 'A-01-03');
      } else {
        await verify(page);
        await enterCounts(page);
      }

      let operationId = '';
      await page.route('**/demo/api', async (route) => {
        if (route.request().postDataJSON()?.action !== action) return route.continue();
        const response = await route.fetch();
        const result = await response.json();
        operationId = result.receipt.operationId;
        result.receipt[key] = key === 'code' ? 'A-01-04' : crypto.randomUUID();
        await route.fulfill({ response, json: result });
      });
      const name = action === 'receipt' ? 'Kontrollera kvitto' : 'Bekräfta och spara plats';
      const done = page.waitForResponse((response) => response.url().endsWith('/demo/api') && response.request().postDataJSON()?.action === action);
      await page.getByRole('button', { name, exact: true }).click();
      expect((await done).status()).toBe(200);
      await expect(page.getByText('Okänt resultat', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Plats sparad' })).toHaveCount(0);

      await page.unroute('**/demo/api');
      await page.getByRole('button', { name: 'Mitt arbete' }).click();
      await expect(page.getByText('12 av 20 platser klara')).toBeVisible();
      await openPending(page, 'A-01-03');
      await checkPending(page, operationId);
      await expect(page.getByText('13 av 20 platser klara')).toBeVisible();
    });
  }
}
