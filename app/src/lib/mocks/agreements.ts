import type { components } from '../api/generated/open';
import { AGREEMENT_VERSIONS, type AgreementName } from './fixtures';
import type { FieldIssue, MockStore } from './store';

type AgreementStatusOut = components['schemas']['AgreementStatusOut'];

/**
 * The legal agreements (backend ADR 0082): each agreement's status, accepting them, and a new
 * version being published. They take the shared store, as `events.ts` does. `store.agreementsPendingNow`
 * and `store.moveAgreementVersion` delegate here, so the gate in `handlers/open.ts`, `search.ts`,
 * `browser.ts` and the tests keep calling them. The handlers are in `handlers/agreements.ts`.
 */

/** The agreements in the order `get_agreements` lists them, Terms first, with their fields. */
const AGREEMENT_FIELDS: readonly { agreement: AgreementName; field: string; message: string }[] = [
	{
		agreement: 'terms_of_service',
		field: 'accepted_terms',
		message: 'Accept the Terms of Service.'
	},
	{
		agreement: 'privacy_policy',
		field: 'accepted_privacy',
		message: 'Accept the Privacy Policy.'
	}
];

/** `accept_agreements`: the list after recording, or one issue per refused field (422). */
export type AcceptAgreementsResult =
	{ ok: true; agreements: AgreementStatusOut[] } | { ok: false; issues: FieldIssue[] };

/**
 * `get_agreements` for an account: each agreement's current version, the version it
 * accepted, and whether it must accept the current one (backend ADR 0082).
 */
export function agreementStatuses(store: MockStore, email: string): AgreementStatusOut[] {
	const current = store.state.agreementVersions ?? AGREEMENT_VERSIONS;
	const accepted = store.accountByEmail(email)?.accepted ?? current;
	return AGREEMENT_FIELDS.map(({ agreement }) => ({
		agreement,
		current_version: current[agreement],
		accepted_version: accepted[agreement],
		pending: accepted[agreement] < current[agreement]
	}));
}

/** Should the OPEN API hold this session with 403 `agreements_required`? */
export function agreementsPendingNow(store: MockStore): boolean {
	const account = store.currentAccount();
	if (!account) return false;
	return agreementStatuses(store, account.email).some((a) => a.pending);
}

/**
 * `accept_agreements`: each pending agreement's field must be JSON `true`, else one issue
 * per refused field and nothing is recorded. A field for one that is not pending is ignored.
 */
export function acceptAgreements(
	store: MockStore,
	email: string,
	body: Record<string, unknown>
): AcceptAgreementsResult {
	const statuses = agreementStatuses(store, email);
	const issues: FieldIssue[] = [];
	for (const { agreement, field, message } of AGREEMENT_FIELDS) {
		const pending = statuses.find((s) => s.agreement === agreement)?.pending;
		if (pending && body[field] !== true) {
			issues.push({ field: `body.${field}`, code: 'required', message });
		}
	}
	if (issues.length > 0) return { ok: false, issues };
	const account = store.accountByEmail(email);
	if (account && statuses.some((s) => s.pending)) {
		account.accepted = { ...(store.state.agreementVersions ?? AGREEMENT_VERSIONS) };
	}
	return { ok: true, agreements: agreementStatuses(store, email) };
}

/**
 * Publishes a new version of an agreement, as a backend release that raises
 * `TERMS_OF_SERVICE_VERSION` or `PRIVACY_POLICY_VERSION` would. Every account that
 * accepted the earlier version is then held until it accepts this one.
 */
export function moveAgreementVersion(store: MockStore, agreement: AgreementName): void {
	const state = store.state;
	const current = state.agreementVersions ?? AGREEMENT_VERSIONS;
	// An account with no versions of its own accepted the ones current until now.
	for (const account of state.accounts) account.accepted ??= { ...current };
	state.agreementVersions = { ...current, [agreement]: current[agreement] + 1 };
}
