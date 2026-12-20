import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import Fixture from './simple-score-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

const values = () => page.getByTestId('values');
const plus = (who: string) => page.getByRole('button', { name: `+ 1 point, ${who}`, exact: true });
const minus = (who: string) => page.getByRole('button', { name: `− 1 point, ${who}`, exact: true });

/** The boxes of an element's parts, top to bottom. */
const top = (element: Element) => element.getBoundingClientRect().top;

describe('SimpleScoreField', () => {
	it('is a numeric field named by its label, with plus above and minus below', async () => {
		await render(Fixture, { start: ['11', '7'] });
		const field = page.getByRole('textbox', { name: 'Your team' });
		await expect.element(field).toHaveValue('11');
		await expect.element(field).toHaveAttribute('inputmode', 'numeric');
		await expect.element(field).toHaveAttribute('autocomplete', 'off');
		await expect.element(field).toHaveAttribute('maxlength', '3');
		const up = plus('your team, game 1');
		const down = minus('your team, game 1');
		await expect.element(up).toHaveTextContent('+ 1 point');
		await expect.element(down).toHaveTextContent('− 1 point');
		expect(top(up.element())).toBeLessThan(top(field.element()));
		expect(top(field.element())).toBeLessThan(top(down.element()));
	});

	it('adds and takes away a point', async () => {
		await render(Fixture, { start: ['11', '7'] });
		await plus('other team, game 1').click();
		await expect.element(values()).toHaveTextContent('11|8');
		await minus('your team, game 1').click();
		await minus('your team, game 1').click();
		await expect.element(values()).toHaveTextContent('9|8');
	});

	it('never goes below 0, and an empty score plus one is 1', async () => {
		await render(Fixture, { start: ['', '0'] });
		await minus('other team, game 1').click();
		await expect.element(values()).toHaveTextContent('|0');
		await plus('your team, game 1').click();
		await expect.element(values()).toHaveTextContent('1|0');
		await minus('your team, game 1').click();
		await minus('your team, game 1').click();
		await expect.element(values()).toHaveTextContent('0|0');
	});

	it('leaves a value that is not a number for the rules to refuse', async () => {
		await render(Fixture, { start: ['1x', '7'] });
		await plus('your team, game 1').click();
		await minus('your team, game 1').click();
		await expect.element(values()).toHaveTextContent('1x|7');
	});

	it('takes a typed score', async () => {
		await render(Fixture, { start: ['11', '7'] });
		const field = page.getByRole('textbox', { name: 'Other team' });
		await userEvent.clear(field);
		await userEvent.type(field, '13');
		await expect.element(values()).toHaveTextContent('11|13');
	});

	it('is marked invalid and described by the error it is given', async () => {
		await render(Fixture, { start: ['', '7'], invalid: true });
		const field = page.getByRole('textbox', { name: 'Your team' });
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
		await expect.element(field).toHaveAccessibleDescription('Game 1: enter both scores.');
		await expect
			.element(page.getByRole('textbox', { name: 'Other team' }))
			.not.toHaveAttribute('aria-invalid');
	});

	it('puts the two scores side by side on a wide screen', async () => {
		await render(Fixture, { start: ['11', '7'] });
		const a = page.getByRole('textbox', { name: 'Your team' }).element();
		const b = page.getByRole('textbox', { name: 'Other team' }).element();
		expect(top(a)).toBe(top(b));
	});

	it('fits a 320px phone at 200% text without scrolling sideways', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(Fixture, { start: ['11', '7'], narrow: true });
		await expect.element(page.getByRole('textbox', { name: 'Your team' })).toBeVisible();
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		const frame = page.getByTestId('frame').element();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
		// Each button's words stay on one line: "point" never breaks.
		for (const button of frame.querySelectorAll('button')) {
			const words = button.querySelector('span')!;
			const lines = new Set([...words.getClientRects()].map((rect) => Math.round(rect.top)));
			expect(lines.size, button.textContent ?? '').toBe(1);
		}
	});
});
