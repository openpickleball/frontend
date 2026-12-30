/**
 * Mappers from the API's DTOs (the generated `components['schemas']` types) to the
 * domain models. They rename fields to camelCase and parse codes into branded types.
 * Nothing else: derived values (`winner`, `needsViewerConfirmation`) are functions in `models.ts`.
 * The signed-in player's side is not derived from the codes: the API sends `my_team`, which
 * becomes `viewerSide`, the one source for it.
 *
 * Only `import type` from `api/generated` is allowed here (proposal.md, section 3).
 *
 * Privacy: the API sends a hidden player as `code: null`, with "Deleted player" (the account
 * was deleted) or "Inactive player" (it is turned off) as the name. The backend decides who is
 * hidden and keeps the real name back. The mapper keeps the name as sent, and the null code,
 * never the name, tells that a player is hidden.
 *
 * A code the API sends that is not a valid OPEN code is a broken contract, not user
 * input. The mappers throw a `MappingError` for it instead of guessing.
 */
import type { components } from '../api/generated/open';
import { parseMatchCode, parsePlayerCode } from './codes';
import {
	EVENT_KINDS,
	type EventKind,
	type EventMatch,
	type Game,
	type Hold,
	type Match,
	type OrganizerEvent,
	type Player,
	type Team,
	type VoidDispute
} from './models';
import { DEFAULT_WIN_BY } from './scores';
import {
	RESULT_ROWS,
	RESULTS_FILE_STATUSES,
	UPLOAD_VOID_STATUSES,
	type ResultRowKind,
	type ResultsFile,
	type ResultsFileStatus,
	type ResultsPreview,
	type ResultsRow,
	type ResultsIssue,
	type UploadSummary,
	type UploadVoid,
	type UploadVoidStatus
} from './results-file';

type Schemas = components['schemas'];

export type MatchDto = Schemas['MatchOut'];
/** A match from `GET me/matches`: a `MatchOut` plus the change it made to the player's rating. */
export type MyMatchDto = Schemas['MyMatchOut'];
/** A match from `GET matches/{code}`: a `MyMatchOut` plus the text about that change. */
export type MyMatchPageDto = Schemas['MyMatchPageOut'];
export type PagedMyMatchDto = Schemas['PagedMyMatchOut'];
/** A match on a player's list: a `MatchOut` plus the change it made to the listed player's rating. */
export type PlayerMatchDto = Schemas['PlayerMatchOut'];
export type PagedPlayerMatchDto = Schemas['PagedPlayerMatchOut'];
export type ParticipantDto = Schemas['ParticipantOut'];
export type GameDto = Schemas['GameOut'];
export type PagedMatchDto = Schemas['PagedMatchOut'];
/** A match of an organizer's Event: a `MatchOut`, the results file that recorded it and its label. */
export type EventMatchDto = Schemas['EventMatchOut'];
export type PagedEventMatchDto = Schemas['PagedEventMatchOut'];
export type HoldDto = Schemas['HoldOut'];
export type PagedHoldDto = Schemas['PagedHoldOut'];
export type EventDto = Schemas['EventOut'];
export type PagedEventDto = Schemas['PagedEventOut'];
export type ResultsFileDto = Schemas['ResultsFileOut'];
export type ResultsPreviewDto = Schemas['ResultsPreviewOut'];
export type UploadSummaryDto = Schemas['ResultsFileSummaryOut'];
export type PagedUploadSummaryDto = Schemas['PagedResultsFileSummaryOut'];
export type UploadVoidDto = Schemas['ResultsFileVoidOut'];

/** The API sent something the app cannot read. This is a bug on one side, not a user mistake. */
export class MappingError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'MappingError';
	}
}

/** One page of matches: the domain matches and the total across all pages. */
export type MatchPage = {
	items: Match[];
	count: number;
};

/** One page of held matches and the total across all pages. */
export type HoldPage = {
	items: Hold[];
	count: number;
};

export function toPlayer(dto: ParticipantDto): Player {
	if (dto.code === null) {
		return { code: null, displayName: dto.display_name };
	}
	const code = parsePlayerCode(dto.code);
	if (!code.ok) throw new MappingError('The API sent a player with an invalid OPEN Code.');
	return { code: code.value, displayName: dto.display_name };
}

export function toGame(dto: GameDto): Game {
	return { number: dto.number, teamA: dto.team_a, teamB: dto.team_b };
}

