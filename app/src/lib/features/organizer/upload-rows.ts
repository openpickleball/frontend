/** The matches of an upload as table rows, groups and counts (`upload-matches.svelte`). */
import {
	earliestPlayedOn,
	winner,
	type EventMatch,
	type Match,
	type MatchStatus
} from '#lib/domain/index.js';
import { STATUS_LABELS, formatDate, scoreLine, teamNames } from '#lib/features/matches/index.js';
import { groupByLabel, type MatchTableGroup, type MatchTableRow } from './match-table.js';

const STATUS_ORDER = ['confirmed', 'pending', 'disputed', 'voided'] as const;

function toRow(event: string, match: EventMatch): MatchTableRow {
	const won = winner(match);
	const [first, second] = won === 'b' ? [match.teamB, match.teamA] : [match.teamA, match.teamB];
	return {
		key: match.code,
		href: `/organizer/events/${event}/matches/${match.code}`,
		first: teamNames(first),
		second: teamNames(second),
		decided: won !== null,
		date: formatDate(match.playedOn),
		scores: scoreLine(match, first.side),
		badge: { label: STATUS_LABELS[match.status], variant: match.status },
		notes: []
	};
}

/** The rows in the order given, under each label in the order it first comes up. */
export const uploadGroups = (event: string, matches: readonly EventMatch[]): MatchTableGroup[] =>
	groupByLabel(matches.map((match) => [match.eventLabel, toRow(event, match)]));

export type StatusCount = { status: MatchStatus; label: string; count: number };

/** How many of the matches have each status now. */
export function statusCounts(matches: readonly Match[]): StatusCount[] {
	return STATUS_ORDER.map((status) => ({
		status,
		label: STATUS_LABELS[status],
		count: matches.filter((match) => match.status === status).length
	}));
}

/**
 * The matches a void of the upload would go for: not voided yet, and not a disputed one the member
 * played in. In the trial only the pending ones. The backend decides, and can still leave some.
 */
export function voidable<T extends Match>(matches: readonly T[], inTrial: boolean): T[] {
	return matches.filter((match) => {
		if (inTrial) return match.status === 'pending';
		if (match.status === 'voided') return false;
		return !(match.status === 'disputed' && match.viewerSide !== null);
	});
}

/** How many were played too long ago to be sent to OPEN again. */
export function tooOldToUpload(matches: readonly Match[]): number {
	const earliest = earliestPlayedOn();
	return matches.filter((match) => match.playedOn < earliest).length;
}
