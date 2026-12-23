import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { encode } from 'uqr';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { QrCode } from './index.js';
import { readQr } from './qr-code-testing.js';

const LINK = 'https://app.openpb.org/players/P-4RWN-8TQ3';

async function draw(props: { value: string; class?: string; boostEcc?: boolean }) {
	const { container } = await render(QrCode, { label: 'A QR code', ...props });
	const svg = container.querySelector('svg[role="img"]')!;
	const path = svg.querySelector('path')!;
	return { svg, path, read: () => readQr(path.getAttribute('d')!, svg.getAttribute('viewBox')!) };
}

describe('QrCode', () => {
	it.each(['open', LINK, 'Zorvale, Quenmarch: 3 courts'])(
		'draws a code that reads "%s"',
		async (value) => {
			expect((await draw({ value })).read().text).toBe(value);
		}
	);

	it('is dark on white with a quiet zone of 4 modules, in both themes', async () => {
		const { svg, path, read } = await draw({ value: LINK });
		expect(read().quietZone).toBe(4);
		for (const theme of ['light', 'dark']) {
			document.documentElement.style.colorScheme = theme;
			expect(getComputedStyle(svg.querySelector('rect')!).fill).toBe('rgb(255, 255, 255)');
			expect(getComputedStyle(path).fill).toBe('rgb(0, 0, 0)');
		}
		document.documentElement.style.removeProperty('color-scheme');
	});

	it('takes a size and stronger error correction, and has neither unless asked', async () => {
		// The two-factor page gives neither, so its code looks as it did before (frontend#898).
		const plain = await draw({ value: LINK });
		expect(plain.svg.getBoundingClientRect().width).toBe(192);
		expect(plain.read().level).toBe('L');
		const expected = encode(LINK, { border: 4 }).data.flatMap((row, y) =>
			row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))
		);
		expect(plain.path.getAttribute('d')).toBe(expected.join(''));

		const bigger = await draw({ value: LINK, class: 'w-64', boostEcc: true });
		expect(bigger.svg.getBoundingClientRect().width).toBe(256);
		expect(bigger.read()).toEqual({ text: LINK, level: 'M', quietZone: 4 });
		expect(bigger.svg.getAttribute('viewBox')).toBe(plain.svg.getAttribute('viewBox'));
	});
});
