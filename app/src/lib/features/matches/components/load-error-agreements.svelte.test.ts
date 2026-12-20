/**
 * Review round 1, F7: while the agreements hold refused the list, the matches' load error said
 * something went wrong on our side. It points to the notice instead.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { agreements } from '#lib/features/auth/index.js';
import LoadError from './load-error.svelte';

afterEach(() => agreements.reset());

describe('LoadError during the agreements hold', () => {
	it('points to the notice', async () => {
		agreements.status = 'held';
		const screen = await render(LoadError, { kind: 'forbidden', onretry: async () => true });
		await expect.element(screen.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/on our side/);
	});
});
