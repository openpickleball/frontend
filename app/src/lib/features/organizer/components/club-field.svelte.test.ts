import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import * as services from '../services.js';
import { CLUB_CODE_HINT, CLUB_PICKER_HINT, NO_CLUB } from '../copy.js';
import ClubField from './club-field.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listClubGrants: vi.fn()
}));
const mocked = vi.mocked(services);

const GRANT = { club: 'C-JNPR-4CRT', name: 'Juniper Court Club', city: 'Brindlequay', region: 'X' };

beforeEach(() => vi.resetAllMocks());

describe('ClubField', () => {
	it('offers the granted clubs to a member, after No club', async () => {
		mocked.listClubGrants.mockResolvedValue([GRANT]);
		const onchange = vi.fn();
		await render(ClubField, { organizer: 'G-K7MQ-2RD4', onchange });
		const select = page.getByRole('combobox', { name: 'Club' });
		await expect.element(select).toBeVisible();
		const options = select.element().querySelectorAll('option');
		expect([...options].map((o) => o.textContent?.trim())).toEqual([
			NO_CLUB,
			'Juniper Court Club (Brindlequay)'
		]);
		expect(mocked.listClubGrants).toHaveBeenCalledWith('G-K7MQ-2RD4');
		await userEvent.selectOptions(select, GRANT.club);
		expect(onchange).toHaveBeenLastCalledWith(GRANT.club);
	});

	it('has only No club when no club allows the organizer', async () => {
		mocked.listClubGrants.mockResolvedValue([]);
		await render(ClubField, { organizer: 'G-K7MQ-2RD4' });
		const select = page.getByRole('combobox', { name: 'Club' });
		await expect.element(select).toBeEnabled();
		const options = select.element().querySelectorAll('option');
		expect([...options].map((o) => o.textContent?.trim())).toEqual([NO_CLUB]);
		await expect.element(page.getByText(CLUB_PICKER_HINT)).toBeVisible();
	});

	it.each([
		['not_found', 404, 'not_found'],
		['forbidden', 403, 'mfa_required'],
		['server', 500, 'server_error'],
		['network', null, 'network']
	] as const)('gives the code box, with no reason, when the read fails: %s', async (...failure) => {
		const [kind, status, code] = failure;
		mocked.listClubGrants.mockRejectedValue(
			new AppError({ kind, status, code, message: 'Made-up reason', fields: {} })
		);
		const screen = await render(ClubField, { organizer: 'G-K7MQ-2RD4', onchange: vi.fn() });
		const box = page.getByRole('textbox', { name: 'Club code' });
		await expect.element(box).toBeVisible();
		await expect.element(box).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByText(CLUB_CODE_HINT)).toBeVisible();
		expect(screen.container.querySelector('[role="alert"]')).toBeNull();
		expect(screen.container.textContent).not.toContain('Made-up reason');
	});

	it('drops a late answer for the organizer before', async () => {
		const answers = new Map<string, (grants: services.ClubGrant[]) => void>();
		mocked.listClubGrants.mockImplementation(
			(organizer) => new Promise((resolve) => answers.set(organizer, resolve))
		);
		const screen = await render(ClubField, { organizer: 'G-K7MQ-2RD4', onchange: vi.fn() });
		await vi.waitFor(() => expect(answers.has('G-K7MQ-2RD4')).toBe(true));
		await screen.rerender({ organizer: 'G-AAAA-BBBB' });
		await vi.waitFor(() => expect(answers.has('G-AAAA-BBBB')).toBe(true));
		answers.get('G-AAAA-BBBB')?.([{ ...GRANT, club: 'C-AAAA-BBBB', name: 'Made-up Club' }]);
		const select = page.getByRole('combobox', { name: 'Club' });
		await expect.element(select).toBeEnabled();
		answers.get('G-K7MQ-2RD4')?.([GRANT]);
		await new Promise((resolve) => setTimeout(resolve));
		const options = select.element().querySelectorAll('option');
		expect([...options].map((o) => o.textContent?.trim())).toEqual([
			NO_CLUB,
			'Made-up Club (Brindlequay)'
		]);
	});

	it('clears a picked club when the organizer changes, and reads the list again', async () => {
		mocked.listClubGrants.mockResolvedValueOnce([GRANT]).mockResolvedValue([]);
		const onchange = vi.fn();
		const screen = await render(ClubField, { organizer: 'G-K7MQ-2RD4', onchange });
		const select = page.getByRole('combobox', { name: 'Club' });
		await expect.element(select).toBeEnabled();
		await userEvent.selectOptions(select, GRANT.club);
		await screen.rerender({ organizer: 'G-AAAA-BBBB' });
		await expect.element(select).toHaveValue('');
		expect(onchange).toHaveBeenLastCalledWith('');
		expect(mocked.listClubGrants).toHaveBeenLastCalledWith('G-AAAA-BBBB');
	});

	it("shows the backend's message on the field", async () => {
		mocked.listClubGrants.mockRejectedValue(
			new AppError({
				kind: 'not_found',
				status: 404,
				code: 'not_found',
				message: 'x',
				fields: {}
			})
		);
		await render(ClubField, {
			organizer: 'G-K7MQ-2RD4',
			onchange: vi.fn(),
			error: 'Choose an existing club.'
		});
		await expect.element(page.getByText('Choose an existing club.')).toBeVisible();
		await expect
			.element(page.getByRole('textbox', { name: 'Club code' }))
			.toHaveAttribute('aria-invalid', 'true');
	});
});
