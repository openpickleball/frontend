import { describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { buildCode, parsePlayerCode } from './codes';
import {
	MappingError,
	toGame,
	toHold,
	toHoldPage,
	toMatch,
	toMatchPage,
	toPlayer
} from './mappers';
import { isPending, winner } from './models';

type MatchDto = components['schemas']['MatchOut'];

const samCode = buildCode('player', 'SAM1111');
const alexCode = buildCode('player', 'AJX1111');
const robinCode = buildCode('player', 'RBN1111');
const matchCode = buildCode('match', 'MAT11111111');

function dto(overrides: Partial<MatchDto> = {}): MatchDto {
	return {
		code: matchCode,
		my_team: null,
		my_decision: 'none',
		another_match: false,
		confirmed_by_team: null,
		created_at: '2026-11-14T18:00:00Z',
		status: 'pending',
		format: 'doubles',
		played_on: '2026-11-14',
		best_of: 3,
		scoring_type: 'side_out',
		game_target: 11,
		win_by: 2,
		score_cap: null,
		team_a: [
			{ code: samCode, display_name: 'Sam Example' },
			{ code: alexCode, display_name: 'Alex Example' }
		],
		team_b: [
			{ code: robinCode, display_name: 'Robin Example' },
			{ code: null, display_name: 'Deleted player' }
		],
		games: [
			{ number: 1, team_a: 11, team_b: 7 },
			{ number: 2, team_a: 9, team_b: 11 },
			{ number: 3, team_a: 11, team_b: 4 }
		],
		event: null,
		club: null,
		sent_by_app: null,
		void_dispute: null,
		viewer_state: null,
		can_dispute: false,
		can_withdraw_dispute: false,
		...overrides
	};
}

describe('toPlayer', () => {
	it('parses the code and renames the name', () => {
		const loose = samCode.toLowerCase().replaceAll('-', '');
		expect(toPlayer({ code: loose, display_name: 'Sam' })).toEqual({
			code: samCode,
			displayName: 'Sam'
		});
	});

	it.each(['Deleted player', 'Inactive player'])(
		'keeps the name "%s" as sent for a player with no code',
		(name) => {
			expect(toPlayer({ code: null, display_name: name })).toEqual({
				code: null,
				displayName: name
			});
		}
	);

	it('throws a MappingError for a code that is not an OPEN Code', () => {
		expect(() => toPlayer({ code: 'P-AAAA-AAAA', display_name: 'X' })).toThrow(MappingError);
		expect(() => toPlayer({ code: 'nonsense', display_name: 'X' })).toThrow(MappingError);
	});

	it('does not put the bad code in the error message', () => {
		expect(() => toPlayer({ code: 'P-AAAA-AAAA', display_name: 'X' })).toThrow(/invalid OPEN Code/);
		try {
			toPlayer({ code: 'P-AAAA-AAAA', display_name: 'X' });
		} catch (error) {
			expect((error as Error).message).not.toContain('AAAA');
		}
	});
});

describe('toGame', () => {
	it('renames the scores', () => {
		expect(toGame({ number: 2, team_a: 9, team_b: 11 })).toEqual({
			number: 2,
			teamA: 9,
			teamB: 11
		});
	});
});

describe('toMatch', () => {
	it('maps my_team A to side a', () => {
		expect(toMatch(dto({ my_team: 'A' })).viewerSide).toBe('a');
	});

	it('carries the viewer fields through', () => {
		const match = toMatch(
			dto({
				my_team: 'B',
				my_decision: 'dispute',
				confirmed_by_team: { a: true, b: false }
			})
		);
		expect(match).toMatchObject({
			viewerSide: 'b',
			viewerDecision: 'dispute',
			confirmedBySide: { a: true, b: false },
			createdAt: '2026-11-14T18:00:00Z'
		});
		expect(toMatch(dto()).viewerSide).toBeNull();
	});

	it('keeps the viewer state, or null for someone who did not play', () => {
		expect(toMatch(dto({ my_team: 'A', viewer_state: 'on-hold' })).viewerState).toBe('on-hold');
		expect(toMatch(dto()).viewerState).toBeNull();
	});

	it('carries a withdrawn dispute through as withdraw', () => {
		expect(toMatch(dto({ my_team: 'A', my_decision: 'withdraw' })).viewerDecision).toBe('withdraw');
	});

	it('keeps that the reporter called it another match', () => {
		expect(toMatch(dto({ another_match: true })).anotherMatch).toBe(true);
		expect(toMatch(dto()).anotherMatch).toBe(false);
	});

	it("carries the API's two dispute answers through, whatever the latest decision", () => {
		const settled = toMatch(dto({ my_team: 'A', my_decision: 'dispute', status: 'disputed' }));
		expect(settled).toMatchObject({ canDispute: false, canWithdrawDispute: false });
		expect(toMatch(dto({ can_dispute: true }))).toMatchObject({
			canDispute: true,
			canWithdrawDispute: false
		});
		expect(toMatch(dto({ can_withdraw_dispute: true }))).toMatchObject({
			canDispute: false,
			canWithdrawDispute: true
		});
	});

	it('keeps the app that sent a match, with an empty name too, and null for none', () => {
		const sent = toMatch(dto({ sent_by_app: { name: 'Marigold Match Desk' } }));
		expect(sent.sentByApp).toEqual({ name: 'Marigold Match Desk' });
		expect(toMatch(dto({ sent_by_app: { name: '' } })).sentByApp).toEqual({ name: '' });
		expect(toMatch(dto()).sentByApp).toBeNull();
	});

	it('renames every field and parses the codes', () => {
		const match = toMatch(dto());
		expect(match.code).toBe(matchCode);
		expect(match).toMatchObject({
			status: 'pending',
			format: 'doubles',
			playedOn: '2026-11-14',
			bestOf: 3,
			scoringType: 'side_out',
			gameTarget: 11
		});
		expect(match.teamA.side).toBe('a');
		expect(match.teamB.side).toBe('b');
		expect(match.teamA.players.map((p) => p.displayName)).toEqual(['Sam Example', 'Alex Example']);
		expect(match.games).toEqual([
			{ number: 1, teamA: 11, teamB: 7 },
			{ number: 2, teamA: 9, teamB: 11 },
			{ number: 3, teamA: 11, teamB: 4 }
		]);
	});

	it('shows a hidden player by the name the API sends', () => {
		const match = toMatch(dto());
		expect(match.teamB.players[1]).toEqual({ code: null, displayName: 'Deleted player' });
	});

	it('works with the derived helpers', () => {
		const match = toMatch(dto());
		const sam = parsePlayerCode(samCode);
		if (!sam.ok) throw new Error('fixture');
		expect(isPending(match)).toBe(true);
		expect(winner(match)).toBe('a');
	});

	it('maps a singles match in every status', () => {
		for (const status of ['pending', 'confirmed', 'disputed', 'voided'] as const) {
			const match = toMatch(
				dto({
					status,
					format: 'singles',
					team_a: [{ code: samCode, display_name: 'Sam' }],
					team_b: [{ code: robinCode, display_name: 'Robin' }],
					games: [{ number: 1, team_a: 11, team_b: 3 }],
					best_of: 1
				})
			);
			expect(match.status).toBe(status);
			expect(match.teamA.players).toHaveLength(1);
		}
	});

	it('maps a match with neither an Event nor a Club to nulls', () => {
		const match = toMatch(dto());
		expect(match.event).toBeNull();
		expect(match.club).toBeNull();
	});

	it('maps the Event: its code, name and organizer code', () => {
		const match = toMatch(
			dto({ event: { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' } })
		);
		expect(match.event).toEqual({
			code: 'E-TEST-0001',
			name: 'Test Winter League',
			organizer: 'O-TEST-0001'
		});
		expect(match.club).toBeNull();
	});

	it('maps a Club-only match', () => {
		const match = toMatch(dto({ club: { code: 'C-TEST-0001', name: 'Test Court Club' } }));
		expect(match.club).toEqual({ code: 'C-TEST-0001', name: 'Test Court Club' });
		expect(match.event).toBeNull();
	});

	it('maps a match with both an Event and a Club', () => {
		const match = toMatch(
			dto({
				event: { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' },
				club: { code: 'C-TEST-0001', name: 'Test Court Club' }
			})
		);
		expect(match.event?.name).toBe('Test Winter League');
		expect(match.club?.name).toBe('Test Court Club');
	});

	it('copies only the named fields of the Event and the Club', () => {
		const event = {
			code: 'E-TEST-0001',
			name: 'Test Winter League',
			organizer: 'O-TEST-0001',
			organizer_name: 'Someone Real'
		};
		const club = { code: 'C-TEST-0001', name: 'Test Court Club', extra: 'Not kept' };
		const match = toMatch(dto({ event, club }));
		expect(Object.keys(match.event ?? {}).sort()).toEqual(['code', 'name', 'organizer']);
		expect(Object.keys(match.club ?? {}).sort()).toEqual(['code', 'name']);
		expect(JSON.stringify(match)).not.toContain('Someone');
	});

	it('throws a MappingError for a bad match code', () => {
		expect(() => toMatch(dto({ code: 'M-AAAA-AAAA-AAAA' }))).toThrow(MappingError);
	});

	it('throws a MappingError for a bad player code inside a team', () => {
		expect(() => toMatch(dto({ team_a: [{ code: 'P-ZZZZ-ZZZZ', display_name: 'X' }] }))).toThrow(
			MappingError
		);
	});
});

describe('toMatch rating change', () => {
	it('carries the change `GET me/matches` sends, and null when the match does not count', () => {
		const change = { delta: -0.03, demonstration: true as const, provisional: false };
		expect(toMatch({ ...dto(), rating_change: change }).ratingChange).toEqual({
			delta: -0.03,
			provisional: false,
			demonstration: true
		});
		expect(toMatch({ ...dto(), rating_change: null }).ratingChange).toBeNull();
	});

	it('leaves it out for a match from any other list', () => {
		expect('ratingChange' in toMatch(dto())).toBe(false);
	});
});

describe('toMatch rating change explanation', () => {
	it('carries the text `GET matches/{code}` sends, as sent, and null', () => {
		const page = { ...dto(), rating_change: null };
		const text = 'Two  sentences. As sent.';
		expect(toMatch({ ...page, rating_change_explanation: text }).ratingExplanation).toBe(text);
		expect(toMatch({ ...page, rating_change_explanation: null }).ratingExplanation).toBeNull();
	});

	it('leaves it out for a row of a list, or an older backend', () => {
		expect('ratingExplanation' in toMatch({ ...dto(), rating_change: null })).toBe(false);
	});
});

describe("toMatch, the dispute of an organizer's void", () => {
	it('keeps null when the match has none', () => {
		expect(toMatch(dto({ status: 'voided' })).voidDispute).toBeNull();
	});

	it('renames its fields and keeps its days as the API sent them', () => {
		const match = toMatch(
			dto({
				status: 'voided',
				void_dispute: {
					open: true,
					ends_on: '2027-01-11',
					can_dispute_until: '2027-01-10',
					my_dispute: 'withdrawn',
					outcome: null
				}
			})
		);
		expect(match.voidDispute).toEqual({
			open: true,
			endsOn: '2027-01-11',
			canDisputeUntil: '2027-01-10',
			mine: 'withdrawn',
			outcome: null
		});
	});
});

describe('toMatchPage', () => {
	it('maps the items and keeps the count', () => {
		const page = toMatchPage({ items: [dto(), dto({ status: 'confirmed' })], count: 47 });
		expect(page.count).toBe(47);
		expect(page.items.map((m) => m.status)).toEqual(['pending', 'confirmed']);
	});

	it('maps an empty page', () => {
		expect(toMatchPage({ items: [], count: 0 })).toEqual({ items: [], count: 0 });
	});
});

describe('toHold', () => {
	it('maps the match and keeps vouched', () => {
		const hold = toHold({ match: dto({ status: 'confirmed', my_team: 'B' }), vouched: true });
		expect(hold.vouched).toBe(true);
		expect(hold.match).toMatchObject({ code: matchCode, status: 'confirmed', viewerSide: 'b' });
	});

	it('maps a hold not vouched for yet, as an organizer sees it', () => {
		const hold = toHold({ match: dto(), vouched: false });
		expect(hold).toMatchObject({ vouched: false, match: { viewerSide: null } });
	});

	it('throws a MappingError for a bad match code', () => {
		expect(() => toHold({ match: dto({ code: 'M-AAAA-AAAA-AAAA' }), vouched: false })).toThrow(
			MappingError
		);
	});
});

describe('toHoldPage', () => {
	it('maps the items and keeps the count', () => {
		const page = toHoldPage({
			items: [
				{ match: dto(), vouched: false },
				{ match: dto({ status: 'confirmed' }), vouched: true }
			],
			count: 3
		});
		expect(page.count).toBe(3);
		expect(page.items.map((h) => [h.match.status, h.vouched])).toEqual([
			['pending', false],
			['confirmed', true]
		]);
	});
});
