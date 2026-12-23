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

	describe('page', () => {
		it('shows only a spinner, with the label as hidden text in the status region', async () => {
			const screen = await render(LoadingState, { label: 'Loading this player…', variant: 'page' });
			const status = screen.getByRole('status');
			await expect.element(status).toHaveAttribute('aria-busy', 'true');
			const label = screen.getByText('Loading this player…');
			expect(label.element().className).toContain('sr-only');
			expect(screen.container.querySelector('[data-slot="skeleton"]')).toBeNull();
			expect(status.element().querySelector('svg')).not.toBeNull();
		});

		it('is centered in the main area', async () => {
			const screen = await render(LoadingState, { label: 'Loading…', variant: 'page' });
			const status = screen.getByRole('status').element();
			expect(status.className).toContain('place-content-center');
			expect(status.className).toContain('justify-items-center');
			expect(status.getBoundingClientRect().height).toBeGreaterThan(300);
		});

		it('keeps the delay: the label is in the page and no spinner shows until it ends', async () => {
			vi.useFakeTimers();
			const screen = await render(LoadingState, {
				label: 'Loading…',
				variant: 'page',
				delay: 250
			});
			const status = screen.getByRole('status');
			await expect.element(status).toHaveTextContent('Loading…');
			expect(status.element().querySelector('svg')).toBeNull();
			vi.advanceTimersByTime(251);
			await expect.poll(() => status.element().querySelector('svg')).not.toBeNull();
		});
	});

	// The skeleton has fixed widths, so it is checked in the narrow column of a 320px phone with the
	// text at 200% (frontend#862).
	it.each(['list', 'detail'] as const)(
		'keeps the %s skeleton in its column with large text',
		async (variant) => {
			const root = document.documentElement;
			root.style.fontSize = '200%';
			try {
				const screen = await render(LoadingState, { label: 'Loading things…', variant });
				screen.container.style.width = '288px';
				const status = screen.getByRole('status').element();
				expect(status.scrollWidth).toBeLessThanOrEqual(288);
			} finally {
				root.style.fontSize = '';
			}
		}
	);
});
