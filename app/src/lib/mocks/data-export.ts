import type { components } from '../api/generated/open';
import { exportedMemberships, myClubs } from './clubs';
import { MOCK_KEYS } from './fixtures';
import type { MockStore } from './store';

type DataExportOut = components['schemas']['DataExportOut'];
type LinkedAppOut = components['schemas']['LinkedAppOut'];

/**
 * A player's data export (backend ADR 0051): the throttle, the request and the one time
 * download. They take the shared store, as `events.ts` does. The handlers are in
 * `handlers/data-export.ts`.
 */

/** Data export requests an account may make before it is throttled (a 429), a few a day. */
export const DATA_EXPORT_REQUESTS = 3;

/** An app's scopes as the data export has them: sorted, in one string. */
const exportScope = (app: LinkedAppOut): string =>
	app.scopes
		.map(({ scope }) => scope)
		.sort()
		.join(' ');

/**
 * Count a reauthenticated data export request of the account and say whether it is over
 * the limit. Requests refused for want of a reauthentication do not count here, as in the
 * backend.
 */
export function dataExportThrottled(store: MockStore, email: string): boolean {
	const counts = (store.state.dataExportRequests ??= {});
	counts[email] = (counts[email] ?? 0) + 1;
	return counts[email] > DATA_EXPORT_REQUESTS;
}

/**
 * `request_data_export`: replace any earlier export of the account with one at the mock
 * key, built at once, and email the link. Returns when it was stored.
 */
export function requestDataExport(store: MockStore, email: string): string {
	const exports = (store.state.dataExports ?? []).filter((e) => e.email !== email);
	exports.push({ email, key: MOCK_KEYS.dataExport });
	store.state.dataExports = exports;
	store.state.outbox.push({ kind: 'data_export', to: email, key: MOCK_KEYS.dataExport });
	store.notify(email, 'data_export_ready', null);
	return new Date().toISOString();
}

/**
 * `download_data_export`: the account's export when `key` is its key, then gone, so the
 * key works once. Any other key, or another account's, is null (the same 404).
 */
export function takeDataExport(store: MockStore, email: string, key: string): DataExportOut | null {
	const exports = store.state.dataExports ?? [];
	const index = exports.findIndex((e) => e.email === email && e.key === key);
	const account = store.accountByEmail(email);
	if (index === -1 || !account) return null;
	exports.splice(index, 1);
	const player = store.playerOfAccount(email);
	return {
		format_version: '7',
		generated_at: new Date().toISOString(),
		account: {
			email: account.email,
			date_joined: '2025-01-15T12:00:00Z',
			last_login: new Date().toISOString(),
			is_active: account.active,
			is_staff: account.staff ?? false,
			is_superuser: false,
			groups: [],
			permissions: []
		},
		profile: player ? store.myPlayerOut(player) : null,
		// The mock's pictures are SVG, not the WebP the export holds, so it sends none.
		profile_picture: null,
		picture_reports: (store.state.pictureReports ?? [])
			.filter((r) => r.email === email)
			.map((r) => ({
				player: r.player,
				reason: r.reason,
				created_at: r.createdAt,
				closed_at: null
			})),
		// What the player allowed goes with the app. Allowing it again moves `granted_at` in the
		// backend. The mock leaves it as it was.
		link_consents: store.linkedApps(email).map((app) => ({
			application: app.application,
			scope: exportScope(app),
			first_granted_at: app.linked_at,
			granted_at: app.linked_at
		})),
		linked_apps: store.linkedApps(email).map((app) => ({
			application: app.application,
			name: app.name,
			scope: exportScope(app),
			linked_at: app.linked_at,
			last_used_at: app.last_used_at
		})),
		email_addresses: [],
		agreements: [],
		audit_events: [],
		club_memberships: player ? exportedMemberships(store, player) : [],
		club_picture_reports: (store.state.clubPictureReports ?? [])
			.filter((r) => r.email === email)
			.map((r) => ({
				club: r.club,
				reason: r.reason,
				created_at: r.createdAt,
				closed_at: null
			})),
		club_reports: (store.state.clubReports ?? [])
			.filter((r) => r.email === email)
			.map((r) => ({
				club: r.club,
				reason: r.reason,
				created_at: r.createdAt,
				closed_at: null
			})),
		club_roles: myClubs(store, email).map(({ club, name }) => ({ club, name, role: 'admin' })),
		confirmations: [],
		connected_providers: (account.providers ?? []).map(({ provider, uid, connectedAt }) => ({
			provider,
			uid,
			connected_at: new Date(connectedAt * 1000).toISOString()
		})),
		matches: [],
		mfa_methods: [],
		notifications: [],
		oauth: [],
		organizer_memberships: structuredClone(account.organizers ?? []),
		organizer_reports: [],
		organizer_verification_requests: [],
		partner_applications: [],
		platform_player_links: [],
		push_subscriptions: [],
		rating_history: [],
		ratings: {},
		sessions: [],
		signup_hold: account.signupDetails
			? {
					first_name: account.signupDetails.firstName,
					last_name: account.signupDetails.lastName,
					birth_year: account.signupDetails.birthYear,
					birth_month: account.signupDetails.birthMonth,
					gender_division: account.signupDetails.genderDivision,
					city: account.signupDetails.city,
					region: account.signupDetails.region,
					estimated_rating: account.signupDetails.estimatedRating ?? null,
					created_at: account.signupDetails.createdAt
				}
			: null,
		submission_batches: [],
		submitted_matches: [],
		void_disputes: [],
		vouches: []
	};
}
