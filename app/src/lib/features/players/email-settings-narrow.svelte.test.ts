/**
 * The Emails rows on Settings on a 320px phone (frontend#764): at 200% text the switch goes under
 * the label, so no row runs past Settings' column, and at 100% it stays beside the label. The
 * same rule as the Simple view and device push rows.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import Fixture from './email-settings-narrow-fixture.test.svelte';

const IDS = ['recorded_match_emails', 'rating_change_emails'];

beforeEach(() => {
	session.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => {
	session.reset();
	document.documentElement.style.fontSize = '';
});

async function open(): Promise<HTMLElement> {
	await render(Fixture);
	await expect.element(page.getByRole('switch', { name: /^Email me when/ }).first()).toBeVisible();
	await document.fonts.load('400 1em "Instrument Sans"');
	await document.fonts.load('600 1em "Instrument Sans"');
	await document.fonts.ready;
	return page.getByTestId('frame').element() as HTMLElement;
}

function measure(id: string) {
	const control = document.getElementById(id) as HTMLElement;
	const row = control.parentElement as HTMLElement;
	return {
		row: row.getBoundingClientRect(),
		control: control.getBoundingClientRect(),
		label: (row.firstElementChild as HTMLElement).getBoundingClientRect()
	};
}

describe('the Emails rows at 200% text on a 320px phone', () => {
	it('stay inside the column, with each switch under its label', async () => {
		document.documentElement.style.fontSize = '200%';
		const frame = await open();
		const right = frame.getBoundingClientRect().right;
		const rows = IDS.map((id) => (document.getElementById(id) as HTMLElement).parentElement!);
		for (const row of rows) {
			expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(right + 1);
			for (const child of row.children) {
				expect(child.getBoundingClientRect().right).toBeLessThanOrEqual(right + 1);
			}
		}
		for (const id of IDS) {
			const { control, label } = measure(id);
			expect(control.top).toBeGreaterThanOrEqual(label.bottom - 1);
		}
	});
});

describe('the Emails rows at 100% text on a 320px phone', () => {
	it('keep each switch beside its label, as before', async () => {
		await open();
		for (const id of IDS) {
			const { row, control, label } = measure(id);
			expect(control.top).toBeLessThan(label.bottom);
			expect(control.left).toBeGreaterThanOrEqual(label.right);
			expect(control.right).toBeLessThanOrEqual(row.right + 1);
		}
	});
});
