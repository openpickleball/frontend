import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { InfoPopover } from './index.js';

// A term's link must not take the focus when the popover opens: a screen reader would start at
// the link, after all the text, and skip what the popover explains. Made-up terms.

const LABEL = 'What does disputed mean?';
const TERMS = [
	{ term: 'Disputed', text: 'A player said the score is wrong.' },
	{
		term: 'Held',
		text: 'The match waits for a moderator.',
		link: { href: 'https://example.org/holds', text: 'Read more about holds' }
	}
];

describe('InfoPopover with a link', () => {
	it('puts the focus on the popover itself when it opens, not on the link', async () => {
		await render(InfoPopover, { label: LABEL, terms: TERMS });
		await userEvent.tab();
		await userEvent.keyboard('{Enter}');
		const popover = page.getByRole('dialog', { name: LABEL });
		await expect.element(popover).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(popover.element());
	});

	it('reaches the link with Tab from there', async () => {
		await render(InfoPopover, { label: LABEL, terms: TERMS });
		await userEvent.tab();
		await userEvent.keyboard('{Enter}');
		const popover = page.getByRole('dialog', { name: LABEL });
		await expect.poll(() => document.activeElement).toBe(popover.element());
		await userEvent.tab();
		await expect
			.element(popover.getByRole('link', { name: 'Read more about holds (opens in a new tab)' }))
			.toHaveFocus();
	});
});
