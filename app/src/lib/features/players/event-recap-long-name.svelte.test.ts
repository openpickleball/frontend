import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import EventRecapPage from './event-recap.svelte';
import { EventRecapView } from './recap-view.svelte.js';
import { eventOf } from './season-recap-testing.js';

// An event's name is the recap's section title, and one of its words can be wider than a phone. It
// breaks onto another line, so the page doesn't scroll sideways (frontend#915). A made-up name.

const NAME = 'Pickleballmeisterschaftenqualifikation 2026';

beforeEach(() => {
	document.body.style.margin = '0';
	document.body.style.width = '288px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

it('breaks a long word in the name instead of running past the edge', async () => {
	const view = new EventRecapView(async () =>
		eventOf({ event: { code: 'E-AAAA-AAAA', name: NAME } })
	);
	await view.load('P-AAAA-AAAA', 'E-AAAA-AAAA');
	await render(EventRecapPage, { view });
	const title = page.getByRole('heading', { name: NAME, exact: true });
	await expect.element(title).toBeVisible();
	const { scrollWidth, clientWidth } = title.element();
	expect(clientWidth).toBeGreaterThan(0);
	expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});
