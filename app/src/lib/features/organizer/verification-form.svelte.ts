/**
 * The state of the verification form (`/organizer/verification/[code]`), for applying and for
 * answering a moderator's question. The two send the same fields. An answer starts from the
 * request's form, except the confirmations, which the admin ticks again. The form may hold
 * personal data: it stays in memory. The client checks are a convenience: the backend checks
 * again and enforces every limit.
 *
 * Errors are keyed like the backend's 422 fields without the `body.`: `website`, `event_links.0`,
 * `events_per_month`, `matches_per_month`, `submission_method`, `platform_name`, `clubs`, `note`,
 * and `attests` for any of the three confirmations.
 */
import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	isAppError,
	waitText,
	type ApiOption
} from '#lib/api/index.js';
import { ReauthCancelled, loadAccountState, session } from '#lib/features/auth/index.js';
import { tooManyRequests } from './copy.js';
import {
	ATTESTATIONS,
	CHOOSE_METHOD,
	CLUB_ALREADY_ADDED,
	CLUB_ENTER_CODE,
	CLUB_LIMIT,
	CLUB_LOOKUP_FAILED,
	CLUB_NOT_FOUND,
	CONFIRM_ALL,
	ENTER_LINK,
	ENTER_ONE_LINK,
	ENTER_PLATFORM,
	EVENTS_MONTH_MAX,
	MATCHES_MONTH_MAX,
	MAX_CLUBS,
	MAX_LINKS,
	NETWORK_PROBLEM,
	NOTE_MAX,
	NOTE_TOO_LONG,
	NOT_AN_ADMIN_HERE,
	NO_OPEN_QUESTION,
	NO_OPEN_QUESTION_WHY,
	PLATFORM_MAX,
	SEND_FAILED,
	SEND_NEEDS_TWO_FACTOR,
	alreadyOpen,
	alreadyVerified,
	dailyLimit,
	enterCount,
	type AttestationField,
	type SubmissionMethod
} from './verification-copy.js';
import {
	AccountChanged,
	answerVerification,
	lookupClub,
	requestVerification,
	type ClubGrant,
	type VerificationBody,
	type VerificationFields,
	type VerificationRequest
} from './services.js';

export type VerificationMode = 'apply' | 'answer';

/** What a refused send says, with an optional link under it. */
export type VerificationFormError = {
	message: string;
	description?: string;
	link?: 'request' | 'two-factor';
};

export type VerificationOutcome =
	| { kind: 'sent'; request: VerificationRequest | null }
	/** A client check failed, or a send is on its way: nothing was sent. */
	| { kind: 'invalid' }
	/** No club is named: the form warns once, and the next send goes. */
	| { kind: 'no-club' }
	| { kind: 'busy' }
	| { kind: 'cancelled' }
	/** Another account signed in, or the form is gone: nothing more to show. */
	| { kind: 'dropped' }
	| { kind: 'failed' };

/** The ids of the form's controls, in the order the form shows them, for focus. */
export const VERIFICATION_IDS = {
	website: 'verification-website',
	links: 'verification-link',
	events: 'verification-events',
	matches: 'verification-matches',
	method: 'verification-method',
	platform: 'verification-platform',
	club: 'verification-club-code',
	note: 'verification-note',
	attests: 'verification-attests',
	noClub: 'verification-no-club',
	problem: 'verification-problem'
} as const;

const isHttps = (text: string): boolean => {
	// eslint-disable-next-line no-control-regex
	if (/[\s\u0000-\u001f\u007f-\u009f]/.test(text)) return false;
	try {
		const url = new URL(text);
		return url.protocol === 'https:' && url.host !== '' && !url.username && !url.password;
	} catch {
		return false;
	}
};

const wholeNumber = (text: string, max: number): boolean => {
	const value = Number(text.trim());
	return text.trim() !== '' && Number.isInteger(value) && value >= 0 && value <= max;
};

