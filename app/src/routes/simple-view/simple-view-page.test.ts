import { isRedirect } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { simpleView } from '#lib/features/simple-view/index.js';
import { load } from './+page.js';
import SimpleViewOn from './+page.svelte';

afterEach(() => {
	vi.restoreAllMocks();
});

const run = () => (load as (event: unknown) => Promise<unknown>)({ parent: async () => ({}) });

describe('the "Simple view is on" page', () => {
	it('sends the player to Settings when Simple view is not showing', async () => {
		vi.spyOn(simpleView, 'active', 'get').mockReturnValue(false);
		const thrown = await run().catch((error: unknown) => error);
		expect(isRedirect(thrown) && thrown.location).toBe('/settings');
	});

	it('opens while Simple view is showing', async () => {
		vi.spyOn(simpleView, 'active', 'get').mockReturnValue(true);
		await expect(run()).resolves.toBeUndefined();
	});

	it('says what changed and how to go back', () => {
		const { body, head } = render(SimpleViewOn);
		expect(head).toContain('<title>Simple view is on · OPEN Pickleball</title>');
		expect(body).toContain(
			'Text and buttons are bigger, and there are fewer choices on each screen.'
		);
		expect(body).toContain('To go back, choose Use the standard view. Nothing you saved changes.');
		expect(body).toMatch(/<button[^>]*>[\s\S]*Use the standard view[\s\S]*<\/button>/);
	});
});
