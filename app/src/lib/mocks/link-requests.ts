import type { components } from '../api/generated/open';
import { now } from './clock';
import { LINK_REQUESTS, type FixtureLinkRequest } from './fixtures';
import { isOldEnough } from './player-rules';
import type { MockPlayer, MockStore } from './store';

type LinkRequestOut = components['schemas']['LinkRequestOut'];
type LinkedAppOut = components['schemas']['LinkedAppOut'];

/**
 * Log in with OPEN link requests and the linked apps (backend `apps/partners/linking_api.py`,
 * ADR 0115 and 0117). They take the shared store, as `events.ts` does. `store.approveLink` and
 * `store.linkedApps` delegate here, so `data-export.ts` and the tests keep calling them. The
 * handlers are in `handlers/link-requests.ts`.
 */

/** Whose a link request is, until when (epoch seconds), and whether it was answered. */
export type MockLinkRequest = { email: string; expiresAt: number; used: boolean };

/** A pending link request lives 10 minutes (`apps/partners/linking.py`). */
const LINK_REQUEST_SECONDS = 600;

/** `LinkNotAllowed` in `apps/partners/linking.py`: its two fixed texts. */
const LINK_NO_PLAYER =
	'Create your OPEN player profile before you link an account to a partner app.';
const LINK_NOT_SHAREABLE = 'This OPEN player profile cannot be linked to a partner app.';

/** An answer to a link request: the address to open, a 404, or a 403 with its text. */
export type LinkAnswer =
	| { ok: true; redirectTo: string }
	| { ok: false; kind: 'not_found' }
	| { ok: false; kind: 'not_allowed'; message: string };

/**
 * A link request that is this account's, open and unanswered. The first account that asks for
 * one gets it, since the mock has no authorize step to make it for someone.
 */
function pendingLink(
	store: MockStore,
	handle: string,
	email: string
): { request: FixtureLinkRequest; row: MockLinkRequest } | undefined {
	const request = LINK_REQUESTS.find((r) => r.handle === handle);
	if (!request || request.ended) return undefined;
	const rows = (store.state.linkRequests ??= {});
	const row = (rows[handle] ??= { email, expiresAt: now() + LINK_REQUEST_SECONDS, used: false });
	return row.email === email && !row.used && row.expiresAt > now() ? { request, row } : undefined;
}

/**
 * `shared_with_partners` (backend `apps/players/sharing.py`): an active account and a stored
 * birth date of 13 or more. A player aged 13 to 17 is shared like an adult.
 */
function sharedWithPartners(
	store: MockStore,
	{ birthYear, birthMonth }: MockPlayer,
	email: string
): boolean {
	if (store.accountByEmail(email)?.active !== true || birthYear === null || birthMonth === null) {
		return false;
	}
	return isOldEnough(birthYear, birthMonth);
}

/** The redirect URI with an answer's query, as the backend builds it. */
function linkRedirect(request: FixtureLinkRequest, answer: Record<string, string>): string {
	const query = new URLSearchParams({
		...answer,
		state: 'made-up-state',
		iss: 'https://app.example'
	});
	return `${request.redirectUri}?${query}`;
}

/** `get_link_request`. Undefined is a 404. */
export function linkRequest(
	store: MockStore,
	handle: string,
	email: string
): LinkRequestOut | undefined {
	const found = pendingLink(store, handle, email);
	if (!found) return undefined;
	const { application, owner, scopes } = found.request;
	return {
		application,
		owner: { ...owner },
		scopes: structuredClone(scopes),
		expires_at: new Date(found.row.expiresAt * 1000).toISOString()
	};
}

/** `approve_link_request`. A refusal leaves the request open, so it can be turned down. */
export function approveLink(store: MockStore, handle: string, email: string): LinkAnswer {
	const found = pendingLink(store, handle, email);
	if (!found) return { ok: false, kind: 'not_found' };
	const player = store.playerOfAccount(email);
	if (!player) return { ok: false, kind: 'not_allowed', message: LINK_NO_PLAYER };
	if (!sharedWithPartners(store, player, email)) {
		return { ok: false, kind: 'not_allowed', message: LINK_NOT_SHAREABLE };
	}
	found.row.used = true;
	const { clientId, application, owner, scopes } = found.request;
	if (!linkedApps(store, email).some((app) => app.application === clientId)) {
		(store.state.linkedApps ??= []).push({
			email,
			app: {
				application: clientId,
				name: application,
				owner: { ...owner },
				scopes: structuredClone(scopes),
				linked_at: new Date().toISOString(),
				last_used_at: null
			}
		});
	}
	return { ok: true, redirectTo: linkRedirect(found.request, { code: 'made-up-code' }) };
}

/** `deny_link_request`. */
export function denyLink(store: MockStore, handle: string, email: string): LinkAnswer {
	const found = pendingLink(store, handle, email);
	if (!found) return { ok: false, kind: 'not_found' };
	found.row.used = true;
	return { ok: true, redirectTo: linkRedirect(found.request, { error: 'access_denied' }) };
}

/** `list_linked_apps`: the account's apps, oldest first. */
export function linkedApps(store: MockStore, email: string): LinkedAppOut[] {
	return (store.state.linkedApps ?? []).filter((row) => row.email === email).map((row) => row.app);
}

/** `revoke_linked_app`. False is a 404: not linked to this account, or unknown. */
export function removeLinkedApp(store: MockStore, clientId: string, email: string): boolean {
	const rows = store.state.linkedApps ?? [];
	const kept = rows.filter((row) => row.email !== email || row.app.application !== clientId);
	store.state.linkedApps = kept;
	return kept.length < rows.length;
}
