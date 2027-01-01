import createClient, { type Client } from 'openapi-fetch';
import { CSRF_BOOTSTRAP_PATH, createCsrfMiddleware, readCsrfToken } from './csrf';
import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	isAbortError,
	networkError,
	timeoutError
} from './errors';
import type { paths as OpenPaths } from './generated/open';
import type { paths as AllauthPaths } from './generated/allauth';

/**
 * The generated paths already carry their prefix (`/api/v1/...` and
 * `/_allauth/{client}/v1/...`), so both clients use an empty base URL. Same-origin
 * only: the session cookie and CSRF need it (dev proxy in vite.config.ts).
 */
export type CreateApiOptions = {
	baseUrl?: string;
	fetch?: typeof fetch;
	/** Where to read cookies from. Defaults to `document.cookie`. */
	getCookies?: () => string;
	/**
	 * How long to wait for an answer, in milliseconds, before giving up with a `network` error
	 * (code `timeout`). Defaults to `REQUEST_TIMEOUT_MS`.
	 */
	timeoutMs?: number;
	/** The same for `upload`, the client for file uploads. Defaults to `UPLOAD_TIMEOUT_MS`. */
	uploadTimeoutMs?: number;
};

/** Long enough for a slow phone connection, short enough that a screen never waits forever. */
export const REQUEST_TIMEOUT_MS = 20_000;

/** A file upload of up to 1 MiB on a slow phone uplink: much longer than any other call. */
export const UPLOAD_TIMEOUT_MS = 120_000;

/** allauth paths have a `{client}` segment. The web app always uses `browser`. */
export const ALLAUTH_CLIENT = 'browser' as const;
/** Pass as `params` on every allauth call: `allauth.GET(path, { params: allauthParams })`. */
export const allauthParams = { path: { client: ALLAUTH_CLIENT } } as const;

/**
 * A call the agreements hold refused: its HTTP method, so a read can be told from a change, its
 * path, such as `/api/v1/me/notifications`, and its query string, such as `?show=needs-you`, or
 * empty.
 */
export type AgreementsRefusal = { method: string; path: string; query: string };

/** Starts the check of one change. See `Api.beforeChange`. */
export type BeginCheck = () => (() => Promise<void>) | null;

/** Is this allauth call about the account that is signed in, and not about signing in or out? */
const changesAccount = (schemaPath: string): boolean =>
	schemaPath.includes('/v1/account/') || schemaPath.endsWith('/v1/auth/sessions');

export type Api = {
	/** The first-party API, `/api/v1`. */
	open: Client<OpenPaths>;
	/**
	 * The first-party API again, for file uploads only: the same middleware (CSRF, the 401,
	 * `mfa_required` and `agreements_required` listeners), with the longer `uploadTimeoutMs`.
	 */
	upload: Client<OpenPaths>;
	/**
	 * The fetch `upload` sends with, with its longer timeout. A call can wrap it and pass the
	 * wrapper as its own `fetch`: the CSRF middleware's resend goes through it too.
	 */
	uploadFetch: typeof fetch;
	/** allauth headless, `/_allauth/browser/v1`. Pass `allauthParams`. */
	allauth: Client<AllauthPaths>;
	/**
	 * Check something before every change: each call of `open` and `upload` that is not a read, and
	 * allauth's changes to the account (two-factor, passkeys, sessions, the password and the email
	 * address), but not a sign in, a sign up, a reset or a sign out. `begin` runs as the change starts
	 * and gives the check, or null for none. The change waits for it and is not sent when it throws:
	 * the call then rejects with that error. Returns a function that removes it.
	 */
	beforeChange: (begin: BeginCheck) => () => void;
	/** Make sure the CSRF cookie exists. Call once at startup. */
	initCsrf: () => Promise<void>;
	/**
	 * Call `listener` whenever `open` or `upload` answers 401: the session ended while the app was
	 * open. allauth's 401s are left out, because there they are session state, not a failure.
	 * `stamp`, when given, runs as each request is sent, and its value for that request goes to
	 * `listener`, so a late answer can be told from a new one. Returns a function that stops
	 * listening.
	 */
	onUnauthenticated: <T>(listener: (stamp: T | undefined) => void, stamp?: () => T) => () => void;
	/**
	 * Call `listener` whenever `open` answers 403 with code `mfa_required`: the account needs
	 * two-factor, or this session has not passed it. The caller still gets the response.
	 * Returns a function that stops listening.
	 */
	onMfaRequired: (listener: () => void) => () => void;
	/**
	 * Call `listener` whenever `open` or `upload` answers 403 with code `agreements_required`:
	 * the account must accept the current Terms of Service or Privacy Policy first (backend ADR
	 * 0082). It gets the refused call's method. The caller still gets the response. Returns a
	 * function that stops listening.
	 */
	onAgreementsRequired: (listener: (refusal: AgreementsRefusal) => void) => () => void;
};

