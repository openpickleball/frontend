/**
 * The rows of a results file before it is recorded: the chosen file's cells beside the result the
 * backend gave each row. The backend's answer never repeats a cell, so the app reads them from the
 * file and lines the two up by row number and place. A wrong pair would show the wrong match beside
 * a result, so one row that doesn't line up means that nothing from the file is shown.
 *
 * Display only: the backend decides every result.
 */
import {
	matchRecords,
	type MatchRecord,
	type ResultsPreview,
	type ResultsRow
} from '#lib/domain/index.js';
import { formatDate } from '#lib/features/matches/index.js';
import { WARNING } from './copy.js';
import {
	groupByLabel,
	type MatchTableBadge,
	type MatchTableGroup,
	type MatchTableRow
} from './match-table.js';
import {
	ALREADY_RECORDED,
	CANT_RECORD,
	EMPTY_SCORE,
	NO_DATE,
	NO_PLAYER,
	NO_SCORES,
	READY,
	WARNING_BADGES,
	WARNING_OTHER,
	type ReviewTab
} from './review-copy.js';
import { issueText } from './upload-copy.js';

/** What the table shows of the file's own cells. */
type RowMatch = Pick<MatchTableRow, 'first' | 'second' | 'decided' | 'date' | 'scores'>;

export type ReviewRow = {
	/** The CSV record number, as the report has it. */
	row: number;
	tab: ReviewTab;
	/** Has a warning, which the switch over the Ready rows goes by. */
	warned: boolean;
	badges: [MatchTableBadge, ...MatchTableBadge[]];
	/** Every reason, then every warning, in words. */
	notes: string[];
	/** Its event column. Empty when it has none, or when `match` is null. */
	label: string;
	/** Null when the file's rows and the answer's don't line up. */
	match: RowMatch | null;
};

/** `matched` is false when the rows don't line up: then no row has a `match`. */
export type ReviewRows = { matched: boolean; rows: ReviewRow[] };

/** The columns, by place. The backend checked the header, whose order is fixed. */
const EVENT = 2;
const DATE = 3;
/** The name column of each player. The ID is the next one. */
const TEAM_A = [4, 6];
const TEAM_B = [8, 10];
const FIRST_SCORE = 12;
const MAX_GAMES = 5;

/** One cell can be as large as the file, so the page shows this much of it. */
const CELL_MAX = 100;
/** The backend takes a label this long, so two that differ only at the end still look different. */
const LABEL_MAX = 200;

function cut(cell: string, max = CELL_MAX): string {
	// Twice as many UTF-16 units always hold enough characters.
	const characters = [...cell.slice(0, 2 * max + 1)];
	return characters.length > max ? `${characters.slice(0, max).join('')}…` : cell;
}

function teamOf(cells: readonly string[], slots: readonly number[]): string {
	const names = slots.map((at) => cells[at] || cells[at + 1]).filter(Boolean);
	return names.map((name) => cut(name)).join(' and ') || NO_PLAYER;
}

/** The score cells of each game, up to the last one that has any. */
function gamesOf(cells: readonly string[]): [string, string][] {
	const games = Array.from({ length: MAX_GAMES }, (_, game): [string, string] => [
		cells[FIRST_SCORE + game * 2] ?? '',
		cells[FIRST_SCORE + game * 2 + 1] ?? ''
	]);
	return games.slice(0, games.findLastIndex(([a, b]) => a !== '' || b !== '') + 1);
}

const POINTS = /^[0-9]{1,9}$/;

/**
 * The points of each game with the winners' first, or null when no team is known to have won. The
 * winners won more games, which is what the backend's best-of rule gives for a row it accepts.
 */
function won(games: readonly [string, string][]): { side: 'a' | 'b'; games: number[][] } | null {
	if (!games.flat().every((cell) => POINTS.test(cell))) return null;
	const points = games.map((game) => game.map(Number));
	const lead = points.reduce((sum, [a, b]) => sum + Math.sign(a - b), 0);
	if (lead === 0) return null;
	return lead > 0
		? { side: 'a', games: points }
		: { side: 'b', games: points.map(([a, b]) => [b, a]) };
}

