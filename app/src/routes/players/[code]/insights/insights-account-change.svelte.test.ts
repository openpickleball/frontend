/**
 * Highest rating on an open Insights page when the signed-in account changes (frontend#365): the
 * dates are the player's own, so another account must never see them. Made-up players and numbers.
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
const OWN_DATE = 'After a match on 4 Oct 2026';
const PATH = `/api/v1/players/${CODE}`;

/** Each read of the highest ratings: the account that sent it, and its query. */
let reads: { account: string | null; query: string }[] = [];
/** Holds back the answers to any account but the owner. */
let release: (() => void) | null = null;

const high = (reached_on: string | null) => ({
	rating: 3.46,
	reliability: 64,
	reached_on,
	official: true,
	spec_version: '1.0.0',
	demonstration: true
});

/** The backend's answer: only the owner, and not in the preview, gets the date. */
function peaks(dated: boolean) {
	const one = high(dated ? '2026-10-04' : null);
	return {
		code: CODE,
		demonstration: true,
		minimum_reliability: 60,
		window_days: 365,
		window_start: '2025-11-18',
		replay: null,
		peaks: { doubles: { window_peak: one, lifetime_high: one } }
	};
}

const missing = () => Response.json({ code: 'not_found', message: 'Not found.' }, { status: 404 });

beforeEach(() => {
	reads = [];
	release = null;
	session.reset();
	session.apply({ status: 'signed_in', email: OWNER });
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		const account = session.email;
		if (url.pathname === `${PATH}/peak-ratings`) {
			reads.push({ account, query: url.search });
			if (account !== OWNER) await new Promise<void>((resolve) => (release = resolve));
			return Response.json(peaks(account === OWNER && url.search === ''));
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
const section = () => page.getByRole('region', { name: 'Highest rating' });
/** Long enough for an effect and a read it would send. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

it("reads again for another account, and shows none of the first one's dates meanwhile", async () => {
	await open();
	await expect.element(section().getByText(OWN_DATE)).toBeVisible();
	session.apply({ status: 'signed_in', email: OTHER });
	await expect.poll(() => reads.map((read) => read.account)).toEqual([OWNER, OTHER]);
	await expect.element(page.getByText(OWN_DATE)).not.toBeInTheDocument();
	await expect.poll(() => release).not.toBeNull();
	release!();
	await expect.element(section().getByText('3.46')).toBeVisible();
	expect(document.body.textContent).not.toContain('After a match on');
});

it('shows nothing once nobody is signed in, and reads for the next account', async () => {
	await open();
	await expect.element(section().getByText(OWN_DATE)).toBeVisible();
	session.apply({ status: 'signed_out' });
	await expect.element(section()).not.toBeInTheDocument();
	expect(reads).toHaveLength(1);
	session.apply({ status: 'signed_in', email: OTHER });
	await expect.poll(() => reads.map((read) => read.account)).toEqual([OWNER, OTHER]);
});

it('takes an address that waits for its email as nobody signed in', async () => {
	await open();
	await expect.element(section().getByText(OWN_DATE)).toBeVisible();
	session.apply({ status: 'pending_verification' }, OTHER);
	await expect.element(section()).not.toBeInTheDocument();
	expect(reads).toHaveLength(1);
});

it('reads once as the page opens, and not again for the same account', async () => {
	await open();
	await expect.element(section().getByText(OWN_DATE)).toBeVisible();
	session.apply({ status: 'signed_in', email: OWNER });
	await settle();
	expect(reads).toEqual([{ account: OWNER, query: '' }]);
	await expect.element(section().getByText(OWN_DATE)).toBeVisible();
});

it('leaves the preview to the page, which reads again by itself once', async () => {
	await open(true);
	await expect.element(section().getByText('3.46')).toBeVisible();
	expect(reads).toEqual([{ account: OWNER, query: '?view_as=signed_in' }]);
	session.apply({ status: 'signed_in', email: OTHER });
	await expect.poll(() => reads.length).toBe(2);
	await settle();
	expect(reads[1]).toEqual({ account: OTHER, query: '' });
	expect(reads).toHaveLength(2);
});
