import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { GRANTED_CLUB, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { setClubMatches } from './club-members';
import { signIn } from './helpers';

// Keyboard focus on a phone (frontend#859): Tab and Shift+Tab never leave the focused control
// behind the fixed tab bar or the sticky top bar. Runs against PUBLIC_API_MOCK=all.

const PAGES = [
	{ name: 'Home', path: '/', ready: 'Current ratings' },
	{ name: 'Record', path: '/record', ready: 'Game 1' },
	{ name: 'Players', path: '/players', ready: 'Doubles rankings' },
	{ name: 'Players by place', path: '/players?by=place', ready: 'Look in' },
	{ name: 'a club', path: `/clubs/${GRANTED_CLUB}`, ready: 'Osier Spring Open' },
	{ name: 'Settings', path: '/settings', ready: 'Sign out' }
];

declare global {
	interface Window {
		__walked?: WeakSet<Element>;
		__focused?: Element;
	}
}

async function largeText(page: Page) {
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	});
}

/**
 * What is wrong with where the focused control is, or null. The two bars are what stays on screen
 * while the page scrolls, so their own controls are only checked for not moving the page. The
 * focus ring reaches 4px past the control. A control taller than the room between the bars (a
 * long row at 200% text) cannot clear both, so it must fill at least half of that room.
 */
const check = (page: Page) =>
	page.evaluate(() => {
		const walked = (window.__walked ??= new WeakSet<Element>());
		const element = document.activeElement as HTMLElement | null;
		if (!element || element === document.body) return { done: true };
		// A date field takes several presses, one for each of its parts.
		const again = element === window.__focused;
		window.__focused = element;
		if (walked.has(element) && !again) return { done: true };
		walked.add(element);
		// The skip link and the two bars are fixed or sticky: they are never behind themselves.
		const visible = (selector: string) =>
			[...document.querySelectorAll(selector)].find((e) => e.getBoundingClientRect().height > 0)!;
		const topBar = visible('header:has(~ main)');
		const tabBar = visible('nav[aria-label="Main"]');
		if (
			topBar.contains(element) ||
			tabBar.contains(element) ||
			element.matches('a[href="#main"]')
		) {
			return { done: false, bar: true };
		}
		const top = topBar.getBoundingClientRect().bottom;
		const bottom = tabBar.getBoundingClientRect().top;
		const rect = element.getBoundingClientRect();
		const name = `${element.tagName} "${(element.getAttribute('aria-label') ?? element.textContent ?? element.id).trim().slice(0, 40)}" (${Math.round(rect.top)} to ${Math.round(rect.bottom)}, free ${Math.round(top)} to ${Math.round(bottom)})`;
		const ring = 4;
		const fits = rect.height + 2 * ring <= bottom - top;
		const shown = Math.min(rect.bottom, bottom) - Math.max(rect.top, top);
		const clear = fits
			? rect.top - ring >= top - 0.5 && rect.bottom + ring <= bottom + 0.5
			: shown >= (bottom - top) / 2;
		return { done: false, problem: clear ? undefined : name };
	});

/** Press the key until the walk comes round, and give every control that was hidden. */
async function walk(page: Page, key: 'Tab' | 'Shift+Tab') {
	const problems: string[] = [];
	let checked = 0;
	for (let press = 0; press < 200; press++) {
		const before = await page.evaluate(() => window.scrollY);
		await page.keyboard.press(key);
		const result = await check(page);
		if (result.done) return { problems, checked };
		if (result.bar) {
			const after = await page.evaluate(() => window.scrollY);
			if (after !== before) problems.push(`a bar control moved the page ${before} to ${after}`);
			continue;
		}
		checked++;
		if (result.problem) problems.push(result.problem);
	}
	throw new Error(`${key} never came round`);
}

for (const size of ['100%', '200%'] as const) {
	for (const { name, path, ready } of PAGES) {
		test(`${name}: focus stays clear of the bars at ${size} text`, async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			if (size === '200%') await largeText(page);
			// Enough matches for Show more, which is the only control in that list.
			if (name === 'a club') await setClubMatches(page, 7, 'Osier Spring Open');
			await page.goto(path);
			await expect(page.getByText(ready, { exact: false }).first()).toBeVisible();

			const forward = await walk(page, 'Tab');
			expect(forward.checked).toBeGreaterThan(3);
			expect(forward.problems, 'Tab').toEqual([]);

			// Backward, from the end of the page.
			await page.evaluate(() => {
				delete window.__walked;
				delete window.__focused;
				(document.activeElement as HTMLElement | null)?.blur();
				window.scrollTo(0, document.documentElement.scrollHeight);
				const end = document.createElement('span');
				end.tabIndex = -1;
				document.body.append(end);
				end.focus({ preventScroll: true });
				end.addEventListener('blur', () => end.remove());
			});
			const backward = await walk(page, 'Shift+Tab');
			expect(backward.checked).toBeGreaterThan(3);
			expect(backward.problems, 'Shift+Tab').toEqual([]);
		});
	}
}

test('the room is left only for the bars a page has', async ({ page }) => {
	const padding = () =>
		page.evaluate(() => {
			const style = getComputedStyle(document.documentElement);
			return [style.scrollPaddingTop, style.scrollPaddingBottom];
		});
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/account/login');
	await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
	expect(await padding(), 'a signed-out page: the top bar only').toEqual(['72px', 'auto']);
	await page.setViewportSize({ width: 1280, height: 800 });
	expect(await padding(), 'the same page on a wide screen').toEqual(['72px', 'auto']);

	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.locator('nav[aria-label="Main"]').first()).toBeAttached();
	expect(await padding(), 'the side nav covers nothing').toEqual(['auto', 'auto']);

	await page.setViewportSize({ width: 390, height: 844 });
	expect(await padding(), 'both bars').toEqual(['72px', '72px']);
	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.reload();
	await expect(page.getByRole('link', { name: 'Record a match' })).toBeVisible();
	expect(await padding(), 'Simple view has no bar that stays').toEqual(['auto', 'auto']);
});
