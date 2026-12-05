/**
 * The browser side of passkeys: the support check, the platform's JSON helpers around
 * `navigator.credentials`, and what each `DOMException` says to the player.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	PASSKEY_CANCELLED,
	PASSKEY_EXISTS,
	PASSKEY_FAILED,
	createPasskeyCredential,
	getPasskeyCredential,
	passkeyErrorMessage,
	passkeysSupported
} from './webauthn';

type Stub = {
	parseCreationOptionsFromJSON?: (options: unknown) => unknown;
	parseRequestOptionsFromJSON?: (options: unknown) => unknown;
};

/** A stand-in `PublicKeyCredential` class with the given static helpers. */
function stubCredentialClass(statics: Stub) {
	class FakeCredential {
		constructor(readonly json: unknown) {}
		toJSON() {
			return this.json;
		}
	}
	Object.assign(FakeCredential, statics);
	vi.stubGlobal('PublicKeyCredential', FakeCredential);
	return FakeCredential;
}

function stubCredentials(credentials: Partial<CredentialsContainer> | undefined) {
	vi.stubGlobal('navigator', credentials === undefined ? {} : { credentials });
}

const helpers: Required<Stub> = {
	parseCreationOptionsFromJSON: (options) => ({ parsed: options }),
	parseRequestOptionsFromJSON: (options) => ({ parsed: options })
};

afterEach(() => vi.unstubAllGlobals());

describe('passkeysSupported', () => {
	it('is false without PublicKeyCredential', () => {
		vi.stubGlobal('PublicKeyCredential', undefined);
		stubCredentials({ create: vi.fn(), get: vi.fn() });
		expect(passkeysSupported()).toBe(false);
	});

	it('is false without navigator.credentials', () => {
		stubCredentialClass(helpers);
		stubCredentials(undefined);
		expect(passkeysSupported()).toBe(false);
	});

	it('is false without the JSON helpers, as before Safari 18.4', () => {
		stubCredentialClass({});
		stubCredentials({ create: vi.fn(), get: vi.fn() });
		expect(passkeysSupported()).toBe(false);
		stubCredentialClass({ parseCreationOptionsFromJSON: helpers.parseCreationOptionsFromJSON });
		expect(passkeysSupported()).toBe(false);
	});

	it('is true with every part', () => {
		stubCredentialClass(helpers);
		stubCredentials({ create: vi.fn(), get: vi.fn() });
		expect(passkeysSupported()).toBe(true);
	});
});

describe('createPasskeyCredential', () => {
	it("parses the options with the platform's helper and returns the credential's JSON", async () => {
		const Fake = stubCredentialClass(helpers);
		const create = vi.fn(async () => new Fake({ id: 'made-up-id' }));
		stubCredentials({ create: create as unknown as CredentialsContainer['create'] });
		const options = { challenge: 'abc' };
		await expect(createPasskeyCredential(options)).resolves.toEqual({ id: 'made-up-id' });
		expect(create).toHaveBeenCalledWith({ publicKey: { parsed: options } });
	});

	it('treats no credential as a cancel', async () => {
		stubCredentialClass(helpers);
		stubCredentials({ create: vi.fn(async () => null) });
		await expect(createPasskeyCredential({})).rejects.toMatchObject({ name: 'NotAllowedError' });
	});
});

describe('getPasskeyCredential', () => {
	it("parses the options with the platform's helper and returns the credential's JSON", async () => {
		const Fake = stubCredentialClass(helpers);
		const get = vi.fn(async () => new Fake({ id: 'made-up-id' }));
		stubCredentials({ get: get as unknown as CredentialsContainer['get'] });
		const options = { challenge: 'abc' };
		await expect(getPasskeyCredential(options)).resolves.toEqual({ id: 'made-up-id' });
		expect(get).toHaveBeenCalledWith({ publicKey: { parsed: options } });
	});
});

describe('passkeyErrorMessage', () => {
	it('says no passkey was used when the player cancelled the sheet', () => {
		expect(passkeyErrorMessage(new DOMException('x', 'NotAllowedError'))).toBe(PASSKEY_CANCELLED);
		expect(passkeyErrorMessage(new DOMException('x', 'AbortError'))).toBe(PASSKEY_CANCELLED);
	});

	it('says the device already has a passkey for OPEN', () => {
		expect(passkeyErrorMessage(new DOMException('x', 'InvalidStateError'))).toBe(PASSKEY_EXISTS);
	});

	it('says the device could not use a passkey for any other DOMException', () => {
		expect(passkeyErrorMessage(new DOMException('x', 'SecurityError'))).toBe(PASSKEY_FAILED);
	});

	it('leaves anything else to the caller', () => {
		expect(passkeyErrorMessage(new Error('x'))).toBeNull();
	});

	it("never repeats the browser's text", () => {
		const message = passkeyErrorMessage(new DOMException('secret detail', 'SecurityError'));
		expect(message).not.toContain('secret detail');
	});
});
