import { describe, expect, it } from 'vitest';
import {
	CORRECT_AFTER_DISPUTE,
	CORRECT_APP_NOTE,
	CORRECT_CLUB_NOTE,
	CORRECT_EVENT_NOTE,
	CORRECT_HIDDEN_NOTE,
	DISPUTE_ENDS,
	DISPUTE_ENDS_EVENT
} from './status.js';
import {
	cannotCorrectReason,
	confirmedText,
	disputedText,
	fixSentText,
	matchWords,
	ownGames,
	simpleCheckable,
	simpleNoStep
} from './simple-check.js';
import {
	BEA,
	TAMSIN,
	bea,
	deletedPlayer,
	games,
	kit,
	tamsin,
	team,
	viewerMatch
} from './testing.js';

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const CLUB = { code: 'C-TEST-0001', name: 'Test Court Club' };

/** A pending singles match, Tamsin against Bea, from Tamsin's side. */
const singles = (overrides = {}) =>
	viewerMatch(
		{ b: true },
		{
			format: 'singles',
			teamA: team('a', tamsin),
			teamB: team('b', bea),
			games: games([11, 6], [8, 11], [9, 11]),
			...overrides
		}
	);

describe('simpleCheckable', () => {
	it('is true for a pending match that asks the player to confirm the score', () => {
		expect(simpleCheckable(viewerMatch({ b: true }))).toBe(true);
	});

	it('is true for a confirmed report that waits for the player team', () => {
		const match = viewerMatch(
			{ b: true },
			{ status: 'confirmed', viewerState: 'needs-you', sentByApp: null }
		);
		expect(simpleCheckable(match)).toBe(true);
	});

	it('is false for a held match, whatever it asks', () => {
		expect(simpleCheckable(viewerMatch({ b: true }), { vouched: false })).toBe(false);
		expect(simpleCheckable(viewerMatch({ b: true }), { vouched: true })).toBe(false);
	});

	it('is false for every match that asks no confirm of the player', () => {
		for (const match of [
			viewerMatch({ a: true }),
			viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed' }),
			viewerMatch({ decision: 'dispute' }, { status: 'disputed' }),
			viewerMatch({}, { status: 'voided' }),
			viewerMatch({ b: true }, { viewerSide: null, confirmedBySide: null, viewerState: null })
		]) {
			expect(simpleCheckable(match)).toBe(false);
		}
	});
});

describe('simpleNoStep', () => {
	it('asks what is wrong when the player may correct and dispute', () => {
		expect(simpleNoStep(viewerMatch({ b: true }))).toBe('wrong');
	});

	it('goes to the dispute when the player may not correct', () => {
		expect(simpleNoStep(viewerMatch({ b: true }, { event: EVENT }))).toBe('dispute');
	});

	it('goes to the fix when the player may correct but not dispute', () => {
		expect(simpleNoStep(viewerMatch({ b: true }, { canDispute: false }))).toBe('fix');
	});

	it('offers nothing when the player may do neither', () => {
		expect(simpleNoStep(viewerMatch({ b: true }, { event: EVENT, canDispute: false }))).toBe(null);
	});
});

describe('matchWords', () => {
	it('says a doubles match in words from the player side', () => {
		const words = matchWords(viewerMatch({ b: true }), TAMSIN);
		expect(words.heading).toBe('Doubles. Saturday 14 November 2026.');
		expect(words.teams).toEqual([
			{ label: 'Your team', names: 'You and Oren Quill' },
			{ label: 'Other team', names: 'Bea Marlowe and Kit Ashdown' }
		]);
		expect(words.games).toEqual([
			'Game 1: your team 11, other team 7',
			'Game 2: your team 9, other team 11',
			'Game 3: your team 11, other team 4'
		]);
		expect(words.result).toBe('Your team won, 2 games to 1.');
	});

	it('turns the match round for a player on the second team', () => {
		const match = viewerMatch(
			{ a: true },
			{ viewerSide: 'b', confirmedBySide: { a: true, b: false }, viewerState: 'needs-you' }
		);
		const words = matchWords(match, BEA);
		expect(words.teams).toEqual([
			{ label: 'Your team', names: 'You and Kit Ashdown' },
			{ label: 'Other team', names: 'Tamsin Vale and Oren Quill' }
		]);
		expect(words.games[0]).toBe('Game 1: your team 7, other team 11');
		expect(words.result).toBe('The other team won, 2 games to 1.');
		// Who confirmed is the status sentence's to say.
		expect(words.source).toBe(null);
	});

	it('says a singles match with You and The other player', () => {
		const words = matchWords(singles(), TAMSIN);
		expect(words.heading).toBe('Singles. Saturday 14 November 2026.');
		expect(words.teams).toEqual([
			{ label: 'You', names: 'Tamsin Vale' },
			{ label: 'The other player', names: 'Bea Marlowe' }
		]);
		expect(words.games[0]).toBe('Game 1: you 11, the other player 6');
		expect(words.result).toBe('The other player won, 2 games to 1.');
		expect(words.source).toBe(null);
	});

	it('says You won in singles', () => {
		const match = singles({ games: games([11, 3]), bestOf: 1 });
		expect(matchWords(match, TAMSIN).result).toBe('You won, 1 game to 0.');
	});

	it('uses the corrected games when it is given them', () => {
		const words = matchWords(viewerMatch({ b: true }), TAMSIN, [
			{ yours: 7, theirs: 11 },
			{ yours: 5, theirs: 11 }
		]);
		expect(words.games).toEqual([
			'Game 1: your team 7, other team 11',
			'Game 2: your team 5, other team 11'
		]);
		expect(words.result).toBe('The other team won, 2 games to 0.');
	});

	it('names where the match came from', () => {
		const base = viewerMatch({ b: true });
		expect(matchWords({ ...base, event: EVENT }, TAMSIN).source).toBe(
			'Played at Test Winter League.'
		);
		expect(matchWords({ ...base, club: CLUB }, TAMSIN).source).toBe(
			'Recorded for Test Court Club.'
		);
		expect(matchWords({ ...base, sentByApp: { name: 'Rally Board' } }, TAMSIN).source).toBe(
			'Sent by Rally Board.'
		);
		expect(matchWords({ ...base, sentByApp: { name: ' ' } }, TAMSIN).source).toBe(
			'Sent by an app.'
		);
	});

	it('leaves who confirmed a match its players reported to the status sentence', () => {
		expect(matchWords(viewerMatch({ b: true }), TAMSIN).source).toBe(null);
		expect(matchWords(viewerMatch(), TAMSIN).source).toBe(null);
		// An organizer or an app can confirm a match with neither side's confirmation.
		const confirmed = viewerMatch({}, { status: 'confirmed', viewerState: 'needs-you' });
		expect(matchWords(confirmed, TAMSIN).source).toBe(null);
	});

	it('names a hidden player as the API does', () => {
		const match = viewerMatch({ b: true }, { teamB: team('b', deletedPlayer, kit) });
		expect(matchWords(match, TAMSIN).teams[1].names).toBe('Deleted player and Kit Ashdown');
	});
});