export class VerificationForm {
	readonly organizer: string;
	readonly name: string;
	readonly mode: VerificationMode;

	website = $state('');
	links = $state<string[]>(['']);
	eventsPerMonth = $state('');
	matchesPerMonth = $state('');
	method = $state<SubmissionMethod | ''>('');
	platformName = $state('');
	clubs = $state<ClubGrant[]>([]);
	clubCode = $state('');
	clubError = $state('');
	addingClub = $state(false);
	note = $state('');
	attests = $state<Record<AttestationField, boolean>>({
		attests_honest_results: false,
		attests_no_players_under_13: false,
		attests_void_and_unverify: false
	});
	errors = $state<Record<string, string>>({});
	formError = $state<VerificationFormError | null>(null);
	submitting = $state(false);
	/** The warning about naming no club was given. It is given once. */
	warnedNoClub = $state(false);

	private adding: Promise<boolean> | null = null;
	private gone = false;

	constructor(organizer: string, name: string, mode: VerificationMode, from?: VerificationFields) {
		this.organizer = organizer;
		this.name = name;
		this.mode = mode;
		if (from) this.fill(from);
	}

	/** Everything the request holds, but not the confirmations. */
	private fill(from: VerificationFields): void {
		this.website = from.website;
		this.links = from.event_links.length > 0 ? [...from.event_links] : [''];
		this.eventsPerMonth = from.events_per_month?.toString() ?? '';
		this.matchesPerMonth = from.matches_per_month?.toString() ?? '';
		this.method = from.submission_method ?? '';
		this.platformName = from.platform_name;
		this.clubs = from.clubs.map((club) => ({ club, name: '', city: '', region: '' }));
		this.note = from.note;
	}

	/**
	 * Looks up the names of the clubs, as the request holds only their codes. A club that can't
	 * be looked up stays in the list by its code.
	 */
	async nameClubs(options: ApiOption = {}): Promise<void> {
		await Promise.all(
			this.clubs
				.filter((club) => !club.name)
				.map(async ({ club: code }) => {
					const found = await lookupClub(code, options).catch(() => null);
					if (!found) return;
					this.clubs = this.clubs.map((club) => (club.club === code ? found : club));
				})
		);
	}

	/** The form left the page: a send that is still adding a club sends nothing. */
	dispose(): void {
		this.gone = true;
	}

	addLink(): void {
		if (this.links.length < MAX_LINKS) this.links.push('');
	}

	removeLink(index: number): void {
		if (this.links.length > 1) this.links.splice(index, 1);
		this.errors = {};
	}

	removeClub(code: string): void {
		this.clubs = this.clubs.filter((club) => club.club !== code);
		this.clubError = '';
	}

	/** Looks the typed code up and adds the club to the list. An unknown code is not added. */
	addClub(options: ApiOption = {}): Promise<boolean> {
		// A second press while one is out gets the same answer.
		this.adding ??= this.lookUpTyped(options).finally(() => (this.adding = null));
		return this.adding;
	}

	private async lookUpTyped(options: ApiOption): Promise<boolean> {
		const code = this.clubCode.trim();
		this.clubError = '';
		if (!code) {
			this.clubError = CLUB_ENTER_CODE;
			return false;
		}
		if (this.clubs.length >= MAX_CLUBS) {
			this.clubError = CLUB_LIMIT;
			return false;
		}
		this.addingClub = true;
		try {
			const club = await lookupClub(code, options);
			if (!club) {
				this.clubError = CLUB_NOT_FOUND;
				return false;
			}
			if (this.clubs.some((c) => c.club === club.club)) {
				this.clubError = CLUB_ALREADY_ADDED;
				return false;
			}
			this.clubs.push(club);
			this.clubCode = '';
			return true;
		} catch (error) {
			this.clubError =
				isAppError(error) && error.kind === 'network' ? NETWORK_PROBLEM : CLUB_LOOKUP_FAILED;
			return false;
		} finally {
			this.addingClub = false;
		}
	}

