import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the pictures need the app's fonts and tokens
import type { MatchFormat } from '#lib/domain/index.js';
import Fixture from './player-card-fixture.test.svelte';
import {
	DOUBLES,
	DOUBLES_STATS,
	SINGLES,
	SINGLES_STATS,
	cardStats,
	shape
} from './player-card-testing.js';
import { CARD_WIDTH } from './share-card.js';
import { STATS_CODE, formatStats, statsFailure } from './stats-testing.js';
import type { InsightsSummary, PlayerStats } from './types.js';

// The player card's dialog (frontend#922): its switches, its two loads, and what is shared. Every
// name, place and number is made up, and the profile picture is one flat color.

const MAGENTA = [255, 0, 255];
const PICTURE = shape('rgb(255, 0, 255)').toDataURL();
const BROKEN = 'data:image/png;base64,AAAA';

/** The browser can take seconds to encode a picture on a busy machine. */
const WAIT = { timeout: 10_000 };
const encode = HTMLCanvasElement.prototype.toBlob;
/** While set, a picture is not encoded until it is called. */
let held: (() => void)[] | null = null;
const share = vi.fn(async (data: ShareData) => void data);
const saved = vi.fn();

function device(shares: boolean) {
	const set = (name: string, value: unknown) =>
		Object.defineProperty(navigator, name, { configurable: true, value });
	set('canShare', shares ? () => true : undefined);
	set('share', shares ? share : undefined);
}

beforeEach(() => {
	held = null;
	share.mockClear();
	saved.mockClear();
	device(true);
	vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
		this: HTMLCanvasElement,
		done,
		type
	) {
		const start = () => encode.call(this, done, type);
		if (held) held.push(start);
		else start();
	});
	// Save picture presses a link, which would start a real download.
	vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
		this: HTMLAnchorElement
	) {
		saved(this.download);
	});
});

afterEach(async () => {
	await cleanup();
	vi.restoreAllMocks();
	for (const name of ['share', 'canShare']) Reflect.deleteProperty(navigator, name);
});

const summary = (format: MatchFormat, bestWin: number) =>
	({ format, streaks: { bestWin } }) as InsightsSummary;
const STATS: PlayerStats = { demonstration: true, formats: [DOUBLES_STATS, SINGLES_STATS] };
const RUNS = cardStats().bestRuns;

/** An answer a test gives when it wants to. */
function later<T>() {
	let give!: (value: T) => void;
	let fail!: (error: Error) => void;
	const answer = new Promise<T>((resolve, reject) => {
		give = resolve;
		fail = reject;
	});
	return { answer, give, fail };
}

const everything = () => ({
	code: STATS_CODE as string,
	ratings: [DOUBLES, SINGLES],
	name: 'Riley Marsh' as string | null,
	city: 'Austin',
	region: 'TX',
	picture: PICTURE as string | null,
	fetchStats: vi.fn(async (code: string): Promise<PlayerStats | null> => (void code, STATS)),
	fetchInsights: vi.fn(async (format: MatchFormat) => summary(format, RUNS[format]!)),
	sameAccount: async () => true
});

async function open(more: Partial<ReturnType<typeof everything>> = {}) {
	const props = { ...everything(), ...more };
	const screen = await render(Fixture, props);
	await screen.getByRole('button', { name: 'Open' }).click();
	await expect.element(dialog()).toBeVisible();
	return { screen, props };
}

const dialog = () => page.getByRole('dialog', { name: 'Share your player card' });
const card = () => page.getByTestId('share-card');
const toggle = (name: string) => dialog().getByRole('switch', { name });
const switches = () =>
	dialog()
		.getByRole('switch')
		.elements()
		.map((one) => [
			document.querySelector(`label[for="${one.id}"]`)?.textContent?.trim(),
			one.getAttribute('aria-checked') === 'true'
		]);
const button = (id: 'share-button' | 'save-button') => page.getByTestId(id);
/** Pressed in the page, because a click waits for a button with `aria-disabled`. */
const press = (id: 'share-button' | 'save-button') =>
	(button(id).element() as HTMLButtonElement).click();
const ready = () =>
	expect.element(button('save-button'), WAIT).toHaveAttribute('aria-disabled', 'false');

