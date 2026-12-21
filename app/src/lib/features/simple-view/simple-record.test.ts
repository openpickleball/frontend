import { describe, expect, it } from 'vitest';
import { buildCode, type Match, type PlayerCode } from '#lib/domain/index.js';
import {
	gameLines,
	readTypedDay,
	recentDays,
	recentPlayers,
	resultLine,
	rulesLine,
	teamLines,
	typedText,
	whenChoice,
	whoChecks
} from './simple-record.js';

// A fixed today: never the real clock.
const TODAY = '2026-12-21';

describe('readTypedDay', () => {
	it.each([
		['December 3', '2026-12-03'],
		['dec 3', '2026-12-03'],
		['Dec. 3rd', '2026-12-03'],
		['3 December', '2026-12-03'],
		['december 3, 2025', '2025-12-03'],
		['12/3', '2026-12-03'],
		['12/3/2026', '2026-12-03'],
		['2026-12-03', '2026-12-03'],
		['  12/21  ', '2026-12-21']
	])('reads "%s" as %s', (text, value) => {
		expect(readTypedDay(text, TODAY)).toEqual({ ok: true, value });
	});

	it('puts a day later this year in last year', () => {
		expect(readTypedDay('December 22', TODAY)).toEqual({ ok: true, value: '2025-12-22' });
		expect(readTypedDay('3/1', '2026-02-10')).toEqual({ ok: true, value: '2025-03-01' });
	});

	it('keeps a typed year, even one after today, for the form to refuse', () => {
		expect(readTypedDay('1/5/2027', TODAY)).toEqual({ ok: true, value: '2027-01-05' });
	});

	it('finds the latest February 29 that is not after today', () => {
		expect(readTypedDay('February 29', TODAY)).toEqual({ ok: true, value: '2024-02-29' });
	});

	it.each(['February 30', '13/1', 'next Tuesday', '12/3/26/1', 'Smarch 3', '0/4', '2026-13-01'])(
		'cannot read "%s"',
		(text) => {
			expect(readTypedDay(text, TODAY)).toEqual({
				ok: false,
				message: `We couldn't read "${text}" as a date. Type it like December 3, or 12/3.`
			});
		}
	);

	it('asks for a day when the text is empty', () => {
		expect(readTypedDay('   ', TODAY)).toEqual({
			ok: false,
			message: 'Type the day you played, like December 3.'
		});
	});
});

describe('typedText', () => {
	it('words a day so that reading it back gives the same day', () => {
		expect(typedText('2026-12-03', TODAY)).toBe('December 3');
		expect(typedText('2025-12-22', TODAY)).toBe('December 22');
		expect(typedText('2024-11-02', TODAY)).toBe('November 2, 2024');
		for (const day of ['2026-12-03', '2025-12-22', '2024-11-02']) {
			expect(readTypedDay(typedText(day, TODAY), TODAY)).toEqual({ ok: true, value: day });
		}
	});
});

describe('whenChoice and recentDays', () => {
	it('names today, yesterday and the five days before', () => {
		expect(whenChoice('2026-12-21', TODAY)).toBe('today');
		expect(whenChoice('2026-12-20', TODAY)).toBe('yesterday');
		expect(whenChoice('2026-12-19', TODAY)).toBe('d2');
		expect(whenChoice('2026-12-15', TODAY)).toBe('d6');
		expect(whenChoice('2026-12-14', TODAY)).toBe('other');
		expect(whenChoice('2026-12-22', TODAY)).toBe('other');
	});

	it('counts back across a month and a year end', () => {
		expect(whenChoice('2026-02-28', '2026-03-01')).toBe('yesterday');
		expect(whenChoice('2025-12-31', '2026-01-02')).toBe('d2');
		expect(recentDays('2026-01-03')).toEqual([
			{ value: 'd2', day: '2026-01-01', label: 'Thursday, January 1' },
			{ value: 'd3', day: '2025-12-31', label: 'Wednesday, December 31' },
			{ value: 'd4', day: '2025-12-30', label: 'Tuesday, December 30' },
			{ value: 'd5', day: '2025-12-29', label: 'Monday, December 29' },
			{ value: 'd6', day: '2025-12-28', label: 'Sunday, December 28' }
		]);
	});
});

