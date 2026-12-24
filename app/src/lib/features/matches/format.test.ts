import { describe, expect, it } from 'vitest';
import type { Match, MatchStatus } from '#lib/domain/index.js';
import {
	STATUS_LABELS,
	formatDate,
	formatDayMonth,
	formatLongDate,
	formatShortDate,
	matchCountLabel,
	matchHeadline,
	matchTag,
	matchTitle,
	pageFromSearch,
	matchSubtitle,
	ratingChangeLabel,
	ratingLine,
	rangeLabel,
	resultWord,
	rowLabel,
	rowPlayers,
	rowTeamNames,
	sentBy,
	scoreLine,
	scoringName,
	sideScores,
	teamNames,
	viewpoint,
	wonTag
} from './format.js';
import {
	BEA,
	TAMSIN,
	bea,
	kit,
	games,
	oren,
	deletedPlayer,
	sampleMatch,
	tamsin,
	team,
	viewerMatch
} from './testing.js';

describe('dates', () => {
	it('writes a short and a long date, whatever the time zone', () => {
		expect(formatDate('2026-11-14')).toBe('14 Nov 2026');
		expect(formatLongDate('2026-11-14')).toBe('Saturday 14 November 2026');
		expect(formatDate('2026-01-01')).toBe('1 Jan 2026');
		expect(formatLongDate('2026-12-31')).toBe('Thursday 31 December 2026');
	});

	it('gives back text that is not a date', () => {
		expect(formatDate('soon')).toBe('soon');
		expect(formatLongDate('2026-02-31')).toBe('2026-02-31');
	});
});

describe('scoreLine', () => {
	const match = sampleMatch();

	it('joins the games with commas and hyphens, team A first', () => {
		expect(scoreLine(match)).toBe('11-7, 9-11, 11-4');
	});

	it('reads from the other side when asked', () => {
		expect(scoreLine(match, 'b')).toBe('7-11, 11-9, 4-11');
	});

	it('has no em dash or en dash', () => {
		expect(scoreLine(match)).not.toMatch(/[–—]/);
	});
});

describe('per-side helpers', () => {
	const match = sampleMatch();

	it('lists points and which games a side won', () => {
		expect(sideScores(match, 'a')).toEqual([
			{ points: 11, won: true },
			{ points: 9, won: false },
			{ points: 11, won: true }
		]);
		expect(sideScores(match, 'b').map((s) => s.won)).toEqual([false, true, false]);
	});

	it('tags the winner with the games won and lost', () => {
		expect(wonTag(match, 'a')).toBe('Won 2–1');
		expect(wonTag(match, 'b')).toBe('Won 1–2');
	});
});

describe('teamNames', () => {
	it('joins names, and marks the player', () => {
		expect(teamNames(team('a', tamsin, oren))).toBe('Tamsin Vale and Oren Quill');
		expect(teamNames(team('a', tamsin, oren), TAMSIN)).toBe('Tamsin Vale (you) and Oren Quill');
		expect(teamNames(team('b', bea))).toBe('Bea Marlowe');
	});

	it('shows a hidden player as "Deleted player"', () => {
		expect(teamNames(team('b', deletedPlayer, bea), TAMSIN)).toBe('Deleted player and Bea Marlowe');
	});

	it('does not mark a hidden player as you', () => {
		expect(teamNames(team('a', deletedPlayer), null)).toBe('Deleted player');
	});
});

describe('titles and labels', () => {
	it('names the format and the games', () => {
		expect(matchTitle({ format: 'doubles', bestOf: 3 })).toBe('Doubles, best of 3');
		expect(matchTitle({ format: 'singles', bestOf: 1 })).toBe('Singles, 1 game');
		expect(matchTitle({ format: 'singles', bestOf: 5 })).toBe('Singles, best of 5');
	});

	it('names the scoring and the statuses', () => {
		expect(scoringName('side_out')).toBe('Side-out');
		expect(scoringName('rally')).toBe('Rally');
		expect(STATUS_LABELS).toEqual({
			pending: 'Pending',
			confirmed: 'Confirmed',
			disputed: 'Disputed',
			voided: 'Voided'
		});
	});

	it('counts matches', () => {
		expect(matchCountLabel(1)).toBe('1 match');
		expect(matchCountLabel(47)).toBe('47 matches');
	});
});

