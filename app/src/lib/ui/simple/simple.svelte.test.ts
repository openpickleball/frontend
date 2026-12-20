import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { SimpleError, SimpleNotice } from './index.js';
import Fixture from './simple-fixture.test.svelte';

/** 4rem at the browser's default text size. */
const LARGE = 64;

describe('SimpleButton', () => {
	it.each(['filled', 'outline'] as const)(
		'is a %s link at least 64px high, named by its visible label',
		async (variant) => {
			await render(Fixture, { part: 'button', variant, href: '/' });
			const link = page.getByRole('link', { name: 'Back to Home', exact: true });
			await expect.element(link).toBeVisible();
			await expect.element(link).toHaveTextContent('Back to Home');
			expect(link.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(LARGE);
			// The icon is decoration: it adds nothing to the name.
			expect(link.element().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		}
	);

	it.each(['filled', 'outline'] as const)(
		'is a %s button at least 64px high, named by its visible label',
		async (variant) => {
			const onclick = vi.fn();
			await render(Fixture, { part: 'button', variant, onclick });
			const button = page.getByRole('button', { name: 'Back to Home', exact: true });
			expect(button.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(LARGE);
			await button.click();
			expect(onclick).toHaveBeenCalledOnce();
		}
	);

	it('keeps the filled colors next to the large text size', async () => {
		await render(Fixture, { part: 'button', variant: 'filled' });
		const button = page.getByRole('button', { name: 'Back to Home' });
		await expect.element(button).toHaveClass('text-simple');
		await expect.element(button).toHaveClass('text-primary');
		await expect.element(button).toHaveClass('bg-secondary');
	});

	it('follows the browser text size', async () => {
		document.documentElement.style.fontSize = '200%';
		try {
			await render(Fixture, { part: 'button' });
			const button = page.getByRole('button', { name: 'Back to Home' });
			await expect.element(button).toBeVisible();
			expect(button.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(2 * LARGE);
		} finally {
			document.documentElement.style.fontSize = '';
		}
	});
});

describe('SimpleChoices', () => {
	it('is a radio group named by its legend, with each option large', async () => {
		await render(Fixture, { part: 'choices' });
		await expect.element(page.getByRole('group', { name: 'What did you play?' })).toBeVisible();
		const singles = page.getByRole('radio', { name: /Singles/ });
		await expect.element(singles).toHaveAccessibleName('Singles One player on each side');
		const option = singles.element().closest('label');
		expect(option?.getBoundingClientRect().height).toBeGreaterThanOrEqual(LARGE);
	});

	it('binds the picked value, and arrow keys move between the options', async () => {
		await render(Fixture, { part: 'choices' });
		await page.getByRole('radio', { name: /Singles/ }).click();
		await expect.element(page.getByTestId('value')).toHaveTextContent('singles');
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toHaveFocus();
		await expect.element(page.getByTestId('value')).toHaveTextContent('doubles');
	});

	it('shows an error above the options and wires it to each option', async () => {
		await render(Fixture, { part: 'choices', error: 'Pick singles or doubles.' });
		const doubles = page.getByRole('radio', { name: 'Doubles' });
		await expect.element(doubles).toHaveAccessibleDescription('Pick singles or doubles.');
		const error = page.getByText('Pick singles or doubles.').element();
		const first = page.getByRole('radio', { name: /Singles/ }).element();
		expect(error.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});

describe('SimpleTextField', () => {
	it('is a large field named by its label and described by its hint', async () => {
		await render(Fixture, { part: 'text-field' });
		const field = page.getByRole('textbox', { name: 'Your score' });
		await expect.element(field).toHaveAccessibleDescription('Points in game 1');
		await expect.element(field).not.toHaveAttribute('aria-invalid');
		await expect.element(field).toHaveAttribute('inputmode', 'numeric');
		expect(field.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(LARGE);
		await field.fill('11');
		await expect.element(page.getByTestId('value')).toHaveTextContent('11');
	});

	it('puts its error in the description and marks the field invalid', async () => {
		await render(Fixture, { part: 'text-field', error: 'Enter a number.' });
		const field = page.getByRole('textbox', { name: 'Your score' });
		await expect.element(field).toHaveAccessibleDescription('Points in game 1 Enter a number.');
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
	});
});

describe("SimpleTextField with the caller's own attributes", () => {
	it("keeps its size and border next to a caller's class", async () => {
		await render(Fixture, { part: 'text-field', fieldClass: 'text-center' });
		const field = page.getByRole('textbox', { name: 'Your score' });
		await expect.element(field).toHaveClass('text-center');
		await expect.element(field).toHaveClass('min-h-16');
		await expect.element(field).toHaveClass('border-field');
	});

	it("reads a caller's description after its own hint and error", async () => {
		await render(Fixture, {
			part: 'text-field',
			error: 'Enter a number.',
			fieldDescribedBy: 'made-up-note'
		});
		await expect
			.element(page.getByRole('textbox', { name: 'Your score' }))
			.toHaveAccessibleDescription('Points in game 1 Enter a number. Ask the other team first.');
	});
});

describe('SimpleError', () => {
	it('shows its text with a hidden icon, and no live role unless asked', async () => {
		const screen = await render(SimpleError, { id: 'made-up-error', text: 'That did not work.' });
		const error = screen.getByText('That did not work.');
		await expect.element(error).toBeVisible();
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		expect(document.getElementById('made-up-error')?.querySelector('svg')).toHaveAttribute(
			'aria-hidden',
			'true'
		);
	});

	it('takes the alert role when the caller passes it', async () => {
		const screen = await render(SimpleError, { text: 'That did not work.', role: 'alert' });
		await expect.element(screen.getByRole('alert')).toHaveTextContent('That did not work.');
	});
});

describe('SimpleNotice', () => {
	it('shows its title, and is not a button', async () => {
		const screen = await render(SimpleNotice, { title: 'Good to know' });
		await expect.element(screen.getByText('Good to know')).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});
});

describe('SimplePage', () => {
	it('has the title as its h1, which takes focus, and the large body text', async () => {
		await render(Fixture, { part: 'page' });
		const title = page.getByRole('heading', { level: 1, name: 'Check a score' });
		await expect.element(title).toHaveFocus();
		const body = page.getByText('Body text').element();
		expect(getComputedStyle(body).fontSize).toBe('22px');
	});

	it('leaves focus where a part of the page put it', async () => {
		await render(Fixture, { part: 'page-busy' });
		await expect.element(page.getByRole('textbox', { name: 'First error' })).toHaveFocus();
	});
});

describe('SimpleDone', () => {
	it('shows the title as a focused h1, the text and the next step', async () => {
		await render(Fixture, { part: 'done' });
		await expect.element(page.getByRole('heading', { level: 1, name: 'Score sent' })).toHaveFocus();
		await expect.element(page.getByText('We told the other team.')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Record another match' }))
			.toHaveAttribute('href', '/record');
	});
});
