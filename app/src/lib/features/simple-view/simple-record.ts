/**
 * Words and readers for recording a match in Simple view (frontend#761). Plain functions, no
 * markup and no match rule: the record form (`RecordForm`) decides whether a match is right. A
 * game's winner is read from its two numbers only, to word the match back to the player.
 */
import type {
	GameTarget,
	Match,
	MatchCode,
	MatchFormat,
	PlayerCode,
	ScoringType,
	WinBy
} from '#lib/domain/index.js';

/** A player place on the Simple form: the partner, or one of the other team. */
export type SlotKey = 'partner' | 'opponent-0' | 'opponent-1';

/** A step of the Simple record form, kept in the browser's history (`page.state.simpleRecord`). */
export type SimpleRecordStep =
	| { step: 'rules' }
	| { step: 'pick'; slot: SlotKey }
	| { step: 'ask' }
	| { step: 'same' }
	| { step: 'sent'; code: MatchCode }
	/** `id` is the match's id in the offline queue, so the ending can follow it. */
	| { step: 'queued'; id?: string };

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (year: number, month: number, day: number) =>
	`${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;

/** The parts of a `YYYY-MM-DD` day. */
function partsOf(day: string): { year: number; month: number; day: number } {
	const [year, month, date] = day.split('-').map(Number);
	return { year, month, day: date };
}

/** True when the year, month and day name a real day. */
function realDay(year: number, month: number, day: number): boolean {
	if (month < 1 || month > 12 || day < 1 || year < 1) return false;
	const last = new Date(Date.UTC(2000, month, 0));
	last.setUTCFullYear(year, month, 0);
	return day <= last.getUTCDate();
}

/** `day` moved by `by` days, as `YYYY-MM-DD`. */
export function addDays(day: string, by: number): string {
	const { year, month, day: date } = partsOf(day);
	const moved = new Date(Date.UTC(2000, 0, 1));
	moved.setUTCFullYear(year, month - 1, date + by);
	return iso(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** "Thursday, December 17". */
export function dayLabel(day: string): string {
	const { year, month, day: date } = partsOf(day);
	const at = new Date(Date.UTC(2000, 0, 1));
	at.setUTCFullYear(year, month - 1, date);
	return `${WEEKDAYS[at.getUTCDay()]}, ${MONTHS[month - 1]} ${date}`;
}

/** "Thursday, December 17, 2026", for the words of the match. */
export function longDayLabel(day: string): string {
	return `${dayLabel(day)}, ${partsOf(day).year}`;
}

/** Which "When did you play?" choice a day is, counted back from `today`. */
export type WhenChoice = 'today' | 'yesterday' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'other';

export function whenChoice(playedOn: string, today: string): WhenChoice {
	if (playedOn === today) return 'today';
	for (let back = 1; back <= 6; back++) {
		if (addDays(today, -back) === playedOn)
			return back === 1 ? 'yesterday' : (`d${back}` as WhenChoice);
	}
	return 'other';
}

/** The five days before yesterday, newest first, for "Which day?". */
export function recentDays(today: string): { value: WhenChoice; day: string; label: string }[] {
	return [2, 3, 4, 5, 6].map((back) => {
		const day = addDays(today, -back);
		return { value: `d${back}` as WhenChoice, day, label: dayLabel(day) };
	});
}

export const TYPE_A_DAY_MESSAGE = 'Type the day you played, like December 3.';
const unreadable = (text: string) =>
	`We couldn't read "${text}" as a date. Type it like December 3, or 12/3.`;

/** A month from its name or its first three letters, or null. */
function monthOf(word: string): number | null {
	const lower = word.toLowerCase().replace(/\.$/, '');
	if (lower.length < 3) return null;
	const index = MONTHS.findIndex((name) => name.toLowerCase().startsWith(lower));
	return index >= 0 && (lower.length === 3 || MONTHS[index].toLowerCase() === lower)
		? index + 1
		: null;
}

/** A month and day with no year: in the latest year that does not put it after `today`. */
function latest(month: number, day: number, today: string): string | null {
	const now = partsOf(today).year;
	// February 29 comes back within 8 years.
	for (let year = now; year >= now - 8; year--) {
		if (!realDay(year, month, day)) continue;
		const value = iso(year, month, day);
		if (value <= today) return value;
	}
	return null;
}

/** A day typed by the player, as `YYYY-MM-DD`, or what to tell them. No free text goes to `Date`. */
export function readTypedDay(
	text: string,
	today: string
): { ok: true; value: string } | { ok: false; message: string } {
	const typed = text.trim();
	if (typed === '') return { ok: false, message: TYPE_A_DAY_MESSAGE };
	const fail = { ok: false as const, message: unreadable(typed) };
	const done = (year: number | null, month: number, day: number) => {
		if (year === null) {
			const value = latest(month, day, today);
			return value ? { ok: true as const, value } : fail;
		}
		return realDay(year, month, day) ? { ok: true as const, value: iso(year, month, day) } : fail;
	};

	const isoDay = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
	if (isoDay) return done(Number(isoDay[1]), Number(isoDay[2]), Number(isoDay[3]));

	const slashed = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(typed);
	if (slashed) {
		const year = slashed[3] ? Number(slashed[3]) : null;
		return done(year, Number(slashed[1]), Number(slashed[2]));
	}

	// "December 3", "dec 3rd, 2026", "3 December".
	const ordinal = '(\\d{1,2})(?:st|nd|rd|th)?';
	const year = '(?:,?\\s+(\\d{4}))?';
	const monthFirst = new RegExp(`^([a-z]+\\.?)\\s+${ordinal}${year}$`, 'i').exec(typed);
	const dayFirst = new RegExp(`^${ordinal}\\s+([a-z]+\\.?)${year}$`, 'i').exec(typed);
	const [word, day, typedYear] = monthFirst
		? [monthFirst[1], monthFirst[2], monthFirst[3]]
		: dayFirst
			? [dayFirst[2], dayFirst[1], dayFirst[3]]
			: [null, null, null];
	if (word === null || day === null) return fail;
	const month = monthOf(word);
	if (month === null) return fail;
	return done(typedYear ? Number(typedYear) : null, month, Number(day));
}