describe('rangeLabel', () => {
	it('writes "1–20 of 47" with an en dash', () => {
		expect(rangeLabel(0, 20, 47)).toBe('1–20 of 47');
		expect(rangeLabel(40, 7, 47)).toBe('41–47 of 47');
		expect(rangeLabel(0, 0, 0)).toBe('0 of 0');
	});
});

describe('pageFromSearch', () => {
	it('reads ?page, and falls back to 1', () => {
		expect(pageFromSearch(new URLSearchParams('page=3'))).toBe(3);
		expect(pageFromSearch(new URLSearchParams(''))).toBe(1);
		for (const bad of ['0', '-2', 'x', '1.5', '', '99999999']) {
			expect(pageFromSearch(new URLSearchParams({ page: bad })), bad).toBe(1);
		}
	});
});

describe('matchHeadline', () => {
	it('reads the result from the player’s side', () => {
		expect(matchHeadline(sampleMatch({ viewerSide: 'a' }), TAMSIN)).toBe(
			'You and Oren Quill beat Bea Marlowe and Kit Ashdown'
		);
		expect(matchHeadline(sampleMatch({ viewerSide: 'b' }), BEA)).toBe(
			'You and Kit Ashdown lost to Tamsin Vale and Oren Quill'
		);
	});

	it('reads the one tag at the end, as the row shows it', () => {
		expect(rowLabel(sampleMatch({ status: 'confirmed' }), TAMSIN)).toMatch(/ Confirmed\.$/);
		const held = sampleMatch({ status: 'confirmed', viewerSide: 'a', viewerState: 'on-hold' });
		expect(rowLabel(held, TAMSIN)).toMatch(/ On hold\.$/);
		expect(rowLabel(viewerMatch(), TAMSIN)).toMatch(/ Needs your confirmation\. Not rated\.$/);
	});

	it('ends with the rating line, when there is one', () => {
		const rated = viewerMatch(
			{},
			{
				status: 'confirmed',
				ratingChange: { delta: 0.04, provisional: false, demonstration: true }
			}
		);
		expect(rowLabel(rated, TAMSIN)).toMatch(/ Confirmed\. Rating \+0\.04\.$/);
		expect(rowLabel({ ...rated, ratingChange: null }, TAMSIN)).toMatch(
			/ Confirmed\. Rating change not available\.$/
		);
		expect(rowLabel(viewerMatch({}, { status: 'confirmed' }), TAMSIN)).toMatch(/ Confirmed\.$/);
	});

	it('says "played" while there is no winner', () => {
		const match = sampleMatch({ games: games([11, 7]), viewerSide: 'a' });
		expect(matchHeadline(match, TAMSIN)).toBe(
			'You and Oren Quill played Bea Marlowe and Kit Ashdown'
		);
	});
});

describe('rowLabel and viewpoint', () => {
	it('reads from the player’s own team', () => {
		const match = sampleMatch({ viewerSide: 'a' });
		const beasMatch = sampleMatch({ viewerSide: 'b' });
		expect(viewpoint(match)).toBe('a');
		expect(viewpoint(beasMatch)).toBe('b');
		expect(rowLabel(match, TAMSIN)).toBe(
			'14 Nov 2026, Doubles, best of 3. Tamsin Vale (you) and Oren Quill beat Bea Marlowe and Kit Ashdown, 11-7, 9-11, 11-4. Pending. Not rated.'
		);
		expect(rowLabel(beasMatch, BEA)).toBe(
			'14 Nov 2026, Doubles, best of 3. Bea Marlowe (you) and Kit Ashdown lost to Tamsin Vale and Oren Quill, 7-11, 11-9, 4-11. Pending. Not rated.'
		);
	});

	it('says "played" while there is no winner', () => {
		const match = sampleMatch({ games: games([11, 7]), bestOf: 3, status: 'confirmed' });
		expect(rowLabel(match, TAMSIN)).toContain('Tamsin Vale (you) and Oren Quill played ');
	});

	it("reads the side from the API's viewerSide, not from the codes", () => {
		// TAMSIN is on team A, but the API says the viewer is on side B.
		const match = sampleMatch({ viewerSide: 'b' });
		expect(viewpoint(match)).toBe('b');
		expect(rowLabel(match, TAMSIN)).toContain('Bea Marlowe and Kit Ashdown lost to');
	});

	it('falls back to team A for someone who did not play', () => {
		expect(viewpoint(sampleMatch())).toBe('a');
	});
});

