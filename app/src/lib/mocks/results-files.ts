import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import type { GameTarget, WinBy } from '../domain/models';
import { RESULTS_FILE_MAX_BYTES } from '../domain/results-file';
import { scoreCapProblem } from '../domain/scores';
import { counterCode, looseCode } from './codes';
import { changeWindowClosed, eventPlace, managedEvent, type MockEvent } from './events';
import { checkMatch, nextSeq, repeats, sameDayMatches } from './match-rules';
import {
	matchKey,
	processResultsCsv,
	type CsvMatch,
	type CsvOutcome,
	type CsvRecorded
} from './results-csv';
import type { MockMatch, MockStore } from './store';

type Schemas = components['schemas'];
type ResultsFileOut = Schemas['ResultsFileOut'];
type ResultsRowOut = Schemas['ResultsRowOut'];

/**
 * The CSV results files of the mock (`create_results_file`, `get_results_file` and
 * `list_event_results_files` in `apps/matches/api.py`): their shape, the upload and how the API
 * shows them. The void of a whole file is in `results-file-void.ts`. The upload
 * records matches with the match rules in `match-rules.ts`. They take the shared store, as
 * `events.ts` does. The handlers are in `handlers/events.ts`.
 */

/**
 * A CSV results file and its report, worked out at upload (`results-csv.ts`). `reads` counts the
 * uploader's reads and those of the Event's list of uploads: the first shows it pending, part way
 * through, and later ones show it done.
 * `recorded` keys each recorded row's match, so a later upload of the same match is a duplicate.
 */
export type MockResultsFile = {
	code: string;
	event: string;
	uploader: string;
	gameTarget: number;
	/** Older snapshots have neither: win by 2 and no cap. */
	winBy?: number;
	scoreCap?: number | null;
	location: string;
	createdAt: string;
	processedAt: string;
	reads: number;
	status: 'done' | 'failed';
	error: string | null;
	rows: ResultsRowOut[];
	/** `body` is the row as `create_match` takes a match. Older snapshots have none. */
	recorded: (CsvRecorded & { body?: CsvMatch; label?: string })[];
	/** The latest void of the whole file by an organizer's member (`results-file-void.ts`). */
	voidRun?: MockFileVoid;
};

/**
 * The void of a whole results file (`BulkVoidRun` with the scope `organizer`). `codes` are the
 * matches it goes through, in the file's order, and `done` how many of them it has handled. Each
 * read of its state handles the next part.
 */
export type MockFileVoid = {
	by: string;
	createdAt: string;
	finishedAt: string | null;
	codes: string[];
	done: number;
	voided: string[];
	alreadyVoided: number;
	refused: number;
};

/** A results upload's refusal after the form checks: the step-up (403), 404, 413, the 422 for a
 * score cap that isn't above the game target, and the 409 once the Event's 30 days are over. */
export type ResultsRefusal = {
	ok: false;
	kind:
		'reauthenticate' | 'not_found' | 'too_large' | 'cap_not_above_target' | 'change_window_closed';
};
export type ResultsUploadResult = { ok: true; file: MockResultsFile } | ResultsRefusal;

/** The file and options of an upload, and of its preview. */
export type ResultsInput = {
	bytes: Uint8Array;
	gameTarget: number;
	winBy: number;
	scoreCap: number | null;
	location: string;
};

/**
 * The file as the API sends it: `accepted` is the 202, pending with no row processed yet;
 * `pending` is the first read, part way through; `done` is every row.
 */
export function resultsFileOut(
	file: MockResultsFile,
	stage: 'accepted' | 'pending' | 'done'
): ResultsFileOut {
	const pending = stage !== 'done';
	const rows =
		stage === 'accepted'
			? []
			: stage === 'pending'
				? file.rows.slice(0, Math.floor(file.rows.length / 2))
				: file.rows;
	const count = (result: ResultsRowOut['result']) =>
		rows.filter((row) => row.result === result).length;
	return {
		code: file.code,
		event: file.event,
		status: pending ? 'pending' : file.status,
		error: pending ? null : file.error,
		recorded: count('recorded'),
		duplicates: count('duplicate'),
		failed: count('failed'),
		game_target: file.gameTarget,
		win_by: file.winBy ?? 2,
		score_cap: file.scoreCap ?? null,
		location: file.location,
		created_at: file.createdAt,
		processed_at: pending ? null : file.processedAt,
		rows: structuredClone(rows)
	};
}

/** The uploader's read of a file: pending the first time. Null for anyone else (404). */
export function readResultsFile(
	store: MockStore,
	email: string,
	code: string
): ResultsFileOut | null {
	const file = findResultsFile(store, code);
	if (!file || file.uploader !== email) return null;
	file.reads += 1;
	return resultsFileOut(file, isPending(file) ? 'pending' : 'done');
}

