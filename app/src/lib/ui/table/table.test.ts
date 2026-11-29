/**
 * The shadcn-svelte table, restyled to our tokens: shadcn's `bg-muted` is a text color here,
 * so no row is washed with it, and every rule uses the line color.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import TableFixture from './table-fixture.test.svelte';

const { body } = render(TableFixture);

describe('Table', () => {
	it('uses none of the shadcn color names', () => {
		expect(body).not.toMatch(
			/bg-muted|text-muted-foreground|text-foreground|bg-background|border-border/
		);
	});

	it('draws its rules in the line color', () => {
		expect(body).toContain('border-line');
	});

	it('scrolls sideways inside its own container', () => {
		expect(body).toMatch(/data-slot="table-container"[^>]*overflow-x-auto/);
	});

	it('names its scroll box and lets the keyboard reach it, when given a region label', () => {
		const labelled = render(TableFixture, { props: { region: 'Made-up report' } }).body;
		expect(labelled).toMatch(
			/data-slot="table-container"[^>]*role="region"[^>]*aria-label="Made-up report"[^>]*tabindex="0"/
		);
		expect(body).not.toContain('role="region"');
	});

	it('heads its columns in the text color, and keeps the body at the base size', () => {
		expect(body).toMatch(/<th[^>]*text-secondary/);
		expect(body).toMatch(/<table[^>]*text-base/);
	});
});
