/**
 * The Platforms page (frontend#519): answers that arrive in another order, a refused removal, and
 * texts that stay true in every state. Made-up organizers and platforms only.
 */
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import type { OrganizerPlatform } from '../services.js';
import PlatformsPage from './platforms-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerPlatforms: vi.fn(),
	grantPlatform: vi.fn(),
	removePlatformGrant: vi.fn()
}));
const list = vi.mocked(services.listOrganizerPlatforms);
const grant = vi.mocked(services.grantPlatform);
const remove = vi.mocked(services.removePlatformGrant);

const ORG = 'Saltmarsh Open Play';
const row = (
	application: string,
	name: string,
	rest: Partial<OrganizerPlatform> = {}
): OrganizerPlatform => ({
	application,
	name,
	relation: 'grant',
	status: 'active',
	granted_at: '2026-05-11T12:00:00Z',
	...rest
});
const WREN = row('d-wren', 'Bracketwren');
const PLANNER = row('f-planner', 'Paddle Planner');

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });
const notFound = () => error({ kind: 'not_found', status: 404, code: 'not_found' });
const alreadyGranted = () => error({ kind: 'conflict', status: 409, code: 'already_granted' });
const LOAD_FAILED = "We can't load these platforms right now. Check your connection and try again.";

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((yes) => (resolve = yes));
	return { promise, resolve };
}

type Screen = Awaited<ReturnType<typeof render>>;
const open = () => render(PlatformsPage, { code: 'G-QH5D-9VLM' });
const names = (screen: Screen) =>
	screen
		.getByTestId('platform')
		.elements()
		.map((item) => item.querySelector('[data-slot="item-title"]')?.textContent);
async function send(screen: Screen, id: string) {
	await screen.getByRole('textbox', { name: 'Client ID' }).fill(id);
	await screen.getByRole('button', { name: 'Grant access' }).click();
}
const ask = (screen: Screen, name: string) =>
	screen.getByRole('button', { name: `Remove access for ${name}` }).click();
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const confirm = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Remove access' }).click();

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [
		{
			organizer: 'G-QH5D-9VLM',
			name: ORG,
			role: 'admin',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('shows a new grant once when a read of the list brings it before the grant is answered', async () => {
	const thrown: string[] = [];
	const note = (event: ErrorEvent | PromiseRejectionEvent) =>
		thrown.push(String('reason' in event ? event.reason : event.message));
	window.addEventListener('error', note);
	window.addEventListener('unhandledrejection', note);
	onTestFinished(() => {
		window.removeEventListener('error', note);
		window.removeEventListener('unhandledrejection', note);
	});
	const read = deferred<OrganizerPlatform[]>();
	const answer = deferred<OrganizerPlatform>();
	list.mockResolvedValueOnce([WREN]).mockReturnValueOnce(read.promise);
	grant.mockRejectedValueOnce(alreadyGranted()).mockReturnValueOnce(answer.promise);
	const screen = await open();
	await send(screen, 'd-wren');
	await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
	await send(screen, 'f-planner');
	await vi.waitFor(() => expect(grant).toHaveBeenCalledTimes(2));
	read.resolve([WREN, PLANNER]);
	await vi.waitFor(() => expect(names(screen)).toEqual(['Bracketwren', 'Paddle Planner']));
	answer.resolve(PLANNER);
	await expect.element(screen.getByText(`Paddle Planner now has access for ${ORG}.`)).toBeVisible();
	expect(names(screen)).toEqual(['Bracketwren', 'Paddle Planner']);
	// Svelte throws, outside any call, when the list holds the same row twice.
	expect(thrown).toEqual([]);
});

it('says that the account may not remove access when the removal itself is a plain 403', async () => {
	list.mockResolvedValue([WREN]);
	remove.mockRejectedValue(error({ kind: 'forbidden', status: 403, code: 'forbidden' }));
	const screen = await open();
	await ask(screen, 'Bracketwren');
	await confirm(screen);
	await expect
		.element(dialog(screen).getByRole('alert'))
		.toMatchTextContent(
			`You can't remove access for Bracketwren right now, so it still has it. You may not be an admin of ${ORG} any more. If you became one lately, you may have to wait.`
		);
	expect(list).toHaveBeenCalledOnce();
});

it('says that a platform corrects and voids only the matches it sent', async () => {
	list.mockResolvedValue([WREN]);
	const screen = await open();
	await expect
		.element(
			screen.getByText(
				`With access, a platform can act for ${ORG}. If OPEN approved it to send matches, it can add and confirm matches in the Events of ${ORG}, and correct or void the ones it sent.`
			)
		)
		.toBeVisible();
});

it('does not say that a suspended platform the organizer owns can still act', async () => {
	const quill = row('m-quill', 'Quillcourt Leagues', { status: 'suspended' });
	list.mockResolvedValue([{ ...quill, relation: 'owner', granted_at: null }, quill]);
	const screen = await open();
	await ask(screen, 'Quillcourt Leagues');
	await expect
		.element(dialog(screen))
		.toHaveAccessibleDescription(
			`This removes the grant only. ${ORG} still owns Quillcourt Leagues, and removing the grant doesn't change what it can do as ${ORG}'s own platform. Matches already recorded stay.`
		);
});

it('takes an older load failure away when a removal reads the list again', async () => {
	list
		.mockResolvedValueOnce([WREN, PLANNER])
		.mockRejectedValueOnce(error({ kind: 'network', status: null, code: 'network_error' }))
		.mockResolvedValueOnce([PLANNER]);
	grant.mockRejectedValue(alreadyGranted());
	remove.mockRejectedValue(notFound());
	const screen = await open();
	await send(screen, 'd-wren');
	await expect.element(screen.getByText(LOAD_FAILED)).toBeVisible();
	await ask(screen, 'Bracketwren');
	await confirm(screen);
	await expect
		.element(screen.getByText(`Bracketwren no longer has access for ${ORG}.`))
		.toBeVisible();
	expect(names(screen)).toEqual(['Paddle Planner']);
	await expect.element(screen.getByText(LOAD_FAILED)).not.toBeInTheDocument();
});
