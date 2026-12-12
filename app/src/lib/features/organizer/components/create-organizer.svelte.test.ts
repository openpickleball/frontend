import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import {
	CREATE_EMAIL_UNVERIFIED,
	CREATE_LIMIT,
	CREATE_ORGANIZER_NOTES,
	ENTER_ORGANIZER_NAME,
	ORGANIZER_NAME_HINT
} from '../copy.js';
import * as services from '../services.js';
import CreateOrganizer from './create-organizer.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createOrganizer: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const create = vi.mocked(services.createOrganizer);

const nameField = () => page.getByLabelText('Organizer name');
const submit = () => page.getByRole('button', { name: 'Create organizer' });

const refusal = (status: number, fields: Record<string, string[]> = {}) =>
	new AppError({
		kind: status === 422 ? 'validation' : 'conflict',
		status,
		code: 'x',
		message: 'Backend text.',
		fields
	});

const MADE_UP = {
	organizer: 'G-MOCK-0001',
	name: 'Saltmarsh Open Play',
	role: 'admin' as const,
	verified: false,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => session.reset());

describe('CreateOrganizer', () => {
	it('says what an organizer is, and has a labelled name field with its hint', async () => {
		await render(CreateOrganizer);
		for (const note of CREATE_ORGANIZER_NOTES)
			await expect.element(page.getByText(note)).toBeVisible();
		await expect.element(nameField()).toHaveAttribute('maxlength', '200');
		await expect.element(nameField()).toHaveAccessibleDescription(ORGANIZER_NAME_HINT);
	});

	it('promises nothing about verification or a time frame', async () => {
		const { container } = await render(CreateOrganizer);
		const text = container.textContent ?? '';
		expect(text).not.toMatch(/will be verified|guarantee|within \d|days?\b|hours?\b/i);
	});

	it('asks for a name, sends nothing, and focuses the field', async () => {
		await render(CreateOrganizer);
		await submit().click();
		await expect.element(page.getByText(ENTER_ORGANIZER_NAME)).toBeVisible();
		await expect.element(nameField()).toHaveAttribute('aria-invalid', 'true');
		await expect.element(nameField()).toHaveFocus();
		expect(create).not.toHaveBeenCalled();
	});

	it('creates by keyboard, then goes to the application', async () => {
		create.mockResolvedValue(MADE_UP);
		await render(CreateOrganizer);
		await nameField().click();
		await userEvent.keyboard('Saltmarsh Open Play{Enter}');
		await vi.waitFor(() =>
			expect(goto).toHaveBeenCalledWith('/organizer/verification/G-MOCK-0001')
		);
		expect(create).toHaveBeenCalledWith('Saltmarsh Open Play', {});
	});

	it.each([
		[403, CREATE_EMAIL_UNVERIFIED],
		[409, CREATE_LIMIT]
	])('shows the %i refusal as a form message, focused', async (status, message) => {
		create.mockRejectedValue(refusal(status));
		await render(CreateOrganizer);
		await nameField().fill('Saltmarsh Open Play');
		await submit().click();
		const alert = page.getByRole('alert');
		await expect.element(alert).toHaveTextContent(message);
		await expect.element(alert).toHaveFocus();
		expect(goto).not.toHaveBeenCalled();
	});

	it("puts the backend's 422 on the name field", async () => {
		create.mockRejectedValue(refusal(422, { name: ['Remove control or invalid characters.'] }));
		await render(CreateOrganizer);
		await nameField().fill('Saltmarsh Open Play');
		await submit().click();
		await expect
			.element(nameField())
			.toHaveAccessibleDescription('Remove control or invalid characters.');
	});
});
