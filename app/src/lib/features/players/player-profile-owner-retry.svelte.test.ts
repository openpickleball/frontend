import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { PageOwner } from './page-owner.svelte.js';
import PlayerProfile from './player-profile.svelte';
import type { MyPlayer, PlayerProfile as Profile } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// Try again while nobody can say whose page it is, with a slow answer (frontend#467): focus goes to
// the title of the page it was pressed on, and nowhere once the player has left it. Made-up players.

const A = 'P-4RWN-8TQ3';
const B = 'P-9HJD-3XKB';
const NAMES: Record<string, string> = { [A]: 'Tamsin Vale', [B]: 'Oren Quill' };
const person = (code: string): Profile => ({
	code,
	displayName: NAMES[code],
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
});
const failure = () =>
	new AppError({ kind: 'server', status: 500, code: 'server_error', message: '', fields: {} });

/** Page A with both ownership reads failed and Try again pressed. `settle` answers the slow read. */
async function pressedOnA() {
	const at = $state({ page: A, known: null as string | null });
	let settle: () => void = () => {};
	let asked = 0;
	const owner = new PageOwner({
		code: () => at.page,
		asked: () => true,
		known: () => at.known,
		account: () => 'player@example.com',
		fetchMyPlayer: () => {
			if (asked++ === 0) return Promise.reject(failure());
			return new Promise((resolve) => (settle = () => resolve({ code: A } as MyPlayer)));
		},
		isOwnPlayer: () => Promise.reject(failure())
	});
	await owner.find();
	const profiles: Record<string, () => void> = {};
	const screen = await render(PlayerProfile, {
		code: A,
		owner,
		deps: {
			fetchProfile: (code) =>
				new Promise<Profile>((resolve) => (profiles[code] = () => resolve(person(code)))),
			engineVersion: noVersion,
			fetchRatings: async () => null
		}
	});
	const again = screen.getByRole('button', { name: 'Try again' });
	await again.click();
	await expect.element(again).not.toBeInTheDocument();
	(document.activeElement as HTMLElement | null)?.blur();

	const title = (code: string) => screen.getByRole('heading', { level: 1, name: NAMES[code] });
	return {
		screen,
		title,
		/** Your code arrives, and with it the page is known. The route's effect then drops the read. */
		codeArrives: () => {
			at.known = A;
			owner.cancel();
		},
		goToB: async () => {
			at.page = B;
			at.known = A;
			owner.cancel();
			await screen.rerender({ code: B });
			await expect.poll(() => B in profiles).toBe(true);
		},
		loaded: async (code: string) => {
			await expect.poll(() => code in profiles).toBe(true);
			profiles[code]();
			await expect.element(title(code)).toBeVisible();
		},
		/** The slow read answers, and everything that waited for it has run. */
		settled: async () => {
			settle();
			await new Promise((resolve) => setTimeout(resolve));
		}
	};
}

const focused = () => document.activeElement;

describe('Try again with a slow answer about whose page it is', () => {
	it('moves no focus to another page that is ready', async () => {
		const page = await pressedOnA();
		await page.goToB();
		await page.loaded(B);
		await page.settled();
		expect(focused()).toBe(document.body);
	});

	it('moves no focus to another page that is still loading', async () => {
		const page = await pressedOnA();
		await page.goToB();
		await page.settled();
		await page.loaded(B);
		await new Promise((resolve) => setTimeout(resolve));
		expect(focused()).toBe(document.body);
	});

	it('moves focus to the title once the answer is in', async () => {
		const page = await pressedOnA();
		await page.settled();
		await page.loaded(A);
		await expect.poll(focused).toBe(page.title(A).element());
	});

	it('moves focus to the title when your code arrives first', async () => {
		const page = await pressedOnA();
		page.codeArrives();
		await page.loaded(A);
		await page.settled();
		await expect.poll(focused).toBe(page.title(A).element());
	});
});
