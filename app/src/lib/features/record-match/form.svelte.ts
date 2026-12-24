/**
 * The state of the "Record a match" form, built with runes.
 *
 * The form holds what the player typed: chips for the players, text for the scores. `input` turns
 * that into a `MatchInput` for the domain rules, so the same rules run here as on the backend.
 * Every error is keyed like the backend's 422 fields (`played_on`, `team_b.0`, `games.1`), so a
 * client-side issue and a server-side one land on the same field.
 */
import { AGREEMENTS_REQUIRED, MFA_REQUIRED, isAppError, type AppError } from '#lib/api/index.js';
import {
	MATCH_MAX_AGE_DAYS,
	MAX_GAMES,
	earliestPlayedOn,
	groupIssues,
	parsePlayerCode,
	todayLocal,
	validateMatch,
	withNamed,
	type FieldErrors,
	type GameTarget,
	type Match,
	type MatchCode,
	type MatchFormat,
	type MatchInput,
	type PlayerCode,
	type ScoringType,
	type WinBy
} from '#lib/domain/index.js';
import { CodeNames, type LookupFn } from './code-names.js';
import type { Draft, OrganizerDraft } from './draft.js';
import { looksLikeCode } from '#lib/features/find-players/index.js';
import { duplicateMatchCode, submitMatch, type SubmitFn, type SubmitResult } from './service.js';

/**
 * Keeps a match on the device to send later, with the earlier reports the player said it is not.
 * Resolves to the kept match's id in the queue. Rejects when it can't.
 */
export type QueueFn = (
	input: MatchInput,
	own: PlayerCode,
	form: Draft,
	separateFrom?: readonly MatchCode[]
) => Promise<{ id: string } | undefined>;

/** One place for a player's OPEN code: a chip once it checks out, a text box until then. */
export type Slot = {
	code: PlayerCode | null;
	name: string;
	text: string;
	error: string;
	/** No active player has the code. A note, not an error: the backend still decides. */
	notFound: boolean;
};
/** One game's scores as typed. */
export type GameRow = { a: string; b: string };

/** The values a server error is matched against, as they were at one moment. */
type FormView = {
	playedOn: string;
	format: string;
	gameTarget: number;
	scoringType: string;
	winBy: number;
	scoreCap: string;
	games: GameRow[];
	own: string;
	partner: string;
	opponents: string[];
	reason: string;
	input: string;
};

/** An entry in the error summary. `target` is the id of the field to focus, if there is one. */
export type SummaryEntry = { key: string; message: string; target: string | null };

/** An edit while the match was checked, when the same teams already have one that day. */
const CHANGED_MESSAGE =
	"You changed it while we were checking it, so it wasn't recorded. Record it again.";

/** What went wrong when sending, other than a field error. */
export type Failure =
	| { kind: 'offline'; message: string }
	| { kind: 'duplicate'; message: string; matchCode: string | null }
	/** The backend refused this player as the submitter. */
	| { kind: 'forbidden'; message: string }
	/** A correction the backend answered with 404: in practice, a match played at an event. */
	| { kind: 'organizer'; message: string }
	/** A correction the backend answered with 409: the match is no longer pending or disputed. */
	| { kind: 'conflict'; message: string }
	/** An organizer's change of an Event's match, in the page's own words (`Explain`). */
	| ({ kind: 'organizer-change' } & ChangeRefusal)
	| { kind: 'other'; message: string };

/** Why an organizer's change did not go through. `final`: sending again would fail the same way. */
export type ChangeRefusal = { message: string; final: boolean; twoFactorLink: boolean };

/** Words a failed change, or null when there is nothing to say, such as after Cancel. */
export type Explain = (cause: unknown) => ChangeRefusal | null;

/** How an organizer's form differs from a player's. */
export type OrganizerMode = {
	/** A correction asks for a reason. A new match doesn't. */
	asksReason: boolean;
	/** The Event's dates, and what to say about a date outside them. */
	dates: { min: string; max: string; message: string };
};

export const OFFLINE_MESSAGE = 'We lost the connection. Your match may not have been saved.';
export const FORBIDDEN_MESSAGE =
	"We couldn't record this match. You can only record a match you played in.";
export const CORRECT_FORBIDDEN_MESSAGE =
	"We couldn't correct this match. You can only correct a match you played in.";
