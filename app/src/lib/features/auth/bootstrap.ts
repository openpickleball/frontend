/**
 * Start up once: the CSRF cookie, then the first read of the session.
 */
import { api as appApi, type ApiOption } from '#lib/api/index.js';
import { refreshSession } from './session-read.js';
import { session } from './session.svelte.js';
import { clearUnclearDeletes } from './delete-account.js';

let booting: Promise<void> | null = null;

/**
 * Start up once: set the CSRF cookie, then read the session. Call it before anything that
 * needs the session or an unsafe request. Later calls share the first one. If the backend
 * can't be reached the session stays `unknown` (treated as signed out) and the next call
 * tries again. A later call shares the first one's client too.
 *
 * While a sign out is not confirmed it reads nothing: an answer that says signed in would show the
 * account again, and only another try to sign out ends that state.
 */
export function bootstrap({ api = appApi }: ApiOption = {}): Promise<void> {
	if (session.signOutUnconfirmed) return Promise.resolve();
	booting ??= (async () => {
		await api.initCsrf();
		try {
			await refreshSession({ api });
		} catch {
			booting = null;
		}
	})();
	return booting;
}

/** Forget that the session was read, and any unclear delete tries. For tests. */
export function resetBootstrap(): void {
	booting = null;
	clearUnclearDeletes();
}