describe('rulesLine', () => {
	const standard = {
		format: 'doubles',
		gameTarget: 11,
		scoringType: 'side_out',
		winBy: 2,
		scoreCap: ''
	} as const;

	it('words the standard rules', () => {
		expect(rulesLine(standard)).toBe('Doubles, games to 11, side-out scoring, win by 2.');
	});

	it('words other rules and a cap', () => {
		expect(
			rulesLine({
				format: 'singles',
				gameTarget: 15,
				scoringType: 'rally',
				winBy: 1,
				scoreCap: ' 17 '
			})
		).toBe('Singles, games to 15, rally scoring, win by 1, score cap 17.');
	});
});

const code = (body: string) => buildCode('player', body) as PlayerCode;
const ME = code('4RWN8TQ');
const OREN = code('9HJD3XK');
const BEA = code('M2CF7YP');
const KIT = code('T6BZ0NQ');
const p = (c: PlayerCode | null, displayName: string) => ({ code: c, displayName });

function played(a: ReturnType<typeof p>[], b: ReturnType<typeof p>[]): Match {
	return {
		teamA: { side: 'a', players: a },
		teamB: { side: 'b', players: b }
	} as unknown as Match;
}

describe('recentPlayers', () => {
	it('lists the other players newest first, each once, without the player or a hidden one', () => {
		const matches = [
			played([p(BEA, 'Bea Marlowe'), p(null, 'Private player')], [p(ME, 'Me'), p(OREN, 'Oren')]),
			played([p(ME, 'Me'), p(KIT, 'Kit Ashdown')], [p(BEA, 'Bea Marlowe'), p(OREN, 'Oren')])
		];
		expect(recentPlayers(matches, ME)).toEqual([
			{ code: OREN, name: 'Oren' },
			{ code: BEA, name: 'Bea Marlowe' },
			{ code: KIT, name: 'Kit Ashdown' }
		]);
	});

	it('stops at the limit', () => {
		const matches = [played([p(ME, 'Me'), p(KIT, 'Kit')], [p(BEA, 'Bea'), p(OREN, 'Oren')])];
		expect(recentPlayers(matches, ME, 2).map((hit) => hit.code)).toEqual([KIT, BEA]);
	});
});

describe('the words of "Send this match?"', () => {
	const doubles = {
		doubles: true,
		partner: { code: OREN, name: 'Oren Quill' },
		opponents: [
			{ code: BEA, name: 'Bea Marlowe' },
			{ code: KIT, name: '' }
		]
	};
	const singles = { ...doubles, doubles: false };

	it('names both teams, with a code while a name is unknown', () => {
		expect(teamLines(doubles)).toEqual([
			'Your team: You and Oren Quill',
			`Other team: Bea Marlowe and ${KIT}`
		]);
		expect(teamLines(singles)).toEqual(['You against Bea Marlowe']);
	});

	it('words every game and who won', () => {
		const games = [
			{ a: '11', b: '7' },
			{ a: '9', b: '11' },
			{ a: '11', b: '4' }
		];
		expect(gameLines(games, true)).toEqual([
			'Game 1: your team 11, other team 7',
			'Game 2: your team 9, other team 11',
			'Game 3: your team 11, other team 4'
		]);
		expect(resultLine(games, true)).toBe('Your team won, 2 games to 1.');
		expect(gameLines(games.slice(0, 1), false)).toEqual(['Game 1: you 11, the other player 7']);
		expect(resultLine([{ a: '3', b: '11' }], false)).toBe('The other player won, 1 game to 0.');
		expect(
			resultLine(
				[
					{ a: '11', b: '3' },
					{ a: '3', b: '11' }
				],
				true
			)
		).toBe('Each team won 1 game.');
	});

	it('says who will be asked to check it', () => {
		expect(whoChecks(doubles)).toBe(
			`Bea Marlowe and ${KIT}, on the other team, will be asked to check the score.`
		);
		expect(whoChecks(singles)).toBe('Bea Marlowe will be asked to check the score.');
	});
});