/**
 * `correct_match` answers 404 for a match with an event or a club. The match page doesn't offer
 * Correct on one (`canCorrect`), and the correction page explains why, so this is a fallback for a
 * match whose Event or Club the app hadn't seen yet.
 */
export const ORGANIZER_ONLY_MESSAGE = 'This match can only be changed by its organizer';
export const CORRECT_CONFLICT_MESSAGE = "This match can't be corrected now";
export const DUPLICATE_MESSAGE = 'This match was already recorded';
/** An organizer's correction that repeats a match already recorded (409 `duplicate_match`). */
export const SETTLE_DUPLICATE_MESSAGE = 'A match with these teams, date and score already exists.';
/** An organizer's correction that got no answer. It is never queued. */
export const SETTLE_OFFLINE_MESSAGE = 'We lost the connection.';
/** Said next to every settle reason field: the reason is kept for good. */
export const SETTLE_REASON_NOTE =
	"The reason is kept in the match's record, which can't be erased. Don't name a player in it.";
/** Said under the save button of an organizer's correction. */
export const SETTLE_SUBMIT_NOTE =
	"This voids the disputed match and records the corrected one with a new match code. The corrected match is confirmed, and counts unless it's on hold.";
/** The same for a voided match, whose void was disputed. */
export const SETTLE_VOID_SUBMIT_NOTE =
	'This records the right result as a new match with a new match code. The voided match stays voided.';
/** The longest settle reason the backend takes. */
export const SETTLE_REASON_MAX_LENGTH = 1000;
/** An organizer's correction with no reason, or one of only spaces. */
export const REASON_MISSING_MESSAGE = 'Enter a reason.';
/** An organizer's correction the backend answered with 409: the dispute was settled or ended. */
export const SETTLE_CONFLICT_MESSAGE =
	'This match is no longer disputed, so there is nothing to settle.';
/** The same 409 for a voided match, whose void was disputed. */
export const SETTLE_VOID_CONFLICT_MESSAGE =
	'This void is no longer disputed, so there is nothing to settle.';
/**
 * An organizer's correction the backend answered with 404: the account may not settle the match
 * any more, or a Club the match names hasn't consented to the organizer.
 */
export const SETTLE_NOT_FOUND_MESSAGE =
	"You can't settle this dispute. You may no longer be a member of its organizer, or it may need a club's consent.";

const emptySlot = (): Slot => ({
	code: null,
	name: '',
	text: '',
	error: '',
	notFound: false
});

/**
 * A game's score text as a number. A leading minus is kept, so the rules can say a score cannot be
 * negative. Anything else that is not a whole number becomes NaN, which the rules refuse.
 */
function scoreOf(text: string): number {
	const trimmed = text.trim();
	return /^-?\d{1,3}$/.test(trimmed) ? Number(trimmed) : NaN;
}

/**
 * The score cap's text as a number, or null when it is empty. Anything else that is not a whole
 * number becomes NaN, which the rules refuse. The field and a stored draft hold at most three
 * digits. A correction starts from the match's own cap, which can be longer if another app recorded
 * it, so any length is read.
 */