	/** The client checks. */
	private check(): Record<string, string> {
		const errors: Record<string, string> = {};
		const website = this.website.trim();
		if (website && !isHttps(website)) errors.website = ENTER_LINK;
		const links = this.links.map((link) => link.trim());
		const filled = links.filter(Boolean);
		if (filled.length === 0) errors['event_links.0'] = ENTER_ONE_LINK;
		links.forEach((link, index) => {
			if (link && !isHttps(link)) errors[`event_links.${index}`] = ENTER_LINK;
			else if (!link && filled.length > 0 && links.length > 1)
				errors[`event_links.${index}`] = ENTER_LINK;
		});
		if (!wholeNumber(this.eventsPerMonth, EVENTS_MONTH_MAX)) {
			errors.events_per_month = enterCount(EVENTS_MONTH_MAX);
		}
		if (!wholeNumber(this.matchesPerMonth, MATCHES_MONTH_MAX)) {
			errors.matches_per_month = enterCount(MATCHES_MONTH_MAX);
		}
		if (!this.method) errors.submission_method = CHOOSE_METHOD;
		else if (this.method === 'platform') {
			const platform = this.platformName.trim();
			if (!platform || platform.length > PLATFORM_MAX) errors.platform_name = ENTER_PLATFORM;
		}
		if (this.note.length > NOTE_MAX) errors.note = NOTE_TOO_LONG;
		if (!ATTESTATIONS.every(({ field }) => this.attests[field])) errors.attests = CONFIRM_ALL;
		return errors;
	}

	/** The body to send: every field, as the API takes it. */
	private body(): VerificationBody {
		const website = this.website.trim();
		return {
			...(website ? { website } : {}),
			event_links: this.links.map((link) => link.trim()).filter(Boolean),
			events_per_month: Number(this.eventsPerMonth.trim()),
			matches_per_month: Number(this.matchesPerMonth.trim()),
			submission_method: this.method as SubmissionMethod,
			platform_name: this.method === 'platform' ? this.platformName.trim() : '',
			clubs: this.clubs.map((club) => club.club),
			note: this.note,
			attests_honest_results: true,
			attests_no_players_under_13: true,
			attests_void_and_unverify: true
		};
	}

	/** The id of the first control with an error, in page order. */
	firstErrorId(): string | null {
		const e = this.errors;
		const linkIndex = this.links.findIndex((_, i) => e[`event_links.${i}`]);
		if (e.website) return VERIFICATION_IDS.website;
		if (linkIndex >= 0) return `${VERIFICATION_IDS.links}-${linkIndex}`;
		if (e.event_links) return `${VERIFICATION_IDS.links}-0`;
		if (e.events_per_month) return VERIFICATION_IDS.events;
		if (e.matches_per_month) return VERIFICATION_IDS.matches;
		if (e.submission_method) return VERIFICATION_IDS.method;
		if (e.platform_name) return VERIFICATION_IDS.platform;
		if (e.clubs) return VERIFICATION_IDS.club;
		if (e.note) return VERIFICATION_IDS.note;
		if (e.attests) return VERIFICATION_IDS.attests;
		return this.formError ? VERIFICATION_IDS.problem : null;
	}

