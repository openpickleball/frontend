import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	THISTLE_BAY,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { accountButton, navLinks, openFromNav, signIn, signInWithCode } from './helpers';

// Runs against PUBLIC_API_MOCK=all, on a phone: the tab bar is the nav.
// `window.__openMock.turnOnTwoFactor` and `removeMembership` change the mock's made-up accounts.

const NOT_FOUND = "We couldn't find this page";

const eventList = (page: Page) => page.getByRole('list', { name: 'Your Events' });

type MockHelpers = {
	turnOnTwoFactor: (email: string) => void;
	removeMembership: (email: string, organizer: string) => void;
};

async function turnOnTwoFactor(page: Page, email: string) {
	// The mocks start after the page loads.
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(email) => (window as unknown as { __openMock: MockHelpers }).__openMock.turnOnTwoFactor(email),
		email
	);
}

async function removeMembership(page: Page, email: string, organizer: string) {
	await page.evaluate(
		({ email, organizer }) =>
			(window as unknown as { __openMock: MockHelpers }).__openMock.removeMembership(
				email,
				organizer
			),
		{ email, organizer }
	);
}

async function openEvents(page: Page) {
	await openFromNav(page, 'Organize');
	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Organize' })).toBeVisible();
}

async function fillEvent(page: Page, name: string, kind: string) {
	const dialog = page.getByRole('dialog', { name: 'New Event' });
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByLabel('Kind').selectOption({ label: kind });
	await dialog.getByLabel('Start date').fill('2027-03-06');
	await dialog.getByLabel('End date').fill('2027-03-07');
	return dialog;
}