/** The color in the middle of the hole, from the picture on screen. */
const faceColor = () => {
	const canvas = card().element().querySelector('canvas')!;
	expect(canvas.width).toBe(CARD_WIDTH);
	return [...canvas.getContext('2d')!.getImageData(540, 300, 1, 1).data.slice(0, 3)];
};

const PICTURE_ON = 'Show my picture';
const NAME = 'Show my name';
const PLACE = 'Show my city and region';
const STATS_ON = 'Show my stats';
const ALL_ON = [
	[PICTURE_ON, true],
	[NAME, true],
	[PLACE, false],
	[STATS_ON, true]
];

describe('the switches', () => {
	it('start with the picture, the name and the stats on, at every opening', async () => {
		const { screen } = await open();
		await expect.poll(switches).toEqual(ALL_ON);
		await expect
			.element(card())
			.toHaveAccessibleName(
				'Profile picture. Riley Marsh. ' +
					'Doubles rating 3.62. Reliability: Reliable. 48 matches, 29 won, 19 lost, 53% of points won, best run 6 wins. ' +
					'Singles rating 3.41. Reliability: Building. 12 matches, 7 won, 5 lost, 51% of points won, best run 3 wins. ' +
					'Demonstration ratings. openpb.org'
			);
		for (const name of [PICTURE_ON, NAME, PLACE, STATS_ON]) await toggle(name).click();
		await expect
			.element(card())
			.toHaveAccessibleName(
				'Austin, TX. Doubles rating 3.62. Reliability: Reliable. ' +
					'Singles rating 3.41. Reliability: Building. Demonstration ratings. openpb.org'
			);
		await dialog().getByRole('button', { name: 'Close' }).click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await screen.getByRole('button', { name: 'Open' }).click();
		await expect.poll(switches).toEqual(ALL_ON);
		await expect.element(card()).toHaveAccessibleName(/^Profile picture\. Riley Marsh\. Doubles/);
	});

	it.each([
		['picture', { picture: null }, PICTURE_ON],
		['name', { name: null }, NAME],
		['name but spaces', { name: ' ' }, NAME],
		['city or region', { city: '', region: '' }, PLACE],
		['stats to show', { fetchStats: vi.fn(async () => null) }, STATS_ON],
		[
			'counted match',
			{ fetchStats: vi.fn(async () => ({ demonstration: true, formats: [] })) },
			STATS_ON
		]
	])('leave out the one for a player with no %s', async (_, more, name) => {
		await open(more);
		await expect.poll(switches).toEqual(ALL_ON.filter(([label]) => label !== name));
		await expect.element(dialog().getByRole('status')).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
	});

	it('offer a region with no city', async () => {
		await open({ city: '' });
		await toggle(PLACE).click();
		await expect.element(card()).toHaveAccessibleName(/Riley Marsh\. TX\. Doubles/);
	});

	it.each([
		[NAME, /Riley|Marsh/],
		[STATS_ON, /matches|won|best run/],
		[PICTURE_ON, /Profile picture/]
	])(
		'"%s" off: the picture from before is not shared or saved, and the new one is',
		async (name, words) => {
			await open();
			await expect.poll(switches).toEqual(ALL_ON);
			await ready();
			await expect.element(card()).toHaveAccessibleName(words);
			held = [];
			await toggle(name).click();
			await expect.element(card()).not.toHaveAccessibleName(words);
			await expect.poll(() => held?.length, WAIT).toBe(1);
			press('share-button');
			press('save-button');
			expect(share).not.toHaveBeenCalled();
			expect(saved).not.toHaveBeenCalled();
			held![0]();
			await ready();
			press('save-button');
			expect(saved).toHaveBeenCalledWith('open-player-card.png');
			press('share-button');
			await expect.poll(() => share.mock.calls.length).toBe(1);
			const [{ files, ...rest }] = share.mock.calls[0];
			expect(rest).toEqual({
				text: 'My player card on OPEN. The ratings are demonstration ratings.',
				url: 'https://openpb.org'
			});
			expect(files?.map(({ name, type }) => ({ name, type }))).toEqual([
				{ name: 'open-player-card.png', type: 'image/png' }
			]);
		}
	);

	it('shares the picture on screen, with no profile picture in it once that is off', async () => {
		await open();
		await expect.poll(faceColor, WAIT).toEqual(MAGENTA);
		await toggle(PICTURE_ON).click();
		await expect.element(card()).not.toHaveAccessibleName(/Profile picture/);
		await ready();
		press('share-button');
		await expect.poll(() => share.mock.calls.length).toBe(1);
		const bitmap = await createImageBitmap(share.mock.calls[0][0].files![0]);
		const sent = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
		sent.drawImage(bitmap, 0, 0);
		const { data } = sent.getImageData(0, 0, bitmap.width, bitmap.height);
		let magenta = 0;
		for (let i = 0; i < data.length; i += 4) {
			if (data[i] > 250 && data[i + 1] < 5 && data[i + 2] > 250) magenta++;
		}
		expect(magenta).toBe(0);
	});
});

