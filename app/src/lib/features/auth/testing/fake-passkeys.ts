/**
 * For tests only. A stand-in for the browser's passkey sheet: `PublicKeyCredential` with the JSON
 * helpers, and `navigator.credentials` that answers with a made-up credential for the challenge
 * it was given, as the mocks check it. Call `vi.unstubAllGlobals()` and `vi.restoreAllMocks()`
 * after each test.
 */
import { vi } from 'vitest';

type Options = { challenge?: unknown };

const base64url = (text: string) =>
	btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** What the fake sheet does next: answer with a credential id, or fail with a `DOMException`. */
export type FakeSheet = { id: string } | { error: string };

/**
 * Stub the browser's passkey parts. `sheet()` decides each answer. `origin` is the page's origin
 * the client data names. Returns the `create` and `get` spies.
 */
export function stubPasskeys(
	sheet: () => FakeSheet,
	origin = 'http://localhost'
): { create: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> } {
	class FakeCredential {
		constructor(readonly json: unknown) {}
		toJSON() {
			return this.json;
		}
		static parseCreationOptionsFromJSON(options: Options) {
			return options;
		}
		static parseRequestOptionsFromJSON(options: Options) {
			return options;
		}
	}
	const answer = (type: string) =>
		vi.fn(async ({ publicKey }: { publicKey: Options }) => {
			const next = sheet();
			if ('error' in next) throw new DOMException('Made-up failure.', next.error);
			const clientData = { type, challenge: publicKey.challenge, origin };
			return new FakeCredential({
				id: next.id,
				rawId: next.id,
				type: 'public-key',
				response: { clientDataJSON: base64url(JSON.stringify(clientData)) },
				clientExtensionResults: {}
			});
		});
	const create = answer('webauthn.create');
	const get = answer('webauthn.get');
	vi.stubGlobal('PublicKeyCredential', FakeCredential);
	const credentials = globalThis.navigator?.credentials;
	if (credentials) {
		// A real browser: keep its navigator, and answer in place of its sheet.
		vi.spyOn(credentials, 'create').mockImplementation(
			create as unknown as CredentialsContainer['create']
		);
		vi.spyOn(credentials, 'get').mockImplementation(get as unknown as CredentialsContainer['get']);
	} else {
		vi.stubGlobal(
			'navigator',
			Object.assign(Object.create(globalThis.navigator ?? null), {
				credentials: { create, get }
			})
		);
	}
	return { create, get };
}