/** A date in words, or the cell as typed when it isn't one. */
function dateOf(cell: string): string {
	if (!cell) return NO_DATE;
	const shown = formatDate(cell);
	// `Date` reads a year before 100 as one after 1900.
	return cut(shown.endsWith(cell.slice(0, 4)) ? shown : cell);
}

function matchOf({ cells }: MatchRecord, result: ResultsRow['result']): RowMatch {
	const [a, b] = [teamOf(cells, TEAM_A), teamOf(cells, TEAM_B)];
	const date = dateOf(cells[DATE] ?? '');
	const typed = gamesOf(cells);
	const line = (games: readonly (readonly (string | number)[])[]) =>
		games.map((game) => game.join('-')).join(', ');
	const winner = result === 'failed' ? null : won(typed);
	if (winner) {
		const [first, second] = winner.side === 'a' ? [a, b] : [b, a];
		return { first, second, decided: true, date, scores: line(winner.games) };
	}
	const scores = line(typed.map((game) => game.map((cell) => cut(cell) || EMPTY_SCORE)));
	return { first: a, second: b, decided: false, date, scores: scores || NO_SCORES };
}

const TABS: Record<ResultsRow['result'], ReviewTab> = {
	recorded: 'ready',
	duplicate: 'recorded',
	failed: 'failed'
};

function badgesOf({ result, warnings }: ResultsRow): ReviewRow['badges'] {
	if (result === 'duplicate') return [{ label: ALREADY_RECORDED, variant: 'neutral' }];
	if (result === 'failed') return [{ label: CANT_RECORD, variant: 'disputed' }];
	const labels = new Set(
		warnings.map(({ code }) =>
			Object.hasOwn(WARNING_BADGES, code) ? WARNING_BADGES[code] : WARNING_OTHER
		)
	);
	const [first, ...more] = [...labels].map((label): MatchTableBadge => ({
		label,
		variant: 'warning'
	}));
	return first ? [first, ...more] : [{ label: READY, variant: 'confirmed' }];
}

const linedUp = (records: readonly MatchRecord[], rows: readonly ResultsRow[]): boolean =>
	records.length === rows.length &&
	rows.every(
		({ row, sequence }, index) => records[index].row === row && records[index].sequence === sequence
	);

/** Each row of the answer with its match from the file. `text` is null for a file that isn't UTF-8. */
export function reviewRows(text: string | null, preview: ResultsPreview): ReviewRows {
	const records = text === null ? [] : matchRecords(text);
	const matched = linedUp(records, preview.rows);
	const rows = preview.rows.map((result, index): ReviewRow => {
		const record = matched ? records[index] : null;
		return {
			row: result.row,
			tab: TABS[result.result],
			warned: result.warnings.length > 0,
			badges: badgesOf(result),
			notes: [
				...result.issues.map(issueText),
				...result.warnings.map((warning) => `${WARNING} ${issueText(warning)}`)
			],
			label: record?.cells[EVENT] ?? '',
			match: record ? matchOf(record, result.result) : null
		};
	});
	return { matched, rows };
}

/** The rows that have a match, for the table, under their event column. */
export function reviewGroups(rows: readonly ReviewRow[]): MatchTableGroup[] {
	const items = rows.flatMap(({ row, badges, notes, label, match }) => {
		if (!match) return [];
		const [badge, ...moreBadges] = badges;
		const shown = {
			key: String(row),
			row,
			href: null,
			...match,
			badge,
			moreBadges,
			lead: '',
			notes
		};
		return [[label, shown] as const];
	});
	return groupByLabel(items, (label) => cut(label, LABEL_MAX));
}

/** The tab a review opens with: what would be recorded, else what is wrong. */
export function firstTab(preview: ResultsPreview): ReviewTab {
	if (preview.recorded > 0) return 'ready';
	return preview.failed > 0 ? 'failed' : 'recorded';
}
