import { expect, test, type Browser, type Page } from '@playwright/test';
import { open, type W } from './game';

// Against the accounts server that playwright.config.ts starts, which keeps everything in memory.
test.use({ actionTimeout: 15_000 });
const PASSWORD = 'moss and lanterns';
let count = 0;
const newName = () => `P${Date.now().toString(36).slice(-6)}${++count}`;
/** Everyone comes from an address of their own, so that they don't use up each other's attempts. */
const from = (page: Page) => page.setExtraHTTPHeaders({ 'x-real-ip': `t${Math.random()}` });
const saved = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as W).__tiny.saved)));
const title = (page: Page) => page.getByRole('dialog', { name: 'Tiny Magic' });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const inside = (page: Page, name: string) => title(page).getByRole('button', { name: `${name}’s account` });

async function signUp(page: Page, name = newName()) {
  await title(page).getByRole('button', { name: 'Sign in' }).click();
  await dialog(page, 'Sign in').getByRole('button', { name: 'Make an account' }).click();
  const form = dialog(page, 'Make an account');
  await form.getByLabel('Name', { exact: true }).fill(name);
  await form.getByLabel('Password').fill(PASSWORD);
  await form.getByLabel('Password').press('Enter');
  const code = await page.getByTestId('recovery-code').innerText();
  await dialog(page, 'Your recovery code').getByRole('button', { name: 'I’ve written it down' }).click();
  await expect(inside(page, name)).toBeVisible();
  return { name, code };
}
async function signIn(page: Page, name: string, password = PASSWORD) {
  await title(page).getByRole('button', { name: /^Sign in/ }).click();
  const form = dialog(page, 'Sign in');
  await form.getByLabel('Name', { exact: true }).fill(name);
  await form.getByLabel('Password').fill(password);
  await form.getByRole('button', { name: 'Sign in' }).click();
}
async function player(browser: Browser) {
  const page = await (await browser.newContext({ baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 720 } })).newPage();
  await from(page);
  await open(page, { characters: true });
  return { page, ...(await signUp(page)) };
}
/** What the command on the owner's computer does. */
const makeSuper = async (page: Page, name: string) => { await page.request.get(`http://127.0.0.1:8789/test/super?name=${name}`); await page.reload(); await page.waitForFunction(() => (window as W).__tiny.account.live); };