export const findResultsFile = (store: MockStore, code: string): MockResultsFile | undefined =>
	store.state.resultsFiles?.find((f) => looseCode(f.code) === looseCode(code));

/** Whether the file still shows as being checked: until its second read. */
export const isPending = (file: MockResultsFile): boolean => file.reads <= 1;

/** The codes of the matches the file has recorded so far. */
const recordedSoFar = (file: MockResultsFile): Set<string> =>
	new Set(
		resultsFileOut(file, isPending(file) ? 'pending' : 'done').rows.flatMap((row) =>
			row.result === 'recorded' && row.match ? [row.match] : []
		)
	);

/** The matches the file recorded so far, in the order of the file. */
export function fileMatches(store: MockStore, file: MockResultsFile): MockMatch[] {
	return [...recordedSoFar(file)].flatMap((code) => store.matchByCode(code) ?? []);
}

/** `fail_for_void`: a file still being checked fails as `voided`, and records no later row. */
export function failForVoid(store: MockStore, file: MockResultsFile): void {
	if (!isPending(file)) return;
	const kept = recordedSoFar(file);
	file.rows = resultsFileOut(file, 'pending').rows;
	const dropped = new Set(file.recorded.map((r) => r.match).filter((code) => !kept.has(code)));
	file.recorded = file.recorded.filter((r) => kept.has(r.match));
	store.state.matches = store.state.matches.filter((m) => !dropped.has(m.code));
	Object.assign(file, { status: 'failed', error: 'voided', reads: 2 });
}

/**
 * `list_event_results_files`: the Event's files, newest first, for any member. Undefined for a 404.
 * As with the uploader's own read, a new file is pending the first time and done from the next.
 */
export function listEventResultsFiles(
	store: MockStore,
	email: string,
	code: string,
	limit: number,
	offset: number
): Schemas['PagedResultsFileSummaryOut'] | undefined {
	const event = managedEvent(store, email, code);
	if (!event) return undefined;
	const all = (store.state.resultsFiles ?? [])
		.filter((file) => file.event === event.code)
		.reverse()
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	const items = all.slice(offset, offset + limit).map((file) => {
		file.reads += 1;
		const out = resultsFileOut(file, isPending(file) ? 'pending' : 'done');
		return {
			code: out.code,
			status: out.status,
			error: out.error,
			created_at: out.created_at,
			processed_at: out.processed_at,
			recorded: out.recorded,
			duplicates: out.duplicates,
			failed: out.failed,
			can_read_report: file.uploader === email
		};
	});
	return { items, count: all.length };
}

/**
 * What the upload and its preview refuse after the form checks: the step-up, then the Event (404
 * for anyone who may not manage it), then the size, then the score cap against the game target,
 * then the 30 days after the Event.
 */
function checkedEvent(
	store: MockStore,
	email: string,
	eventCode: string,
	input: ResultsInput
): { ok: true; event: MockEvent } | ResultsRefusal {
	if (!store.steppedUp()) return { ok: false, kind: 'reauthenticate' };
	const event = managedEvent(store, email, eventCode);
	if (!event) return { ok: false, kind: 'not_found' };
	if (input.bytes.length > RESULTS_FILE_MAX_BYTES) return { ok: false, kind: 'too_large' };
	if (scoreCapProblem(input.scoreCap, input.gameTarget) !== null) {
		return { ok: false, kind: 'cap_not_above_target' };
	}
	// In the organizer's trial too.
	if (changeWindowClosed(event)) return { ok: false, kind: 'change_window_closed' };
	return { ok: true, event };
}

/** What the file's rows would do now. It changes nothing in the store. */
function processFile(
	store: MockStore,
	event: MockEvent,
	input: ResultsInput,
	nextMatchCode: () => string
): CsvOutcome {
	return processResultsCsv(
		input.bytes,
		{
			playerName: (code) => {
				const player = store.playerByCode(code);
				const account = player?.accountEmail
					? store.accountByEmail(player.accountEmail)
					: undefined;
				return player && account?.active !== false ? player.displayName : undefined;
			},
			// As the backend's duplicate check, it skips a match that was voided or corrected since.
			recordedMatches: () =>
				(store.state.resultsFiles ?? []).flatMap((f) =>
					f.recorded
						.filter((r) => store.matchByCode(r.match)?.status !== 'voided')
						.map((r) => ({ ...r, own: f.event === event.code }))
				),
			storedKeys: () =>
				store.state.matches
					.filter((m) => m.status !== 'voided')
					.map((m) =>
						matchKey(
							m.teamA,
							m.teamB,
							m.playedOn,
							m.games.flatMap((g) => [String(g.a), String(g.b)])
						)
					),
			nextMatchCode
		},
		{
			gameTarget: input.gameTarget as GameTarget,
			winBy: input.winBy as WinBy,
			scoreCap: input.scoreCap
		}
	);
}