/** A day as the player would type it: "December 3", with the year when reading it needs one. */
export function typedText(day: string, today: string): string {
	const { year, month, day: date } = partsOf(day);
	const short = `${MONTHS[month - 1]} ${date}`;
	const read = readTypedDay(short, today);
	return read.ok && read.value === day ? short : `${short}, ${year}`;
}

/** The match's rules, as the form holds them. */
export type Rules = {
	format: MatchFormat;
	gameTarget: GameTarget;
	scoringType: ScoringType;
	winBy: WinBy;
	scoreCap: string;
};

/** "Doubles, games to 11, side-out scoring, win by 2.", with ", score cap 15" when there is one. */
export function rulesLine(rules: Rules): string {
	const format = rules.format === 'singles' ? 'Singles' : 'Doubles';
	const scoring = rules.scoringType === 'rally' ? 'rally' : 'side-out';
	const cap = rules.scoreCap.trim();
	const parts = [
		format,
		`games to ${rules.gameTarget}`,
		`${scoring} scoring`,
		`win by ${rules.winBy}`,
		...(cap ? [`score cap ${cap}`] : [])
	];
	return `${parts.join(', ')}.`;
}

/** A player to offer as a button: someone the player played with or against. */
export type RecentPlayer = { code: PlayerCode; name: string };

/**
 * The players from the player's own matches, newest match first, each once, at most `limit`. A
 * player with no code (private, deleted or inactive) can't be sent, so is left out, and so is the
 * player. Within a match, their own team comes first.
 */
export function recentPlayers(matches: readonly Match[], own: string, limit = 6): RecentPlayer[] {
	const found: RecentPlayer[] = [];
	for (const match of matches) {
		const mine = match.teamB.players.some((player) => player.code === own);
		const teams = mine ? [match.teamB, match.teamA] : [match.teamA, match.teamB];
		for (const player of teams.flatMap((team) => team.players)) {
			if (found.length >= limit) return found;
			if (!player.code || player.code === own) continue;
			if (found.some((hit) => hit.code === player.code)) continue;
			found.push({ code: player.code, name: player.displayName });
		}
	}
	return found;
}

/** The players on the form, as the send step words them. */
export type Lineup = {
	doubles: boolean;
	partner: { code: PlayerCode | null; name: string };
	opponents: readonly { code: PlayerCode | null; name: string }[];
};

/** A player's name, or their code while the name is unknown. */
export const slotName = (slot: { code: PlayerCode | null; name: string }): string =>
	slot.name || slot.code || '';

const others = (lineup: Lineup) =>
	(lineup.doubles ? lineup.opponents.slice(0, 2) : lineup.opponents.slice(0, 1))
		.map(slotName)
		.join(' and ');

/** "Your team: You and Oren Quill", "Other team: …", or for singles "You against Bea Marlowe". */
export function teamLines(lineup: Lineup): string[] {
	if (!lineup.doubles) return [`You against ${others(lineup)}`];
	return [`Your team: You and ${slotName(lineup.partner)}`, `Other team: ${others(lineup)}`];
}

/** The other team, who confirm the score: the backend records the player's team with the match. */
export function whoChecks(lineup: Lineup): string {
	return lineup.doubles
		? `${others(lineup)}, on the other team, will be asked to check the score.`
		: `${others(lineup)} will be asked to check the score.`;
}

type Row = { a: string; b: string };

/** The games without the ones at the end with both scores empty, which were not played. Keeps one. */
export function withoutEmptyEnd<T extends Row>(games: readonly T[]): T[] {
	let end = games.length;
	while (end > 1 && games[end - 1].a.trim() === '' && games[end - 1].b.trim() === '') end--;
	return games.slice(0, end).map((game) => ({ ...game }));
}
const points = (text: string) => Number(text.trim());
const gameCount = (n: number) => (n === 1 ? '1 game' : `${n} games`);

/** "Game 1: your team 11, other team 7", or for singles "Game 1: you 11, the other player 7". */
export function gameLines(games: readonly Row[], doubles: boolean): string[] {
	const [us, them] = doubles ? ['your team', 'other team'] : ['you', 'the other player'];
	return games.map(
		(game, index) => `Game ${index + 1}: ${us} ${points(game.a)}, ${them} ${points(game.b)}`
	);
}

/** "Your team won, 2 games to 1." */
export function resultLine(games: readonly Row[], doubles: boolean): string {
	const won = games.filter((game) => points(game.a) > points(game.b)).length;
	const lost = games.filter((game) => points(game.b) > points(game.a)).length;
	const [us, them] = doubles ? ['Your team', 'The other team'] : ['You', 'The other player'];
	if (won > lost) return `${us} won, ${gameCount(won)} to ${lost}.`;
	if (lost > won) return `${them} won, ${gameCount(lost)} to ${won}.`;
	return doubles ? `Each team won ${gameCount(won)}.` : `You each won ${gameCount(won)}.`;
}
