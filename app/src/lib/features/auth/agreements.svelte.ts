/**
 * New agreement versions (backend ADR 0082). When the Terms of Service or the Privacy Policy
 * changes, the API answers 403 `agreements_required` on every first-party call until the account
 * accepts. The root layout watches for that answer and shows `AgreementsGate` instead of the page.
 */
import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';
import { PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';

type AgreementsOut = OpenComponents['schemas']['AgreementsOut'];

export type PendingAgreement = {
	field: 'accepted_terms' | 'accepted_privacy';
	name: string;
	href: string;
};

const ALL: Record<string, PendingAgreement> = {
	terms_of_service: { field: 'accepted_terms', name: 'Terms of Service', href: TERMS_URL },
	privacy_policy: { field: 'accepted_privacy', name: 'Privacy Policy', href: PRIVACY_URL }
};

class AgreementsStore {
	/** The account is held: a call answered 403 `agreements_required` and it has not accepted yet. */
	held = $state(false);
	/** The agreements still to accept, once read. Null while the read runs or after it failed. */
	pending = $state<PendingAgreement[] | null>(null);

	hold(): void {
		this.held = true;
	}

	release(): void {
		this.held = false;
		this.pending = null;
	}

	async load({ api = appApi }: ApiOption = {}): Promise<void> {
		this.apply(await unwrap<AgreementsOut>(api.open.GET('/api/v1/accounts/me/agreements')));
	}

	/** Send `true` for the pending ones only, then let the player carry on. */
	async accept({ api = appApi }: ApiOption = {}): Promise<void> {
		const body = Object.fromEntries((this.pending ?? []).map((item) => [item.field, true]));
		this.apply(
			await unwrap<AgreementsOut>(api.open.POST('/api/v1/accounts/me/agreements', { body }))
		);
	}

	private apply(out: AgreementsOut): void {
		this.pending = out.agreements.filter((item) => item.pending).map((item) => ALL[item.agreement]);
		if (this.pending.length === 0) this.held = false;
	}
}

export const agreements = new AgreementsStore();

/** Hold the account on any 403 `agreements_required`. Returns a function that stops watching. */
export function watchAgreementsRequired({ api = appApi }: ApiOption = {}): () => void {
	return api.onAgreementsRequired(() => agreements.hold());
}
