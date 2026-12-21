/**
 * Find a player in Simple view (frontend#762): one field and a Search button, a search only on
 * the press, the short-text error, and where focus goes. Made-up players only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { KIT, openSearch } from './testing/simple-find.js';

const KIT_HIT = { ok: true as const, items: [{ code: KIT, name: 'Kit Arbel' }] };

// The field's description: the hint, then the error.
const description = (box: { element: () => Element }) =>
	(box.element().getAttribute('aria-describedby') ?? '')
		.split(' ')
		.map((id) => document.getElementById(id)?.textContent?.trim())
		.join(' ');

afterEach(() => {
	vi.restoreAllMocks();
});

describe('Find a player in Simple view', () => {
	it('has the title, a hint, one field and a filled Search button, and no rankings', async () => {
		await openSearch();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Find a player', exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('Type part of a name, or an OPEN code.')).toBeVisible();
		await expect.element(page.getByRole('searchbox', { name: 'Name or OPEN code' })).toBeVisible();
		const button = page.getByRole('button', { name: 'Search', exact: true });
		await expect.element(button).toHaveAttribute('type', 'submit');
		await expect.element(button).toHaveClass(/bg-secondary/);
		expect(document.querySelector('form[role="search"]')).not.toBeNull();
		await expect.element(page.getByText(/rankings/i)).not.toBeInTheDocument();
		await expect.element(page.getByText('Format')).not.toBeInTheDocument();
	});

	it('sends nothing while the player types', async () => {
		const { search, box, searched } = await openSearch(KIT_HIT);
		await box.fill('kit arbel');
		await new Promise((done) => setTimeout(done, 400));
		expect(search).not.toHaveBeenCalled();
		expect(searched).toEqual([]);
	});

	it('searches on Search, puts the text in the address, and shows the results', async () => {
		const { search, box, press, searched } = await openSearch(KIT_HIT);
		await box.fill('  kit ');
		await press();
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		expect(searched).toEqual(['kit']);
		expect(search).toHaveBeenCalledTimes(1);
		expect(search.mock.calls[0][0]).toBe('kit');
	});

	it('searches on Enter in the field', async () => {
		const { search, box, searched } = await openSearch(KIT_HIT);
		await box.fill('kit');
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		expect(searched).toEqual(['kit']);
		expect(search).toHaveBeenCalledTimes(1);
	});

	it('asks for more letters, at the field, for short text, and sends nothing', async () => {
		const { search, box, press, searched } = await openSearch(KIT_HIT);
		await box.fill('ki');
		await press();
		const message = 'Type at least 3 letters of a name, or the whole OPEN code.';
		await expect.element(page.getByText(message)).toBeVisible();
		await expect.element(box).toHaveAttribute('aria-invalid', 'true');
		expect(description(box)).toContain(message);
		await expect.element(box).toHaveFocus();
		expect(search).not.toHaveBeenCalled();
		expect(searched).toEqual([]);
	});

	it('asks for more letters when the field is empty', async () => {
		const { search, press } = await openSearch(KIT_HIT);
		await press();
		await expect
			.element(page.getByText('Type at least 3 letters of a name, or the whole OPEN code.'))
			.toBeVisible();
		expect(search).not.toHaveBeenCalled();
	});

	it('clears the short-text error once a search is sent', async () => {
		const { box, press } = await openSearch(KIT_HIT);
		await box.fill('ki');
		await press();
		await box.fill('kit');
		await press();
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		await expect
			.element(page.getByText('Type at least 3 letters of a name, or the whole OPEN code.'))
			.not.toBeInTheDocument();
		await expect.element(box).not.toHaveAttribute('aria-invalid');
	});

	it('searches again when Search is pressed again with the same text', async () => {
		const { search, box, press, searched } = await openSearch(KIT_HIT);
		await box.fill('kit');
		await press();
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		await press();
		await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
		expect(searched).toEqual(['kit']);
	});

	it('moves focus to the results heading after a press', async () => {
		const { box, press } = await openSearch(KIT_HIT);
		await box.fill('kit');
		await press();
		await expect
			.element(page.getByRole('heading', { level: 2, name: '1 player found' }))
			.toHaveFocus();
	});

	it('searches the text from the address when it opens, and starts at the title', async () => {
		const { search, box } = await openSearch(KIT_HIT, { query: 'kit' });
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		await expect.element(box).toHaveValue('kit');
		expect(search).toHaveBeenCalledTimes(1);
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Find a player' }))
			.toHaveFocus();
	});

	it('says it is searching while the answer loads', async () => {
		const { box, press } = await openSearch(() => new Promise(() => {}));
		await box.fill('kit');
		await press();
		await expect.element(page.getByRole('status')).toHaveTextContent('Searching…');
	});
});