describe('rowTeamNames', () => {
	it('writes "You" for the player and joins with an ampersand, as the mockups do', () => {
		expect(rowTeamNames(team('a', tamsin, oren), TAMSIN)).toBe('You & Oren Quill');
		expect(rowTeamNames(team('b', bea, kit), TAMSIN)).toBe('Bea Marlowe & Kit Ashdown');
		expect(rowTeamNames(team('b', bea), null)).toBe('Bea Marlowe');
	});
});

describe('formatDayMonth', () => {
	it('has the day and month only', () => {
		expect(formatDayMonth('2026-11-14')).toBe('14 Nov');
		expect(formatDayMonth('nope')).toBe('nope');
	});
});

describe('formatShortDate', () => {
	it('has the weekday and no year', () => {
		expect(formatShortDate('2026-11-14')).toBe('Sat 14 Nov');
		expect(formatShortDate('nope')).toBe('nope');
	});
});

describe('matchTag', () => {
	const tag = (overrides: Parameters<typeof sampleMatch>[0]) => {
		const { label, tone } = matchTag(sampleMatch({ viewerSide: 'a', ...overrides }));
		return `${label}:${tone}`;
	};

	it('says where a held match stands for a member who did not play', () => {
		const held = (status: MatchStatus, vouched: boolean) => {
			const match = sampleMatch({ status });
			expect(rowLabel(match, null, { vouched })).toContain(matchTag(match, { vouched }).label);
			return matchTag(match, { vouched });
		};
		for (const status of ['confirmed', 'pending'] as const) {
			expect(held(status, false)).toEqual({ label: 'Needs your vouch', tone: 'action' });
			expect(held(status, true)).toEqual({ label: 'On hold', tone: 'held' });
		}
		// Disputed and Voided come before a hold, as in the backend's order of states.
		expect(held('disputed', false)).toEqual({ label: 'Disputed', tone: 'disputed' });
		expect(held('voided', false)).toEqual({ label: 'Voided', tone: 'voided' });
	});

	it("reads a player's own state, whatever the app knows of the hold", () => {
		const match = viewerMatch({ a: true, b: true }, { status: 'confirmed' });
		expect(matchTag(match, { vouched: false })).toEqual(matchTag(match));
	});

	it('asks for a confirmation on a pending match that needs the player', () => {
		expect(tag({ viewerState: 'needs-you', confirmedBySide: { a: false, b: true } })).toBe(
			'Needs your confirmation:action'
		);
	});

	it('asks for a vouch on a held match that needs the player', () => {
		expect(tag({ status: 'confirmed', viewerState: 'needs-you' })).toBe('Needs your vouch:action');
	});

	it('asks for a confirmation on a confirmed report her team has not confirmed', () => {
		const report = {
			status: 'confirmed',
			viewerState: 'needs-you',
			confirmedBySide: { a: false, b: true }
		} as const;
		expect(tag(report)).toBe('Needs your confirmation:action');
		// Held, with her team's confirmation: only the vouch is left.
		expect(tag({ ...report, confirmedBySide: { a: true, b: true } })).toBe(
			'Needs your vouch:action'
		);
		// An Event, a Club or an app vouches for the result, so there is nothing to confirm.
		for (const source of [
			{ event: { code: 'E-TEST-0001', name: 'Test League', organizer: 'O-TEST-0001' } },
			{ club: { code: 'C-TEST-0001', name: 'Test Court Club' } },
			{ sentByApp: { name: 'Marigold Match Desk' } }
		]) {
			expect(tag({ ...report, ...source })).toBe('Needs your vouch:action');
		}
		// A backend older than backend#664 says confirmed.
		expect(tag({ ...report, viewerState: 'confirmed' })).toBe('Confirmed:confirmed');
	});

	it('names each other state once', () => {
		expect(tag({ viewerState: 'waiting', confirmedBySide: { a: true, b: false } })).toBe(
			'Waiting for the other team:waiting'
		);
		expect(tag({ status: 'confirmed', viewerState: 'on-hold' })).toBe('On hold:held');
		expect(tag({ status: 'disputed', viewerState: 'disputed' })).toBe('Disputed:disputed');
		expect(tag({ status: 'confirmed', viewerState: 'confirmed' })).toBe('Confirmed:confirmed');
		expect(tag({ status: 'voided', viewerState: 'voided' })).toBe('Voided:voided');
	});

	it('is the match status for someone who did not play', () => {
		expect(tag({ viewerSide: null, viewerState: null })).toBe('Pending:pending');
		expect(tag({ status: 'confirmed', viewerSide: null, viewerState: null })).toBe(
			'Confirmed:confirmed'
		);
		expect(tag({ status: 'disputed', viewerSide: null, viewerState: null })).toBe(
			'Disputed:disputed'
		);
		expect(tag({ status: 'voided', viewerSide: null, viewerState: null })).toBe('Voided:voided');
	});
});

