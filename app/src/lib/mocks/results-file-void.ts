import type { components } from '../api/generated/open';
import { changeWindowClosed, organizerRefusal, voidAsOrganizer } from './event-matches';
import { managedEvent, type MockEvent } from './events';
import {
	failForVoid,
	fileMatches,
	findResultsFile,
	type MockFileVoid,
	type MockResultsFile
} from './results-files';
import type { MockMatch, MockStore } from './store';

type ResultsFileVoidOut = components['schemas']['ResultsFileVoidOut'];

/**
 * Voiding every match a results file recorded (backend ADR 0154: `start_results_file_void`,
 * `run_bulk_void` and `corrected_versions` in `apps/matches/workflow.py`). The backend does it in
 * the background. Here each read of the state handles the next half, so a void shows running and
 * then finished. The handlers are in `handlers/events.ts`.
 */

export type FileVoidResult =
	| { ok: true; run: ResultsFileVoidOut }
	| { ok: false; kind: 'reauthenticate' | 'not_found' | 'change_window_closed' | 'conflict' };

/** The file and its Event, for a member who may manage it, whoever uploaded the file. */
function managedFile(
	store: MockStore,
	email: string,
	code: string
): { file: MockResultsFile; event: MockEvent } | undefined {
	const file = findResultsFile(store, code);
	const event = file && managedEvent(store, email, file.event);
	return file && event ? { file, event } : undefined;
}

/** The newest version of each voided match of the file, when it is not voided itself. */
function correctedVersions(store: MockStore, file: MockResultsFile): string[] {
	return fileMatches(store, file).flatMap((match) => {
		if (match.status !== 'voided') return [];
		let tip: MockMatch | undefined;
		let next: MockMatch | undefined = match;
		while (next) {
			const { code }: MockMatch = next;
			next = store.state.matches.find((m) => m.corrects === code);
			tip = next ?? tip;
		}
		return tip && tip.status !== 'voided' && tip.event?.code === file.event ? [tip.code] : [];
	});
}

function voidOut(store: MockStore, file: MockResultsFile, run: MockFileVoid): ResultsFileVoidOut {
	return {
		results_file: file.code,
		status: run.finishedAt === null ? 'running' : 'finished',
		total: run.codes.length,
		voided: run.voided.length,
		already_voided: run.alreadyVoided,
		refused: run.refused,
		corrected_matches: correctedVersions(store, file),
		created_at: run.createdAt,
		finished_at: run.finishedAt
	};
}

/** `void_results_file`, after the reason passed schema validation. */
export function voidResultsFile(store: MockStore, email: string, code: string): FileVoidResult {
	if (!store.steppedUp()) return { ok: false, kind: 'reauthenticate' };
	const found = managedFile(store, email, code);
	if (!found) return { ok: false, kind: 'not_found' };
	const { file, event } = found;
	if (changeWindowClosed(event)) return { ok: false, kind: 'change_window_closed' };
	if (file.voidRun?.finishedAt === null) return { ok: false, kind: 'conflict' };
	failForVoid(store, file);
	file.voidRun = {
		by: email,
		createdAt: new Date().toISOString(),
		finishedAt: null,
		codes: fileMatches(store, file).map((match) => match.code),
		done: 0,
		voided: [],
		alreadyVoided: 0,
		refused: 0
	};
	return { ok: true, run: voidOut(store, file, file.voidRun) };
}

/** `_void_as_organizer`: in the trial, only a match that waits for confirmation is voided. */
function voidOne(store: MockStore, run: MockFileVoid, code: string, event: MockEvent): void {
	const match = store.matchByCode(code);
	if (!match || match.status === 'voided') {
		run.alreadyVoided += 1;
		return;
	}
	const refusal = organizerRefusal(store, run.by, event, match);
	const allowed =
		refusal === null ||
		(refusal === 'organizer_trial' && match.status === 'pending' && !changeWindowClosed(event));
	if (!allowed) {
		run.refused += 1;
		return;
	}
	voidAsOrganizer(match);
	run.voided.push(code);
}

/** `get_results_file_void`: the latest void by any member, null for a 404. */
export function readResultsFileVoid(
	store: MockStore,
	email: string,
	code: string
): ResultsFileVoidOut | null {
	const found = managedFile(store, email, code);
	const run = found?.file.voidRun;
	if (!found || !run) return null;
	if (run.finishedAt === null) {
		const upTo = run.done + Math.ceil(run.codes.length / 2);
		for (const next of run.codes.slice(run.done, upTo)) voidOne(store, run, next, found.event);
		run.done = Math.min(run.codes.length, upTo);
		if (run.done === run.codes.length) {
			run.finishedAt = new Date().toISOString();
			for (const voided of run.voided) {
				const match = store.matchByCode(voided);
				if (match)
					store.notifyPlayers([...match.teamA, ...match.teamB], 'match_voided', match.code);
			}
		}
	}
	return voidOut(store, found.file, run);
}
