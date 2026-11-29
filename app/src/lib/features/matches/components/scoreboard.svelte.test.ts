import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { TAMSIN, games, kit, privatePlayer, sampleMatch, team, viewerMatch } from '../testing.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import Scoreboard from './scoreboard.svelte';

describe('Scoreboard', () => {
	it('has a table for screen readers with a row per team and a column per game', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const table = screen.getByRole('table', { name: 'Score by game' });
		await expect.element(table).toBeInTheDocument();
		await expect.element(screen.getByRole('columnheader', { name: 'Game 3' })).toBeInTheDocument();
		await expect
			.element(screen.getByRole('rowheader', { name: 'Tamsin Vale (you) and Oren Quill, winners' }))
			.toBeInTheDocument();
		await expect
			.element(screen.getByRole('rowheader', { name: 'Bea Marlowe and Kit Ashdown' }))
			.toBeInTheDocument();
	});

	it('uses the shared table for screen readers', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const table = screen.container.querySelector('[data-slot="table"]');
		expect(table).not.toBeNull();
		expect(table!.closest('[data-slot="table-container"]')).not.toBeNull();
	});

	it('keeps the hidden table out of the tab order', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const table = screen.container.querySelector('table');
		expect(table!.closest('.sr-only')).not.toBeNull();
		for (const box of screen.container.querySelectorAll('[data-slot="table-container"]')) {
			expect(box.hasAttribute('tabindex')).toBe(false);
			expect(box.getAttribute('role')).not.toBe('region');
		}
	});

	it('does not make the hidden table a scroll box', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const box = screen.container.querySelector('[data-slot="table-container"]')!;
		expect(getComputedStyle(box).overflowX).toBe('visible');
	});

	it("gives each team row one cell per game with that team's points", async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const table = screen.container.querySelector('table')!;
		const rows = [...table.querySelectorAll('tbody tr')].map((row) =>
			[...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim())
		);
		expect(rows).toEqual([
			['11', '9', '11'],
			['7', '11', '4']
		]);
		const columnHeads = [...table.querySelectorAll('thead th')];
		expect(columnHeads.map((head) => head.getAttribute('scope'))).toEqual([
			'col',
			'col',
			'col',
			'col'
		]);
		const rowHeads = [...table.querySelectorAll('tbody th')];
		expect(rowHeads.map((head) => head.getAttribute('scope'))).toEqual(['row', 'row']);
	});

	it('says the result in a sentence for screen readers', async () => {
		const screen = await render(Scoreboard, { match: viewerMatch(), you: TAMSIN });
		await expect
			.element(screen.getByTestId('scoreboard-result'))
			.toHaveTextContent('You and Oren Quill beat Bea Marlowe and Kit Ashdown, 11-7, 9-11, 11-4.');
	});

	it('shows names only, with no player codes', async () => {
		const match = sampleMatch();
		const screen = await render(Scoreboard, { match, you: TAMSIN });
		for (const player of [...match.teamA.players, ...match.teamB.players]) {
			expect(screen.container.textContent).not.toContain(player.code!);
		}
	});

	it('names the winner in words, not only in bold', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		await expect.element(screen.getByText('Won 2–1')).toBeVisible();
	});

	it('shows no winner tag while the match has none', async () => {
		const screen = await render(Scoreboard, {
			match: sampleMatch({ games: games([11, 7]) }),
			you: TAMSIN
		});
		await expect.element(screen.getByText(/^Won /)).not.toBeInTheDocument();
	});

	it('shows a private player without a code', async () => {
		const match = sampleMatch({ teamB: team('b', privatePlayer, kit) });
		const screen = await render(Scoreboard, { match, you: TAMSIN });
		await expect.element(screen.getByText('Private player')).toBeVisible();
	});
});