function capOf(text: string): number | null {
	const trimmed = text.trim();
	if (trimmed === '') return null;
	return /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

/** A new match played too long ago. The backend words it for every sender, and this for a player. */
export const TOO_OLD_MESSAGE = `A match must be recorded within ${MATCH_MAX_AGE_DAYS} days of the day it was played.`;

/**
 * Dates before this get a hint to check the year. Only a correction or a settle shows it: it may
 * keep any date its match has, and a new match this old is refused.
 */
export const HINT_BEFORE_DATE = '2000-01-01';

/** The `games.<i>` bucket a game error belongs to, so `games.1.team_a` shows with `games.1`. */
function bucket(key: string): string {
	const found = /^games\.(\d+)(?:\.|$)/.exec(key);
	return found ? `games.${found[1]}` : key;
}

function order(key: string): number {
	if (key === 'played_on') return 0;
	if (key === 'format') return 1;
	if (key.startsWith('team_a')) return 2;
	if (key.startsWith('team_b')) return 3;
	if (key === 'game_target' || key === 'scoring_type') return 4;
	if (key === 'win_by') return 4.1;
	if (key === 'score_cap') return 4.2;
	if (key === 'games') return 5;
	const game = /^games\.(\d+)$/.exec(key);
	if (game) return 6 + Number(game[1]) / 10;
	if (key === 'reason') return 8;
	return 9;
}

export class RecordForm {
	/**
	 * The signed-in player's own code. Always on team A, and cannot be removed. In `settling` mode
	 * it is the first team's first player, since the organizer plays in neither team. Null in
	 * `organizer` mode, where `first` is that player's slot.
	 */
	readonly own: PlayerCode | null;

	format = $state<MatchFormat>('doubles');
	playedOn = $state(todayLocal());
	gameTarget = $state<GameTarget>(11);
	scoringType = $state<ScoringType>('side_out');
	winBy = $state<WinBy>(2);
	/** The score cap as typed. Empty for none. */
	scoreCap = $state('');
	/** Team A's first player in `organizer` mode, a slot like any other. Unused in the others. */
	first = $state<Slot>(emptySlot());
	partner = $state<Slot>(emptySlot());
	opponents = $state<[Slot, Slot]>([emptySlot(), emptySlot()]);
	games = $state<GameRow[]>([{ a: '', b: '' }]);
	/** Why the organizer corrects the match. Only an organizer's correction asks for it. */
	reason = $state('');

	/** Set once the player has tried to submit: every error shows from then on. */
	submitted = $state(false);
	sending = $state(false);
	failure = $state<Failure | null>(null);
	#touched = $state<Record<string, boolean>>({});
	/** The earlier matches to ask about, and the values in the form when they were found. */
	#question = $state<{ earlier: readonly Match[]; input: string } | null>(null);
	/** The earlier reports the player said this match is not, and the teams and date they said it of. */
	#named = $state<{ codes: readonly MatchCode[]; lineup: string } | null>(null);
	/**
	 * The backend's field errors. Each one is kept with the value of its own field when the server
	 * answered, and is dropped once that field changes. A game's error is also dropped when the game
	 * target, win-by or score cap changes, since those decide whether a score is right. Other edits
	 * leave it alone.
	 */
	#server = $state<{ fields: FieldErrors; values: Record<string, string> } | null>(null);

	/**
	 * True when the form corrects a match. The players and the format are the match's and can't
	 * change (a correction keeps the same two teams), and a 404 or 409 reads as a correction's.
	 */
	readonly correcting: boolean;

	/**
	 * True when an organizer settles a dispute by correcting the match. It is a correction, so
	 * `correcting` is true too, and `own` is the first team's first player, not the organizer. It
	 * needs a reason, and a 404 or 409 reads as a settle's.
	 */
	readonly settling: boolean;

	/** True when the match it settles is voided, and the dispute is of its void. */
	readonly #ofVoid: boolean;

	/** Set when an Event's organizer adds or corrects one of its matches. `own` is null then. */
	readonly organizer: OrganizerMode | null;

	/** Finds the names behind typed codes. Null without a `lookup`: the codes then stay alone. */
	readonly #names: CodeNames | null;

	/**
	 * The oldest day a new match may be played on. Undefined for a correction, which may keep its
	 * match's date: the backend decides about a new one. `refreshEarliest` works it out again.
	 */
	earliest = $state<string>();

	constructor(
		own: PlayerCode | null,
		{
			correcting = false,
			settling = false,
			ofVoid = false,
			organizer = null,
			lookup
		}: {
			correcting?: boolean;
			settling?: boolean;
			ofVoid?: boolean;
			organizer?: OrganizerMode | null;
			lookup?: LookupFn;
		} = {}
	) {
		this.own = own;
		this.organizer = organizer;
		this.correcting = correcting || settling;
		this.settling = settling;
		this.#ofVoid = ofVoid;
		this.#names = lookup
			? new CodeNames(lookup, () => [this.first, this.partner, ...this.opponents])
			: null;
		this.refreshEarliest();
	}

	/** Work `earliest` out from the time now, so a form left open past midnight is right. */
	refreshEarliest(): void {
		const corrects = this.correcting || this.organizer?.asksReason;
		this.earliest = corrects ? undefined : earliestPlayedOn();
	}

	/** Team A's first player: the fixed one, or whoever is in the first slot. */
	get firstCode(): PlayerCode | null {
		return this.own ?? this.first.code;
	}

	/** What the player has entered, in a shape that can be kept and put back with `restore`. */
	get draft(): Draft {
		const slot = (s: Slot) => ({ code: s.code, name: s.code ? s.name : '' });
		return {
			format: this.format,
			playedOn: this.playedOn,
			gameTarget: this.gameTarget,
			scoringType: this.scoringType,
			winBy: this.winBy,
			scoreCap: this.scoreCap,
			partner: slot(this.partner),
			opponents: [slot(this.opponents[0]), slot(this.opponents[1])],
			games: this.games.map((g) => ({ a: g.a, b: g.b }))
		};
	}

	/** Put a kept draft back. A code that is the player's own or is repeated is left out. */
	restore(draft: Draft | OrganizerDraft): void {
		const seen: string[] = this.own ? [this.own] : [];
		const fill = (target: Slot, from: { code: PlayerCode | null; name: string }) => {
			const usable = from.code !== null && !seen.includes(from.code);
			if (usable) seen.push(from.code!);
			target.code = usable ? from.code : null;
			target.name = usable ? from.name : '';
			target.notFound = false;
		};
		this.format = draft.format;
		this.playedOn = draft.playedOn;
		this.gameTarget = draft.gameTarget;
		this.scoringType = draft.scoringType;
		this.winBy = draft.winBy;
		this.scoreCap = draft.scoreCap;
		if ('first' in draft) fill(this.first, draft.first);
		fill(this.partner, draft.partner);
		fill(this.opponents[0], draft.opponents[0]);
		fill(this.opponents[1], draft.opponents[1]);
		this.games = draft.games.map((g) => ({ ...g }));
	}

	get doubles(): boolean {
		return this.format === 'doubles';
	}

	/** The opponent slots in use. */
	get visibleOpponents(): Slot[] {
		return this.doubles ? [this.opponents[0], this.opponents[1]] : [this.opponents[0]];
	}

	get canAddGame(): boolean {
		return this.games.length < MAX_GAMES;
	}

	get canRemoveGame(): boolean {
		return this.games.length > 1;
	}

	/** What the domain rules and the service take. */
	get input(): MatchInput {
		const teamA = [
			...(this.firstCode ? [this.firstCode] : []),
			...(this.doubles && this.partner.code ? [this.partner.code] : [])
		];
		const teamB = this.visibleOpponents.flatMap((slot) => (slot.code ? [slot.code] : []));
		return {
			format: this.format,
			playedOn: this.playedOn,
			teamA,
			teamB,
			games: this.games.map((g) => ({ teamA: scoreOf(g.a), teamB: scoreOf(g.b) })),
			gameTarget: this.gameTarget,
			scoringType: this.scoringType,
			winBy: this.winBy,
			scoreCap: capOf(this.scoreCap)
		};
	}

	/**
	 * Who plays and when: what an answer about another match belongs to. The order within a team
	 * doesn't matter, as in `sameTeams`.
	 */
	get #lineup(): string {
		const { teamA, teamB, playedOn } = this.input;
		const sorted = (team: readonly string[]) => [...team].sort();
		return JSON.stringify([playedOn, sorted(teamA), sorted(teamB)]);
	}

	/**
	 * The matches players already reported for these teams on this day, for the player to say whether
	 * this is another one (frontend#783). Null when there is nothing to ask, and once anything in the
	 * form changes: the next send looks again. The one that No opens comes first.
	 */
	get question(): readonly Match[] | null {
		const asked = this.#question;
		return asked && asked.input === JSON.stringify(this.input) ? asked.earlier : null;
	}

	/** The match to open when the player says it is the same one. Null with no question. */
	get sameMatchCode(): MatchCode | null {
		return this.question?.[0]?.code ?? null;
	}

	/** The earlier reports the player said this match is not. Only for these teams and this date. */
	get named(): readonly MatchCode[] {
		return this.#named?.lineup === this.#lineup ? this.#named.codes : [];
	}

	/** Players still to add. These only show once the player has tried to submit. */
	get #missing(): FieldErrors {
		const missing: FieldErrors = {};
		if (this.organizer) {
			const add = (key: string, slot: Slot, team: string, place: string) => {
				if (slot.code) return;
				missing[key] = [`Add the ${team} team's ${this.doubles ? `${place} player` : 'player'}.`];
			};
			add('team_a.0', this.first, 'first', 'first');
			if (this.doubles) add('team_a.1', this.partner, 'first', 'second');
			add('team_b.0', this.opponents[0], 'second', 'first');
			if (this.doubles) add('team_b.1', this.opponents[1], 'second', 'second');
			return missing;
		}
		if (this.doubles && !this.partner.code) {
			missing['team_a.1'] = ["Add your partner's OPEN Code."];
		}
		this.visibleOpponents.forEach((slot, index) => {
			if (slot.code) return;
			const who = !this.doubles
				? 'your opponent'
				: index === 0
					? 'the first opponent'
					: 'the second opponent';
			missing[`team_b.${index}`] = [`Add ${who}'s OPEN Code.`];
		});
		return missing;
	}

	/** Problems with codes that were typed but did not check out. */
	get #typed(): FieldErrors {
		const typed: FieldErrors = {};
		if (this.organizer && this.first.error) typed['team_a.0'] = [this.first.error];
		if (this.doubles && this.partner.error) typed['team_a.1'] = [this.partner.error];
		const asksReason = this.settling || this.organizer?.asksReason;
		if (asksReason && this.submitted && this.reason.trim() === '') {
			typed.reason = [REASON_MISSING_MESSAGE];
		}
		this.visibleOpponents.forEach((slot, index) => {
			if (slot.error) typed[`team_b.${index}`] = [slot.error];
		});
		return typed;
	}

	/** The domain rules' issues, minus team sizes, which `#missing` words better for chips. */
	get #rules(): FieldErrors {
		const result = validateMatch(this.input, undefined, this.earliest);
		const issues = result.ok ? [] : result.error.filter((issue) => issue.code !== 'team_size');
		const rules = groupIssues(
			issues.map((issue) => {
				if (issue.code === 'too_old') return { ...issue, message: TOO_OLD_MESSAGE };
				const game = /^games\.(\d+)$/.exec(issue.field);
				if (!game || issue.code !== 'invalid_score') return issue;
				const row = this.games[Number(game[1])];
				if (row && (row.a.trim() === '' || row.b.trim() === '')) {
					return { ...issue, message: `Game ${Number(game[1]) + 1}: enter both scores.` };
				}
				return issue;
			})
		);
		// The rules allow a day of slack for time zones. The form holds to the player's own today.
		if (!rules.played_on && this.playedOn > todayLocal()) {
			rules.played_on = ['The date played cannot be in the future.'];
		}
		const dates = this.organizer?.dates;
		if (dates && !rules.played_on && (this.playedOn < dates.min || this.playedOn > dates.max)) {
			rules.played_on = [dates.message];
		}
		return rules;
	}

	/**
	 * A hint, never an error, for a valid date long ago in a correction, which may keep the match's
	 * date. It does not block saving. On a new match such a date is an error, so there is no hint.
	 */
	get dateHint(): string | null {
		const valid = /^\d{4}-\d{2}-\d{2}$/.test(this.playedOn) && !this.#rules.played_on;
		if (!valid || this.playedOn >= HINT_BEFORE_DATE) return null;
		return 'Check the year. This date is more than 25 years ago.';
	}

	/** The values the error matching reads, copied so a later edit cannot change them. */
	#view(): FormView {
		return {
			playedOn: this.playedOn,
			format: this.format,
			gameTarget: this.gameTarget,
			scoringType: this.scoringType,
			winBy: this.winBy,
			scoreCap: this.scoreCap,
			games: this.games.map((g) => ({ ...g })),
			own: this.firstCode ?? '',
			partner: this.partner.code ?? '',
			opponents: [this.opponents[0].code ?? '', this.opponents[1].code ?? ''],
			reason: this.reason,
			input: JSON.stringify(this.input)
		};
	}

	/** The value a server error key answered, so the error can go when that value changes. */
	#valueOf(key: string, v: FormView = this.#view()): string {
		if (key === 'played_on') return v.playedOn;
		if (key === 'format') return v.format;
		if (key === 'game_target') return String(v.gameTarget);
		if (key === 'scoring_type') return v.scoringType;
		if (key === 'win_by') return String(v.winBy);
		if (key === 'score_cap') return v.scoreCap;
		if (key === 'reason') return v.reason;
		if (key === 'games') return JSON.stringify(v.games);
		const game = /^games\.(\d+)(?:\.|$)/.exec(key);
		if (game) {
			// The settings decide whether a score is right, so changing one answers the error too.
			const row = v.games[Number(game[1])] ?? null;
			return JSON.stringify([row, v.gameTarget, v.winBy, v.scoreCap]);
		}
		const team = /^team_([ab])(?:\.(\d+))?$/.exec(key);
		if (team) {
			const side = team[1] === 'a' ? [v.own, v.partner] : v.opponents;
			const value = team[2] === undefined ? side : [side[Number(team[2])] ?? ''];
			return `${v.format}:${value.join(',')}`;
		}
		// A key we do not know goes when anything changes.
		return v.input;
	}

	/** The server's errors, each kept while the values it answered (`#valueOf`) are unchanged. */
	get serverErrors(): FieldErrors {
		if (!this.#server) return {};
		const kept: FieldErrors = {};
		for (const [key, messages] of Object.entries(this.#server.fields)) {
			if (this.#server.values[key] === this.#valueOf(key)) kept[key] = messages;
		}
		return kept;
	}

	/** Every error to show now, by field key, with game errors grouped under `games.<i>`. */
	get errors(): FieldErrors {
		const shown: FieldErrors = {};
		const add = (key: string, messages: string[]) => {
			const into = (shown[bucket(key)] ??= []);
			for (const message of messages) if (!into.includes(message)) into.push(message);
		};
		for (const [key, messages] of Object.entries(this.#typed)) add(key, messages);
		const rules = this.#rules;
		for (const [key, messages] of Object.entries(this.serverErrors)) {
			// One message about the date: the form's own, when it refuses the date too.
			if (key !== 'played_on' || !rules.played_on) add(key, messages);
		}
		for (const [key, messages] of Object.entries(rules)) {
			if (this.submitted || this.#touched[bucket(key)]) add(key, messages);
		}
		if (this.submitted) {
			for (const [key, messages] of Object.entries(this.#missing)) {
				if (!shown[key]) add(key, messages);
			}
		}
		return shown;
	}

	/** The error summary, in page order. One line per field. */
	get summary(): SummaryEntry[] {
		return Object.entries(this.errors)
			.sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
			.map(([key, messages]) => ({ key, message: messages[0], target: this.targetFor(key) }));
	}

	/**
	 * True when a score cap or a win by 1 could explain a refused score: win by is 2, and one team
	 * leads a game by a single point at or past the target. The summary then points to the settings.
	 */
	get settingsHint(): boolean {
		if (!this.submitted || this.winBy !== 2) return false;
		const input = this.input;
		const result = validateMatch(input);
		if (result.ok) return false;
		return result.error.some((issue) => {
			if (issue.code !== 'not_won_by_two' && issue.code !== 'played_past_target') return false;
			const game = input.games[Number(issue.field.split('.')[1])];
			return Math.abs(game.teamA - game.teamB) === 1;
		});
	}

	/** The id of the field an error belongs to. Null for an error about the form as a whole. */
	targetFor(key: string): string | null {
		if (key === 'played_on') return 'played-on';
		if (this.organizer && (key === 'team_a.0' || key === 'team_a')) return 'first-player';
		if (key === 'team_a.1' || key === 'team_a') return this.doubles ? 'partner' : 'opponent-0';
		const opponent = /^team_b(?:\.(\d+))?$/.exec(key);
		if (opponent) return `opponent-${Math.min(Number(opponent[1] ?? 0), this.doubles ? 1 : 0)}`;
		if (key === 'win_by') return 'win-by';
		if (key === 'score_cap') return 'score-cap';
		if (key === 'games') return 'game-0-a';
		if (key === 'reason') return 'settle-reason';
		const game = /^games\.(\d+)$/.exec(key);
		if (game) return `game-${game[1]}-a`;
		return null;
	}

	/** A field has been left: show its rule errors from now on. */
	touch(key: string): void {
		if (key === 'played_on') this.refreshEarliest();
		this.#touched[bucket(key)] = true;
	}

	// Players

	/** Turn what was typed into a chip, or say what is wrong with it. Empty text is left alone. */
	commit(slot: Slot): boolean {
		if (!this.#fill(slot)) return false;
		if (slot.code) this.#names?.ask(slot.code);
		return true;
	}

	/** Look up the codes that still have no name: once the form is filled, and back online. */
	lookUpNames(): void {
		this.#names?.fill();
	}

	/** The form is done, or its account has gone: a name still to come changes nothing. */
	stopLookups(): void {
		this.#names?.stop();
	}

	#fill(slot: Slot): boolean {
		const text = slot.text.trim();
		if (text === '') {
			slot.error = '';
			return false;
		}
		const parsed = parsePlayerCode(text);
		if (!parsed.ok) {
			slot.error = looksLikeCode(text)
				? parsed.error.message
				: 'Pick a player from the list, or enter their OPEN Code.';
			return false;
		}
		// Only the slots in use count. Singles ignores a partner or second opponent entered before.
		const taken = [
			this.firstCode,
			...(this.doubles ? [this.partner.code] : []),
			...this.visibleOpponents.map((s) => s.code)
		];
		if (taken.includes(parsed.value)) {
			slot.error = 'This player is already in the match.';
			return false;
		}
		slot.code = parsed.value;
		slot.name = '';
		slot.text = '';
		slot.error = '';
		slot.notFound = false;
		return true;
	}

	/** Fill a slot with a player found by name. A player already in the match is refused like a typed code. */
	choose(slot: Slot, hit: { code: PlayerCode; name: string }): boolean {
		slot.text = hit.code;
		if (!this.#fill(slot)) return false;
		slot.name = hit.name;
		return true;
	}

	/** Every code in the match, for the slots to leave out of their search results. */
	get taken(): string[] {
		return [
			...(this.firstCode ? [this.firstCode] : []),
			...(this.doubles && this.partner.code ? [this.partner.code] : []),
			...this.visibleOpponents.flatMap((s) => (s.code ? [s.code] : []))
		];
	}

	remove(slot: Slot): void {
		slot.code = null;
		slot.name = '';
		slot.text = '';
		slot.error = '';
		slot.notFound = false;
	}

	/** Chip any code still waiting in a text box, so a submit never ignores one. */
	commitAll(): void {
		const slots = this.doubles ? [this.partner, ...this.visibleOpponents] : this.visibleOpponents;
		if (this.organizer) this.commit(this.first);
		for (const slot of slots) this.commit(slot);
	}

	// Games

	addGame(): boolean {
		if (!this.canAddGame) return false;
		this.games.push({ a: '', b: '' });
		return true;
	}

	removeGame(index: number): void {
		if (!this.canRemoveGame) return;
		this.games.splice(index, 1);
	}

	// Sending

	/**
	 * Show the backend's field errors for a match it refused earlier, as if it had just answered.
	 * For a queued match the player opens to fix.
	 */
	showServerErrors(fields: FieldErrors): void {
		this.submitted = true;
		const view = this.#view();
		this.#server = {
			fields,
			values: Object.fromEntries(Object.keys(fields).map((k) => [k, this.#valueOf(k, view)]))
		};
	}

	/**
	 * The player pressed "Yes, we played again": name the matches they were shown, and send. Nothing
	 * else ever names one. The names stay for a retry. Returns as `send` does, which may ask again.
	 */
	async answerAgain(submit?: SubmitFn, queue?: QueueFn): Promise<SubmitResult | 'queued' | null> {
		const { question } = this;
		if (!question || this.sending) return null;
		const codes = withNamed(
			this.named,
			question.map((match) => match.code)
		);
		this.#named = { codes, lineup: this.#lineup };
		return this.send(submit, queue);
	}

	/**
	 * Check, then send. Returns the result when the match was recorded, or `'queued'` when there
	 * was no connection and `queue` kept it on the device (never for a correction). Otherwise the
	 * reason is on the form: `errors` for fields, `question` when the same teams already have a match
	 * that day, `failure` for the rest. The form stays filled.
	 * An organizer's change is never queued, and `explain` words what a field can't show.
	 */
	async send(
		submit: SubmitFn = submitMatch,
		queue?: QueueFn,
		explain?: Explain
	): Promise<SubmitResult | 'queued' | null> {
		if (this.sending) return null;
		this.submitted = true;
		this.failure = null;
		this.refreshEarliest();
		this.commitAll();
		if (this.summary.length > 0) return null;

		this.sending = true;
		// What was sent. A 422 belongs to these values, not to edits made while it was in flight.
		const sent = this.#view();
		const input = this.input;
		const draft = this.draft;
		// Every form has its first player by now: a missing one is in the summary above.
		const own = this.firstCode as PlayerCode;
		// Only a player's own new match can be another one than an earlier report.
		const isNew = !this.correcting && !this.organizer;
		const separateFrom = this.named;
		// The question stays until there is an answer, so focus stays on the button that was pressed.
		let question: RecordForm['question'] = null;
		try {
			const answer = await (isNew ? submit(input, own, { separateFrom }) : submit(input, own));
			if ('stopped' in answer) return null;
			if (!('ask' in answer)) return answer;
			// The question is about what was sent. After an edit meanwhile, say that nothing was recorded.
			if (sent.input === JSON.stringify(this.input)) question = answer.ask;
			else this.failure = { kind: 'other', message: CHANGED_MESSAGE };
			return null;
		} catch (cause) {
			if (queue && isNew && isAppError(cause) && cause.kind === 'network') {
				try {
					await queue(input, own, draft, separateFrom);
					return 'queued';
				} catch {
					// Not kept on the device: say the connection was lost, as without a queue.
				}
			}
			this.#fail(cause, sent, explain);
			return null;
		} finally {
			this.#question = question && { earlier: question, input: sent.input };
			this.sending = false;
		}
	}

	#fail(cause: unknown, sent: FormView, explain?: Explain): void {
		const onFields =
			isAppError(cause) && cause.kind === 'validation' && Object.keys(cause.fields).length > 0;
		if (explain && !onFields) {
			const refusal = explain(cause);
			this.failure = refusal && { kind: 'organizer-change', ...refusal };
			return;
		}
		if (!isAppError(cause)) {
			this.failure = { kind: 'other', message: 'Something went wrong. Try again.' };
			return;
		}
		const error: AppError = cause;
		switch (error.kind) {
			case 'network':
				this.failure = {
					kind: 'offline',
					message: this.settling ? SETTLE_OFFLINE_MESSAGE : OFFLINE_MESSAGE
				};
				return;
			case 'duplicate':
				// The member is not a player, and can't open the other match.
				if (this.settling) {
					this.failure = { kind: 'duplicate', message: SETTLE_DUPLICATE_MESSAGE, matchCode: null };
					return;
				}
				this.failure = {
					kind: 'duplicate',
					message: DUPLICATE_MESSAGE,
					matchCode: duplicateMatchCode(error)
				};
				return;
			case 'validation': {
				this.#server = {
					fields: error.fields,
					values: Object.fromEntries(
						Object.keys(error.fields).map((k) => [k, this.#valueOf(k, sent)])
					)
				};
				// A 422 with no field we can show still has to say something.
				if (Object.keys(error.fields).length === 0) {
					this.failure = { kind: 'other', message: error.message };
				}
				return;
			}
			case 'forbidden':
				// Two-factor is needed, or this session has not passed it, or the account is held until
				// the player accepts the updated terms (backend ADR 0082): say that, not a refusal.
				if (error.code === MFA_REQUIRED || error.code === AGREEMENTS_REQUIRED) {
					this.failure = { kind: 'other', message: error.message };
					return;
				}
				// The CSRF case has its own kind. This is a refusal of the submitter.
				if (this.settling) {
					this.failure = { kind: 'other', message: error.message };
					return;
				}
				if (this.correcting) {
					this.failure = { kind: 'forbidden', message: CORRECT_FORBIDDEN_MESSAGE };
					return;
				}
				this.failure =
					error.code === 'forbidden'
						? { kind: 'forbidden', message: FORBIDDEN_MESSAGE }
						: { kind: 'other', message: error.message };
				return;
			case 'not_found':
				if (this.settling) {
					this.failure = { kind: 'organizer', message: SETTLE_NOT_FOUND_MESSAGE };
					return;
				}
				if (this.correcting) {
					this.failure = { kind: 'organizer', message: ORGANIZER_ONLY_MESSAGE };
					return;
				}
				this.failure = { kind: 'other', message: error.message };
				return;
			case 'conflict':
				if (this.settling) {
					this.failure = {
						kind: 'conflict',
						message: this.#ofVoid ? SETTLE_VOID_CONFLICT_MESSAGE : SETTLE_CONFLICT_MESSAGE
					};
					return;
				}
				if (this.correcting) {
					this.failure = { kind: 'conflict', message: CORRECT_CONFLICT_MESSAGE };
					return;
				}
				this.failure = { kind: 'other', message: error.message };
				return;
			default:
				this.failure = { kind: 'other', message: error.message };
		}
	}
}
