import { afterEach, describe, expect, it, vi } from 'vitest';
import { agreements, watchAgreementsRequired } from './agreements.svelte.js';

type Api = Parameters<typeof agreements.load>[0] extends infer O
	? O extends { api?: infer A }
		? A
		: never
	: never;

const out = (terms: boolean, privacy: boolean) => ({
	agreements: [
		{ agreement: 'terms_of_service', current_version: 3, accepted_version: 2, pending: terms },
		{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending: privacy }
	]
});

function fakeApi(answers: unknown[]) {
	const post = vi.fn();
	const get = vi.fn();
	const reply = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
	get.mockResolvedValue(reply(answers[0]));
	post.mockResolvedValue(reply(answers[1]));
	return { api: { open: { GET: get, POST: post } } as unknown as Api, get, post };
}

afterEach(() => agreements.release());

describe('agreements store', () => {
	it('keeps only the pending agreements, Terms first', async () => {
		const { api } = fakeApi([out(true, true)]);
		await agreements.load({ api });
		expect(agreements.pending?.map((a) => a.field)).toEqual(['accepted_terms', 'accepted_privacy']);
	});

	it('sends true for the pending ones only and releases the hold when none are left', async () => {
		const { api, post } = fakeApi([out(false, true), out(false, false)]);
		agreements.hold();
		await agreements.load({ api });
		await agreements.accept({ api });
		expect(post).toHaveBeenCalledWith('/api/v1/accounts/me/agreements', {
			body: { accepted_privacy: true }
		});
		expect(agreements.held).toBe(false);
	});

	it('holds on a 403 agreements_required from any call', () => {
		let fire: () => void = () => {};
		const stop = vi.fn();
		const api = {
			onAgreementsRequired: (listener: () => void) => {
				fire = listener;
				return stop;
			}
		} as unknown as Api;
		const off = watchAgreementsRequired({ api });
		expect(agreements.held).toBe(false);
		fire();
		expect(agreements.held).toBe(true);
		off();
		expect(stop).toHaveBeenCalled();
	});
});