function toVoidDispute(dto: Schemas['VoidDisputeOut']): VoidDispute {
	return {
		open: dto.open,
		endsOn: dto.ends_on,
		canDisputeUntil: dto.can_dispute_until,
		mine: dto.my_dispute,
		outcome: dto.outcome
	};
}

/** What was played: the part of a match that every list of matches sends, a club's too. */
export function toPlayed(
	dto: Pick<MatchDto, 'code' | 'format' | 'played_on' | 'best_of' | 'team_a' | 'team_b' | 'games'>
): Pick<Match, 'code' | 'format' | 'playedOn' | 'bestOf' | 'teamA' | 'teamB' | 'games'> {
	const code = parseMatchCode(dto.code);
	if (!code.ok) throw new MappingError('The API sent a match with an invalid OPEN Code.');
	const team = (side: Team['side'], players: readonly ParticipantDto[]): Team => ({
		side,
		players: players.map(toPlayer)
	});
	return {
		code: code.value,
		format: dto.format,
		playedOn: dto.played_on,
		bestOf: dto.best_of,
		teamA: team('a', dto.team_a),
		teamB: team('b', dto.team_b),
		games: dto.games.map(toGame)
	};
}

export function toMatch(dto: MatchDto | MyMatchDto | MyMatchPageDto | PlayerMatchDto): Match {
	return {
		...toPlayed(dto),
		status: dto.status,
		scoringType: dto.scoring_type,
		// The types say both are always sent, but a backend older than v0.1.3 sends neither, and the app
		// can be released before it. Such a match is win by 2 with no cap.
		winBy: dto.win_by ?? DEFAULT_WIN_BY,
		scoreCap: dto.score_cap ?? null,
		gameTarget: dto.game_target,
		viewerSide: dto.my_team === null ? null : dto.my_team === 'A' ? 'a' : 'b',
		viewerDecision: dto.my_decision,
		// The types say both are always sent, but a backend of v0.1.3 or older sends neither. The app
		// then offers neither action, and doesn't guess from the latest decision.
		canDispute: dto.can_dispute ?? false,
		canWithdrawDispute: dto.can_withdraw_dispute ?? false,
		confirmedBySide: dto.confirmed_by_team,
		createdAt: dto.created_at,
		event:
			dto.event === null
				? null
				: { code: dto.event.code, name: dto.event.name, organizer: dto.event.organizer },
		club: dto.club === null ? null : { code: dto.club.code, name: dto.club.name },
		// An older backend doesn't send it, so it can be undefined here.
		sentByApp: dto.sent_by_app ? { name: dto.sent_by_app.name } : null,
		// A backend from before ADR 0148 doesn't send it.
		anotherMatch: dto.another_match ?? false,
		// A backend of v0.1.3 or older doesn't send it. The app then shows a voided match as before.
		voidDispute: dto.void_dispute ? toVoidDispute(dto.void_dispute) : null,
		viewerState: dto.viewer_state,
		// `GET me/matches`, `GET matches/{code}` and `GET players/{code}/matches` send it. Never worked out here.
		...('rating_change' in dto
			? {
					ratingChange: dto.rating_change
						? {
								delta: dto.rating_change.delta,
								provisional: dto.rating_change.provisional,
								demonstration: dto.rating_change.demonstration
							}
						: null
				}
			: {}),
		// Only `GET matches/{code}` sends it. Shown as sent.
		...('rating_change_explanation' in dto
			? { ratingExplanation: dto.rating_change_explanation }
			: {})
	};
}

export function toMatchPage(dto: PagedMatchDto | PagedMyMatchDto | PagedPlayerMatchDto): MatchPage {
	return { items: dto.items.map(toMatch), count: dto.count };
}

export function toEventMatch(dto: EventMatchDto): EventMatch {
	return {
		...toMatch(dto),
		resultsFile: dto.results_file ?? null,
		eventLabel: dto.event_label ?? ''
	};
}

/** One page of an Event's matches and the total across all pages. */
export type EventMatchPage = { items: EventMatch[]; count: number };

export function toEventMatchPage(dto: PagedEventMatchDto): EventMatchPage {
	return { items: dto.items.map(toEventMatch), count: dto.count };
}

export function toHold(dto: HoldDto): Hold {
	return { match: toMatch(dto.match), vouched: dto.vouched };
}

