import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import SameTeamsQuestion from './same-teams-question.svelte';

// Made-up players.
const codeOf = (random: string) => buildCode('player', random) as PlayerCode;
const [own, oren, bea, kit] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111'].map(codeOf);
const FIRST = buildCode('match', 'MAT1111AAAA') as MatchCode;
const SECOND = buildCode('match', 'MAT1111BBBB') as MatchCode;

function match(overrides: Partial<Match> = {}): Match {
	return {
		code: FIRST,
		status: 'pending',
		format: 'doubles',
		playedOn: '2026-12-18',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		teamA: {
			side: 'a',
			players: [
				{ code: bea, displayName: 'Bea Marlowe' },
				{ code: kit, displayName: 'Kit Ashdown' }
			]
		},
		teamB: {
			side: 'b',
			players: [
				{ code: own, displayName: 'Tamsin Vale' },
				{ code: oren, displayName: 'Oren Quill' }
			]
		},
		games: [
			{ number: 1, teamA: 6, teamB: 11 },
			{ number: 2, teamA: 11, teamB: 8 }
		],
		viewerSide: 'b',
		viewerDecision: 'confirm',
		canDispute: true,
		canWithdrawDispute: false,
		confirmedBySide: { a: false, b: true },
		createdAt: '2026-12-18T10:00:00Z',
		event: null,
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: 'waiting',
		...overrides
	};
}

async function setup(earlier: (Match | MatchCode)[], busy = false) {
	const onyes = vi.fn();
	const onno = vi.fn();
	const screen = await render(SameTeamsQuestion, { earlier, own, busy, onyes, onno });
	return { screen, onyes, onno };
}

describe('SameTeamsQuestion', () => {
	it("shows each earlier match with its scores from the player's side, and where it stands", async () => {
		const { screen } = await setup([match(), match({ code: SECOND, status: 'confirmed' })]);
		await expect.element(screen.getByText('Did you play these teams again?')).toBeVisible();
		await expect
			.element(screen.getByText('You and Oren Quill against Bea Marlowe and Kit Ashdown'))
			.toBeVisible();
		const items = screen.getByRole('listitem');
		await expect.element(items.nth(0)).toHaveTextContent('11-6, 8-11 · Waiting for confirmation');
		await expect.element(items.nth(1)).toHaveTextContent('11-6, 8-11 · Confirmed');
		await expect
			.element(screen.getByRole('link', { name: '11-6, 8-11' }).nth(1))
			.toHaveAttribute('href', `/matches/${SECOND}`);
	});

	it('links to a match it knows only the code of', async () => {
		const { screen } = await setup([SECOND]);
		await expect
			.element(screen.getByRole('link', { name: `Match ${SECOND}` }))
			.toHaveAttribute('href', `/matches/${SECOND}`);
	});

	it('answers Yes and No', async () => {
		const { screen, onyes, onno } = await setup([match()]);
		await screen.getByRole('button', { name: 'Yes, we played again' }).click();
		expect([onyes.mock.calls.length, onno.mock.calls.length]).toEqual([1, 0]);
		await screen.getByRole('button', { name: "No, it's the same match" }).click();
		expect([onyes.mock.calls.length, onno.mock.calls.length]).toEqual([1, 1]);
	});

	it('answers nothing while it is busy, and keeps both buttons in place', async () => {
		const { screen, onyes, onno } = await setup([match()], true);
		const buttons = screen.getByRole('button');
		await expect.element(buttons.nth(0)).toHaveTextContent('Sending…');
		for (const button of buttons.elements() as HTMLElement[]) {
			expect(button.getAttribute('aria-disabled')).toBe('true');
			button.click();
		}
		expect(onyes).not.toHaveBeenCalled();
		expect(onno).not.toHaveBeenCalled();
	});

	it('can take focus from outside', async () => {
		const { screen } = await setup([match()]);
		const box = screen.getByTestId('same-teams').element() as HTMLElement;
		box.focus();
		expect(document.activeElement).toBe(box);
	});
});