/** The `code` of an OPEN API error body, read from a copy so the caller can still read it. */
async function errorCode(response: Response): Promise<string | null> {
	try {
		const body: unknown = await response.clone().json();
		if (typeof body !== 'object' || body === null) return null;
		const code = (body as Record<string, unknown>).code;
		return typeof code === 'string' ? code : null;
	} catch {
		return null;
	}
}

export function createApi(options: CreateApiOptions = {}): Api {
	const baseUrl = options.baseUrl ?? '';
	const doFetch = timedFetch(options, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
	const uploadFetch = timedFetch(options, options.uploadTimeoutMs ?? UPLOAD_TIMEOUT_MS);
	const getCookies =
		options.getCookies ?? (() => (typeof document === 'undefined' ? '' : document.cookie));

	const getToken = () => readCsrfToken(getCookies());
	const refreshWith = (fetcher: typeof fetch) => async () => {
		try {
			await fetcher(`${baseUrl}${CSRF_BOOTSTRAP_PATH}`, { credentials: 'same-origin' });
		} catch {
			// The request that needed the token will report the network failure.
		}
	};
	const refresh = refreshWith(doFetch);

	const open = createClient<OpenPaths>({ baseUrl, fetch: doFetch });
	const upload = createClient<OpenPaths>({ baseUrl, fetch: uploadFetch });
	const allauth = createClient<AllauthPaths>({ baseUrl, fetch: doFetch });
	const begins = new Set<BeginCheck>();
	const beginChecks = (): (() => Promise<void>) | null => {
		const checks = [...begins].map((begin) => begin()).filter((check) => check !== null);
		if (checks.length === 0) return null;
		return async () => {
			for (const check of checks) await check();
		};
	};
	open.use(createCsrfMiddleware({ getToken, refresh, beforeChange: beginChecks }));
	allauth.use(
		createCsrfMiddleware({
			getToken,
			refresh,
			beforeChange: (schemaPath) => (changesAccount(schemaPath) ? beginChecks() : null)
		})
	);
	// Its own CSRF instance, so a token it has to fetch first waits as long as the upload does.
	upload.use(
		createCsrfMiddleware({
			getToken,
			refresh: refreshWith(uploadFetch),
			beforeChange: beginChecks
		})
	);

	type UnauthenticatedEntry = { listener: (stamp: unknown) => void; stamp?: () => unknown };
	const listeners = new Set<UnauthenticatedEntry>();
	/** Each request's stamps, taken as it is sent, by listener. */
	const stamps = new WeakMap<Request, Map<UnauthenticatedEntry, unknown>>();
	const mfaListeners = new Set<() => void>();
	const agreementListeners = new Set<(refusal: AgreementsRefusal) => void>();
	for (const client of [open, upload]) {
		client.use({
			// Registered after the CSRF middleware, so this is the request that goes out.
			onRequest({ request }) {
				const taken = new Map<UnauthenticatedEntry, unknown>();
				for (const entry of listeners) if (entry.stamp) taken.set(entry, entry.stamp());
				if (taken.size > 0) stamps.set(request, taken);
			},
			onResponse({ request, response }) {
				if (response.status !== 401) return;
				const taken = stamps.get(request);
				for (const entry of listeners) entry.listener(taken?.get(entry));
			}
		});
		client.use({
			async onResponse({ request, response }) {
				if (response.status !== 403) return;
				if (mfaListeners.size === 0 && agreementListeners.size === 0) return;
				const code = await errorCode(response);
				if (code === MFA_REQUIRED) for (const listener of mfaListeners) listener();
				if (code === AGREEMENTS_REQUIRED) {
					const url = new URL(request.url);
					for (const listener of agreementListeners)
						listener({ method: request.method, path: url.pathname, query: url.search });
				}
			}
		});
	}
	function onUnauthenticated<T>(
		listener: (stamp: T | undefined) => void,
		stamp?: () => T
	): () => void {
		const entry: UnauthenticatedEntry = {
			listener: listener as (stamp: unknown) => void,
			stamp
		};
		listeners.add(entry);
		return () => listeners.delete(entry);
	}
	function onMfaRequired(listener: () => void): () => void {
		mfaListeners.add(listener);
		return () => mfaListeners.delete(listener);
	}
	function onAgreementsRequired(listener: (refusal: AgreementsRefusal) => void): () => void {
		agreementListeners.add(listener);
		return () => agreementListeners.delete(listener);
	}

	return {
		open,
		upload,
		uploadFetch,
		allauth,
		beforeChange(begin) {
			begins.add(begin);
			return () => void begins.delete(begin);
		},
		initCsrf: async () => (getToken() ? undefined : refresh()),
		onUnauthenticated,
		onMfaRequired,
		onAgreementsRequired
	};
}

/** Statuses that have no body, so a Response can't be built with one. */
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

/**
 * fetch with an answer timeout. fetch rejects only when no answer came, or when the request was
 * aborted. Mark the first as a network error here, so a later failure (such as a 200 that is not
 * JSON) can't pass for one. A request with no answer after `timeoutMs` is aborted and is a
 * network error too, so the screen can offer to try again. An abort the caller asked for stays an
 * abort.
 *
 * `fetch` resolves when the headers arrive, but the body is read later. So the timer and the
 * caller's abort listeners stay alive until the body ends, fails or is cancelled, and a body that
 * stalls or is cut off fails the read the same way. The timer restarts with each chunk, so it
 * counts time without progress, not total time, and a slow but steady download is not cut off. An answer with no body (a 204, say) has
 * nothing to read, so it is cleaned up at once. A body nobody reads is cleaned up by the timer.
 */
function timedFetch(options: CreateApiOptions, timeoutMs: number): typeof fetch {
	return async (input, init) => {
		const controller = new AbortController();
		let timedOut = false;
		let cleaned = false;
		const callerSignals = [input instanceof Request ? input.signal : null, init?.signal ?? null];
		const stop = () => controller.abort(callerSignals.find((s) => s?.aborted)?.reason);
		let timer: ReturnType<typeof setTimeout>;
		const arm = () => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				timedOut = true;
				controller.abort(new DOMException('The request timed out.', 'TimeoutError'));
				cleanup();
			}, timeoutMs);
		};
		const cleanup = () => {
			if (cleaned) return;
			cleaned = true;
			clearTimeout(timer);
			for (const signal of callerSignals) signal?.removeEventListener('abort', stop);
		};
		arm();
		for (const signal of callerSignals) {
			if (signal?.aborted) stop();
			signal?.addEventListener('abort', stop, { once: true });
		}
		let response: Response;
		try {
			response = await (options.fetch ?? globalThis.fetch)(input, {
				...init,
				signal: controller.signal
			});
		} catch (cause) {
			cleanup();
			if (timedOut) throw timeoutError(cause);
			throw isAbortError(cause) ? cause : networkError(cause);
		}
		// A 204 or 304 has no body to read, and a Response can't be built with one for those
		// statuses, so they pass through as they are.
		if (!response.body || NULL_BODY_STATUSES.has(response.status)) {
			cleanup();
			return response;
		}
		return withLiveBody(response, controller, () => timedOut, cleanup, arm);
	};
}

/**
 * The same answer with a body that reports a timeout or a lost connection as the errors the
 * headers would have, and calls `cleanup` when the body is done.
 */
function withLiveBody(
	response: Response,
	controller: AbortController,
	timedOut: () => boolean,
	cleanup: () => void,
	rearm: () => void
): Response {
	const reader = response.body!.getReader();
	const body = new ReadableStream<Uint8Array>({
		async pull(stream) {
			try {
				const { done, value } = await reader.read();
				if (done) {
					cleanup();
					stream.close();
				} else {
					rearm();
					stream.enqueue(value);
				}
			} catch (cause) {
				cleanup();
				stream.error(
					timedOut() ? timeoutError(cause) : isAbortError(cause) ? cause : networkError(cause)
				);
			}
		},
		async cancel(reason) {
			cleanup();
			controller.abort(reason);
			await reader.cancel(reason).catch(() => undefined);
		}
	});
	const wrapped = new Response(body, {
		status: response.status,
		statusText: response.statusText,
		headers: response.headers
	});
	if (response.url) Object.defineProperty(wrapped, 'url', { value: response.url });
	return wrapped;
}
