/**
 * The Google button (frontend#766): Google's own logo and colors, as its branding rules ask, and
 * every other provider as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the colors and sizes need the app styles
import { offeredProviders, startRoundTrip } from '../provider-sign-in.js';
import ProviderButtons from './provider-buttons.svelte';

vi.mock('../provider-sign-in.js', () => ({ offeredProviders: vi.fn(), startRoundTrip: vi.fn() }));

const root = document.documentElement;

beforeEach(() => {
	vi.mocked(offeredProviders).mockResolvedValue([
		{ id: 'google', name: 'Google' },
		{ id: 'made-up', name: 'Made Up Provider' }
	]);
	vi.mocked(startRoundTrip).mockReset().mockResolvedValue(undefined);
});
afterEach(() => delete root.dataset.theme);

async function open() {
	const screen = await render(ProviderButtons, { next: null });
	const google = screen.getByRole('button', { name: 'Continue with Google', exact: true });
	await expect.element(google).toBeVisible();
	return { screen, google: google.element() as HTMLElement };
}

describe('the Google button', () => {
	it("has the logo before the text, with no name of its own, in the logo's own shape", async () => {
		const { google } = await open();
		const logo = google.querySelector('img')!;
		expect(logo.getAttribute('alt')).toBe('');
		await logo.decode();
		expect(new URL(logo.src).pathname).toBe('/img/google-g.png');
		expect([logo.naturalWidth, logo.naturalHeight]).toEqual([80, 80]);
		const { width, height } = logo.getBoundingClientRect();
		expect([width, height]).toEqual([20, 20]);
		expect(google.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
	});

	it.each([
		['light', 'rgb(255, 255, 255)', 'rgb(116, 119, 117)', 'rgb(31, 31, 31)'],
		['dark', 'rgb(19, 19, 20)', 'rgb(142, 145, 143)', 'rgb(227, 227, 227)']
	])("has Google's colors in the %s theme", async (theme, fill, edge, text) => {
		root.dataset.theme = theme;
		const { google } = await open();
		const { backgroundColor, borderTopColor, color } = getComputedStyle(google);
		expect({ backgroundColor, borderTopColor, color }).toEqual({
			backgroundColor: fill,
			borderTopColor: edge,
			color: text
		});
	});

	it('keeps the logo whole when the text wraps in a narrow column', async () => {
		const { screen, google } = await open();
		(screen.container as HTMLElement).style.width = '150px';
		const { width, height } = google.querySelector('img')!.getBoundingClientRect();
		expect([width, height]).toEqual([20, 20]);
		expect(google.scrollWidth).toBeLessThanOrEqual(google.clientWidth);
	});

	it('shows the spinner in place of the logo while the page leaves', async () => {
		const { screen, google } = await open();
		google.click();
		const leaving = screen.getByRole('button', { name: 'Opening Google…' });
		await expect.element(leaving).toBeVisible();
		expect(leaving.element().querySelector('img')).toBeNull();
		expect(leaving.element().querySelector('svg')).not.toBeNull();
	});
});

it('another provider has no logo and keeps the outline button', async () => {
	const { screen } = await open();
	const other = screen.getByRole('button', { name: 'Continue with Made Up Provider' }).element();
	expect(other.querySelector('img')).toBeNull();
	expect(getComputedStyle(other).backgroundColor).toBe('rgba(0, 0, 0, 0)');
});
