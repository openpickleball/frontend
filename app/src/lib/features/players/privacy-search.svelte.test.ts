import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings, MySettingsChange, Visibility } from './types.js';

// The player search switch on Profile > Privacy (frontend#276, backend#435). Made-up players only.

const ON_NOTE =
	"Other players can still add you to a match by your OPEN Code, and your profile still opens by code. It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches.";
const OFF_NOTE =
	"Other players can still add you to a match by your OPEN Code. It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches.";
const UNDER_18_NOTE =
	'You can be in player search from age 18. Other players can still add you to a match by your OPEN Code.';

function settings(
	search: Visibility,
	{ nameLocked = false }: { nameLocked?: boolean } = {}
): MySettings {
	const fallback: Visibility = nameLocked ? 'private' : 'signed_in';
	return {
		displayName: nameLocked ? 'Fern M.' : 'Fern Mock',
		nameLocked,
		pictureRelevant: false,
		privacy: {
			stats: fallback,
			club: fallback,
			city_region: fallback,
			gender_division: fallback,
			age_group: fallback,
			search,
			ranking: fallback,
			area_ranking: fallback,
			picture: fallback,
			name: nameLocked ? 'first_last_initial' : 'full'
		}
	};
}

/** A fake backend for `PATCH me/player` that keeps what it is sent. */
function backend(start: MySettings) {
	let held = structuredClone(start);
	return vi.fn(async (change: MySettingsChange): Promise<MySettings> => {
		held = { ...held, privacy: { ...held.privacy, ...change.privacy } };
		return structuredClone(held);
	});
}

async function renderWith(start: MySettings, updateMySettings = backend(start)) {
	const screen = await render(VisibilitySettings, {
		deps: { fetchMySettings: async () => structuredClone(start), updateMySettings }
	});
	return { screen, updateMySettings };
}

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

describe('the player search switch', () => {
	it('is on with "Signed-in players" and the full note for an adult in search', async () => {
		const { screen } = await renderWith(settings('signed_in'));
		const search = screen.getByRole('switch', { name: 'Player search' });
		await expect.element(search).toBeChecked();
		await expect.element(search).toBeEnabled();
		await expect.element(search).toHaveAccessibleDescription(`Signed-in players ${ON_NOTE}`);
	});

	it('is off with "Only me" and the short note for an adult who left search', async () => {
		const { screen } = await renderWith(settings('private'));
		const search = screen.getByRole('switch', { name: 'Player search' });
		await expect.element(search).not.toBeChecked();
		await expect.element(search).toBeEnabled();
		await expect.element(search).toHaveAccessibleDescription(`Only me ${OFF_NOTE}`);
	});

	it('saves each way, and shows what the backend holds', async () => {
		const { screen, updateMySettings } = await renderWith(settings('signed_in'));
		const search = screen.getByRole('switch', { name: 'Player search' });
		await search.click();
		await expect.element(search).not.toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { search: 'private' } });
		await expect.element(search).toHaveAccessibleDescription(`Only me ${OFF_NOTE}`);
		await search.click();
		await expect.element(search).toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { search: 'signed_in' } });
		await expect.element(search).toHaveAccessibleDescription(`Signed-in players ${ON_NOTE}`);
	});

	it("puts the switch back and shows the backend's message when the save fails", async () => {
		const message = 'Select a valid choice.';
		const { screen } = await renderWith(
			settings('signed_in'),
			vi.fn(async () => {
				throw new AppError({
					kind: 'validation',
					status: 422,
					code: 'validation_error',
					message: 'Please check the highlighted fields.',
					fields: { 'privacy.search_visibility': [message] }
				});
			})
		);
		const search = screen.getByRole('switch', { name: 'Player search' });
		await search.click();
		await expect.element(screen.getByText(message)).toBeVisible();
		await expect.element(search).toBeChecked();
	});

	it('comes after the age and before matches and ratings', async () => {
		const { screen } = await renderWith(settings('signed_in'));
		const search = screen.getByRole('switch', { name: 'Player search' });
		await expect.element(search).toBeVisible();
		const age = screen.getByRole('switch', { name: 'Age', exact: true }).element();
		const rating = screen.getByTestId('privacy-history-fixed').element();
		const follows = (a: Element, b: Element) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
		expect(follows(age, search.element())).toBe(true);
		expect(follows(search.element(), rating)).toBe(true);
	});
});

describe('a player aged 13 to 17 (the backend locks the name)', () => {
	it('starts out of search, with the switch off and disabled, and says why', async () => {
		const { screen, updateMySettings } = await renderWith(
			settings('private', { nameLocked: true })
		);
		const search = screen.getByRole('switch', { name: 'Player search' });
		await expect.element(search).not.toBeChecked();
		await expect.element(search).toBeDisabled();
		await expect.element(search).toHaveAccessibleDescription(`Only me ${UNDER_18_NOTE}`);
		expect(updateMySettings).not.toHaveBeenCalled();
	});
});
