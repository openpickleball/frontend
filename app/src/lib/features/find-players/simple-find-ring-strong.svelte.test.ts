import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-find-ring-fixture.test.svelte';

describe("Find a player's Simple results (frontend#764)", () => {
	it('draw the reliability ring strong: its empty parts in stroke-faint, not stroke-line', async () => {
		await render(Fixture);
		await expect.element(page.getByRole('img', { name: 'Reliability: New' })).toBeVisible();
		const strokes = [...document.querySelectorAll('[data-slot="reliability-meter"] svg path')].map(
			(part) => [...part.classList].find((c) => c.startsWith('stroke-'))
		);
		expect(strokes).toEqual(['stroke-warning', 'stroke-faint', 'stroke-faint']);
	});
});
