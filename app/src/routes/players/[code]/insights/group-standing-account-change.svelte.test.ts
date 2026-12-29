/**
 * Your age group and division on an open Insights page when the signed-in account changes
 * (frontend#1001): the answer is the first player's own, so it goes, and a late one is dropped.
 * The backend answers for whoever is signed in, so nothing asks on a page that isn't theirs.
 * Made-up players and numbers.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { default: Page } = await import('./+page.svelte');

const CODE = 'P-4RWN-8TQ3';
const OWNER = 'owner@example.com';
const OTHER = 'other@example.com';
const OWN_GROUP = 'Your doubles rating is in the top 25% of the 33 to 71 age group.';
const PATH = `/api/v1/players/${CODE}`;

/** The account and the query of each read of the groups. */
let reads: { account: string | null; query: string }[] = [];
/** Holds back the answer to the groups, when the test asks for it. */
let hold = false;
let release: (() => void) | null = null;
/** Holds back who the other account's player is. */
let releasePlayer: (() => void) | null = null;
/** Who the account's player is can't be read. */
let playerFails = false;

const missing = () => Response.json({ code: 'not_found', message: 'Not found.' }, { status: 404 });

beforeEach(() => {
	reads = [];
	hold = false;
	release = null;
	releasePlayer = null;
	playerFails = false;
	session.reset();
	session.apply({ status: 'signed_in', email: OWNER });
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		const account = session.email;
		if (url.pathname === '/api/v1/me/insights/group-standing') {
			reads.push({ account, query: url.search });
			if (hold) await new Promise<void>((resolve) => (release = resolve));
			return Response.json({
				rating_format: 'doubles',
				age: { standing: 'top_25', group: '33 to 71', released_on: '2026-12-01', reason: null },
				division: { standing: null, group: null, released_on: null, reason: 'detail_hidden' },
				demonstration: true
			});
		}
		if (url.pathname === PATH) {
			return Response.json({
				code: CODE,
				display_name: 'Tamsin Vale',
				city: null,
				region: null,
				gender_division: null,
				age: null,
				picture: null
			});
		}
		if (url.pathname === '/api/v1/me/player') {
			if (playerFails) {
				return Response.json({ code: 'failed', message: 'Failed.' }, { status: 500 });
			}
			if (account !== OWNER) await new Promise<void>((resolve) => (releasePlayer = resolve));
			return Response.json({ code: account === OWNER ? CODE : 'P-9HJD-3XKB' });
		}
		return missing();
	});
});

afterEach(async () => {
	await cleanup();
	vi.restoreAllMocks();
	session.reset();
});

const open = (preview = false) =>
	render(Page, {
		params: { code: CODE },
		data: { format: null, range: null, preview }
	} as never);
const heading = () => page.getByRole('heading', { name: 'Where you stand' });
const name = () => page.getByRole('heading', { level: 1, name: 'Tamsin Vale' });
/** Long enough for an effect and a read it would send. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

it('takes the answer away for another account, and asks nothing on a page not theirs', async () => {
	await open();
	await expect.element(page.getByText(OWN_GROUP)).toBeVisible();
	session.apply({ status: 'signed_in', email: OTHER });
	// Before the app knows whose page it is now, and after.
	await expect.element(heading()).not.toBeInTheDocument();
	await expect.poll(() => releasePlayer).not.toBeNull();
	releasePlayer!();
	await settle();
	expect(heading().elements()).toHaveLength(0);
	expect(document.body.textContent).not.toContain('33 to 71');
	expect(reads).toEqual([{ account: OWNER, query: '?rating_format=doubles' }]);
});

it('drops an answer that lands after the account changed', async () => {
	hold = true;
	await open();
	await expect.element(page.getByText('Loading your age group and division…')).toBeVisible();
	session.apply({ status: 'signed_in', email: OTHER });
	await expect.element(heading()).not.toBeInTheDocument();
	release!();
	await settle();
	expect(document.body.textContent).not.toContain('33 to 71');
	expect(reads).toHaveLength(1);
	// Back on the first account, the page asks again and never shows the dropped answer.
	session.apply({ status: 'signed_in', email: OWNER });
	await expect.poll(() => reads.length).toBe(2);
	expect(document.body.textContent).not.toContain('33 to 71');
	release!();
	await expect.element(page.getByText(OWN_GROUP)).toBeVisible();
});

it('goes once nobody is signed in', async () => {
	await open();
	await expect.element(page.getByText(OWN_GROUP)).toBeVisible();
	session.apply({ status: 'signed_out' });
	await expect.element(heading()).not.toBeInTheDocument();
	await settle();
	expect(reads).toHaveLength(1);
});

it('asks nothing in the preview of your own page', async () => {
	await open(true);
	await expect.element(name()).toBeVisible();
	await settle();
	expect(heading().elements()).toHaveLength(0);
	expect(reads).toEqual([]);
});

it('asks nothing on the page of another player', async () => {
	session.apply({ status: 'signed_in', email: OTHER });
	await open();
	// The page waits to know whose it is.
	await expect.poll(() => releasePlayer).not.toBeNull();
	await settle();
	expect(name().elements()).toHaveLength(0);
	releasePlayer!();
	await expect.element(name()).toBeVisible();
	await settle();
	expect(heading().elements()).toHaveLength(0);
	expect(reads).toEqual([]);
});

it('opens with no groups when the app could not tell whose page it is', async () => {
	playerFails = true;
	await open();
	await expect.element(name()).toBeVisible();
	await settle();
	expect(heading().elements()).toHaveLength(0);
	expect(reads).toEqual([]);
});
