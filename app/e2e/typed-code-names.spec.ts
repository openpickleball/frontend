import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Frontend#570, against PUBLIC_API_MOCK=all: a typed code shows the player's name.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
/** A well-formed code that no player has. */
const NOBODY = buildCode('player', 'QQQQQQQ');
const NOTE = "We couldn't find a player with this code. Check it with them.";

/** No WCAG 2.1 AA violation, once every animation that can end has ended. A spinner never ends. */
async function expectAccessible(page: Page) {
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
			.every((one) => one.playState === 'finished' || one.playState === 'idle')
	);
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(violations).toEqual([]);
}

test('names a typed code, notes one nobody has, and keeps both through a reload', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));

	const partner = page.getByLabel('Your partner: name or OPEN code');
	await partner.fill(codeOf('oren').toLowerCase().replaceAll('-', ''));
	await partner.press('Enter');
	const opponent = page.getByLabel('First opponent: name or OPEN code');
	await opponent.fill(NOBODY);
	await opponent.press('Enter');

	const expectBoth = async () => {
		await expect(page.getByTestId('chip-name')).toHaveText('Oren Quill');
		await expect(page.getByTestId('chip')).toHaveText([codeOf('tamsin'), codeOf('oren'), NOBODY]);
		await expect(page.getByRole('button', { name: 'Remove Oren Quill' })).toBeVisible();
		await expect(
			page.getByRole('button', { name: `Remove ${NOBODY}` })
		).toHaveAccessibleDescription(NOTE);
		await expect(page.getByRole('paragraph').filter({ hasText: NOTE })).toBeVisible();
		await expect(page.getByRole('alert')).toHaveCount(0);
	};
	await expectBoth();
	// A screen reader hears each one in its own slot.
	await expect(page.getByTestId('search-status').nth(1)).toHaveText(
		`${codeOf('oren')} is Oren Quill.`
	);
	await expect(page.getByTestId('search-status').nth(2)).toHaveText(NOTE);

	await page.reload();
	await expectBoth();
	for (const colorScheme of ['dark', 'light'] as const) {
		await page.emulateMedia({ colorScheme });
		await expectAccessible(page);
	}
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
