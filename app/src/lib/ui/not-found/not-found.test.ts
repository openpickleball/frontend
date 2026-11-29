import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { NotFound } from './index.js';

// Server output has hydration comments and escaped apostrophes. Compare plain markup.
const markup = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/&#39;/g, "'");

describe('NotFound', () => {
	it('titles the page and says it was not found, with a link home', () => {
		const { head, body } = render(NotFound);
		expect(markup(head)).toContain("<title>We couldn't find this page | OPEN Pickleball</title>");
		expect(markup(body)).toMatch(/<h1[^>]*>We couldn't find this page<\/h1>/);
		expect(markup(body)).toContain('Check the address, or go back home.');
		expect(markup(body)).toMatch(/<a[^>]*href="\/"[^>]*>Back to home/);
	});
});
