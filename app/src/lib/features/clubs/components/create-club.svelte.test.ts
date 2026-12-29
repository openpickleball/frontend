/** `/clubs/new`, "Create a club" (frontend#518). Made-up clubs only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import {
	CLUB_CREATED,
	CLUB_NAME_HINT,
	CREATE_CLUB_NOTES,
	CREATE_EMAIL_UNVERIFIED,
	CREATE_LIMIT,
	ENTER_CLUB_NAME
} from '../copy.js';
import * as services from '../services.js';
import { OSIER, conflict, refusal, throttled } from './clubs-testing.js';
import CreateClub from './create-club.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createClub: vi.fn()
}));
const create = vi.mocked(services.createClub);

beforeEach(() => {
	vi.clearAllMocks();
	create.mockReset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => session.reset());

async function open() {
	const screen = await render(CreateClub);
	const field = (name: string) => screen.getByRole('textbox', { name });
	return {
		screen,
		name: field('Club name'),
		city: field('City (optional)'),
		region: field('State or region (optional)'),
		submit: screen.getByRole('button', { name: 'Create club' })
	};
}

it('says what a club is, what its admin does, and who sees it', async () => {
	const { screen, name, city, region } = await open();
	for (const note of CREATE_CLUB_NOTES) await expect.element(screen.getByText(note)).toBeVisible();
	await expect.element(name).toHaveAccessibleDescription(CLUB_NAME_HINT);
	await expect.element(name).toHaveAttribute('maxlength', '200');
	await expect.element(city).toHaveAttribute('maxlength', '100');
	await expect.element(region).toHaveAttribute('maxlength', '100');
});

it('creates by keyboard, then opens the new club', async () => {
	create.mockResolvedValue(OSIER);
	const { name } = await open();
	await name.click();
	await userEvent.keyboard('Osier Lane Club{Tab}Fenwater{Tab}North Fen{Enter}');
	await vi.waitFor(() => expect(goto).toHaveBeenCalledExactlyOnceWith('/clubs/C-TEST-0001/manage'));
	expect(create).toHaveBeenCalledExactlyOnceWith(
		{ name: 'Osier Lane Club', city: 'Fenwater', region: 'North Fen' },
		{ known: null }
	);
	expect(toast).toHaveBeenCalledWith(CLUB_CREATED, { description: 'Osier Lane Club' });
});

it('asks for a name, sends nothing, and focuses the field', async () => {
	const { screen, name, submit } = await open();
	await submit.click();
	await expect.element(screen.getByText(ENTER_CLUB_NAME)).toBeVisible();
	await expect.element(name).toHaveFocus();
	expect(create).not.toHaveBeenCalled();
});

it.each([
	[
		'an unverified email',
		refusal({ status: 403, kind: 'forbidden', code: 'forbidden' }),
		CREATE_EMAIL_UNVERIFIED
	],
	['the limit', conflict('create_limit'), CREATE_LIMIT],
	['too many requests', throttled(), 'Too many requests. Try again in a minute.']
])('shows %s as a form message, focused, and keeps what was typed', async (_, error, text) => {
	create.mockRejectedValue(error);
	const { screen, name, submit } = await open();
	await name.fill('Osier Lane Club');
	await submit.click();
	const alert = screen.getByRole('alert');
	await expect.element(alert).toHaveTextContent(text);
	await expect.element(alert).toHaveFocus();
	await expect.element(name).toHaveValue('Osier Lane Club');
	expect(goto).not.toHaveBeenCalled();
});

it("puts the backend's 422 on its field, focused", async () => {
	create.mockRejectedValue(
		refusal({ status: 422, kind: 'validation', fields: { city: ['Remove control characters.'] } })
	);
	const { name, city, submit } = await open();
	await name.fill('Osier Lane Club');
	await submit.click();
	await expect.element(city).toHaveAccessibleDescription('Remove control characters.');
	await expect.element(city).toHaveFocus();
});

it('goes nowhere when another account signed in meanwhile', async () => {
	create.mockRejectedValue(new AccountChanged());
	const { screen, name, submit } = await open();
	await name.fill('Osier Lane Club');
	await submit.click();
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(goto).not.toHaveBeenCalled();
	expect(screen.getByRole('alert').elements()).toHaveLength(0);
});
