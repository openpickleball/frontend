/**
 * The "Win by and score cap" row by itself, as a form that isn't Record a match uses it: with ids
 * and a note of its own. What it does in the record form is in `record-form-win-by-cap`.
 */
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { WinByAndCap } from '../index.js';

const NOTE = 'Both apply to every match in the file.';
const HELP = 'The score a game ends at, even without the win-by margin.';
const ids = { id: 'rules', winById: 'rules-win', scoreCapId: 'rules-cap' };

const row = () => page.getByText('Win by and score cap', { exact: true });
const group = () => page.getByRole('radiogroup');
const cap = () => page.getByLabelText('Score cap (optional)');

it('starts the open row with the note, which describes both controls', async () => {
	await render(WinByAndCap, { ...ids, winBy: 2, scoreCap: '', note: NOTE });
	await expect.element(page.getByText(NOTE)).not.toBeVisible();
	await row().click();
	const note = page.getByText(NOTE);
	await expect.element(note).toBeVisible();
	await expect.element(group()).toHaveAccessibleDescription(NOTE);
	await expect.element(cap()).toHaveAccessibleDescription(`${NOTE} ${HELP}`);
	expect(
		note.element().compareDocumentPosition(group().element()) & Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
});

it('has no note, and no description of the margin, without one', async () => {
	await render(WinByAndCap, { ...ids, winBy: 1, scoreCap: '' });
	await expect.element(group()).toBeVisible();
	await expect.element(group()).not.toHaveAttribute('aria-describedby');
	await expect.element(cap()).toHaveAccessibleDescription(HELP);
});

it('ties each error to its control, after the note, and stays open over it', async () => {
	const winByError = 'Input should be 1 or 2';
	const scoreCapError = 'Too low.';
	await render(WinByAndCap, {
		...ids,
		winBy: 2,
		scoreCap: '',
		note: NOTE,
		winByError,
		scoreCapError
	});
	await expect.element(cap()).toBeVisible();
	await expect.element(group()).toHaveAttribute('aria-invalid', 'true');
	await expect.element(group()).toHaveAccessibleDescription(new RegExp(`^${NOTE} .*${winByError}`));
	await expect
		.element(cap())
		.toHaveAccessibleDescription(new RegExp(`^${NOTE} ${HELP} .*${scoreCapError}`));
	expect(group().element().id).toBe('rules-win');
	expect(cap().element().id).toBe('rules-cap');
	await row().click();
	await expect.element(cap()).toBeVisible();
});

it('opens and takes focus on show()', async () => {
	const { component } = await render(WinByAndCap, { ...ids, winBy: 2, scoreCap: '' });
	await expect.element(cap()).not.toBeVisible();
	await component.show();
	await expect.element(cap()).toBeVisible();
	expect(document.activeElement?.id).toBe('rules');
	await userEvent.keyboard('{Tab}{Tab}');
	await expect.element(cap()).toHaveFocus();
});
