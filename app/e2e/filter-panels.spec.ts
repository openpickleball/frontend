import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The Filter panels on a small phone (frontend#937): open, each stays on the screen between the
// bars, cuts nothing off, and shows every control the keyboard reaches.
// Runs against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const PANELS = [
	{
		name: 'Filter matches',
		// A status is on, so Clear shows too.
		path: `/players/${tamsin.code}/matches?show=confirmed`,
		ready: 'match-row',
		// The keys that walk the panel, after it opens on the picked format.
		keys: [
			...Array<string>(3).fill('ArrowRight'),
			'Tab',
			...Array<string>(6).fill('ArrowRight'),
			'Tab',
			'Shift+Tab',
			'Shift+Tab'
		],
		controls: [
			'All',
			'Doubles',
			'Singles',
			'Needs you',
			'Waiting',
			'On hold',
			'Disputed',
			'Confirmed',
			'Voided',
			'Clear filters'
		]
	},
	{
		name: 'Filter rankings',
		path: '/players',
		ready: 'rank',
		keys: ['ArrowRight', 'ArrowRight', 'Tab', 'Shift+Tab'],
		controls: ['Doubles', 'Singles', 'Area']
	}
];

/**
 * What is wrong with the open panel: it is off the screen or under a bar, something passes its
 * sides, a select cuts off a choice, or the page scrolls sideways.
 */
const faults = (panel: Locator) =>
	panel.evaluate((element) => {
		const found: string[] = [];
		const box = element.getBoundingClientRect();
		const top = document.querySelector('[data-sticky-bar]')!.getBoundingClientRect().bottom;
		// The side nav is also a Main nav, and hidden on a phone.
		const floor = [...document.querySelectorAll('nav[aria-label="Main"]')]
			.map((nav) => nav.getBoundingClientRect())
			.find((rect) => rect.height > 0)!.top;
		if (box.left < 0 || box.right > window.innerWidth) found.push('past a side of the screen');
		if (box.top < top) found.push(`under the top bar: ${box.top}`);
		if (box.bottom > floor) found.push(`under the tab bar: ${box.bottom}`);
		if (element.scrollWidth > element.clientWidth) found.push('scrolls sideways inside');
		for (const child of element.querySelectorAll<HTMLElement>('*')) {
			const rect = child.getBoundingClientRect();
			// Icons and screen reader text are not read by eye.
			if (rect.width <= 1 || child.closest('svg')) continue;
			if (rect.left < box.left + 1 || rect.right > box.right - 1) {
				found.push(`${child.tagName} "${child.textContent?.trim()}" passes the panel's side`);
			}
		}
		// The keyboard scrolls a clipped box too, but a finger only one that says it scrolls.
		const tall = element.scrollHeight > element.clientHeight;
		if (tall && getComputedStyle(element).overflowY !== 'auto') found.push("can't be scrolled");
		const pen = document.createElement('canvas').getContext('2d')!;
		for (const select of element.querySelectorAll('select')) {
			const style = getComputedStyle(select);
			pen.font = `${style.fontSize} ${style.fontFamily}`;
			const room =
				select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
			for (const option of select.options) {
				if (pen.measureText(option.label).width > room) found.push(`cuts off ${option.label}`);
			}
		}
		const root = document.documentElement;
		if (root.scrollWidth > root.clientWidth) found.push('the page scrolls sideways');
		return found;
	});

/** The name of the focused control, and whether all of it and its focus ring show in the panel. */
const focused = (panel: Locator) =>
	panel.evaluate((element) => {
		const control = document.activeElement as HTMLElement;
		const label =
			control instanceof HTMLSelectElement
				? control.labels[0].textContent
				: control.textContent?.replace(/\d+/g, '');
		const box = element.getBoundingClientRect();
		const rect = control.getBoundingClientRect();
		// The ring is 2px, 2px off the control.
		const ring = 4;
		const inside =
			element.contains(control) &&
			rect.top - ring >= box.top + element.clientTop - 0.5 &&
			rect.bottom + ring <= box.top + element.clientTop + element.clientHeight + 0.5 &&
			rect.left - ring >= box.left &&
			rect.right + ring <= box.right;
		const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
		return {
			name: label?.replace(/\s+/g, ' ').trim() ?? '',
			shows: inside && control.matches(':focus-visible') && control.contains(hit)
		};
	});

/** Where the page is when the panel opens, by where that leaves the Filter button. */
const PLACES = ['page at the top', 'button mid screen', 'button low on the screen'] as const;

async function place(button: Locator, where: (typeof PLACES)[number]) {
	await button.evaluate((element, where) => {
		if (where === 'page at the top') return window.scrollTo(0, 0);
		element.scrollIntoView({ block: where === 'button mid screen' ? 'center' : 'end' });
		// Above the tab bar, which is 64px.
		if (where === 'button low on the screen') window.scrollBy(0, 72);
	}, where);
}

