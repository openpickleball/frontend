/**
 * Settings in the Simple layout on a 320px phone (frontend#764): the Simple view and device push
 * rows put the switch under the label at 200% text, so nothing runs past its row, and keep it
 * beside the label at 100%. The switch's widened touch area may reach a little past the row, as
 * it always has, but stays inside the page's 20px gutter.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './settings-rows-narrow-fixture.test.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
	goto: vi.fn(async () => {})
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/settings') } }));

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

const IDS = ['simple-view', 'device-push'];
/** The page's side padding on a 320px phone (`--spacing-gutter` at its 20px floor). */
const GUTTER = 20;

async function open(): Promise<HTMLElement> {
	await render(Fixture);
	await expect.element(page.getByRole('switch', { name: 'Simple view' })).toBeVisible();
	await expect
		.element(page.getByRole('switch', { name: 'Allow notifications on this device' }))
		.toBeVisible();
	await document.fonts.load('400 1em "Instrument Sans"');
	await document.fonts.load('600 1em "Instrument Sans"');
	await document.fonts.ready;
	return page.getByTestId('frame').element() as HTMLElement;
}

/** The switch's row, and the box its widened touch area (`::after`) takes. */
function measure(id: string) {
	const control = document.getElementById(id) as HTMLElement;
	const row = control.parentElement as HTMLElement;
	const box = control.getBoundingClientRect();
	const after = getComputedStyle(control, '::after');
	return {
		row: row.getBoundingClientRect(),
		control: box,
		hitLeft: box.left + parseFloat(after.left),
		hitRight: box.right - parseFloat(after.right),
		label: (row.firstElementChild as HTMLElement).getBoundingClientRect()
	};
}

describe('the Settings switch rows at 200% text on a 320px phone', () => {
	it('keep every part and the touch area inside the row, with the switch under the label', async () => {
		document.documentElement.style.fontSize = '200%';
		const frame = await open();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(280);
		for (const id of IDS) {
			const { row, control, hitLeft, hitRight, label } = measure(id);
			for (const child of (document.getElementById(id) as HTMLElement).parentElement!.children) {
				expect(child.getBoundingClientRect().right).toBeLessThanOrEqual(row.right + 1);
			}
			expect(hitLeft).toBeGreaterThanOrEqual(row.left - GUTTER);
			expect(hitRight).toBeLessThanOrEqual(row.right + GUTTER);
			expect(control.top).toBeGreaterThanOrEqual(label.bottom - 1);
		}
	});
});

describe('the Settings switch rows at 100% text on a 320px phone', () => {
	it('keep the switch beside the label, as before', async () => {
		await open();
		for (const id of IDS) {
			const { row, control, label } = measure(id);
			expect(control.top).toBeLessThan(label.bottom);
			expect(control.left).toBeGreaterThanOrEqual(label.right);
			expect(control.right).toBeLessThanOrEqual(row.right + 1);
		}
	});
});
