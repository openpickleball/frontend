/**
 * Connected apps while the account must accept new agreements (frontend#277, backend ADR 0082):
 * the list is refused, and nothing is wrong with the connection. Made-up players and apps only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError } from '#lib/api/index.js';
import { agreements, session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import ConnectedApps from './connected-apps.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('../services.js', () => ({ listLinkedApps: vi.fn(), removeLinkedApp: vi.fn() }));

const list = vi.mocked(services.listLinkedApps);
const LOAD_FAILED =
	"We can't load your connected apps right now. Check your connection and try again.";
const LOAD_FAILED_OUR_SIDE =
	"We can't load your connected apps right now. Something went wrong on our side. Wait a moment, then try again.";
const refused = () =>
	new AppError({
		kind: 'forbidden',
		status: 403,
		code: 'agreements_required',
		message: 'Made-up refusal.',
		fields: {}
	});

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => {
	agreements.reset();
	session.reset();
});

it('points to the updated terms, not to the connection', async () => {
	list.mockRejectedValue(refused());
	agreements.status = 'held';
	const screen = await render(ConnectedApps);
	await expect.element(screen.getByRole('alert')).toMatchTextContent(AGREEMENTS_REQUIRED_MESSAGE);
	expect(screen.container.textContent).not.toContain('Check your connection');
	await expect.element(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

it('changes to the terms when the notice opens after the refusal', async () => {
	list.mockRejectedValue(refused());
	const screen = await render(ConnectedApps);
	// Which agreements changed is still being read, so there is no notice to point to yet.
	await expect.element(screen.getByRole('alert')).toMatchTextContent(LOAD_FAILED_OUR_SIDE);
	agreements.status = 'held';
	await expect.element(screen.getByRole('alert')).toMatchTextContent(AGREEMENTS_REQUIRED_MESSAGE);
});

it('keeps the connection text for any other failure', async () => {
	list.mockRejectedValue(
		new AppError({
			kind: 'network',
			status: null,
			code: 'network_error',
			message: 'x',
			fields: {}
		})
	);
	agreements.status = 'held';
	const screen = await render(ConnectedApps);
	await expect.element(screen.getByRole('alert')).toMatchTextContent(LOAD_FAILED);
});
