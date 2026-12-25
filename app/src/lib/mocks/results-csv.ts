/**
 * A minimal stand-in for the backend's results file processing (`apps/matches/csv_format.py`
 * and `results_files.py`), for the mocks only. It checks the header, counts the rows, and per
 * row checks the date and its age, looks up each player ID among the mock players, checks the games
 * with the app's own score rules, compares each name with the player's display name, and tells a
 * repeat of a recorded match from another match of the same teams that day by its `matchNumber`
 * (backend ADR 0148). It warns about a match that may repeat a stored one with other scores. Like
 * the backend, the report holds column names, codes and fixed messages, never a cell.
 */
import type { components } from '../api/generated/open';
import { normalizeCode } from '../domain/codes';
import { csvRecords, isBlank, strip } from '../domain/csv-rows';
import type { GameTarget, WinBy } from '../domain/models';
import { RESULTS_FILE_MAX_ROWS } from '../domain/results-file';
import { TOO_OLD, earliestPlayedOn, isCalendarDate, todayLocal } from '../domain/scores';
import { checkMatch } from './match-rules';

type ResultsRowOut = components['schemas']['ResultsRowOut'];
type ResultsIssueOut = components['schemas']['ResultsIssueOut'];

/** The 22 columns, as `docs/csv-format.md` lists them. */
const COLUMNS = [
	'matchType',
	'scoreType',
	'event',
	'date',
	'playerA1',
	'playerA1Id',
	'playerA2',
	'playerA2Id',
	'playerB1',
	'playerB1Id',
	'playerB2',
	'playerB2Id',
	'teamAGame1',
	'teamBGame1',
	'teamAGame2',
	'teamBGame2',
	'teamAGame3',
	'teamBGame3',
	'teamAGame4',
	'teamBGame4',
	'teamAGame5',
	'teamBGame5'
] as const;

/** The organizer's own number for a match, in a last column the file may leave out. */
const MATCH_NUMBER = 'matchNumber';
const MATCH_NUMBER_AT = COLUMNS.length;
const MATCH_NUMBER_PATTERN = /^0*([1-9][0-9]{0,5})$/;

/** Each player slot: its name column and its ID column, by index. */
const SLOTS = [
	{ team: 'a', name: 4, id: 5 },
	{ team: 'a', name: 6, id: 7 },
	{ team: 'b', name: 8, id: 9 },
	{ team: 'b', name: 10, id: 11 }
] as const;

/** An ID column header may have letters, digits or underscores between the slot and `Id`. */
const ID_HEADER = /^player[ab][12]\w*id$/i;

const UNKNOWN_PLAYER = 'No player has this OPEN player ID.';
const NAME_MISMATCH = "This name does not match the player's display name.";
const INVALID_DATE = 'Enter the date as YYYY-MM-DD.';
const INVALID_MATCH_NUMBER = 'Enter a whole number from 1 to 999999, or leave the cell empty.';
const MATCH_NUMBER_USED =
	'This matchNumber belongs to another match of these teams on this date. To change that match, correct it on OPEN. If this is another match, give it a new number.';
const ADD_NUMBERS =
	'If these teams played more than one match with these scores, give each its own matchNumber and upload the file again.';
const LIST_ALL =
	'If this is another match, upload a file that lists every match of these teams with these scores, each with its own matchNumber.';

const POSSIBLE_DUPLICATE = 'This match may repeat an earlier match. It is held for review.';
const SCORE_PATTERN = /^([0-9]{1,9}|-(?=[0-9]*[1-9])[0-9]{1,9})$/;

type MatchBody = components['schemas']['MatchCreateIn'];

/** What the upload says its games were played by. */
export type CsvRules = { gameTarget: GameTarget; winBy: WinBy; scoreCap: number | null };

/** A recorded row as `create_match` takes a match. The file's own `CsvRules` are added later. */
export type CsvMatch = Pick<
	MatchBody,
	'format' | 'played_on' | 'team_a' | 'team_b' | 'games' | 'scoring_type'
