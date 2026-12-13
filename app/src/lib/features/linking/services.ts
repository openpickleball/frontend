import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';

/** Who asks, for what, and until when. */
export type LinkRequest = OpenComponents['schemas']['LinkRequestOut'];

/** An app the player linked: who runs it, what it can see, and when it was linked and last used. */
export type LinkedApp = OpenComponents['schemas']['LinkedAppOut'];

const at = (handle: string) => ({ params: { path: { handle } } });

/**
 * A platform's request to link the signed-in player's account. Throws an `AppError`: 404 for a
 * request that ended, was answered or belongs to another account.
 */
export async function getLinkRequest(
	handle: string,
	{ api = appApi }: ApiOption = {}
): Promise<LinkRequest> {
	return unwrap(api.open.GET('/api/v1/me/link-requests/{handle}', at(handle)));
}

/**
 * Allow it, once. Gives the address to send the browser to, as the backend sent it: check it with
 * `httpsAddress`. Throws a 403 `link_not_allowed`, with the backend's reason, for an account that
 * can't be linked. The request stays open then.
 */
export async function approveLinkRequest(
	handle: string,
	{ api = appApi }: ApiOption = {}
): Promise<string> {
	const answer = await unwrap(
		api.open.POST('/api/v1/me/link-requests/{handle}/approve', at(handle))
	);
	return answer.redirect_to;
}

/** Turn it down, once. Gives the address to send the browser to, as `approveLinkRequest` does. */
export async function denyLinkRequest(
	handle: string,
	{ api = appApi }: ApiOption = {}
): Promise<string> {
	const answer = await unwrap(api.open.POST('/api/v1/me/link-requests/{handle}/deny', at(handle)));
	return answer.redirect_to;
}

/** The apps the signed-in player linked, oldest first. Throws an `AppError`. */
export async function listLinkedApps({ api = appApi }: ApiOption = {}): Promise<LinkedApp[]> {
	return unwrap(api.open.GET('/api/v1/me/linked-apps'));
}

/**
 * Remove a linked app, named by its `application` (the client id). Its access ends at once, and it
 * must ask the player again. Throws an `AppError`: 404 for an app that isn't linked any more.
 */
export async function removeLinkedApp(
	application: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await unwrap(
		api.open.DELETE('/api/v1/me/linked-apps/{client_id}', {
			params: { path: { client_id: application } }
		})
	);
}
