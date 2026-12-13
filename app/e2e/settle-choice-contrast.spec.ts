import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import {
	EVENT_MATCH,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { submitSignIn } from './helpers';

// The chosen option of the "Settle this dispute" dialog is filled with the text color. What it
// means, under its label, must stay readable on that fill. The match and the admin are made up.

type MockControls = { __openMock: { turnOnTwoFactor: (email: string) => void } };

for (const scheme of ['dark', 'light'] as const) {
	test(`the chosen way to settle a dispute stays readable (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.goto('/account/login');
		await page.waitForFunction(() => '__openMock' in window);
		await page.evaluate(
			(email) => (window as unknown as MockControls).__openMock.turnOnTwoFactor(email),
			ORGANIZER_EMAIL
		);
		await submitSignIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
		await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page).toHaveURL(/\/$/);
		await page.getByLabel('Month').selectOption('6');
		await page.getByLabel('Year').fill('1990');
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Wren Mock' })).toBeVisible();

		await page.goto(`/matches/${buildCode('match', EVENT_MATCH)}`);
		await page.getByRole('button', { name: 'Confirm or void' }).click();
		const option = page.getByRole('radio', { name: /Confirm the score/ });
		await option.click();
		await expect(option).toBeChecked();
		await page.waitForFunction(() =>
			document
				.getAnimations()
				.filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
				.every((one) => one.playState === 'finished' || one.playState === 'idle')
		);
		const { violations } = await new AxeBuilder({ page })
			.include('[role="dialog"]')
			.withRules(['color-contrast'])
			.analyze();
		expect(violations.flatMap((one) => one.nodes.map((node) => node.html))).toEqual([]);
	});
}
