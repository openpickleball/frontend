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
	/** Make sure the CSRF cookie exists. Call once at startup. */
	initCsrf: () => Promise<void>;
	/**
	 * Call `listener` whenever `open` answers 401: the session ended while the app was open.
	 * allauth's 401s are left out, because there they are session state, not a failure.
	 * Returns a function that stops listening.
	 */
	onUnauthenticated: (listener: () => void) => () => void;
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
	const csrf = createCsrfMiddleware({ getToken, refresh });
	open.use(csrf);
	allauth.use(csrf);
	// Its own CSRF instance, so a token it has to fetch first waits as long as the upload does.
	upload.use(createCsrfMiddleware({ getToken, refresh: refreshWith(uploadFetch) }));

	const listeners = new Set<() => void>();
	const mfaListeners = new Set<() => void>();
	const agreementListeners = new Set<(refusal: AgreementsRefusal) => void>();
	for (const client of [open, upload]) {
		client.use({
			onResponse({ response }) {
				if (response.status !== 401) return;
				for (const listener of listeners) listener();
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
	function onUnauthenticated(listener: () => void): () => void {
		listeners.add(listener);
		return () => listeners.delete(listener);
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
		initCsrf: async () => (getToken() ? undefined : refresh()),
		onUnauthenticated,
		onMfaRequired,
		onAgreementsRequired
	};
}

/**
 * fetch with an answer timeout. fetch rejects only when no answer came, or when the request was
 * aborted. Mark the first as a network error here, so a later failure (such as a 200 that is not
 * JSON) can't pass for one. A request with no answer after `timeoutMs` is aborted and is a
 * network error too, so the screen can offer to try again. An abort the caller asked for stays an
 * abort.
 */
function timedFetch(options: CreateApiOptions, timeoutMs: number): typeof fetch {
	return async (input, init) => {
		const controller = new AbortController();
		let timedOut = false;
		const timer = setTimeout(() => {
			timedOut = true;
			controller.abort(new DOMException('The request timed out.', 'TimeoutError'));
		}, timeoutMs);
		const callerSignals = [input instanceof Request ? input.signal : null, init?.signal ?? null];
		const stop = () => controller.abort(callerSignals.find((s) => s?.aborted)?.reason);
		for (const signal of callerSignals) {
			if (signal?.aborted) stop();
			signal?.addEventListener('abort', stop, { once: true });
		}
		try {
			return await (options.fetch ?? globalThis.fetch)(input, {
				...init,
				signal: controller.signal
			});
		} catch (cause) {
			if (timedOut) throw timeoutError(cause);
			throw isAbortError(cause) ? cause : networkError(cause);
		} finally {
			clearTimeout(timer);
			for (const signal of callerSignals) signal?.removeEventListener('abort', stop);
		}
	};
}
