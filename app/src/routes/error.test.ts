import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	status: 404,
	error: null as null | { message: string },
	url: new URL('http://localhost/no-such-page')
}));
vi.mock('$app/state', () => ({ page: state }));
const simple = vi.hoisted(() => ({ active: false }));
vi.mock('#lib/features/simple-view/index.js', () => ({ simpleView: simple }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(),
	invalidateAll: vi.fn(),
	afterNavigate: vi.fn()
}));

import { CLUBS_UNREAD } from '#lib/features/auth/index.js';
import ErrorPage from './+error.svelte';

// Server output has hydration comments and escaped apostrophes. Compare plain markup.
const markup = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/&#39;/g, "'");
const renderPage = () => {
	const { head, body } = render(ErrorPage);
	return { head: markup(head), body: markup(body) };
};

describe('+error.svelte', () => {
	it('says the page was not found on a 404, with a link home', () => {
		state.status = 404;
		const { head, body } = renderPage();
		expect(head).toContain("<title>We couldn't find this page · OPEN Pickleball</title>");
		expect(body).toMatch(/<h1[^>]*>We couldn't find this page<\/h1>/);
		expect(body).toMatch(/<a[^>]*href="\/"[^>]*>Back to home/);
	});

	it('says something went wrong for any other status', () => {
		state.status = 500;
		const { head, body } = renderPage();
		expect(head).toContain('<title>Something went wrong · OPEN Pickleball</title>');
		expect(body).toMatch(/<h1[^>]*>Something went wrong<\/h1>/);
		expect(body).not.toContain('find this page');
	});

	it('says that the clubs could not be loaded, with a way to try again', () => {
		state.status = 503;
		state.error = { message: CLUBS_UNREAD };
		const { body } = renderPage();
		expect(body).toContain(CLUBS_UNREAD);
		expect(body).toMatch(/<button[^>]*>\s*Try again/);
		expect(body).toMatch(/<a[^>]*href="\/"[^>]*>Back to home/);
		state.error = null;
		expect(renderPage().body).not.toContain('Try again');
	});

	it('leaves its link home to the Simple layout, which shows Back to Home', () => {
		simple.active = true;
		try {
			for (const status of [404, 500]) {
				state.status = status;
				const { body } = renderPage();
				expect(body).not.toContain('Back to home');
				expect(body).toMatch(/<h1[^>]*>(We couldn't find this page|Something went wrong)<\/h1>/);
			}
			state.status = 503;
			state.error = { message: CLUBS_UNREAD };
			const { body } = renderPage();
			expect(body).toMatch(/<button[^>]*>\s*Try again/);
			expect(body).not.toContain('Back to home');
			// A sign-in page and Home keep the standard layout's chrome, so the link stays there.
			state.status = 404;
			state.error = null;
			for (const path of ['/account/login', '/']) {
				state.url = new URL(`http://localhost${path}`);
				expect(renderPage().body).toMatch(/<a[^>]*href="\/"[^>]*>Back to home/);
			}
		} finally {
			simple.active = false;
			state.error = null;
			state.url = new URL('http://localhost/no-such-page');
		}
	});

	it('never shows the raw status text or mentions ratings', () => {
		state.status = 404;
		const { body } = renderPage();
		expect(body).not.toMatch(/Not Found|404|rating/i);
	});
});
