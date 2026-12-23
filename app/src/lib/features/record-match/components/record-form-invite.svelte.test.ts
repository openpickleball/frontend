/** Which record forms offer to invite a friend nobody was found for (frontend#899). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import {
	buildCode,
	parsePlayerCode,
	todayLocal,
	type MatchCode,
	type PlayerCode
} from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { blankOrganizerDraft, noDrafts } from '../draft.js';
import type { OrganizerForm } from '../organizer-form.js';
import RecordForm from './record-form.svelte';

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code as PlayerCode;
const onrecorded = () => {};
const search = async () => ({ ok: true as const, items: [] });

const KEPT = /The players and scores you've entered stay here/;
const FIXING =
	"Not on OPEN yet? They need an account before you can add them. The match as you first entered it stays on this device, so you can come back to fix it. Changes you make here aren't kept.";

beforeEach(() => session.apply({ status: 'signed_in', email: 'player@example.com' }));
afterEach(() => session.reset());

const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });
const pickError = () => page.getByText('Pick a player from the list, or enter their OPEN Code.');

describe("a player's own new match", () => {
	it.each([
		'Your partner: name or OPEN Code',
		'First opponent: name or OPEN Code',
		'Second opponent: name or OPEN Code'
	])('offers it under "%s"', async (label) => {
		await render(RecordForm, { own: codeOf('tamsin'), search, onrecorded, drafts: noDrafts });
		await page.getByRole('combobox', { name: label }).fill('zzqx');
		await expect.element(invite()).toBeVisible();
	});

	it('says to pick a player only when the match is sent', async () => {
		const submit = vi.fn();
		await render(RecordForm, {
			own: codeOf('tamsin'),
			search,
			submit,
			onrecorded,
			drafts: noDrafts
		});
		const box = page.getByRole('combobox', { name: 'Your partner: name or OPEN Code' });
		await box.fill('zzqx');
		await expect.element(invite()).toBeVisible();
		(box.element() as HTMLElement).blur();
		await expect.element(box).not.toHaveFocus();
		expect(pickError().elements()).toHaveLength(0);
		await page.getByRole('button', { name: 'Record and confirm score' }).click();
		await expect.element(pickError().first()).toBeVisible();
		await expect.element(invite()).toBeVisible();
		expect(submit).not.toHaveBeenCalled();
	});

	it('replaces an error about the text before as it opens, and leaving changes nothing', async () => {
		const code = codeOf('kit');
		const wrong = `${code.slice(0, -1)}${code.endsWith('2') ? '3' : '2'}`;
		const parsed = parsePlayerCode(wrong);
		if (parsed.ok) throw new Error('the check character should be wrong');
		const wrongCode = page.getByText(parsed.error.message, { exact: true });
		await render(RecordForm, { own: codeOf('tamsin'), search, onrecorded, drafts: noDrafts });
		const box = page.getByRole('combobox', { name: 'Your partner: name or OPEN Code' });
		await box.fill(wrong);
		(box.element() as HTMLElement).blur();
		await expect.element(wrongCode).toBeVisible();
		await box.fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(wrongCode).not.toBeInTheDocument();
		await expect.element(pickError()).toBeVisible();
		const before = invite().element().getBoundingClientRect().top;
		(box.element() as HTMLElement).blur();
		await expect.element(box).not.toHaveFocus();
		await expect.element(pickError()).toBeVisible();
		expect(invite().element().getBoundingClientRect().top).toBe(before);
	});

	it('promises to keep the players and scores', async () => {
		await render(RecordForm, { own: codeOf('tamsin'), search, onrecorded, drafts: noDrafts });
		await page.getByRole('combobox', { name: /^Your partner/ }).fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByRole('paragraph').getByText(KEPT)).toBeVisible();
	});

	// A return to a fix starts from the refused copy again, over anything changed here.
	it('promises less while a refused match is fixed', async () => {
		const { first, ...form } = blankOrganizerDraft(todayLocal());
		expect(first.code).toBeNull();
		const fixing = { form, fields: {} };
		await render(RecordForm, {
			own: codeOf('tamsin'),
			fixing,
			search,
			onrecorded,
			drafts: noDrafts
		});
		await page.getByRole('combobox', { name: /^Your partner/ }).fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByText(FIXING, { exact: true })).toBeVisible();
		expect(page.getByText(KEPT).elements()).toHaveLength(0);
	});
});

it("an organizer's form does not offer it", async () => {
	const organizer: OrganizerForm = {
		asksReason: false,
		dates: { min: '2026-01-01', max: '2026-12-31', message: '' },
		draft: blankOrganizerDraft('2026-01-02'),
		playerNotes: [],
		submitNote: '',
		send: async () =>
			({ match: { code: buildCode('match', 'REC1111AAAA') as MatchCode } }) as never,
		explain: () => null as never
	};
	await render(RecordForm, { organizer, search, onrecorded });
	const box = page.getByRole('combobox', { name: 'First team, first player: name or OPEN Code' });
	await box.fill('zzqx');
	await expect
		.element(page.getByTestId('search-note'))
		.toHaveTextContent('No players found. Check the spelling or enter their OPEN Code.');
	expect(invite().elements()).toHaveLength(0);
});

it('a correction does not offer it', async () => {
	const { first, ...draft } = blankOrganizerDraft(todayLocal());
	expect(first.code).toBeNull();
	const correcting = { code: buildCode('match', 'REC1111AAAA') as MatchCode, draft };
	await render(RecordForm, { own: codeOf('tamsin'), correcting, search, onrecorded });
	await page.getByRole('combobox', { name: /^Your partner/ }).fill('zzqx');
	await expect.element(page.getByTestId('search-note')).toBeVisible();
	expect(invite().elements()).toHaveLength(0);
});