	/**
	 * The copy for a refused send. 409s are mapped by operation, since their texts carry no code:
	 * applying means the organizer is verified or already has a request, answering means no
	 * question is open.
	 */
	private async refused(error: unknown, options: ApiOption): Promise<void> {
		const form = (message: string, rest: Omit<VerificationFormError, 'message'> = {}) => {
			this.formError = { message, ...rest };
		};
		if (!isAppError(error)) return form(SEND_FAILED);
		if (error.kind === 'network') return form(NETWORK_PROBLEM);
		switch (error.status) {
			case 403:
				if (error.code === MFA_REQUIRED) {
					return form(SEND_NEEDS_TWO_FACTOR, {
						link: session.mfaEnrolled === true ? undefined : 'two-factor'
					});
				}
				// Held until the player accepts the updated terms (backend ADR 0082): not about the role.
				if (error.code === AGREEMENTS_REQUIRED) return form(error.message);
				return form(NOT_AN_ADMIN_HERE);
			case 404:
				if (this.mode === 'answer') {
					return form(NO_OPEN_QUESTION, { description: NO_OPEN_QUESTION_WHY, link: 'request' });
				}
				return form(NOT_AN_ADMIN_HERE);
			case 409:
				if (this.mode === 'answer') {
					return form(NO_OPEN_QUESTION, { description: NO_OPEN_QUESTION_WHY, link: 'request' });
				}
				// Already verified, or a request is already open: the memberships tell which.
				await loadAccountState(options).catch(() => {});
				if (session.organizers?.find((m) => m.organizer === this.organizer)?.verified) {
					return form(alreadyVerified(this.name));
				}
				return form(alreadyOpen(this.name), { link: 'request' });
			case 422: {
				const errors: Record<string, string> = {};
				const others: string[] = [];
				for (const [path, messages] of Object.entries(error.fields)) {
					const key = path.replace(/^body\./, '');
					const message = messages[0];
					if (!message) continue;
					if (key.startsWith('attests_')) errors.attests ??= CONFIRM_ALL;
					else if (key === 'clubs' || key.startsWith('clubs.')) errors.clubs ??= message;
					else if (
						/^(website|event_links|events_per_month|matches_per_month|submission_method|platform_name|note)(\.\d+)?$/.test(
							key
						)
					) {
						errors[key] ??= message;
					} else others.push(message);
				}
				this.errors = errors;
				if (errors.clubs) this.clubError = errors.clubs;
				if (others[0] ?? Object.keys(errors).length === 0) form(others[0] ?? error.message);
				return;
			}
			case 429:
				return form(
					this.mode === 'apply'
						? dailyLimit(waitText(error.retryAfter ?? null))
						: tooManyRequests(waitText(error.retryAfter ?? null))
				);
		}
		form(error.message || SEND_FAILED);
	}

	/**
	 * Adds the club code still in the box, if there is one. False when it could not be added, and
	 * the field then says why.
	 */
	private async addTyped(options: ApiOption): Promise<boolean> {
		// An Add that is out finishes first: it may take the typed code.
		await this.adding;
		return !this.clubCode.trim() || (await this.addClub(options));
	}

	async submit(options: ApiOption = {}): Promise<VerificationOutcome> {
		if (this.submitting) return { kind: 'busy' };
		this.formError = null;
		this.clubError = '';
		this.submitting = true;
		try {
			const sender = session.email;
			let clubAdded = true;
			if (this.adding || this.clubCode.trim()) {
				clubAdded = await this.addTyped(options);
				// Cancel, or another account, during the lookup: send nothing.
				if (this.gone || session.status !== 'signed_in' || session.email !== sender) {
					return { kind: 'dropped' };
				}
			}
			const errors = this.check();
			if (!clubAdded) errors.clubs = this.clubError;
			this.errors = errors;
			if (Object.keys(errors).length > 0) return { kind: 'invalid' };
			if (this.clubs.length === 0 && !this.warnedNoClub) {
				this.warnedNoClub = true;
				return { kind: 'no-club' };
			}
			if (this.mode === 'apply') {
				await requestVerification(this.organizer, this.body(), options);
				return { kind: 'sent', request: null };
			}
			const request = await answerVerification(this.organizer, this.body(), options);
			return { kind: 'sent', request };
		} catch (error) {
			if (error instanceof ReauthCancelled) return { kind: 'cancelled' };
			if (error instanceof AccountChanged) return { kind: 'dropped' };
			await this.refused(error, options);
			return { kind: 'failed' };
		} finally {
			this.submitting = false;
		}
	}
}