describe('ownGames', () => {
	it('reads each game from the player side', () => {
		const match = viewerMatch({}, { viewerSide: 'b' });
		expect(ownGames(match)[0]).toEqual({ yours: 7, theirs: 11 });
	});
});

describe('cannotCorrectReason', () => {
	it('gives the standard view words for each match a player cannot correct', () => {
		const base = viewerMatch({ b: true });
		expect(cannotCorrectReason(base)).toBe(null);
		expect(cannotCorrectReason({ ...base, event: EVENT })).toBe(CORRECT_EVENT_NOTE);
		expect(cannotCorrectReason({ ...base, club: CLUB })).toBe(CORRECT_CLUB_NOTE);
		expect(cannotCorrectReason({ ...base, sentByApp: { name: 'Rally Board' } })).toBe(
			CORRECT_APP_NOTE
		);
		expect(cannotCorrectReason({ ...base, teamA: team('a', tamsin, deletedPlayer) })).toBe(
			CORRECT_HIDDEN_NOTE
		);
	});

	it("gives the correction page's words for a confirmed report the player has to check", () => {
		const confirmed = viewerMatch({ b: true }, { status: 'confirmed', viewerState: 'needs-you' });
		const note = "This match is confirmed, so it can't be corrected.";
		expect(cannotCorrectReason(confirmed)).toBe(`${note} ${CORRECT_AFTER_DISPUTE}`);
		expect(cannotCorrectReason({ ...confirmed, canDispute: false })).toBe(note);
	});
});

describe('confirmedText', () => {
	it('says the match counts only when it counts now', () => {
		const counts = viewerMatch(
			{ a: true, b: true, decision: 'confirm' },
			{ status: 'confirmed', viewerState: 'confirmed' }
		);
		expect(confirmedText(counts, undefined, true)).toBe(
			'You confirmed this score, and it counts in your match history.'
		);
		expect(confirmedText(counts, undefined, false)).toBe('Thanks for checking the score.');
	});

	it('says the match waits for the other team', () => {
		const waiting = viewerMatch({ a: true, decision: 'confirm' });
		expect(confirmedText(waiting, undefined, false)).toBe(
			'You confirmed this score, and the match counts once a player on the other team confirms it too.'
		);
	});

	it('says a report is rated once each team confirms it', () => {
		const report = viewerMatch(
			{ a: true, decision: 'confirm' },
			{ status: 'confirmed', viewerState: 'confirmed' }
		);
		expect(confirmedText(report, undefined, false)).toBe(
			'The match is rated once a player on each team confirms this score.'
		);
	});

	it('says a held match does not count yet', () => {
		const held = viewerMatch(
			{ a: true, b: true, decision: 'confirm' },
			{ status: 'confirmed', viewerState: 'confirmed' }
		);
		expect(confirmedText(held, { vouched: false }, false)).toBe(
			"Another match has the same teams and date but other scores, so this one doesn't count yet."
		);
	});
});

describe('the endings', () => {
	it('says how a dispute ends, with an event or without', () => {
		const disputed = viewerMatch({ decision: 'dispute' }, { status: 'disputed' });
		expect(disputedText(disputed)).toBe(
			`The match is now marked as disputed, so it doesn't count for now. ${DISPUTE_ENDS}`
		);
		expect(disputedText({ ...disputed, event: EVENT })).toBe(
			`The match is now marked as disputed, so it doesn't count for now. ${DISPUTE_ENDS_EVENT}`
		);
	});

	it('says the other side checks the right score', () => {
		expect(fixSentText(viewerMatch())).toBe('The other team will be asked to check it.');
		expect(fixSentText(singles())).toBe('The other player will be asked to check it.');
	});
});
