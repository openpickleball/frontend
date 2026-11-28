/**
 * The signed-in devices page: the account's sessions, and ending them (backend #100, ADR 0047).
 * allauth's user sessions endpoints on the browser client, with OPEN's opaque string ids.
 * Each call throws an `AppError` when it fails. Run them with `withReauth`, as the other account
 * changes are, in case the backend asks for a reauthentication.
 *
 * How this backend behaves:
 * - The list has every live session of the account. `last_seen_at` is optional, and OPEN leaves
 *   it out (activity tracking is off).
 * - Ending takes a list of ids from the list. One id that is not a live session of the account
 *   refuses the whole request with a 400 and ends nothing. Ending this session answers 401,
 *   signed out, so the page never sends this session's id.
 */
import {
	allauthParams,
	api as appApi,
	toAppError,
	type AllauthComponents,
	type ApiOption
} from '#lib/api/index.js';
import { describeUserAgent } from './user-agent.js';

type SessionOut = AllauthComponents['schemas']['Session'];

/** A session as the page shows it. */
export type SignedInSession = {
	/** The backend's opaque id. Always a string. */
	id: string;
	current: boolean;
	/** "Firefox on Windows", or null when the user agent can't be read. */
	device: string | null;
	/** The user agent as stored, for when `device` is null. */
	userAgent: string;
	ip: string;
	signedInAt: Date;
	lastSeenAt: Date | null;
};

type Settled = { data?: { data: SessionOut[] }; error?: unknown; response: Response };

async function settle(call: Promise<Settled>): Promise<Settled> {
	try {
		return await call;
	} catch (cause) {
		throw toAppError(cause);
	}
}

const fromSeconds = (seconds: number) => new Date(seconds * 1000);

function toSession(row: SessionOut): SignedInSession {
	return {
		id: row.id,
		current: row.is_current,
		device: describeUserAgent(row.user_agent ?? ''),
		userAgent: row.user_agent ?? '',
		ip: row.ip,
		signedInAt: fromSeconds(row.created_at),
		lastSeenAt: row.last_seen_at == null ? null : fromSeconds(row.last_seen_at)
	};
}

/** This session first, then the others, newest sign-in first. */
function ordered(rows: SessionOut[]): SignedInSession[] {
	return rows
		.map(toSession)
		.sort(
			(a, b) =>
				Number(b.current) - Number(a.current) || b.signedInAt.getTime() - a.signedInAt.getTime()
		);
}

const isTime = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

/** A row the page can show: a string id and real times. */
function usable(row: unknown): row is SessionOut {
	if (typeof row !== 'object' || row === null) return false;
	const { id, created_at, last_seen_at, ip, user_agent, is_current } = row as Partial<
		Record<keyof SessionOut, unknown>
	>;
	return (
		typeof id === 'string' &&
		isTime(created_at) &&
		(last_seen_at == null || isTime(last_seen_at)) &&
		typeof ip === 'string' &&
		(user_agent == null || typeof user_agent === 'string') &&
		typeof is_current === 'boolean'
	);
}

function answer(result: Settled): SignedInSession[] {
	if (!result.response.ok) throw toAppError(result.error, result.response);
	// Another shape is a server error, as in the two-factor answers. A bad time would break the
	// page's dates, so every row is checked.
	const rows: unknown = result.data?.data;
	if (!Array.isArray(rows) || !rows.every(usable)) {
		throw toAppError(new SyntaxError('The session list has an unexpected shape.'));
	}
	return ordered(rows);
}

/** The account's sessions. */
export async function listSessions({ api = appApi }: ApiOption = {}): Promise<SignedInSession[]> {
	return answer(
		await settle(api.allauth.GET('/_allauth/{client}/v1/auth/sessions', { params: allauthParams }))
	);
}

/** End the sessions with these ids. Resolves to the sessions left. */
export async function endSessions(
	ids: readonly string[],
	{ api = appApi }: ApiOption = {}
): Promise<SignedInSession[]> {
	return answer(
		await settle(
			api.allauth.DELETE('/_allauth/{client}/v1/auth/sessions', {
				params: allauthParams,
				body: { sessions: [...ids] }
			})
		)
	);
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 365 * 24 * 3600],
	['month', 30 * 24 * 3600],
	['week', 7 * 24 * 3600],
	['day', 24 * 3600],
	['hour', 3600],
	['minute', 60]
];

/**
 * When `at` was, roughly, such as "3 days ago" or "yesterday". Under a minute, and any time
 * ahead of `now` (a clock a little off), is "just now". In English by default, so it reads with
 * the page's own words ("Signed in", "just now").
 */
export function approximateTime(at: Date, now: Date = new Date(), locale = 'en'): string {
	const seconds = Math.floor((now.getTime() - at.getTime()) / 1000);
	const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
	for (const [unit, size] of UNITS) {
		if (seconds >= size) return format.format(-Math.floor(seconds / size), unit);
	}
	return 'just now';
}