/**
 * `preview_results_file`: the report an upload of this file would give now, with nothing stored. A
 * match that doesn't exist yet has no code, on its own row and on a duplicate of it.
 */
export function previewResultsFile(
	store: MockStore,
	email: string,
	eventCode: string,
	input: ResultsInput
): { ok: true; preview: Schemas['ResultsPreviewOut'] } | ResultsRefusal {
	const checked = checkedEvent(store, email, eventCode, input);
	if (!checked.ok) return checked;
	const made = new Set<string>();
	const outcome = processFile(store, checked.event, input, () => {
		const code = `new match ${made.size + 1}`;
		made.add(code);
		return code;
	});
	const rows = (outcome.ok ? outcome.rows : []).map((row) =>
		row.match === null || !made.has(row.match)
			? row
			: {
					...row,
					match: null,
					issues: row.issues.map((issue) => ({
						...issue,
						message: issue.message.replace(` as ${row.match}`, '')
					}))
				}
	);
	const count = (result: ResultsRowOut['result']) =>
		rows.filter((row) => row.result === result).length;
	return {
		ok: true,
		preview: {
			error: outcome.ok ? null : outcome.error,
			recorded: count('recorded'),
			duplicates: count('duplicate'),
			failed: count('failed'),
			rows
		}
	};
}

/** The upload. The report is worked out now and shown from the second read on. */
export function createResultsFile(
	store: MockStore,
	email: string,
	eventCode: string,
	input: ResultsInput
): ResultsUploadResult {
	const checked = checkedEvent(store, email, eventCode, input);
	if (!checked.ok) return checked;
	const { event } = checked;
	const files = (store.state.resultsFiles ??= []);
	const next = () => (store.state.resultsCounter = (store.state.resultsCounter ?? 0) + 1);
	const outcome = processFile(store, event, input, () =>
		buildCode('match', counterCode(next(), 11, 'RF'))
	);
	const at = new Date().toISOString();
	const file: MockResultsFile = {
		code: `F-MOCK-${String(next()).padStart(4, '0')}`,
		event: event.code,
		uploader: email,
		gameTarget: input.gameTarget,
		winBy: input.winBy,
		scoreCap: input.scoreCap,
		location: input.location,
		createdAt: at,
		processedAt: at,
		reads: 0,
		status: outcome.ok ? 'done' : 'failed',
		error: outcome.ok ? null : outcome.error,
		rows: outcome.ok ? outcome.rows : [],
		recorded: outcome.ok ? outcome.recorded : []
	};
	files.push(file);
	event.hasUploads = true;
	// A recorded match names the Event, which locks its name and dates.
	if (file.recorded.length > 0) event.hasMatches = true;
	recordFileMatches(store, file, event);
	return { ok: true, file };
}
/**
 * The matches a file recorded, under its Event: pending trial matches during the organizer's
 * trial, else confirmed.
 */
export function recordFileMatches(store: MockStore, file: MockResultsFile, event: MockEvent): void {
	const trial = store
		.accountByEmail(file.uploader)
		?.organizers?.some((m) => m.organizer === event.organizer && m.in_trial);
	for (const { match: code, body, number, label } of file.recorded) {
		if (!body) continue;
		// The report already judged the row's age, by the day of the upload.
		const rules = {
			game_target: file.gameTarget as GameTarget,
			win_by: file.winBy as WinBy | undefined,
			score_cap: file.scoreCap
		};
		const checked = checkMatch({ ...body, ...rules }, undefined);
		if (!checked.ok) continue;
		// A numbered row the report recorded is another match than the uploaded ones like it.
		const isThere = store.state.matches.some(
			(m) => m.status !== 'voided' && repeats(m, checked.fields) && !(number && m.resultsFile)
		);
		if (isThere) continue;
		const warned = file.rows
			.find((row) => row.result === 'recorded' && row.match === code)
			?.warnings.some((warning) => warning.code === 'possible_duplicate');
		// As the report says of the row, with the earlier matches of these teams that day that the
		// file doesn't list.
		const held = warned
			? sameDayMatches(store, checked.fields).filter(
					(m) =>
						m.resultsFile !== file.code &&
						!repeats(m, checked.fields) &&
						!file.rows.some((row) => row.match === m.code)
				)
			: [];
		for (const other of held) other.hold ??= { vouched: [], otherVouched: false };
		store.state.matches.push({
			...checked.fields,
			...eventPlace(store, event),
			code,
			status: trial ? 'pending' : 'confirmed',
			submittedBy: file.uploader,
			seq: nextSeq(store),
			createdAt: file.createdAt,
			decisions: [],
			resultsFile: file.code,
			...(warned ? { hold: { vouched: [], otherVouched: false } } : {}),
			...(label ? { eventLabel: label } : {}),
			...(trial ? { trial } : {})
		});
	}
}
