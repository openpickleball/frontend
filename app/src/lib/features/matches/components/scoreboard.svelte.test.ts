import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { OREN, TAMSIN, games, kit, deletedPlayer, sampleMatch, team } from '../testing.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import Scoreboard from './scoreboard.svelte';

describe('Scoreboard', () => {
	it('is one table, with a row per team and a column per game', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		await expect.element(screen.getByRole('table', { name: 'Score by game' })).toBeInTheDocument();
		await expect.element(screen.getByRole('columnheader', { name: 'Game 3' })).toBeInTheDocument();
		const rows = [...screen.container.querySelectorAll('[role="row"]')];
		expect(rows).toHaveLength(3);
		const points = [...screen.container.querySelectorAll('[data-testid="scoreboard-team"]')].map(
			(row) => [...row.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent?.trim())
		);
		expect(points).toEqual([
			['11', '9', '11'],
			['7', '11', '4']
		]);
	});

	it('reads each team once, names and winner in the row header', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		const [winners, others] = [...screen.container.querySelectorAll('[role="rowheader"]')].map(
			(head) => head.textContent ?? ''
		);
		for (const part of ['Tamsin Vale (you)', 'Oren Quill', 'Won 2–1']) {
			expect(winners).toContain(part);
		}
		for (const part of ['Bea Marlowe', 'Kit Ashdown']) expect(others).toContain(part);
		expect(others).not.toContain('Won');
	});

	it('hides nothing from screen readers, so no part is read twice', async () => {
		const screen = await render(Scoreboard, { match: sampleMatch(), you: TAMSIN });
		expect(screen.container.querySelector('table')).toBeNull();
		expect(screen.container.querySelector('.sr-only')).toBeNull();
		const board = screen.container.querySelector('[role="table"]')!;
		expect(board.closest('[aria-hidden="true"]')).toBeNull();
		// Only the drawn "G1" label is hidden, and its column header says "Game 1" instead.
		const hidden = [...board.querySelectorAll('[aria-hidden="true"]')];
		expect(hidden.map((one) => one.textContent)).toEqual(['G1', 'G2', 'G3']);
	});

	it('links each named player to their profile, and not a hidden player', async () => {
		const match = sampleMatch({ teamB: team('b', deletedPlayer, kit) });
		const screen = await render(Scoreboard, { match, you: TAMSIN });
		const links = [...screen.container.querySelectorAll('a')].map((link) => [
			link.textContent?.trim(),
			link.getAttribute('href')
		]);
		expect(links).toEqual([
			['Tamsin Vale', expect.stringMatching(/^\/players\/P-/)],
			['Oren Quill', expect.stringMatching(/^\/players\/P-/)],
			['Kit Ashdown', expect.stringMatching(/^\/players\/P-/)]
		]);
		await expect.element(screen.getByText('Deleted player')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Oren Quill' }))
			.toHaveAttribute('href', expect.stringContaining(OREN));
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

	it('shows "Inactive player" as the API sent it', async () => {
		const inactive = { code: null, displayName: 'Inactive player' };
		const match = sampleMatch({ teamB: team('b', inactive, kit) });
		const screen = await render(Scoreboard, { match, you: TAMSIN });
		await expect.element(screen.getByText('Inactive player')).toBeVisible();
	});
});
