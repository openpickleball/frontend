import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { FormatPick } from './format-pick.svelte.js';
import FormatPicker from './format-picker.svelte';
import type { DivisionFormat } from './types.js';

const labels = (group: string) =>
	page
		.getByRole('group', { name: group })
		.getByRole('radio')
		.elements()
		.map((radio) => radio.textContent?.trim());

describe('FormatPicker (frontend#408)', () => {
	it('shows Format, then Division while Doubles is picked', async () => {
		const pick = new FormatPick({ division: () => 'doubles_men' });
		await render(FormatPicker, { pick });
		expect(labels('Format')).toEqual(['Doubles', 'Singles']);
		expect(labels('Division')).toEqual(['Overall', 'Mixed', "Men's"]);
		// Both labels show.
		await expect.element(page.getByText('Format', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Division', { exact: true })).toBeVisible();
		await page.getByRole('radio', { name: 'Singles' }).click();
		expect(pick.format).toBe('singles');
		await expect.element(page.getByRole('group', { name: 'Division' })).not.toBeInTheDocument();
	});

	it('picks a doubles rating with a click or the arrow keys', async () => {
		const pick = new FormatPick({ division: () => 'doubles_women' });
		await render(FormatPicker, { pick });
		await page.getByRole('radio', { name: 'Mixed' }).click();
		expect(pick.format).toBe('mixed_doubles');
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('radio', { name: "Women's" })).toBeChecked();
		expect(pick.format).toBe('doubles_women');
	});

	it('has only row one with the breakdown off', async () => {
		await render(FormatPicker, { pick: new FormatPick({ breakdown: false }) });
		expect(labels('Format')).toEqual(['Doubles', 'Singles']);
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('group', { name: 'Division' })).not.toBeInTheDocument();
	});

	it.each<DivisionFormat>(['doubles_women', 'doubles_men'])(
		'fits each row on one line in a 320px phone, never wrapping (%s)',
		async (division) => {
			await page.viewport(320, 640);
			const screen = await render(FormatPicker, {
				pick: new FormatPick({ division: () => division })
			});
			// The page column at 320px: the gutter either side.
			const root = screen.container as HTMLElement;
			root.style.boxSizing = 'border-box';
			root.style.width = '320px';
			root.style.paddingInline = '1rem';
			for (const group of page.getByRole('radiogroup').elements()) {
				const radios = [...group.querySelectorAll('[role="radio"]')].map((radio) =>
					radio.getBoundingClientRect()
				);
				expect(radios).toHaveLength(group === page.getByRole('radiogroup').elements()[0] ? 2 : 3);
				// One line: every pill shares the first one's top.
				expect(new Set(radios.map((box) => Math.round(box.top))).size).toBe(1);
				expect(group.getBoundingClientRect().right).toBeLessThanOrEqual(304);
				expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
			}
			expect(root.scrollWidth).toBeLessThanOrEqual(320);
		}
	);

	it('turns Singles off on a page with one format', async () => {
		await render(FormatPicker, { pick: new FormatPick({ breakdown: false }), fixed: true });
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeDisabled();
	});
});
