import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import LoadingState from './loading-state.svelte';

afterEach(() => vi.useRealTimers());

describe('LoadingState', () => {
	it('shows at once without a delay', async () => {
		const screen = await render(LoadingState, { label: 'Loading things…' });
		await expect.element(screen.getByText('Loading things…')).toBeVisible();
	});

	it('shows nothing for the delay, then the line and the skeleton', async () => {
		vi.useFakeTimers();
		const screen = await render(LoadingState, {
			label: 'Loading things…',
			variant: 'detail',
			delay: 250
		});
		const label = screen.getByText('Loading things…');
		// While waiting: no spinner and no skeleton, and the label is only visually hidden.
		expect(screen.container.querySelector('[data-slot="skeleton"]')).toBeNull();
		expect(label.element().className).toContain('sr-only');
		vi.advanceTimersByTime(249);
		expect(screen.container.querySelector('[data-slot="skeleton"]')).toBeNull();
		vi.advanceTimersByTime(2);
		await expect
			.poll(() => screen.container.querySelector('[data-slot="skeleton"]'))
			.not.toBeNull();
		expect(screen.getByText('Loading things…').element().className).not.toContain('sr-only');
	});

	it('keeps the status region in the page during the wait, so a screen reader hears it', async () => {
		vi.useFakeTimers();
		const screen = await render(LoadingState, { label: 'Loading things…', delay: 250 });
		const status = screen.getByRole('status');
		await expect.element(status).toHaveAttribute('aria-busy', 'true');
		await expect.element(status).toHaveTextContent('Loading things…');
	});

	it('never shows the skeleton when it is gone before the delay ends', async () => {
		vi.useFakeTimers();
		const screen = await render(LoadingState, { label: 'Loading things…', delay: 250 });
		await screen.unmount();
		vi.advanceTimersByTime(500);
		expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
	});
});
