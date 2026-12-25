import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { createRawSnippet } from 'svelte';
import { Disclosure } from './index.js';

const children = createRawSnippet(() => ({ render: () => '<p>The rest of it.</p>' }));

it('is closed at first, and the keyboard opens and closes it', async () => {
	await render(Disclosure, { title: 'What this means', children });
	await expect.element(page.getByText('The rest of it.')).not.toBeVisible();
	await userEvent.tab();
	expect(document.activeElement?.tagName).toBe('SUMMARY');
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByText('The rest of it.')).toBeVisible();
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByText('The rest of it.')).not.toBeVisible();
});

it('says what it is about in hidden text after the title', async () => {
	await render(Disclosure, { title: 'What this means', about: 'for a made-up trial', children });
	const element = document.querySelector('summary')!;
	expect(element.textContent.replace(/\s+/g, ' ').trim()).toBe(
		'What this means for a made-up trial'
	);
	// Tailwind's own class: these tests have no styles.
	const hidden = page.getByText('for a made-up trial', { exact: true });
	await expect.element(hidden).toHaveClass('sr-only');
});

it('has no hidden text for a title used once', async () => {
	await render(Disclosure, { title: 'What this means', children });
	expect(document.querySelector('summary span')).toBeNull();
});
