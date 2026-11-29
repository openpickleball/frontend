import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import AvatarFixture from './avatar-fixture.test.svelte';

describe('Avatar', () => {
	it('shows the fallback in our tokens, not shadcn color names', () => {
		const { body } = render(AvatarFixture);
		expect(body).toContain('OQ');
		for (const cls of ['rounded-full', 'bg-surface', 'text-secondary', 'after:border-line']) {
			expect(body).toContain(cls);
		}
		expect(body).not.toMatch(/bg-muted|text-muted-foreground|border-border|mix-blend/);
	});
});