describe('the stats', () => {
	it('load at each opening for the player and each format on the card, and the card can go without', async () => {
		const stats = later<PlayerStats | null>();
		const { props } = await open({ fetchStats: vi.fn(() => stats.answer) });
		expect(props.fetchStats.mock.calls).toEqual([[STATS_CODE]]);
		expect(props.fetchInsights.mock.calls).toEqual([['doubles'], ['singles']]);
		await expect.element(dialog().getByRole('status')).toHaveTextContent('Loading your stats…');
		await expect.element(toggle(STATS_ON)).not.toBeInTheDocument();
		await expect.element(card()).not.toHaveAccessibleName(/matches/);
		await ready();
		press('share-button');
		await expect.poll(() => share.mock.calls.length).toBe(1);
		stats.give(STATS);
		await expect.element(toggle(STATS_ON)).toBeChecked();
		await expect.element(dialog().getByRole('status')).not.toBeInTheDocument();
		await expect.element(card()).toHaveAccessibleName(/48 matches/);
	});

	it('ask only about the format on the card', async () => {
		const { props } = await open({ ratings: [SINGLES] });
		await expect.element(toggle(STATS_ON)).toBeChecked();
		expect(props.fetchInsights.mock.calls).toEqual([['singles']]);
	});

	it.each([
		['the stats fail', 'fetchStats'],
		['one best run fails', 'fetchInsights']
	] as const)('say so when %s, and come with Try again', async (_, which) => {
		let failing = true;
		const { fetchStats, fetchInsights } = everything();
		const more = {
			fetchStats: vi.fn(async (code: string) => {
				if (failing && which === 'fetchStats') throw statsFailure();
				return fetchStats(code);
			}),
			fetchInsights: vi.fn(async (format: MatchFormat) => {
				if (failing && which === 'fetchInsights' && format === 'singles') throw statsFailure();
				return fetchInsights(format);
			})
		};
		await open(more);
		const problem = dialog().getByText(
			"Your stats didn't load. You can share the card without them."
		);
		await expect.element(problem).toBeVisible();
		await expect.element(toggle(STATS_ON)).not.toBeInTheDocument();
		await expect.element(card()).not.toHaveAccessibleName(/matches/);
		await ready();

		// It fails again: the row still says so, and keeps focus.
		await dialog().getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => more.fetchStats.mock.calls.length).toBe(2);
		await expect.element(problem).toBeVisible();
		expect(dialog().element().contains(document.activeElement)).toBe(true);

		failing = false;
		await dialog().getByRole('button', { name: 'Try again' }).click();
		await expect.element(toggle(STATS_ON)).toBeChecked();
		await expect.element(problem).not.toBeInTheDocument();
		await expect.element(card()).toHaveAccessibleName(/48 matches.*12 matches/);
	});

	it('move focus from Try again to the row that replaces it, then to the switch', async () => {
		const again = later<PlayerStats | null>();
		const fetchStats = vi
			.fn<(code: string) => Promise<PlayerStats | null>>()
			.mockRejectedValueOnce(statsFailure())
			.mockReturnValueOnce(again.answer);
		await open({ fetchStats });
		await dialog().getByRole('button', { name: 'Try again' }).click();
		await expect.element(dialog().getByRole('status')).toHaveTextContent('Loading your stats…');
		await expect.element(dialog().getByTestId('card-stats')).toHaveFocus();
		again.give(STATS);
		await expect.element(toggle(STATS_ON)).toHaveFocus();
	});

	it('leave focus where the player took it while they load again', async () => {
		const again = later<PlayerStats | null>();
		const fetchStats = vi
			.fn<(code: string) => Promise<PlayerStats | null>>()
			.mockRejectedValueOnce(statsFailure())
			.mockReturnValueOnce(again.answer);
		await open({ fetchStats });
		await dialog().getByRole('button', { name: 'Try again' }).click();
		await toggle(PLACE).click();
		again.give(STATS);
		await expect.element(toggle(STATS_ON)).toBeChecked();
		await expect.element(toggle(PLACE)).toHaveFocus();
	});

	it('keep focus in the dialog when a second try finds none', async () => {
		const again = later<PlayerStats | null>();
		const fetchStats = vi
			.fn<(code: string) => Promise<PlayerStats | null>>()
			.mockRejectedValueOnce(statsFailure())
			.mockReturnValueOnce(again.answer);
		await open({ fetchStats });
		await dialog().getByRole('button', { name: 'Try again' }).click();
		again.give(null);
		await expect.element(dialog().getByTestId('card-stats')).not.toBeInTheDocument();
		await expect.element(toggle(PICTURE_ON)).toHaveFocus();
	});

	it('of an earlier opening are dropped', async () => {
		const first = later<PlayerStats | null>();
		const second = later<PlayerStats | null>();
		const fetchStats = vi
			.fn<(code: string) => Promise<PlayerStats | null>>()
			.mockReturnValueOnce(first.answer)
			.mockReturnValueOnce(second.answer);
		const { screen } = await open({ fetchStats });
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await screen.getByRole('button', { name: 'Open' }).click();
		await expect.poll(() => fetchStats.mock.calls.length).toBe(2);
		first.give({ demonstration: true, formats: [formatStats({ matchesPlayed: 99 })] });
		await first.answer;
		second.give(STATS);
		await expect.element(card()).toHaveAccessibleName(/48 matches/);
		await expect.element(card()).not.toHaveAccessibleName(/99 matches/);
	});

	it('of an earlier player are dropped', async () => {
		const first = later<PlayerStats | null>();
		const fetchStats = vi.fn((code: string) =>
			code === STATS_CODE ? first.answer : new Promise<PlayerStats | null>(() => {})
		);
		const { screen, props } = await open({ fetchStats });
		await screen.rerender({ ...props, fetchStats, code: 'P-AAAA-AAAA' });
		await expect.poll(() => fetchStats.mock.calls.length).toBe(2);
		first.give(STATS);
		await first.answer;
		await ready();
		await expect.element(card()).not.toHaveAccessibleName(/matches/);
		await expect.element(dialog().getByRole('status')).toHaveTextContent('Loading your stats…');
	});
});