describe('rowPlayers', () => {
	it('names the partner and the opponents in doubles', () => {
		expect(rowPlayers(viewerMatch(), TAMSIN)).toBe('With Oren Quill vs Bea Marlowe & Kit Ashdown');
		expect(rowPlayers(sampleMatch({ viewerSide: 'b' }), BEA)).toBe(
			'With Kit Ashdown vs Tamsin Vale & Oren Quill'
		);
	});

	it('names the opponent in singles', () => {
		const singles = sampleMatch({
			format: 'singles',
			viewerSide: 'a',
			teamA: team('a', tamsin),
			teamB: team('b', bea)
		});
		expect(rowPlayers(singles, TAMSIN)).toBe('Vs Bea Marlowe');
	});

	it('says "Deleted player" for a hidden player', () => {
		const match = viewerMatch({}, { teamB: team('b', deletedPlayer, kit) });
		expect(rowPlayers(match, TAMSIN)).toBe('With Oren Quill vs Deleted player & Kit Ashdown');
		const partner = viewerMatch({}, { teamA: team('a', tamsin, deletedPlayer) });
		expect(rowPlayers(partner, TAMSIN)).toBe('With Deleted player vs Bea Marlowe & Kit Ashdown');
	});

	it('names both teams for someone who did not play', () => {
		expect(rowPlayers(sampleMatch(), TAMSIN)).toBe(
			'Tamsin Vale & Oren Quill vs Bea Marlowe & Kit Ashdown'
		);
	});
});

describe('resultWord', () => {
	it('says Won or Lost from her side, and nothing without a side or a winner', () => {
		expect(resultWord(viewerMatch())).toBe('Won');
		expect(resultWord(sampleMatch({ viewerSide: 'b' }))).toBe('Lost');
		expect(resultWord(sampleMatch())).toBeNull();
		expect(resultWord(viewerMatch({}, { games: games([11, 7]) }))).toBeNull();
	});
});

describe('matchSubtitle', () => {
	it('gives the format and the short date', () => {
		expect(matchSubtitle(sampleMatch({ format: 'doubles', playedOn: '2026-11-07' }))).toBe(
			'Doubles · Sat 7 Nov'
		);
		expect(matchSubtitle(sampleMatch({ format: 'singles', playedOn: '2026-11-08' }))).toBe(
			'Singles · Sun 8 Nov'
		);
	});
});

