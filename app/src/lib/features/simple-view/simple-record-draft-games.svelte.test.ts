/** Simple view's kept draft holds only the games entered, so the standard form can send it (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { RecordForm } from '#lib/features/record-match/index.js';
import { ME, group, openRecord } from './simple-record-testing.js';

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

afterEach(() => session.reset());

const game = (n: number) => group(`Game ${n}`);

describe("Simple view's kept draft", () => {
	it('leaves out the empty games at the end, and the standard form finds nothing missing', async () => {
		const { drafts } = await openRecord();
		await expect.element(game(3)).toBeVisible();
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Your team' }), '11');
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Other team' }), '7');
		await vi.waitFor(() => expect(drafts.store.read(ME)?.games).toEqual([{ a: '11', b: '7' }]));
		await expect.element(game(3)).toBeVisible();

		const standard = new RecordForm(ME);
		standard.restore(drafts.store.read(ME)!);
		standard.submitted = true;
		standard.commitAll();
		expect(standard.summary.filter((entry) => entry.key.startsWith('games'))).toEqual([]);
	});

	it('keeps an empty game before one that has a score', async () => {
		const { drafts } = await openRecord();
		await userEvent.fill(game(2).getByRole('textbox', { name: 'Your team' }), '11');
		await vi.waitFor(() =>
			expect(drafts.store.read(ME)?.games).toEqual([
				{ a: '', b: '' },
				{ a: '11', b: '' }
			])
		);
	});
});
