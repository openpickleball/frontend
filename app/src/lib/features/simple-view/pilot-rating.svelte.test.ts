/**
 * The rating notices in Simple view once the pilot is open (frontend#911): "your" on Home and Get
 * help, never on a player's page, your own code included. Made-up players and ratings.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import { PILOT_ANY, PILOT_OWN } from '#lib/ui/demonstration-badge/testing.js';
import SimpleHelp from './simple-help.svelte';
import SimpleHome from './simple-home.svelte';
import { BOTH, openPlayer, owner } from './testing/simple-player.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const openHome = (ratings: typeof BOTH) =>
	render(SimpleHome, {
		ratings: new MyRatings(async () => ratings),
		waiting: { status: 'ready', count: 0, matches: [] } as never,
		keptDraft: () => false
	});

/** What the one notice says, title first. */
async function notice(): Promise<string> {
	const title = page.getByText('Pilot rating', { exact: true });
	await expect.element(title).toBeVisible();
	expect(title.elements()).toHaveLength(1);
	expect(document.body.textContent).not.toMatch(/demonstration/i);
	return title.element().parentElement!.textContent!.replace(/\s+/g, ' ').trim();
}

beforeEach(async () => {
	await page.viewport(320, 568);
	document.documentElement.style.fontSize = '200%';
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
	myCode.displayName = 'Wren Hollis';
});
afterEach(async () => {
	await cleanup();
	myCode.reset();
	document.documentElement.style.fontSize = '';
	await page.viewport(1280, 800);
});

const fits = () => {
	const root = document.documentElement;
	expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
};

describe('Simple view with the pilot open, at 320px with 200% text', () => {
	it('explains your own ratings on Home', async () => {
		await openHome(BOTH);
		expect(await notice()).toBe(`Pilot rating ${PILOT_OWN}`);
		fits();
	});

	it('has no notice on Home when the backend says the ratings are no demonstration', async () => {
		await openHome({
			demonstration: false,
			ratings: BOTH.ratings.map((one) => ({ ...one, demonstration: false }))
		});
		await expect.element(page.getByText('3.51', { exact: true })).toBeVisible();
		expect(document.body.textContent).not.toMatch(/pilot|demonstration/i);
	});

	it.each([
		["another player's page", owner()],
		['your own code, which is the preview', owner('ready', true)]
	])('does not say "your" on %s', async (_, who) => {
		await openPlayer({}, who);
		expect(await notice()).toBe(`Pilot rating ${PILOT_ANY}`);
		fits();
	});

	it('answers "What is a pilot rating?" in Get help', async () => {
		await render(SimpleHelp, { copyText: async () => {} });
		const question = page.getByRole('heading', { level: 3, name: 'What is a pilot rating?' });
		await expect.element(question).toBeVisible();
		expect(question.element().nextElementSibling?.textContent).toBe(
			`No OPEN rating is live yet. ${PILOT_OWN}`
		);
		expect(document.body.textContent).not.toMatch(/demonstration/i);
		fits();
	});
});
