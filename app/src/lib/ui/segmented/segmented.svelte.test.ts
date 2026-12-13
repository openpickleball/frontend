import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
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
});
