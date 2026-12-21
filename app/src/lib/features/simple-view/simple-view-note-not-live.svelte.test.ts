/**
 * The Home note is an offer, not news (frontend#764): it appears with the profile on every visit to
 * Home, so it must not be a live region, or a screen reader would read it out each time.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-view-note-fixture.test.svelte';

// The note's choice is read when its module loads: clear it before anything imports the store.
vi.hoisted(() => localStorage.removeItem('simple-view-note'));

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: true, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const LIVE_ROLES = ['status', 'alert', 'log', 'marquee', 'timer'];

afterEach(async () => {
	await cleanup();
});

describe('the Simple view note', () => {
	it('is not a live region, and sits in none inside main', async () => {
		await render(Fixture);
		const note = page.getByTestId('simple-view-note');
		await expect.element(note).toBeVisible();
		const main = document.getElementById('main');
		const live: string[] = [];
		for (let element: Element | null = note.element(); element; element = element.parentElement) {
			const role = element.getAttribute('role');
			if (role && LIVE_ROLES.includes(role)) live.push(`${element.tagName} role=${role}`);
			if (element.hasAttribute('aria-live')) live.push(`${element.tagName} aria-live`);
			if (element === main) break;
		}
		expect(live).toEqual([]);
		// Nothing inside it is live either.
		const inside = note.element().querySelectorAll('[aria-live], [role]');
		const liveInside = [...inside].filter(
			(element) =>
				element.hasAttribute('aria-live') || LIVE_ROLES.includes(element.getAttribute('role')!)
		);
		expect(liveInside.map((element) => element.outerHTML.slice(0, 60))).toEqual([]);
	});
});
