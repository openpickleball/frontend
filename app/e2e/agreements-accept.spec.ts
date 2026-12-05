import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	AGREEMENTS_BOTH_EMAIL,
	AGREEMENTS_PRIVACY_EMAIL,
	MOCK_PASSWORD,
	type AgreementName
} from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Review round 1, F4: what an accept that fails does. Runs against PUBLIC_API_MOCK=all, with made-up accounts only.

const notice = (page: Page) => page.getByTestId('agreements-notice');

async function moveAgreementVersion(page: Page, agreement: AgreementName) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(agreement) =>
			(
				window as unknown as {
					__openMock: { moveAgreementVersion: (agreement: AgreementName) => void };
				}
			).__openMock.moveAgreementVersion(agreement),
		agreement
	);
}

async function failNextAccept(page: Page) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(
			window as unknown as {
				__openMock: { failNext: (method: string, path: string, status: number) => void };
			}
		).__openMock.failNext('POST', '/api/v1/accounts/me/agreements', 500)
	);
}

test('an agreement published while the notice is open shows the new list, unticked', async ({
	page
}) => {
	await signIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
	const held = notice(page);
	await expect(held.getByRole('heading', { name: 'We updated our Privacy Policy' })).toBeVisible();
	await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	// The Terms of Service move too: the accept leaves them out, and the backend refuses it.
	await moveAgreementVersion(page, 'terms_of_service');
	await held.getByRole('button', { name: 'Accept' }).click();

	await expect(
		held.getByRole('heading', { name: 'We updated our Terms of Service and Privacy Policy' })
	).toBeVisible();
	await expect(held.getByText('The list changed while you were reading.')).toBeVisible();
	await expect(held.getByRole('checkbox', { name: /Terms of Service/ })).not.toBeChecked();
	await expect(held.getByRole('checkbox', { name: /Privacy Policy/ })).not.toBeChecked();

	await held.getByRole('checkbox', { name: /Terms of Service/ }).check();
	await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	await held.getByRole('button', { name: 'Accept' }).click();
	await expect(held).toBeHidden();
});

for (const failure of ['a server error', 'a lost connection'] as const) {
	test(`after ${failure} the notice stays ticked, and Accept works next time`, async ({
		page,
		context
	}) => {
		await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
		const held = notice(page);
		await held.getByRole('checkbox', { name: /Terms of Service/ }).check();
		await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();

		// The mock service worker answers before page.route could, so the mock fails the call.
		if (failure === 'a server error') await failNextAccept(page);
		else {
			await context.setOffline(true);
			await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
		}
		await held.getByRole('button', { name: 'Accept' }).click();
		await expect(held.getByRole('alert')).toBeVisible();
		await expect(held.getByRole('checkbox', { name: /Terms of Service/ })).toBeChecked();
		await expect(held.getByRole('checkbox', { name: /Privacy Policy/ })).toBeChecked();

		if (failure === 'a lost connection') {
			await context.setOffline(false);
			await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
		}
		await held.getByRole('button', { name: 'Accept' }).click();
		await expect(held).toBeHidden();
	});
}
