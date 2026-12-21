import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the ring's colors need the app styles
import { ReliabilityMeter } from './index.js';

const parts = () => [
	...page
		.getByRole('img', { name: /^Reliability: / })
		.element()
		.querySelectorAll<SVGPathElement>('svg path')
];
const strokes = () =>
	parts().map((part) => [...part.classList].find((c) => c.startsWith('stroke-')));

describe('ReliabilityMeter with strong (Simple pages, frontend#764)', () => {
	it('draws the empty parts in stroke-faint, for 3 to 1, and the filled parts as before', async () => {
		await render(ReliabilityMeter, { level: 'new', strong: true });
		expect(strokes()).toEqual(['stroke-warning', 'stroke-faint', 'stroke-faint']);
	});

	it('keeps a full ring as it is', async () => {
		await render(ReliabilityMeter, { level: 'reliable', strong: true });
		expect(strokes()).toEqual(['stroke-confirmed', 'stroke-confirmed', 'stroke-confirmed']);
	});

	it('keeps stroke-line for the empty parts without it', async () => {
		await render(ReliabilityMeter, { level: 'building' });
		expect(strokes()).toEqual(['stroke-warning', 'stroke-warning', 'stroke-line']);
	});
});