describe('ratingChangeLabel', () => {
	it('signs the change as sent, with a true minus sign', () => {
		expect(ratingChangeLabel(0.04)).toBe('Rating +0.04');
		expect(ratingChangeLabel(-0.03)).toBe('Rating \u22120.03');
	});

	it('says there was no change only for exactly 0', () => {
		expect(ratingChangeLabel(0)).toBe('No rating change');
		expect(ratingChangeLabel(-0)).toBe('No rating change');
	});

	it('says a change is under 0.01 when two decimals would read 0.00', () => {
		expect(ratingChangeLabel(0.004)).toBe('Rating change under 0.01');
		expect(ratingChangeLabel(-0.004)).toBe('Rating change under 0.01');
		// The first change that rounds to 0.01 is written as one.
		expect(ratingChangeLabel(0.006)).toBe('Rating +0.01');
	});
});

describe('ratingLine', () => {
	const sent = (delta: number) => ({ delta, provisional: false, demonstration: true });
	const own = (status: MatchStatus, ratingChange?: Match['ratingChange']) =>
		viewerMatch({}, ratingChange === undefined ? { status } : { status, ratingChange });
	const unrated = ['pending', 'disputed', 'voided'] as const;

	it('gives the change as sent, with its words', () => {
		expect(ratingLine(own('confirmed', sent(0.04)))).toEqual({ text: 'Rating +0.04', delta: 0.04 });
		expect(ratingLine(own('confirmed', sent(-0.03)))).toEqual({
			text: 'Rating \u22120.03',
			delta: -0.03
		});
		expect(ratingLine(own('confirmed', sent(0)))).toEqual({ text: 'No rating change', delta: 0 });
		expect(ratingLine(own('confirmed', sent(0.004)))).toEqual({
			text: 'Rating change under 0.01',
			delta: 0.004
		});
	});

	it('says that a confirmed match with a null change has none available', () => {
		expect(ratingLine(own('confirmed', null))).toEqual({
			text: 'Rating change not available',
			delta: null
		});
	});

	it('says nothing on a confirmed match when the backend sent no field', () => {
		expect(ratingLine(own('confirmed'))).toBeNull();
	});

	it.each(unrated)('says Not rated on a %s match, sent null or not sent', (status) => {
		expect(ratingLine(own(status, null))).toEqual({ text: 'Not rated', delta: null });
		expect(ratingLine(own(status))).toEqual({ text: 'Not rated', delta: null });
	});

	it('says nothing to someone who did not play in the match', () => {
		for (const status of ['confirmed', ...unrated] as const) {
			for (const ratingChange of [sent(0.04), null]) {
				expect(ratingLine(sampleMatch({ status, ratingChange }))).toBeNull();
			}
		}
	});

	it('is the line of the player on the side it is given, whatever the viewer has to do with it', () => {
		const theirs = { status: 'confirmed', ratingChange: sent(-0.02) } as const;
		for (const match of [sampleMatch(theirs), viewerMatch({}, theirs)]) {
			for (const side of ['a', 'b'] as const) {
				expect(ratingLine(match, side)).toEqual({ text: 'Rating \u22120.02', delta: -0.02 });
			}
		}
		expect(ratingLine(sampleMatch({ status: 'confirmed', ratingChange: null }), 'b')).toEqual({
			text: 'Rating change not available',
			delta: null
		});
		expect(ratingLine(sampleMatch({ status: 'confirmed' }), 'b')).toBeNull();
	});

	it('says nothing for a player in neither team, also when the viewer played', () => {
		expect(ratingLine(own('confirmed', sent(0.04)), null)).toBeNull();
	});
});

describe('sentBy', () => {
	const by = (name: string) => sentBy(sampleMatch({ sentByApp: { name } }));

	it('is null for a match no app sent', () => {
		expect(sentBy(sampleMatch())).toBeNull();
	});

	it('names the app, for Details and for a row', () => {
		expect(by('Marigold Match Desk')).toEqual({
			name: 'Marigold Match Desk',
			line: 'Sent by Marigold Match Desk'
		});
		expect(by('  Marigold  ')).toEqual({ name: 'Marigold', line: 'Sent by Marigold' });
	});

	it('says an app when the name is empty or blank', () => {
		for (const name of ['', '   ', '\u00a0\n']) {
			expect(by(name)).toEqual({ name: 'An app', line: 'Sent by an app' });
		}
	});
});
