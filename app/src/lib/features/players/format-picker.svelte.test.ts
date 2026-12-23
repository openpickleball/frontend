import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { FormatPick } from './format-pick.svelte.js';
import FormatPicker from './format-picker.svelte';

const labels = (group: string) =>
	page
		.getByRole('group', { name: group })
		.getByRole('radio')
		.elements()
		.map((radio) => radio.textContent?.trim());

describe('FormatPicker (frontend#408)', () => {
	it('shows one row named Format, Doubles then Singles, with the label hidden from view', async () => {
		const pick = new FormatPick();
		await render(FormatPicker, { pick });
		expect(labels('Format')).toEqual(['Doubles', 'Singles']);
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		// The label is hidden from view, but still names the group (frontend#567): a 1px clipped box.
		const legend = page.getByText('Format', { exact: true });
		await expect.element(legend).toHaveClass('sr-only');
		expect(legend.element().getBoundingClientRect().height).toBeLessThanOrEqual(1);
		await page.getByRole('radio', { name: 'Singles' }).click();
		expect(pick.format).toBe('singles');
		await expect.element(page.getByRole('group', { name: 'Division' })).not.toBeInTheDocument();
	});

	it('picks with a click or the arrow keys', async () => {
		const pick = new FormatPick();
		await render(FormatPicker, { pick });
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		expect(pick.format).toBe('singles');
	});

	it('fits one line in a 320px phone, never wrapping', async () => {
		await page.viewport(320, 640);
		const screen = await render(FormatPicker, { pick: new FormatPick() });
		// The page column at 320px: the gutter either side.
		const root = screen.container as HTMLElement;
		root.style.boxSizing = 'border-box';
		root.style.width = '320px';
		root.style.paddingInline = '1rem';
		const group = page.getByRole('radiogroup').element();
		const radios = [...group.querySelectorAll('[role="radio"]')].map((radio) =>
			radio.getBoundingClientRect()
		);
		expect(radios).toHaveLength(2);
		// One line: every pill shares the first one's top.
		expect(new Set(radios.map((box) => Math.round(box.top))).size).toBe(1);
		expect(group.getBoundingClientRect().right).toBeLessThanOrEqual(304);
		expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});

	it('turns Singles off on a page with one format', async () => {
		await render(FormatPicker, { pick: new FormatPick(), fixed: true });
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeDisabled();
	});

	it('says why Singles is off, in the words of the page', async () => {
		await render(FormatPicker, {
			pick: new FormatPick(),
			fixed: true,
			fixedHint: 'Even teams are for doubles'
		});
		await expect
			.element(page.getByRole('radio', { name: 'Singles' }))
			.toHaveAccessibleDescription('Even teams are for doubles');
	});
});
