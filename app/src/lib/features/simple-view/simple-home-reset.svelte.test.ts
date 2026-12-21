/**
 * Simple Home's waiting notice after the Needs you list is reset (frontend#764): a session change
 * with Home still open empties the list and sets it loading. The notice must go, not keep the last
 * read's match, which may be another account's. A read again, which keeps its matches while it
 * loads, still keeps the notice. Made-up codes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import Fixture from './simple-home-reset-fixture.test.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const SENTENCE = '1 match is waiting for you to check.';
const MATCH = { code: 'M-TEST-0001' };

beforeEach(() => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
	myCode.displayName = 'Wren Hollis';
});
afterEach(async () => {
	// Unmount first: a mounted Home reads the code again when it resets.
	await cleanup();
	myCode.reset();
});

type Control = {
	set?: (next: {
		status: 'loading' | 'ready' | 'error';
		count: number;
		matches: { code: string }[];
	}) => void;
};

async function open() {
	const control: Control = {};
	const ratings = new MyRatings(async () => ({ demonstration: true, ratings: [] }) as never);
	await render(Fixture, { control, ratings });
	const notice = page.getByText(SENTENCE, { exact: true });
	await expect.element(notice).toBeVisible();
	return { control, notice: notice.element() };
}

describe('Simple Home waiting notice after a reset of the list', () => {
	it('goes, with its Check the score link, when the list is emptied and loading', async () => {
		const { control } = await open();
		control.set?.({ status: 'loading', count: 0, matches: [] });
		await expect
			.element(page.getByRole('link', { name: 'Check the score', exact: true }))
			.not.toBeInTheDocument();
		expect(document.body.textContent).not.toMatch(/waiting for you to check/);
	});

	it('stays, as the same node, through a read again that keeps the match', async () => {
		const { control, notice } = await open();
		control.set?.({ status: 'loading', count: 1, matches: [MATCH] });
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		expect(page.getByText(SENTENCE, { exact: true }).element()).toBe(notice);
		control.set?.({ status: 'ready', count: 1, matches: [MATCH] });
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		expect(page.getByText(SENTENCE, { exact: true }).element()).toBe(notice);
		expect(notice.isConnected).toBe(true);
	});
});
