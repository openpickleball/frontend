import { isRedirect } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { simpleView } from '#lib/features/simple-view/index.js';
import { load } from './+page.js';
import GetHelp from './+page.svelte';

afterEach(() => {
	vi.restoreAllMocks();
});

const run = () => (load as (event: unknown) => Promise<unknown>)({ parent: async () => ({}) });

describe('the Get help page', () => {
	it('sends the player to Settings when Simple view is not showing', async () => {
		vi.spyOn(simpleView, 'active', 'get').mockReturnValue(false);
		const thrown = await run().catch((error: unknown) => error);
		expect(isRedirect(thrown) && thrown.location).toBe('/settings');
	});

	it('opens while Simple view is showing', async () => {
		vi.spyOn(simpleView, 'active', 'get').mockReturnValue(true);
		await expect(run()).resolves.toBeUndefined();
	});

	it('waits for the root layout first, so its guard runs before the redirect', async () => {
		vi.spyOn(simpleView, 'active', 'get').mockReturnValue(false);
		const order: string[] = [];
		const parent = async () => {
			order.push('parent');
			return {};
		};
		await (load as (event: unknown) => Promise<unknown>)({ parent }).catch(() =>
			order.push('redirect')
		);
		expect(order).toEqual(['parent', 'redirect']);
	});

	it('is titled Get help', () => {
		const { body, head } = render(GetHelp);
		expect(head).toContain('<title>Get help · OPEN Pickleball</title>');
		expect(body).toMatch(/<h1[^>]*>Get help<\/h1>/);
	});
});
