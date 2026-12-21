import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';

// The dev server sets the page's env, and a component test has none.
// A build players get (mocks off), as src/test-env.ts gives every other test. Simple view is
// released (frontend#764), so Settings has its Display section here too.
vi.mock('$app/env/public', () => ({
	PUBLIC_API_MOCK: 'off',
	PUBLIC_STATUS_URL: 'https://status.example.com'
}));

import SettingsPage from './+page.svelte';

const RECORDED = 'Email me when a match is recorded for me';

/** The reads of `me/player` still out, oldest first. Each is answered by the test. */
let reads: ((recorded: boolean) => void)[] = [];

beforeEach(() => {
	reads = [];
	session.reset();
	vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (!url.endsWith('/api/v1/me/player')) return new Promise<Response>(() => {});
		return new Promise<Response>((resolve) => {
			reads.push((recorded) =>
				resolve(Response.json({ recorded_match_emails: recorded, rating_change_emails: true }))
			);
		});
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

it('reads the emails again for another account, and never shows the late answer of the first', async () => {
	session.apply({ status: 'signed_in', email: 'first@example.com' });
	const screen = await render(SettingsPage);
	await vi.waitFor(() => expect(reads).toHaveLength(1));
	session.apply({ status: 'signed_in', email: 'second@example.com' });
	await vi.waitFor(() => expect(reads).toHaveLength(2));

	reads[1](true);
	const recorded = screen.getByRole('switch', { name: RECORDED });
	await expect.element(recorded).toBeChecked();
	reads[0](false);
	// The late answer has been read by the time a later task runs.
	await new Promise((resolve) => setTimeout(resolve));
	await new Promise((resolve) => setTimeout(resolve));
	await expect.element(recorded).toBeChecked();
	expect(recorded.elements()).toHaveLength(1);
});