export function toHoldPage(dto: PagedHoldDto): HoldPage {
	return { items: dto.items.map(toHold), count: dto.count };
}

/** One page of an organizer's Events and the total across all pages. */
export type OrganizerEventPage = {
	items: OrganizerEvent[];
	count: number;
};

function isEventKind(kind: string): kind is EventKind {
	return (EVENT_KINDS as readonly string[]).includes(kind);
}

export function toOrganizerEvent(dto: EventDto): OrganizerEvent {
	if (!isEventKind(dto.kind)) throw new MappingError('The API sent an Event of an unknown kind.');
	return {
		code: dto.code,
		name: dto.name,
		kind: dto.kind,
		organizer: dto.organizer,
		club: dto.club ?? null,
		startDate: dto.start_date,
		endDate: dto.end_date
	};
}

export function toOrganizerEventPage(dto: PagedEventDto): OrganizerEventPage {
	return { items: dto.items.map(toOrganizerEvent), count: dto.count };
}

const isResultsFileStatus = (status: string): status is ResultsFileStatus =>
	(RESULTS_FILE_STATUSES as readonly string[]).includes(status);

const isResultRow = (result: string): result is ResultRowKind =>
	(RESULT_ROWS as readonly string[]).includes(result);

const toIssue = ({ columns, code, message }: Schemas['ResultsIssueOut']): ResultsIssue => ({
	columns: [...columns],
	code,
	message
});

function toResultsRow(row: Schemas['ResultsRowOut']): ResultsRow {
	if (!isResultRow(row.result)) {
		throw new MappingError('The API sent a results row with an unknown result.');
	}
	return {
		row: row.row,
		sequence: row.sequence,
		result: row.result,
		match: row.match ?? null,
		issues: row.issues.map(toIssue),
		warnings: row.warnings.map(toIssue)
	};
}

export function toResultsPreview(dto: ResultsPreviewDto): ResultsPreview {
	return {
		error: dto.error ?? null,
		recorded: dto.recorded,
		duplicates: dto.duplicates,
		failed: dto.failed,
		rows: dto.rows.map(toResultsRow)
	};
}

export function toResultsFile(dto: ResultsFileDto): ResultsFile {
	if (!isResultsFileStatus(dto.status)) {
		throw new MappingError('The API sent a results file with an unknown status.');
	}
	return {
		code: dto.code,
		event: dto.event,
		status: dto.status,
		error: dto.error ?? null,
		recorded: dto.recorded,
		duplicates: dto.duplicates,
		failed: dto.failed,
		gameTarget: dto.game_target,
		winBy: dto.win_by ?? DEFAULT_WIN_BY,
		scoreCap: dto.score_cap ?? null,
		location: dto.location,
		createdAt: dto.created_at,
		processedAt: dto.processed_at ?? null,
		rows: dto.rows.map(toResultsRow)
	};
}

export function toUploadSummary(dto: UploadSummaryDto): UploadSummary {
	if (!isResultsFileStatus(dto.status)) {
		throw new MappingError('The API sent a results file with an unknown status.');
	}
	return {
		code: dto.code,
		status: dto.status,
		error: dto.error ?? null,
		createdAt: dto.created_at,
		processedAt: dto.processed_at ?? null,
		recorded: dto.recorded,
		duplicates: dto.duplicates,
		failed: dto.failed,
		canReadReport: dto.can_read_report
	};
}

/** One page of an Event's results files and the total across all pages. */
export type UploadPage = { items: UploadSummary[]; count: number };

export function toUploadPage(dto: PagedUploadSummaryDto): UploadPage {
	return { items: dto.items.map(toUploadSummary), count: dto.count };
}

const isUploadVoidStatus = (status: string): status is UploadVoidStatus =>
	(UPLOAD_VOID_STATUSES as readonly string[]).includes(status);

export function toUploadVoid(dto: UploadVoidDto): UploadVoid {
	if (!isUploadVoidStatus(dto.status)) {
		throw new MappingError('The API sent the void of a results file with an unknown status.');
	}
	return {
		status: dto.status,
		total: dto.total,
		voided: dto.voided,
		alreadyVoided: dto.already_voided,
		refused: dto.refused,
		correctedMatches: [...dto.corrected_matches],
		createdAt: dto.created_at,
		finishedAt: dto.finished_at ?? null
	};
}
