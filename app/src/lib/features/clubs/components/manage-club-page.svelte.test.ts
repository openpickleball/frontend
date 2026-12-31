/** `/clubs/[code]/manage` with its edit (frontend#518). Made-up clubs only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { session } from '#lib/features/auth/index.js';
import {
	CLUB_CODE_USE,
	CLUB_SAVED,
	CLUB_TAKEN_DOWN,
	CLUB_TWO_FACTOR_TITLE,
	ENTER_CLUB_NAME,
	NAME_LOCKED,
	NO_PLACE,
	editNotAllowed
} from '../copy.js';
import * as services from '../services.js';
import {
	BARE,
	OSIER,
	conflict,
	deferred,
	mfaRequired,
	notFound,
	refusal,
	takenDown
} from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	updateClub: vi.fn()
}));
const update = vi.mocked(services.updateClub);

beforeEach(() => {
	vi.clearAllMocks();
	update.mockReset().mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER, BARE];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

const open = (code = OSIER.club) => render(ManageClubPage, { code });
type Screen = Awaited<ReturnType<typeof open>>;
const dialog = (screen: Screen) => screen.getByRole('dialog');
const field = (screen: Screen, name: string) => dialog(screen).getByRole('textbox', { name });
const save = (screen: Screen) => dialog(screen).getByRole('button', { name: 'Save' });
async function editing(code?: string) {
	const screen = await open(code);
	await screen.getByRole('button', { name: 'Edit' }).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}

describe('the club page', () => {
	it("shows the club's name, place and OPEN Code, and what the code is for", async () => {
		const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
		const screen = await open();
		await expect.element(screen.getByRole('heading', { level: 1, name: OSIER.name })).toBeVisible();
		const details = screen.getByRole('region', { name: 'Details' });
		await expect.element(details.getByText('Fenwater, North Fen')).toBeVisible();
		await expect.element(details.getByText(OSIER.club)).toBeVisible();
		await expect.element(details.getByText(CLUB_CODE_USE)).toBeVisible();
		await details.getByRole('button', { name: 'Copy code' }).click();
		expect(writeText).toHaveBeenCalledWith(OSIER.club);
	});

	it('says that OPEN took the club down, and only then', async () => {
		session.clubs = [{ ...OSIER, taken_down: true }, BARE];
		const down = await open();
		await expect.element(down.getByText(CLUB_TAKEN_DOWN)).toBeVisible();
		expect(down.container.innerText).not.toMatch(/report/i);
		await down.unmount();
		const other = await open(BARE.club);
		await expect.element(other.getByText(NO_PLACE)).toBeVisible();
		expect(other.getByText(CLUB_TAKEN_DOWN).elements()).toHaveLength(0);
	});

	it('says when it has no place', async () => {
		const screen = await open(BARE.club);
		await expect.element(screen.getByText(NO_PLACE)).toBeVisible();
	});

	it('leads to its organizers and admins, and back to Organize', async () => {
		const screen = await open();
		for (const [name, href] of [
			['Manage organizers', '/clubs/C-TEST-0001/organizers'],
			['Manage admins', '/clubs/C-TEST-0001/admins']
		]) {
			await expect.element(screen.getByRole('link', { name })).toHaveAttribute('href', href);
		}
		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		await expect
			.element(trail.getByRole('link', { name: 'Organize' }))
			.toHaveAttribute('href', '/organizer');
	});

	it('asks an admin with no two-factor to turn it on, and offers no change', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await expect.element(screen.getByText(OSIER.club)).toBeVisible();
		expect(screen.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
		expect(screen.getByRole('link', { name: /^Manage/ }).elements()).toHaveLength(0);
	});

	it('only waits for a club it does not know', async () => {
		session.clubs = null;
		const screen = await open();
		await expect.element(screen.getByText('Loading the club…')).toBeInTheDocument();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Club' })).toBeVisible();
	});
});

describe('the edit', () => {
	it('sends only what changed, says so, and gives focus back', async () => {
		const screen = await editing();
		await expect.element(field(screen, 'Club name')).toHaveValue(OSIER.name);
		await field(screen, 'City (optional)').fill('');
		await field(screen, 'Club name').fill(' Osier Lane Pickleball ');
		await save(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(update).toHaveBeenCalledExactlyOnceWith(OSIER.club, {
			name: 'Osier Lane Pickleball',
			city: ''
		});
		expect(toast).toHaveBeenCalledWith(CLUB_SAVED);
		await expect.element(screen.getByRole('button', { name: 'Edit' })).toHaveFocus();
	});

	it('sends nothing when nothing changed', async () => {
		const screen = await editing();
		await field(screen, 'Club name').fill(`${OSIER.name} `);
		await save(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(update).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});

	it('asks for a name', async () => {
		const screen = await editing();
		await field(screen, 'Club name').fill(' ');
		await save(screen).click();
		await expect.element(field(screen, 'Club name')).toHaveAccessibleDescription(ENTER_CLUB_NAME);
		await expect.element(field(screen, 'Club name')).toHaveFocus();
		expect(update).not.toHaveBeenCalled();
	});

	it('says that OPEN changes a locked name, and still saves the city and region', async () => {
		update.mockRejectedValueOnce(conflict('name_locked'));
		const screen = await editing();
		await field(screen, 'Club name').fill('Another name');
		await field(screen, 'City (optional)').fill('Saltmere');
		await save(screen).click();
		await expect.element(dialog(screen).getByText(NAME_LOCKED)).toBeVisible();
		await expect.element(field(screen, 'Club name')).toHaveValue(OSIER.name);
		await expect.element(field(screen, 'Club name')).toHaveAttribute('readonly');
		await expect.element(field(screen, 'City (optional)')).toHaveValue('Saltmere');
		await save(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(update).toHaveBeenLastCalledWith(OSIER.club, { city: 'Saltmere' });
	});

	it('asks for two-factor when the backend does', async () => {
		update.mockRejectedValueOnce(mfaRequired());
		const screen = await editing();
		await field(screen, 'Club name').fill('Another name');
		await save(screen).click();
		await expect.element(dialog(screen).getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		expect(field(screen, 'Club name').elements()).toHaveLength(0);
	});

	it.each([
		['a club taken down', takenDown(), takenDown().message],
		['a 404', notFound(), editNotAllowed(OSIER.name)],
		['a server error', refusal(), 'Something went wrong on our side.']
	])('says what stopped it: %s', async (_, error, text) => {
		update.mockRejectedValueOnce(error);
		const screen = await editing();
		await field(screen, 'Club name').fill('Another name');
		await save(screen).click();
		const alert = dialog(screen).getByRole('alert');
		await expect.element(alert).toHaveTextContent(text);
		await expect.element(alert).toHaveFocus();
	});

	it('stays open while the change is out, and sends it once', async () => {
		const { promise, resolve } = deferred<void>();
		update.mockReturnValue(promise);
		const screen = await editing();
		await field(screen, 'Club name').fill('Another name');
		await save(screen).click();
		for (const name of ['Save', 'Cancel']) {
			(dialog(screen).getByRole('button', { name, exact: true }).element() as HTMLElement).click();
		}
		await expect.element(dialog(screen)).toBeVisible();
		resolve();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(update).toHaveBeenCalledOnce();
	});
});