>;

/** The match a row recorded. `number` is its `matchNumber`, when it has one. */
export type CsvRecorded = { key: string; match: string; number?: number };

/** What a recorded row holds besides: the match, and its event column as the label. */
type CsvRecordedRow = CsvRecorded & { body: CsvMatch; label: string };

export type CsvOutcome =
	| { ok: false; error: 'not_utf8' | 'bad_header' | 'no_rows' | 'too_many_rows' }
	| { ok: true; rows: ResultsRowOut[]; recorded: CsvRecordedRow[] };

export type CsvLookup = {
	/** The display name of the active player with this stored code, or undefined. */
	playerName(code: string): string | undefined;
	/** The matches that earlier uploads recorded and that stand, oldest first. */
	recordedMatches(): (CsvRecorded & { own: boolean })[];
	/** The `matchKey` of every stored match that is not voided, of any origin. */
	storedKeys?(): string[];
	/** A new made-up match code. */
	nextMatchCode(): string;
};

function headerOk(record: readonly string[]): boolean {
	const cells = record.map(strip);
	while (cells.length > 0 && !cells[cells.length - 1]) cells.pop();
	const last = cells[MATCH_NUMBER_AT];
	if (last !== undefined && last.toLowerCase() !== MATCH_NUMBER.toLowerCase()) return false;
	if (cells.length !== COLUMNS.length + (last === undefined ? 0 : 1)) return false;
	return cells.slice(0, COLUMNS.length).every((cell, index) => {
		if (!/^[\x20-\x7e]*$/.test(cell)) return false;
		if (COLUMNS[index].endsWith('Id')) return ID_HEADER.test(cell);
		return cell.toLowerCase() === COLUMNS[index].toLowerCase();
	});
}

/** The same match whatever the player and team order, as the backend's fingerprint. */
export function matchKey(
	teamA: readonly string[],
	teamB: readonly string[],
	date: string,
	games: readonly string[]
): string {
	const first = [...teamA].sort().join(',');
	const second = [...teamB].sort().join(',');
	const swapped = first > second;
	const pairs: string[] = [];
	for (let i = 0; i + 1 < games.length; i += 2) {
		if (!games[i] && !games[i + 1]) continue;
		pairs.push(swapped ? `${games[i + 1]}-${games[i]}` : `${games[i]}-${games[i + 1]}`);
	}
	return [swapped ? second : first, swapped ? first : second, date, pairs.join(' ')].join('|');
}

/** The teams and date of a `matchKey`, which ends with the scores. */
const lineupOf = (key: string) => key.slice(0, key.lastIndexOf('|'));

/**
 * Whether a row is one of the matches already there, as the backend's `_organizer_refusal`. With no
 * number, any match with these scores is. With one, the numbers the file lists with these scores pair
 * up with the matches already there, oldest first, and only what is left over is new.
 */
function repeatOf(
	row: { key: string; number?: number },
	there: readonly (CsvRecorded & { own: boolean })[],
	listed: readonly number[]
): { match: string; used?: boolean; hint?: string } | null {
	const same = there.filter((earlier) => earlier.key === row.key);
	if (row.number === undefined) {
		return same[0] ? { match: same[0].match, hint: ADD_NUMBERS } : null;
	}
	const sent = there.filter(
		(earlier) => earlier.own && earlier.number && lineupOf(earlier.key) === lineupOf(row.key)
	);
	const used = sent.find((earlier) => earlier.number === row.number);
	if (used) return { match: used.match, used: used.key !== row.key };
	const fresh = [...new Set(listed)]
		.filter((number) => !sent.some((earlier) => earlier.number === number))
		.sort((a, b) => a - b);
	const unpaired = same.filter(
		(earlier) => !(earlier.own && earlier.number && listed.includes(earlier.number))
	);
	const paired = unpaired[fresh.indexOf(row.number)];
	return paired ? { match: paired.match, hint: LIST_ALL } : null;
}