test('a player who is not a member never sees the area or calls the Event operations', async ({
	page
}) => {
	const calls: string[] = [];
	page.on('request', (request) => {
		const url = request.url();
		if (url.includes('/api/v1/organizer/events') || url.includes('club-grants')) calls.push(url);
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const links = await navLinks(page);
	await expect(accountButton(page)).toBeVisible();
	await expect(links.getByRole('link', { name: 'Organize' })).toHaveCount(0);
	await page.goto('/organizer');
	await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
	await expect(page.getByText(/organizer/i)).toHaveCount(0);
	expect(calls).toEqual([]);
});

test('an admin without two-factor sees the list and the prompt, and create is refused', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await openEvents(page);
	await expect(page.getByText('Larkspur Winter League', { exact: true })).toBeVisible();
	await expect(page.getByText('Organizer actions need two-factor authentication.')).toBeVisible();
	await page.getByRole('button', { name: 'New Event' }).click();
	const dialog = await fillEvent(page, 'Made-up Spring Open', 'Tournament');
	// Without two-factor there is no list to read, so the club is a code.
	await expect(dialog.getByLabel('Club code')).toBeVisible();
	await dialog.getByRole('button', { name: 'Create Event' }).click();
	await expect(
		dialog.getByText(/You can't create Events for this organizer right now/)
	).toBeVisible();
	await expect(dialog.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
});

test('a match manager creates, changes and deletes an Event', async ({ page }) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await openEvents(page);
	await expect(
		page.getByText('Larkspur Paddle League is in its trial: 3 of 10 matches confirmed.')
	).toBeVisible();
	const end = page.getByText(/The trial can end on 28 Dec 2026 at the earliest/);
	await expect(end).toBeHidden();
	await page.locator('summary').filter({ hasText: "for Larkspur Paddle League's trial" }).click();
	await expect(end).toBeVisible();
	await expect(
		page.getByText(
			'Thistle Bay Social is waiting for verification. You can create Events once OPEN verifies it.'
		)
	).toBeVisible();

	await page.getByRole('button', { name: 'New Event' }).click();
	const dialog = await fillEvent(page, 'Made-up Spring Open', 'Tournament');
	await expect(dialog.getByText('Larkspur Paddle League')).toBeVisible();
	// The same list as an admin's, so nobody has to know the club's code.
	await expect(dialog.getByLabel('Club code')).toHaveCount(0);
	await dialog
		.getByLabel('Club', { exact: true })
		.selectOption({ label: 'Juniper Court Club (Brindlequay)' });
	await dialog.getByRole('button', { name: 'Create Event' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Event created')).toBeVisible();
	const row = eventList(page).getByRole('listitem').filter({ hasText: 'Made-up Spring Open' });
	await expect(row.getByText('Tournament')).toBeVisible();

	await page.getByRole('button', { name: 'Edit Made-up Spring Open' }).click();
	const edit = page.getByRole('dialog', { name: 'Edit Event' });
	await expect(edit.getByText(GRANTED_CLUB)).toBeVisible();
	await edit.getByLabel('Kind').selectOption({ label: 'League' });
	await edit.getByRole('button', { name: 'Save' }).click();
	await expect(edit).toBeHidden();
	await expect(row.getByText('League', { exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Edit Larkspur Winter League' }).click();
	await edit.getByLabel('Name').fill('Made-up Renamed League');
	await edit.getByRole('button', { name: 'Save' }).click();
	await expect(
		edit.getByText(/This Event has matches, so its name and dates can't change/)
	).toBeVisible();
	await edit.getByRole('button', { name: 'Cancel' }).click();

	await page.getByRole('button', { name: 'Delete Made-up Spring Open' }).click();
	const confirm = page.getByRole('alertdialog', { name: 'Delete Made-up Spring Open?' });
	await confirm.getByRole('button', { name: 'Delete' }).click();
	await expect(confirm).toBeHidden();
	await expect(eventList(page).getByText('Made-up Spring Open')).toHaveCount(0);
});

test('an admin with two-factor picks a club from the granted clubs', async ({ page }) => {
	await page.goto('/account/login');
	await turnOnTwoFactor(page, ORGANIZER_EMAIL);
	await signInWithCode(page, ORGANIZER_EMAIL);
	await openEvents(page);
	await page.getByRole('button', { name: 'New Event' }).click();
	const dialog = await fillEvent(page, 'Made-up Club Night', 'Verified rec play');
	await dialog
		.getByLabel('Club', { exact: true })
		.selectOption({ label: 'Juniper Court Club (Brindlequay)' });
	await dialog.getByRole('button', { name: 'Create Event' }).click();
	await expect(dialog).toBeHidden();
	await expect(eventList(page).getByText('Made-up Club Night', { exact: true })).toBeVisible();
});

test('a member taken out of every organizer loses the area on the next load', async ({ page }) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await openEvents(page);
	await removeMembership(page, MANAGER_EMAIL, LARKSPUR);
	await removeMembership(page, MANAGER_EMAIL, THISTLE_BAY);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
	const links = await navLinks(page);
	await expect(accountButton(page)).toBeVisible();
	await expect(links.getByRole('link', { name: 'Organize' })).toHaveCount(0);
});

// The two dialogs are taller than a small phone, so they have to scroll (frontend#1055).
for (const size of [
	{ width: 320, height: 568 },
	{ width: 375, height: 553 },
	{ width: 844, height: 390 }
]) {
	test(`every part of New Event and Edit Event can be reached at ${size.width}x${size.height}`, async ({
		page
	}) => {
		await page.setViewportSize(size);
		await signInWithCode(page, MANAGER_EMAIL);
		// Not through the tab bar: at 844px wide it is the same bar, but this test is not about it.
		await openEvents(page);

		async function reachAll(title: string, save: string) {
			const dialog = page.getByRole('dialog', { name: title });
			for (const part of [
				dialog.getByRole('heading', { name: title }),
				dialog.getByLabel('Name'),
				dialog.getByLabel('Kind'),
				dialog.getByRole('button', { name: save })
			]) {
				await part.scrollIntoViewIfNeeded();
				await expect(part).toBeInViewport({ ratio: 1 });
			}
		}

		await page.getByRole('button', { name: 'New Event' }).click();
		const created = page.getByRole('dialog', { name: 'New Event' });
		await created.getByRole('button', { name: 'Create Event' }).click();
		await expect(created.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
		await reachAll('New Event', 'Create Event');
		await created.getByRole('button', { name: 'Cancel' }).click();
		await expect(created).toBeHidden();

		await page.getByRole('button', { name: 'Edit Larkspur Winter League' }).click();
		const edited = page.getByRole('dialog', { name: 'Edit Event' });
		for (const label of ['Name', 'Start date', 'End date']) {
			await edited.getByLabel(label).fill('');
		}
		await edited.getByRole('button', { name: 'Save' }).click();
		await expect(edited.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
		await reachAll('Edit Event', 'Save');
	});
}