const textSize = (page: Page, size: string) =>
	page.addInitScript((size) => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = size;
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	}, size);

/** Waits until the panel and the page have held still for ten frames. */
const settled = (panel: Locator) =>
	panel.evaluate(
		(element) =>
			new Promise<void>((resolve) => {
				let last = '';
				let still = 0;
				const look = () => {
					const rect = element.getBoundingClientRect();
					const now = `${window.scrollY} ${element.scrollTop} ${rect.top} ${rect.height}`;
					still = now === last ? still + 1 : 0;
					last = now;
					if (still < 10) requestAnimationFrame(look);
					else resolve();
				};
				look();
			})
	);

async function open(page: Page, path: string, ready: string) {
	await page.goto(path);
	await expect(page.getByTestId(ready).first()).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	return page.getByRole('button', { name: 'Filter', exact: true });
}

for (const { name, path, ready, keys, controls } of PANELS) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const size of ['100%', '200%']) {
			test(`${name} fits a 320 x 568 phone: ${size} text, ${scheme}`, async ({ page }) => {
				await page.setViewportSize({ width: 320, height: 568 });
				await page.emulateMedia({ colorScheme: scheme });
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				await textSize(page, size);

				for (const where of PLACES) {
					const button = await open(page, path, ready);
					await place(button, where);
					// A key press, so focus shows its ring. Pressed in the page, so Playwright doesn't
					// scroll to the button first.
					await page.keyboard.press('Shift');
					await button.evaluate((element: HTMLElement) => element.click());
					const panel = page.getByRole('dialog', { name });
					await expect(panel).toBeVisible();
					await expect.poll(() => faults(panel), where).toEqual([]);

					const seen = new Set<string>();
					const check = async (after: string) => {
						await expect
							.poll(async () => (await focused(panel)).shows, `${where}, ${after}`)
							.toBe(true);
						seen.add((await focused(panel)).name);
					};
					await check('opening');
					for (const [step, key] of keys.entries()) {
						await page.keyboard.press(key);
						await check(`key ${step + 1}, ${key}`);
					}
					expect([...seen].sort(), where).toEqual([...controls].sort());
					await expect.poll(() => faults(panel), `${where}, after the keys`).toEqual([]);
				}
			});
		}
	}
}

// A panel gets shorter and taller as the page scrolls under it. After a pick, a player who then
// scrolls, the page or the panel, keeps their place.
for (const { panel: name, path, size } of [
	{ panel: 'Filter matches', path: PANELS[0].path, size: '100%' },
	{ panel: 'Filter matches', path: PANELS[0].path, size: '200%' },
	{ panel: 'Filter rankings', path: PANELS[1].path, size: '200%' }
]) {
	test(`${name} leaves a player's scrolling alone: ${size} text`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await textSize(page, size);
		const button = await open(page, path, name === 'Filter matches' ? 'match-row' : 'rank');
		await button.click();
		const panel = page.getByRole('dialog', { name });
		await expect(panel).toBeVisible();
		// A pick on the focused control: the next format.
		const format = panel.getByRole('radio', { checked: true });
		const before = await format.textContent();
		await page.keyboard.press('ArrowRight');
		await expect(format).not.toHaveText(before!);
		await settled(panel);

		// The wheel over the panel scrolls it to its end, and a shorter screen resizes it.
		const box = (await panel.boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.wheel(0, 3000);
		const top = () => panel.evaluate((element) => element.scrollTop);
		const end = () => panel.evaluate((element) => element.scrollHeight - element.clientHeight);
		await expect.poll(async () => (await end()) - (await top())).toBeLessThanOrEqual(1);
		const place = await top();
		const height = await panel.evaluate((element) => element.clientHeight);
		await page.setViewportSize({ width: 320, height: 548 });
		await expect.poll(() => panel.evaluate((element) => element.clientHeight)).not.toBe(height);
		await settled(panel);
		expect(await top(), 'the panel kept its place').toBe(place);

		// The wheel beside the panel scrolls the page, which ends where the wheel put it.
		await page.mouse.move(314, 300);
		for (const delta of [60, 60, 150, -60, -60, -150, -150]) {
			const wanted = await page.evaluate(
				(delta) =>
					Math.min(
						document.documentElement.scrollHeight - window.innerHeight,
						Math.max(0, window.scrollY + delta)
					),
				delta
			);
			await page.mouse.wheel(0, delta);
			await expect
				.poll(() => page.evaluate(() => window.scrollY), `the wheel, ${delta}`)
				.toBeCloseTo(wanted, -0.5);
			await settled(panel);
			expect(await page.evaluate(() => window.scrollY), `after ${delta}`).toBeCloseTo(wanted, -0.5);
		}
	});
}