/** The two columns of a game, by its place from 0. */
const gameColumns = (game: number) => [COLUMNS[12 + game * 2], COLUMNS[13 + game * 2]];

/** A row's games as the match body has them. An empty pair of cells is no game. */
const gamesOf = (cells: readonly string[]) =>
	Array.from({ length: 5 }, (_, game) => [cells[game * 2], cells[game * 2 + 1]])
		.filter(([a, b]) => a !== '' || b !== '')
		.map(([a, b]) => ({ team_a: Number(a), team_b: Number(b) }));

/** What `_parse_games` says of the ten score cells, then the score rules on the games they give. */
function gameIssues(cells: readonly string[], rules: CsvRules): ResultsIssueOut[] {
	const issues: ResultsIssueOut[] = [];
	const last = cells.findLastIndex((cell) => cell !== '');
	for (let game = 0; game * 2 <= last; game++) {
		const pair = [cells[game * 2], cells[game * 2 + 1]];
		const add = (code: string, message: string) =>
			issues.push({ columns: gameColumns(game), code, message });
		const number = game + 1;
		if (pair.every((cell) => cell === '')) {
			add('missing_game', `Game ${number} is empty but a later game has scores.`);
		} else if (pair.some((cell) => cell === '')) {
			add('incomplete_game', `Game ${number}: enter both scores.`);
		} else if (!pair.every((cell) => SCORE_PATTERN.test(cell))) {
			add('invalid_score', `Game ${number}: enter each score as a whole number.`);
		}
	}
	if (issues.length > 0) return issues;
	// Only the games are checked here, so the rest of the match is made up.
	const body = {
		format: 'singles' as const,
		played_on: todayLocal(),
		team_a: [],
		team_b: [],
		games: gamesOf(cells),
		game_target: rules.gameTarget,
		win_by: rules.winBy,
		score_cap: rules.scoreCap
	};
	const checked = checkMatch(body, undefined);
	if (checked.ok) return [];
	return checked.issues.flatMap(({ field, code, message }) => {
		const [, name, game] = field.split('.');
		if (name !== 'games' && name !== 'best_of') return [];
		const columns = game === undefined ? [...COLUMNS.slice(12)] : gameColumns(Number(game));
		return [{ columns, code, message }];
	});
}

