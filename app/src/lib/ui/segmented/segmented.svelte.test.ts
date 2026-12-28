import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { Segmented } from './index.js';

const options = [
	{ value: 'singles', label: 'Singles' },
	{ value: 'doubles', label: 'Doubles' }
];

describe('Segmented', () => {
	it('is a group named by its label, with one radio per option', async () => {
		await render(Segmented, { name: 'format', label: 'Format', options, value: 'singles' });
		const group = page.getByRole('group', { name: 'Format' });
		await expect.element(group).toBeVisible();
		await expect.element(group.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect.element(group.getByRole('radio', { name: 'Doubles' })).not.toBeChecked();
	});

	it('moves the choice with the arrow keys and keeps focus on it', async () => {
		const chosen = vi.fn();
		await render(Segmented, {
			name: 'format',
			label: 'Format',
			options,
			get value() {
				return 'singles';
			},
			set value(value: string) {
				chosen(value);
			}
		});
		const singles = page.getByRole('radio', { name: 'Singles' });
		await singles.click();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toHaveFocus();
		expect(chosen).toHaveBeenLastCalledWith('doubles');
	});

	it('puts its class on the track, so a page can let the pills wrap', async () => {
		await render(Segmented, {
			name: 'format',
			label: 'Format',
			options,
			value: 'singles',
			class: 'flex-wrap'
		});
		await expect.element(page.getByRole('radiogroup')).toHaveClass('flex-wrap');
	});

	it('shows a count after a label, and names the pill with it', async () => {
		await render(Segmented, {
			name: 'show',
			label: 'Show',
			options: [
				{ value: 'all', label: 'All' },
				{ value: 'needs-you', label: 'Needs you', count: 3 }
			],
			value: 'all'
		});
		await expect.element(page.getByRole('radio', { name: 'All', exact: true })).toBeVisible();
		const needs = page.getByRole('radio', { name: 'Needs you, 3', exact: true });
		await expect.element(needs).toBeVisible();
		await expect.element(needs.getByTestId('pill-count')).toHaveTextContent('3');
	});

	it('shows a disabled option that cannot be picked, with its reason', async () => {
		await render(Segmented, {
			name: 'format',
			label: 'Format',
			options: [
				{ value: 'doubles', label: 'Doubles' },
				{ value: 'singles', label: 'Singles', disabled: true, hint: 'Only doubles here' }
			],
			value: 'doubles'
		});
		const singles = page.getByRole('radio', { name: 'Singles' });
		await expect.element(singles).toBeDisabled();
		await expect.element(singles).toHaveAttribute('title', 'Only doubles here');
		await expect.element(singles).toHaveAttribute('aria-description', 'Only doubles here');
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeEnabled();
	});

	it('shows its label by default', async () => {
		await render(Segmented, { name: 'format', label: 'Format', options, value: 'singles' });
		const legend = page.getByText('Format', { exact: true });
		await expect.element(legend).toBeVisible();
		await expect.element(legend).not.toHaveClass('sr-only');
		expect(legend.element().getBoundingClientRect().height).toBeGreaterThan(1);
	});

	it('hides its label from view with hideLabel, and is still named by it', async () => {
		await render(Segmented, {
			name: 'format',
			label: 'Format',
			options,
			value: 'singles',
			hideLabel: true
		});
		await expect.element(page.getByRole('group', { name: 'Format' })).toBeInTheDocument();
		// Visually hidden, not gone: a 1px clipped box that a screen reader still reads, so the
		// matcher's own visibility check (which counts any box) cannot tell. Measure it instead.
		const legend = page.getByText('Format', { exact: true });
		await expect.element(legend).toHaveClass('sr-only');
		const box = legend.element().getBoundingClientRect();
		expect(box.width).toBeLessThanOrEqual(1);
		expect(box.height).toBeLessThanOrEqual(1);
	});

	it('wraps a label wider than the track inside its pill, with large text', async () => {
		const screen = await render(Segmented, {
			name: 'search-by',
			label: 'Search by',
			options: [
				{ value: 'name', label: 'Name or OPEN Code' },
				{ value: 'place', label: 'Place' }
			],
			value: 'name'
		});
		// A 320px phone less the gutters, at 200% text.
		screen.container.style.width = '256px';
		document.documentElement.style.fontSize = '200%';
		onTestFinished(() => {
			document.documentElement.style.fontSize = '';
		});
		const track = page.getByRole('radiogroup').element().getBoundingClientRect();
		const pill = page.getByRole('radio', { name: 'Name or OPEN Code' }).element();
		expect(pill.getBoundingClientRect().right).toBeLessThanOrEqual(track.right);
		expect(pill.scrollWidth).toBeLessThanOrEqual(pill.clientWidth);
	});
});
