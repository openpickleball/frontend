/**
 * Review round 1, F7: while the agreements hold refused a section, its alert said something went
 * wrong on our side. It points to the notice instead.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { agreements } from '#lib/features/auth/index.js';
import StatsAlert from './stats-alert.svelte';

afterEach(() => agreements.reset());

describe('StatsAlert during the agreements hold', () => {
	it('points to the notice', async () => {
		agreements.status = 'held';
		const screen = await render(StatsAlert, {
			kind: 'forbidden',
			failed: "Partners didn't load.",
			offline: 'Partners need a connection.',
			onretry: () => {}
		});
		await expect.element(screen.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/on our side/);
	});
});
