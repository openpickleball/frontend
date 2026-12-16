import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import StatsAlert from './stats-alert.svelte';

const base = {
	failed: "Partners didn't load.",
	offline: 'Partners need a connection.'
};

describe('StatsAlert', () => {
	it('says offline and retries', async () => {
		const onretry = vi.fn();
		const screen = await render(StatsAlert, { ...base, kind: 'network', onretry });
		await expect.element(screen.getByText("You're offline.")).toBeVisible();
		await expect
			.element(screen.getByText('Partners need a connection. Check it, then try again.'))
			.toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		expect(onretry).toHaveBeenCalledOnce();
	});

	it('says to wait when throttled', async () => {
		const screen = await render(StatsAlert, { ...base, kind: 'throttled', onretry: () => {} });
		await expect.element(screen.getByText("Partners didn't load.")).toBeVisible();
		await expect
			.element(
				screen.getByText('Too many requests in a short time. Wait a minute, then try again.')
			)
			.toBeVisible();
	});

	it('blames our side for any other failure', async () => {
		const screen = await render(StatsAlert, { ...base, kind: 'server', onretry: () => {} });
		await expect
			.element(screen.getByText('Something went wrong on our side. Wait a moment, then try again.'))
			.toBeVisible();
	});

	it('offers a Sign in link to a signed-out player', async () => {
		const screen = await render(StatsAlert, {
			...base,
			kind: 'unauthenticated',
			signedOut: 'to see rankings.',
			onretry: () => {}
		});
		await expect.element(screen.getByText("You're not signed in.")).toBeVisible();
		await expect.element(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
		expect(screen.container.textContent).toContain('to see rankings.');
		expect(screen.getByRole('button', { name: 'Try again' }).elements()).toHaveLength(0);
	});

	it('words the next step with `again` and draws no button without onretry', async () => {
		const screen = await render(StatsAlert, {
			...base,
			kind: 'throttled',
			again: 'choose Show more again'
		});
		await expect
			.element(
				screen.getByText(
					'Too many requests in a short time. Wait a minute, then choose Show more again.'
				)
			)
			.toBeVisible();
		expect(screen.getByRole('button', { name: 'Try again' }).elements()).toHaveLength(0);
	});
});