describe('the profile picture', () => {
	it('fails to the initials, takes its switch away and hands on its focus', async () => {
		const decode = later<void>();
		vi.spyOn(HTMLImageElement.prototype, 'decode').mockReturnValue(decode.answer);
		await open();
		await expect.poll(switches).toEqual(ALL_ON);
		// While it is on its way the card has the initials, and can be shared.
		await expect.element(card()).not.toHaveAccessibleName(/Profile picture/);
		await ready();
		await userEvent.keyboard('{Tab}');
		(toggle(PICTURE_ON).element() as HTMLElement).focus();
		decode.fail(new DOMException('The source image cannot be decoded.', 'EncodingError'));
		await expect.poll(switches).toEqual(ALL_ON.slice(1));
		await expect.element(toggle(NAME)).toHaveFocus();
		await expect.element(card()).toHaveAccessibleName(/^Riley Marsh\. /);
	});

	it('that can not be read leaves the initials', async () => {
		await open({ picture: BROKEN });
		await expect.poll(switches).toEqual(ALL_ON.slice(1));
		await ready();
		expect(faceColor()).not.toEqual(MAGENTA);
	});
});

describe('the last line', () => {
	it('says what the post holds, and that a card cannot be taken back', async () => {
		await open();
		await expect
			.element(dialog().getByTestId('share-note'))
			.toHaveTextContent(
				"Nothing leaves this device until you tap Share. The post links to openpb.org and never shows your OPEN Code. Once you share a card, you can't take it back."
			);
	});

	it('says how to post it where the browser can not share', async () => {
		device(false);
		await open();
		await ready();
		await expect
			.element(dialog().getByTestId('share-note'))
			.toHaveTextContent(
				"This browser can't open a share menu. Save the picture, then post it where you like. Nothing is sent from here. Once you share a card, you can't take it back."
			);
	});
});
