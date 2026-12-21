/** A chosen day keeps its date when the form stays open past midnight (frontend#761). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { button, fullDraft, h1, openRecord, radio } from './simple-record-testing.js';

// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

// Local time: ten minutes before and after midnight.
const BEFORE = new Date(2026, 11, 21, 23, 50);
const AFTER = new Date(2026, 11, 22, 0, 10);

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: BEFORE }));
afterEach(() => {
	vi.useRealTimers();
	session.reset();
});

const said = (line: string) =>
	expect.element(page.getByTestId('record-ask').getByText(line, { exact: true })).toBeVisible();

describe('a form open past midnight', () => {
	it('keeps Today as the day it was chosen', async () => {
		await openRecord({ draft: fullDraft({ playedOn: '2026-12-21' }) });
		await expect.element(radio('Today')).toBeChecked();
		vi.setSystemTime(AFTER);
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		await said('Monday, December 21, 2026.');
	});

	it('keeps a named day, and shows it chosen when the days move on', async () => {
		await openRecord({ draft: fullDraft({ playedOn: '2026-12-21' }) });
		await radio('Another day').click();
		await radio('Tuesday, December 15').click();
		vi.setSystemTime(AFTER);
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		await said('Tuesday, December 15, 2026.');
		await button('No, change something first').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(radio('Tuesday, December 15')).toBeChecked();
	});
});