test('a player makes an account, and their progress is there on a second device and after signing out', async ({ page, browser }) => {
  await from(page);
  await page.addInitScript(() => { if (!localStorage.getItem('tiny-magic')) localStorage.setItem('tiny-magic', JSON.stringify({ found: ['steam'], run: 22.5, build: { character: 'sable', elements: ['frost', 'water', 'stone'] } })); });
  const problems = await open(page, { characters: true });
  const { name } = await signUp(page);
  await expect(page.getByTestId('playing')).toContainText('Sable'); // nothing was lost
  await inside(page, name).click();
  await expect(page.getByTestId('account-state')).toHaveText('Your progress is saved with your account.');
  await page.keyboard.press('Escape');

  const other = await (await browser.newContext({ baseURL: 'http://localhost:5199' })).newPage();
  await from(other);
  await open(other, { characters: true });
  await signIn(other, name.toUpperCase());
  await expect(other.getByTestId('playing')).toContainText('Sable');
  expect(await saved(other)).toMatchObject({ found: ['steam'], run: 22.5 });
  await other.evaluate(() => { const { account, saved } = (window as W).__tiny; saved.found.push('hail'); account.save(); });
  await expect.poll(() => other.evaluate(() => (window as W).__tiny.account.kept.unsent)).toBe(false);
  await other.context().close();

  await page.reload(); // still signed in
  await expect(inside(page, name)).toBeVisible();
  await expect.poll(async () => (await saved(page)).found.length).toBe(2);
  await inside(page, name).click();
  await dialog(page, name).getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(title(page).getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByTestId('playing')).toContainText('Five wizards to choose from');
  await page.reload();
  await expect(title(page).getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('wrong passwords and taken names are explained, and a recovery code sets a new password', async ({ page }) => {
  await from(page);
  await open(page);
  const { name, code } = await signUp(page);
  await inside(page, name).click();
  await dialog(page, name).getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn(page, name, 'not the password');
  await expect(dialog(page, 'Sign in').getByRole('status')).toHaveText('That name and password don’t belong together.');
  await dialog(page, 'Sign in').getByRole('button', { name: 'Make an account' }).click();
  const make = dialog(page, 'Make an account');
  await make.getByLabel('Name', { exact: true }).fill(name);
  await make.getByLabel('Password').fill(PASSWORD);
  await make.getByRole('button', { name: 'Make the account' }).click();
  await expect(make.getByRole('status')).toHaveText('Someone already has that name. Choose another.');
  await page.keyboard.press('Escape');
  await dialog(page, 'Sign in').getByRole('button', { name: 'Forgot password' }).click();
  const forgot = dialog(page, 'Set a new password');
  await forgot.getByLabel('Name', { exact: true }).fill(name);
  await forgot.getByLabel('Recovery code').fill(code.toLowerCase());
  await forgot.getByLabel('New password').fill('a different phrase');
  await forgot.getByRole('button', { name: 'Set the password' }).click();
  await expect(page.getByTestId('recovery-code')).not.toHaveText(code);
  await page.keyboard.press('Escape');
  await expect(inside(page, name)).toBeVisible();
});

test('the session can’t be read by the page', async ({ page }) => {
  await from(page);
  await open(page);
  await signUp(page);
  expect(await page.evaluate(() => document.cookie)).toBe('');
  const [cookie] = (await page.context().cookies()).filter(c => c.name.includes('tiny-magic'));
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(cookie.value);
});

test('without the accounts server the game plays as before, and offers no sign-in', async ({ page }) => {
  await page.route('**/api/**', r => r.abort());
  const problems = await open(page);
  await expect(title(page).getByRole('button', { name: 'Sign in' })).toBeHidden();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => page.evaluate(() => (window as W).__tiny.world.paused)).toBe(false);
  expect(problems).toEqual([]);
});

test('someone who is signed in can play while the server is down, and it catches up', async ({ page }) => {
  await from(page);
  await open(page, { characters: true });
  const { name } = await signUp(page);
  await page.route('**/api/**', r => r.abort());
  await page.reload();
  await expect(inside(page, name)).toBeVisible();
  await page.evaluate(() => { const { account, saved } = (window as W).__tiny; saved.found.push('steam'); account.save(); });
  await inside(page, name).click();
  await expect(page.getByTestId('account-state')).toContainText('can’t be reached right now');
  await page.unroute('**/api/**');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('account-state')).toHaveText('Your progress is saved with your account.');
});

test('the super admin appoints an admin, who runs the game without seeing that role', async ({ browser }) => {
  const boss = await player(browser), helper = await player(browser), victim = await player(browser);
  await makeSuper(boss.page, boss.name);
  const admin = async ({ page, name }: typeof boss) => { await inside(page, name).click(); await dialog(page, name).getByRole('button', { name: 'Admin page' }).click(); return dialog(page, 'Admin page'); };
  const pick = async (panel: Awaited<ReturnType<typeof admin>>, name: string) => { await panel.getByLabel('Find a player').fill(name); await panel.getByRole('button', { name: `Change ${name}` }).click(); };

  await inside(victim.page, victim.name).click();
  await expect(dialog(victim.page, victim.name).getByRole('button', { name: 'Admin page' })).toBeHidden();
  expect(await victim.page.evaluate(async () => (await fetch('/api/admin/players')).status)).toBe(403);

  let panel = await admin(boss);
  await pick(panel, helper.name);
  await panel.getByRole('button', { name: 'Make an admin' }).click();
  await expect(panel).toContainText(`${helper.name} is an admin now.`);
  await panel.getByRole('tab', { name: 'Characters' }).click();
  const wick = panel.getByTestId('special-wick');
  await wick.getByLabel('Belongs to').selectOption({ label: helper.name });
  await wick.getByLabel('Health').fill('1.5');
  await wick.getByRole('button', { name: 'Save Wick' }).click();
  await expect(panel.getByRole('status').first()).toHaveText('Wick is saved.');
  const type = async (line: string) => { await panel.getByLabel('Command', { exact: true }).fill(line); await panel.getByLabel('Command', { exact: true }).press('Enter'); };
  await panel.getByRole('tab', { name: 'Terminal' }).click();
  await expect(panel.getByLabel('Command', { exact: true })).toBeFocused();
  await type(`deny ${helper.name} delete`);
  await expect(panel.getByTestId('terminal')).toContainText(`${helper.name} may now: block, reset, appoint, notice, log.`);
  await panel.getByLabel('Command', { exact: true }).press('ArrowUp');
  await expect(panel.getByLabel('Command', { exact: true })).toHaveValue(`deny ${helper.name} delete`);

  await helper.page.addInitScript(() => localStorage.setItem('tiny-magic-special', 'wick'));
  await helper.page.reload();
  panel = await admin(helper);
  await expect(panel.getByRole('tab')).toHaveText(['Players', 'Notice', 'Totals and log', 'Terminal']);
  await panel.getByLabel('Find a player').fill(boss.name);
  await expect(panel.getByRole('status').first()).toHaveText('Nobody by that name.');
  await panel.getByLabel('Find a player').fill(helper.name);
  await expect(panel.getByTestId('players').getByRole('listitem')).toHaveCount(1);
  await expect(panel.getByTestId('players')).toContainText('Admin. Last here');
  await pick(panel, victim.name);
  await expect(panel.getByRole('button', { name: 'Delete account' })).toHaveCount(0); // that right was taken away
  await panel.getByRole('button', { name: 'Make a reset code' }).click();
  await expect(panel.getByTestId('reset-code')).toHaveText(/^[A-Z2-9-]{19}$/);
  await panel.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(panel).toContainText('is signed out and can’t sign in');
  await panel.getByRole('tab', { name: 'Notice' }).click();
  await panel.getByLabel('Notice').fill('A new <b>boss</b> arrives soon.');
  await panel.getByRole('button', { name: 'Post it' }).click();
  await expect(panel.getByRole('status').first()).toContainText('Posted');
  await panel.getByRole('tab', { name: 'Totals and log' }).click();
  await expect(panel.getByTestId('log')).toContainText(`You blocked ${victim.name}.`);
  await expect(panel.getByTestId('log')).not.toContainText('Wick');
  await panel.getByRole('tab', { name: 'Terminal' }).click();
  await type('allow me all');
  await expect(panel.getByTestId('terminal')).toContainText('There is no command “allow”.');
  await type('signout <img src=x onerror=alert(1)>');
  await expect(panel.getByTestId('terminal')).toContainText('Nobody is called <img.');
  await type(`show ${victim.name}`);
  await expect(panel.getByTestId('terminal')).toContainText(`${victim.name}: player, blocked`);
  await type('help');
  await expect(panel.getByTestId('terminal')).toContainText('unpost');
  expect((await panel.innerText()).toLowerCase()).not.toContain('super');

  // Nobody reads the super admin's name, not even friends in a match, and outside the terminal neither do they.
  expect(await panel.innerText()).not.toContain(boss.name);
  const own = dialog(boss.page, 'Admin page');
  await own.getByLabel('Command', { exact: true }).fill('admins');
  await own.getByLabel('Command', { exact: true }).press('Enter');
  await expect(own.getByTestId('terminal')).toContainText(`${boss.name} (you): admin`);
  for (const tab of ['Players', 'Totals and log', 'Characters']) {
    await own.getByRole('tab', { name: tab }).click();
    await expect(own.locator('.book-body > *').first()).toBeVisible();
    expect(await own.innerText()).not.toContain(boss.name);
  }
  for (const _ of '12') await boss.page.keyboard.press('Escape');
  await boss.page.evaluate(name => localStorage.setItem('tiny-magic-name', name), boss.name); // used it with friends before
  await title(boss.page).getByRole('button', { name: 'Play with friends' }).click();
  await expect(boss.page.locator('#name')).toHaveValue('');

  // The helper's own character is there for them, and for nobody else.
  await helper.page.keyboard.press('Escape');
  await helper.page.keyboard.press('Escape');
  await helper.page.getByRole('button', { name: 'Choose your wizard' }).click();
  await expect(dialog(helper.page, 'Choose your wizard').getByRole('button', { name: /^Wick/ })).toBeVisible();
  await victim.page.addInitScript(() => localStorage.setItem('tiny-magic-special', 'wick'));
  await victim.page.reload();
  await expect(victim.page.getByTestId('notice')).toHaveText('A new <b>boss</b> arrives soon.');
  await expect(title(victim.page).getByRole('button', { name: 'Sign in again' })).toBeVisible();
  await victim.page.getByRole('button', { name: 'Choose your wizard' }).click();
  await expect(dialog(victim.page, 'Choose your wizard').getByRole('group', { name: 'Wizards' }).getByRole('button')).toHaveCount(4); // all but Wick
  await helper.page.evaluate(() => fetch('/api/admin/notice', { method: 'PUT', body: '{"text":""}' })); // so that the other tests don't see it
  for (const { page } of [boss, helper, victim]) await page.context().close();
});

for (const large of [false, true])
  test(`the account pages fit on a phone held upright${large ? ' with larger text' : ''}`, async ({ page }) => {
    await from(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(largeText => { if (!localStorage.getItem('tiny-magic')) localStorage.setItem('tiny-magic', JSON.stringify({ settings: { largeText, touch: 'on' } })); }, large);
    await open(page);
    const fits = async (name: string) => expect(await dialog(page, name).evaluate(p => { const { left, right } = p.getBoundingClientRect(); return [left >= 0 && right <= innerWidth, ...[...p.querySelectorAll('button, input, select, label, strong, li')].filter(e => (e as HTMLElement).offsetParent && (e.getBoundingClientRect().right > right - 15 || e.getBoundingClientRect().left < left + 15)).map(e => e.textContent)]; }), name).toEqual([true]);
    await title(page).getByRole('button', { name: 'Sign in' }).click();
    await fits('Sign in');
    await page.keyboard.press('Escape');
    const { name } = await signUp(page, `WWWWW-${newName()}`.slice(0, 14));
    await makeSuper(page, name);
    await inside(page, name).click();
    await fits(name);
    await dialog(page, name).getByRole('button', { name: 'Admin page' }).click();
    const panel = dialog(page, 'Admin page');
    await expect(panel.getByRole('listitem').first()).toBeVisible();
    await fits('Admin page');
    for (const tab of ['Notice', 'Totals and log', 'Characters', 'Terminal']) {
      await panel.getByRole('tab', { name: tab }).click();
      await expect(panel.locator('.book-body > *').first()).toBeVisible();
      await fits('Admin page');
    }
  });