export function processResultsCsv(
	bytes: Uint8Array,
	lookup: CsvLookup,
	rules: CsvRules = { gameTarget: 11, winBy: 2, scoreCap: null }
): CsvOutcome {
	let text: string;
	try {
		// `csvRecords` drops one byte order mark itself, as the backend's `utf-8-sig` does.
		text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
	} catch {
		return { ok: false, error: 'not_utf8' };
	}
	const records = csvRecords(text);
	const filled = records
		.map((record, index) => ({ record, row: index + 1 }))
		.filter(({ record }) => !isBlank(record));
	const [header, ...matchRows] = filled;
	if (!header || !headerOk(header.record)) return { ok: false, error: 'bad_header' };
	if (matchRows.length === 0) return { ok: false, error: 'no_rows' };
	if (matchRows.length > RESULTS_FILE_MAX_ROWS) return { ok: false, error: 'too_many_rows' };

	// The file is processed as it is uploaded, so today is the day of the upload.
	const earliest = earliestPlayedOn();
	const rows: ResultsRowOut[] = [];
	const recorded: CsvRecordedRow[] = [];
	const earlier = lookup.recordedMatches();
	const parsed = matchRows.map(({ record, row }, index) => {
		const cell = (at: number) => strip(record[at] ?? '');
		const issues: ResultsIssueOut[] = [];
		const warnings: ResultsIssueOut[] = [];
		const date = cell(3);
		if (!isCalendarDate(date)) {
			issues.push({ columns: ['date'], code: 'invalid_date', message: INVALID_DATE });
		} else if (date < earliest) {
			issues.push({ columns: ['date'], code: 'too_old', message: TOO_OLD });
		}
		const teams: Record<'a' | 'b', string[]> = { a: [], b: [] };
		for (const slot of SLOTS) {
			const raw = cell(slot.id);
			if (!raw) continue;
			const code = normalizeCode(raw, 'player');
			const name = code.ok ? lookup.playerName(code.value) : undefined;
			if (!code.ok || name === undefined) {
				issues.push({
					columns: [COLUMNS[slot.id]],
					code: 'unknown_player',
					message: UNKNOWN_PLAYER
				});
				continue;
			}
			teams[slot.team].push(code.value);
			const given = cell(slot.name);
			if (given && given !== name) {
				warnings.push({
					columns: [COLUMNS[slot.name]],
					code: 'name_mismatch',
					message: NAME_MISMATCH
				});
			}
		}
		const typed = cell(MATCH_NUMBER_AT);
		const number = MATCH_NUMBER_PATTERN.exec(typed);
		if (typed && !number) {
			issues.push({
				columns: [MATCH_NUMBER],
				code: 'invalid_match_number',
				message: INVALID_MATCH_NUMBER
			});
		}
		const base = { row, sequence: index + 1 };
		const games = Array.from({ length: 10 }, (_, i) => cell(12 + i));
		issues.push(...gameIssues(games, rules));
		const key = matchKey(teams.a, teams.b, date, games);
		const scoring_type: CsvMatch['scoring_type'] =
			cell(1).toUpperCase() === 'RALLY' ? 'rally' : 'side_out';
		return {
			...{ base, issues, warnings, teams, date, games, key, scoring_type, label: cell(2) },
			...(number ? { number: Number(number[1]) } : {})
		};
	});
	const stored = lookup.storedKeys?.() ?? [];
	const listedKeys = new Set(parsed.filter((r) => r.issues.length === 0).map((r) => r.key));
	/** A stored match of these teams that day, with other scores, which the file doesn't list. */
	const mayRepeat = (key: string) =>
		stored.some(
			(other) => other !== key && lineupOf(other) === lineupOf(key) && !listedKeys.has(other)
		);
	// A row is read with every other one, since the file lists every match with the same scores.
	for (const row of parsed) {
		const { base, issues, warnings, teams, date, games, key, number } = row;
		if (issues.length > 0) {
			// The backend compares the names once the cells and the players are good.
			const named = issues.every((issue) => issue.code === 'too_old') ? warnings : [];
			rows.push({ ...base, result: 'failed', match: null, issues, warnings: named });
			continue;
		}
		const there = [...earlier, ...recorded.map((r) => ({ ...r, own: true }))];
		const listed = parsed.flatMap((other) =>
			other.issues.length === 0 && other.key === key && other.number ? [other.number] : []
		);
		const repeat = repeatOf(row, there, listed);
		if (repeat) {
			const already = `This match was already submitted as ${repeat.match}.`;
			const issue = repeat.used
				? { columns: [MATCH_NUMBER], code: 'match_number_used', message: MATCH_NUMBER_USED }
				: {
						columns: [],
						code: 'duplicate_match',
						message: repeat.hint ? `${already} ${repeat.hint}` : already
					};
			rows.push({
				...base,
				result: 'duplicate',
				match: repeat.match,
				issues: [issue],
				warnings
			});
			continue;
		}
		const match = lookup.nextMatchCode();
		recorded.push({
			key,
			match,
			...(number ? { number } : {}),
			label: row.label,
			body: {
				format: teams.a.length > 1 ? 'doubles' : 'singles',
				played_on: date,
				team_a: teams.a,
				team_b: teams.b,
				games: gamesOf(games),
				scoring_type: row.scoring_type
			}
		});
		if (mayRepeat(key)) {
			warnings.push({ columns: [], code: 'possible_duplicate', message: POSSIBLE_DUPLICATE });
		}
		rows.push({ ...base, result: 'recorded', match, issues: [], warnings });
	}
	return { ok: true, rows, recorded };
}
