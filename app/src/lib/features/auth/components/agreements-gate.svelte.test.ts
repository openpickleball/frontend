import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import { agreements, type PendingAgreement } from '../agreements.svelte.js';
import AgreementsGate from './agreements-gate.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

const TERMS: PendingAgreement = {
	field: 'accepted_terms',
	name: 'Terms of Service',
	href: 'https://openpb.org/terms/'
};
const PRIVACY: PendingAgreement = {
	field: 'accepted_privacy',
	name: 'Privacy Policy',
	href: 'https://openpb.org/privacy/'
};
const OFFLINE = "We can't reach the server. Check your connection and try again.";

/** Make the store's read answer with these pending agreements. */
function readAs(pending: PendingAgreement[]) {
	vi.spyOn(agreements, 'load').mockImplementation(async () => {
		agreements.pending = pending;
	});
}

beforeEach(() => {
	agreements.hold();
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.mocked(invalidateAll).mockClear();
	agreements.release();
});

describe('AgreementsGate', () => {
	it('lists both agreements when both changed, with links to the published pages', async () => {
		readAs([TERMS, PRIVACY]);
		const screen = await render(AgreementsGate);
		await expect
			.element(
				screen.getByRole('heading', { level: 1, name: 'Our Terms and Privacy Policy changed' })
			)
			.toBeVisible();
		const terms = screen.getByRole('link', { name: /Terms of Service/ });
		await expect.element(terms).toHaveAttribute('href', 'https://openpb.org/terms/');
		await expect.element(terms).toHaveAttribute('target', '_blank');
		await expect
			.element(screen.getByRole('link', { name: /Privacy Policy/ }))
			.toHaveAttribute('href', 'https://openpb.org/privacy/');
	});

	it('lists only the agreement that changed', async () => {
		readAs([PRIVACY]);
		const screen = await render(AgreementsGate);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Our Privacy Policy changed' }))
			.toBeVisible();
		expect(screen.getByRole('link', { name: /Terms of Service/ }).elements()).toHaveLength(0);
	});

	it('moves focus to the heading once it has read what changed', async () => {
		readAs([PRIVACY]);
		const screen = await render(AgreementsGate);
		const heading = screen.getByRole('heading', { level: 1 });
		await vi.waitFor(() => expect(document.activeElement).toBe(heading.element()));
	});

	it('accepts, then loads again what was blocked', async () => {
		readAs([PRIVACY]);
		const accept = vi.spyOn(agreements, 'accept').mockImplementation(async () => {
			agreements.release();
		});
		const screen = await render(AgreementsGate);
		await screen.getByRole('button', { name: 'Accept and continue' }).click();
		expect(accept).toHaveBeenCalledOnce();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});

	it('shows the field error from a 422 and stays held', async () => {
		readAs([PRIVACY]);
		vi.spyOn(agreements, 'accept').mockRejectedValue(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				message: 'The request is not valid.',
				fields: { accepted_privacy: ['Accept the Privacy Policy.'] }
			})
		);
		const screen = await render(AgreementsGate);
		await screen.getByRole('button', { name: 'Accept and continue' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent('Accept the Privacy Policy.');
		expect(invalidateAll).not.toHaveBeenCalled();
		await expect
			.element(screen.getByRole('button', { name: 'Accept and continue' }))
			.toHaveAttribute('aria-busy', 'false');
	});

	it('shows the usual lost-connection text', async () => {
		readAs([TERMS]);
		vi.spyOn(agreements, 'accept').mockRejectedValue(
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: OFFLINE,
				fields: {}
			})
		);
		const screen = await render(AgreementsGate);
		await screen.getByRole('button', { name: 'Accept and continue' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('offers a retry when the read fails', async () => {
		vi.spyOn(agreements, 'load').mockRejectedValueOnce(new Error('offline'));
		const screen = await render(AgreementsGate);
		await expect.element(screen.getByText('We could not check what changed.')).toBeVisible();
		readAs([TERMS]);
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByRole('button', { name: 'Accept and continue' })).toBeVisible();
	});

	it('keeps sign out, the data copy and account deletion reachable', async () => {
		readAs([TERMS]);
		const screen = await render(AgreementsGate);
		await expect.element(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Copy of your data' }))
			.toHaveAttribute('href', '/profile/data');
		await expect
			.element(screen.getByRole('link', { name: 'Delete your account' }))
			.toHaveAttribute('href', '/settings');
	});
});
