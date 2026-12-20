import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { CORRECT_CLUB_NOTE, CORRECT_EVENT_NOTE } from '../status.js';
import {
	TAMSIN,
	kit,
	oren,
	deletedPlayer,
	sampleMatch,
	tamsin,
	team,
	viewerMatch
} from '../testing.js';
import CorrectView from './correct-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const code = () => sampleMatch().code;
const NEW = buildCode('match', 'FXD00000001') as MatchCode;

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.getMatch.mockResolvedValue(viewerMatch());
});

afterEach(() => {
	session.reset();
});

describe('CorrectView', () => {
	it('reads the match fresh and fills the form from it', async () => {
		await render(CorrectView, { code: code() });
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Correct the score' }))
			.toBeVisible();
		await expect.element(page.getByLabelText("Game 2, your team's points")).toHaveValue('9');
		await expect.element(page.getByText('Oren Quill', { exact: true })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Match', exact: true }))
			.toHaveAttribute('href', `/matches/${code()}`);
		expect(mocked.getMatch).toHaveBeenCalledWith(code());
	});

	it('saves the correction, tells the cache, and opens the new match', async () => {
		const correction = viewerMatch({ a: true, decision: 'confirm' }, { code: NEW });
		const submit = vi.fn().mockResolvedValue({ match: correction });
		await render(CorrectView, { code: code(), submit });
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/matches/${NEW}`));
		expect(toast).toHaveBeenCalledWith('Correction saved');
		expect(matchCache.replacementOf(code())).toBe(NEW);
		expect(matchCache.takeCorrected(NEW)).toBe(true);
	});

	it('explains a confirmed match and links back to it', async () => {
		mocked.getMatch.mockResolvedValue(viewerMatch({ a: true, b: true }, { status: 'confirmed' }));
		await render(CorrectView, { code: code() });
		await expect
			.element(page.getByText(/^This match is confirmed, so it can't be corrected\./))
			.toBeVisible();
		await expect.element(page.getByRole('link', { name: 'See the match' })).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Save the correction' }))
			.not.toBeInTheDocument();
	});

	describe('a confirmed match', () => {
		const reason = () => page.getByTestId('cannot-correct').getByRole('paragraph');
		const CONFIRMED = "This match is confirmed, so it can't be corrected.";

		it('says to dispute it first when the player may, and a correction may follow', async () => {
			mocked.getMatch.mockResolvedValue(viewerMatch({}, { status: 'confirmed' }));
			await render(CorrectView, { code: code() });
			await expect
				.element(reason())
				.toHaveTextContent(
					`${CONFIRMED} If the score is wrong, dispute the match first. A player in it may then be able to correct the score.`
				);
		});

		for (const [label, match] of [
			['the player disputed it before', viewerMatch({ decision: 'dispute' })],
			['the player withdrew a dispute', viewerMatch({ decision: 'withdraw' })],
			[
				'it has an event',
				viewerMatch(
					{},
					{ event: { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' } }
				)
			],
			[
				'it has a club',
				viewerMatch({}, { club: { code: 'C-TEST-0001', name: 'Test Court Club' } })
			],
			['it has a hidden player', viewerMatch({}, { teamB: team('b', deletedPlayer, kit) })]
		] as const) {
			it(`gives no dispute advice when ${label}`, async () => {
				mocked.getMatch.mockResolvedValue({ ...match, status: 'confirmed' });
				await render(CorrectView, { code: code() });
				await expect.element(reason()).toHaveTextContent(CONFIRMED);
				await expect.element(page.getByText(/dispute the match/)).not.toBeInTheDocument();
			});
		}
	});

	it('explains a match with a hidden player, whom a correction cannot name', async () => {
		mocked.getMatch.mockResolvedValue(viewerMatch({}, { teamB: team('b', deletedPlayer, kit) }));
		await render(CorrectView, { code: code() });
		await expect.element(page.getByText(/has a deleted or inactive account/)).toBeVisible();
	});

	describe('a match with a hidden player', () => {
		const reason = () =>
			page.getByTestId('cannot-correct').getByText(/has a deleted or inactive account/);
		const HIDDEN =
			"A player in this match has a deleted or inactive account, so the app can't name them in a correction.";
		const ADVICE = 'If the score is wrong, dispute the match instead.';
		const overrides = { teamB: team('b', deletedPlayer, kit) };

		it('says to dispute it instead when the match page offers Dispute', async () => {
			mocked.getMatch.mockResolvedValue(viewerMatch({}, overrides));
			await render(CorrectView, { code: code() });
			await expect.element(reason()).toHaveTextContent(`${HIDDEN} ${ADVICE}`);
		});

		for (const [label, match] of [
			['their dispute is used', viewerMatch({}, { ...overrides, canDispute: false })],
			["the player's team confirmed", viewerMatch({ a: true, decision: 'confirm' }, overrides)],
			['another player disputed it', viewerMatch({}, { ...overrides, status: 'disputed' })]
		] as const) {
			it(`gives no dispute advice when ${label}`, async () => {
				mocked.getMatch.mockResolvedValue(match);
				await render(CorrectView, { code: code() });
				await expect.element(reason()).toBeVisible();
				await expect.element(page.getByText(/dispute the match/)).not.toBeInTheDocument();
			});
		}
	});

	describe('a match an app sent', () => {
		const NOTE = "A match an app sent can't be corrected by its players.";
		const ADVICE = 'If the score is wrong, dispute the match instead.';
		const sentByApp = { name: 'Marigold Match Desk' };
		const reason = () => page.getByTestId('cannot-correct').getByRole('paragraph');

		for (const [label, match, text] of [
			['to dispute it while it waits on them', viewerMatch({}, { sentByApp }), `${NOTE} ${ADVICE}`],
			[
				'no more when their dispute is used',
				viewerMatch({}, { sentByApp, canDispute: false }),
				NOTE
			],
			['no more when it is disputed', viewerMatch({}, { sentByApp, status: 'disputed' }), NOTE],
			[
				'the same before the hidden player',
				viewerMatch({}, { sentByApp, teamB: team('b', deletedPlayer, kit) }),
				`${NOTE} ${ADVICE}`
			],
			[
				'only that it is confirmed, with no promise of a correction',
				viewerMatch({}, { sentByApp, status: 'confirmed' }),
				"This match is confirmed, so it can't be corrected."
			]
		] as const) {
			it(`says why it can't be corrected, and ${label}`, async () => {
				mocked.getMatch.mockResolvedValue(match);
				await render(CorrectView, { code: code() });
				await expect.element(reason()).toHaveTextContent(text);
				await expect
					.element(page.getByRole('button', { name: 'Save the correction' }))
					.not.toBeInTheDocument();
			});
		}
	});

	it('gives no dispute advice on a confirmed match when their one dispute is used', async () => {
		mocked.getMatch.mockResolvedValue(
			viewerMatch(
				{ a: true, b: true, decision: 'confirm' },
				{ status: 'confirmed', canDispute: false }
			)
		);
		await render(CorrectView, { code: code() });
		await expect.element(page.getByText(/^This match is confirmed/)).toBeVisible();
		await expect.element(page.getByText(/dispute the match/)).not.toBeInTheDocument();
	});

	describe('a match with an Event or a Club', () => {
		const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
		const CLUB = { code: 'C-TEST-0001', name: 'Test Court Club' };

		for (const status of ['pending', 'disputed'] as const) {
			it(`says only the event's organizer can change a ${status} event match`, async () => {
				mocked.getMatch.mockResolvedValue(viewerMatch({}, { status, event: EVENT, club: CLUB }));
				const screen = await render(CorrectView, { code: code() });
				await expect.element(page.getByText(CORRECT_EVENT_NOTE)).toBeVisible();
				await expect
					.element(page.getByRole('button', { name: 'Save the correction' }))
					.not.toBeInTheDocument();
				await expect
					.element(page.getByText(/has a deleted or inactive account/))
					.not.toBeInTheDocument();
				expect(screen.container.textContent).not.toContain('O-TEST-0001');
			});
		}

		// Any player in a match may correct it, whoever recorded it. The backend refuses a Club-only
		// match because it has a Club, so the reason says that. It points to a dispute only when the
		// status panel offers this player Dispute.
		const CLUB_REASON = "A match recorded for a club can't be corrected by its players.";
		const DISPUTE_INSTEAD = 'If the score is wrong, dispute the match instead.';
		const reason = () => page.getByTestId('cannot-correct').getByText(/club/);

		it('says a pending Club-only match cannot be corrected, and to dispute it instead', async () => {
			mocked.getMatch.mockResolvedValue(viewerMatch({}, { status: 'pending', club: CLUB }));
			await render(CorrectView, { code: code() });
			await expect.element(reason()).toHaveTextContent(`${CLUB_REASON} ${DISPUTE_INSTEAD}`);
			await expect
				.element(page.getByRole('button', { name: 'Save the correction' }))
				.not.toBeInTheDocument();
		});

		// The advice follows the status panel: only a viewer it offers Dispute to is told to dispute.
		for (const [label, viewer] of [
			['the viewer withdrew a dispute', { decision: 'withdraw' }],
			["the viewer's team confirmed", { a: true, decision: 'confirm' }]
		] as const) {
			it(`gives no dispute advice on a pending Club-only match when ${label}`, async () => {
				mocked.getMatch.mockResolvedValue(viewerMatch(viewer, { status: 'pending', club: CLUB }));
				await render(CorrectView, { code: code() });
				await expect.element(reason()).toHaveTextContent(CLUB_REASON);
				await expect.element(page.getByText(/dispute the match instead/)).not.toBeInTheDocument();
			});
		}

		it('says a disputed Club-only match cannot be corrected, with no dispute advice', async () => {
			mocked.getMatch.mockResolvedValue(viewerMatch({}, { status: 'disputed', club: CLUB }));
			await render(CorrectView, { code: code() });
			await expect.element(reason()).toHaveTextContent(CLUB_REASON);
			await expect.element(page.getByText(/dispute the match instead/)).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Save the correction' }))
				.not.toBeInTheDocument();
		});

		it('gives the event reason before the hidden-player one', async () => {
			mocked.getMatch.mockResolvedValue(
				viewerMatch({}, { event: EVENT, teamB: team('b', deletedPlayer, kit) })
			);
			await render(CorrectView, { code: code() });
			await expect.element(page.getByText(CORRECT_EVENT_NOTE)).toBeVisible();
			await expect
				.element(page.getByText(/has a deleted or inactive account/))
				.not.toBeInTheDocument();
		});

		it('names no organizer in either reason', () => {
			for (const note of [CORRECT_EVENT_NOTE, CORRECT_CLUB_NOTE]) {
				expect(note).not.toMatch(/O-TEST|Larkspur/);
				expect(note).not.toContain('—');
			}
		});
	});

	it('says so when the match is not hers or not there', async () => {
		mocked.getMatch.mockRejectedValue(
			new AppError({
				kind: 'not_found',
				status: 404,
				code: 'not_found',
				message: 'Not found.',
				fields: {}
			})
		);
		await render(CorrectView, { code: code() });
		await expect.element(page.getByText(/We couldn't find this match/)).toBeVisible();
	});

	it('offers to try again when the read fails', async () => {
		mocked.getMatch.mockRejectedValueOnce(
			new AppError({ kind: 'server', status: 500, code: 'error', message: 'No.', fields: {} })
		);
		await render(CorrectView, { code: code() });
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByRole('button', { name: 'Save the correction' })).toBeVisible();
	});

	it('keeps her own side first when she played on team B', async () => {
		mocked.getMatch.mockResolvedValue(
			viewerMatch(
				{},
				{ teamA: team('a', oren), teamB: team('b', tamsin), format: 'singles', viewerSide: 'b' }
			)
		);
		await render(CorrectView, { code: code() });
		await expect.element(page.getByLabelText("Game 1, your team's points")).toHaveValue('7');
	});
});
