// Frontend#570: what a slot shows and says when the name behind a typed code arrives.
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { parsePlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import PlayerSlot from './player-slot.svelte';

const bea = (() => {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === 'bea')!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
})();
const NOTE = "We couldn't find a player with this code. Check it with them.";

async function setup(props: { name?: string; notFound?: boolean; error?: string } = {}) {
	const screen = await render(PlayerSlot, {
		id: 'partner',
		label: 'Your partner: name or OPEN Code',
		code: bea,
		oncommit: () => {},
		onremove: () => {},
		...props
	});
	const region = screen.getByTestId('search-status');
	/** Everything the live region has said since the slot showed. */
	const heard: string[] = [];
	new MutationObserver(() => {
		const text = region.element().textContent?.trim() ?? '';
		if (text && text !== heard.at(-1)) heard.push(text);
	}).observe(region.element(), { childList: true, characterData: true, subtree: true });
	const note = screen.getByText(NOTE).and(screen.getByRole('paragraph'));
	return { screen, region, heard, note };
}

describe('PlayerSlot when the name arrives', () => {
	it('leads with the name and says it once, without moving focus', async () => {
		const { screen, heard } = await setup();
		const remove = screen.getByRole('button', { name: `Remove ${bea}` });
		(remove.element() as HTMLElement).focus();
		const focused = document.activeElement;
		await screen.rerender({ name: 'Bea Marlowe' });
		await expect.element(screen.getByTestId('chip-name')).toHaveTextContent('Bea Marlowe');
		await expect.element(screen.getByTestId('chip')).toHaveTextContent(bea);
		await expect.element(screen.getByRole('button', { name: 'Remove Bea Marlowe' })).toHaveFocus();
		expect(document.activeElement).toBe(focused);
		await expect.poll(() => heard).toEqual([`${bea} is Bea Marlowe.`]);
	});

	it('says nothing about a name it already had', async () => {
		const { region } = await setup({ name: 'Bea Marlowe' });
		await expect.element(region).toHaveTextContent('');
	});
});

describe('PlayerSlot with a code nobody has', () => {
	it('shows the note, tied to the remove button, and says it once', async () => {
		const { screen, heard, note } = await setup();
		await screen.rerender({ notFound: true });
		await expect.element(note).toBeVisible();
		const remove = screen.getByRole('button', { name: `Remove ${bea}` });
		await expect.element(remove).toHaveAccessibleDescription(NOTE);
		await expect.element(remove).not.toHaveAttribute('aria-invalid');
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
		await expect.poll(() => heard).toEqual([NOTE]);
	});

	it('shows an error instead of the note, and the note again once the error goes', async () => {
		const { screen, region, note } = await setup({ notFound: true, error: 'Not a player.' });
		const remove = screen.getByRole('button', { name: `Remove ${bea}` });
		await expect.element(screen.getByRole('alert')).toBeVisible();
		await expect.element(note).not.toBeInTheDocument();
		await expect.element(remove).toHaveAttribute('aria-describedby', 'partner-error');
		await expect.element(region).toHaveTextContent('');
		await screen.rerender({ error: '' });
		await expect.element(note).toBeVisible();
		await expect.element(remove).toHaveAccessibleDescription(NOTE);
	});
});
