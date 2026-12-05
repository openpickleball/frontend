/**
 * Review round 1, F2: the notice kept its boxes for the whole session, so the next account, or the
 * next hold, saw a box already ticked.
 */
import { describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AgreementsStore } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

describe('AgreementsNotice boxes', () => {
	it('are unticked for the next account', async () => {
		const store = new AgreementsStore();
		store.status = 'held';
		store.pending = ['privacy_policy'];
		const screen = await render(AgreementsNotice, { store });
		await screen.getByRole('checkbox', { name: /Privacy Policy/ }).click();
		await expect.element(screen.getByRole('checkbox', { name: /Privacy Policy/ })).toBeChecked();
		store.reset();
		flushSync();
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		await expect
			.element(screen.getByRole('checkbox', { name: /Privacy Policy/ }))
			.not.toBeChecked();
	});
});
