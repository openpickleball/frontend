/**
 * The optional estimated rating on both sign-ups (frontend#982), down to the bytes sent: the text
 * the player typed, or no key at all. The network is a stand-in, and the data is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PlaceSearch } from '#lib/features/places/index.js';
import { session } from '../session.svelte.js';
import FinishSignup from './finish-signup.svelte';
import SignupForm from './signup-form.svelte';

const LABEL = 'What is your estimated rating? (optional)';
const HINT =
	"A number from 2.00 to 8.00. It doesn't change your rating, and only you can see it. You can remove it later, but not change it.";
const RANGE = 'Enter a number from 2.00 to 8.00.';

let sent: { path: string; body: string }[];
/** The backend's refusal of the next sign-up, or null to take it. */
let refusal: object | null;

const answer = (status: number, body: object) => Response.json(body, { status });

beforeEach(() => {
	sent = [];
	refusal = null;
	session.apply({ status: 'signed_out', providerSignup: { id: 'made-up', name: 'Made Up' } });
	vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
		const request = new Request(input, init);
		const path = new URL(request.url).pathname.split('/v1/')[1];
		if (request.method === 'POST') sent.push({ path, body: await request.text() });
		if (request.method === 'GET' && path === 'auth/provider/signup') {
			const email = [{ email: 'tamsin.vale@example.com', verified: true, primary: true }];
			return answer(200, { status: 200, data: { email } });
		}
		if (path === 'auth/signup' || path === 'auth/provider/signup') {
			if (refusal) return answer(400, { status: 400, errors: [refusal] });
			return answer(401, {
				status: 401,
				data: { flows: [{ id: 'verify_email', is_pending: true }] },
				meta: { is_authenticated: false }
			});
		}
		return answer(200, { status: 200 });
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
	session.reset();
});

type Screen = Awaited<ReturnType<typeof render>>;
const places = () => new PlaceSearch({ search: async () => [], delay: 0 });

async function openEmail(): Promise<Screen> {
	const screen = await render(SignupForm, { onsuccess: vi.fn(), places: places() });
	await screen.getByLabelText('Email').fill('tamsin.vale@example.com');
	await screen.getByLabelText('Password', { exact: true }).fill('a-long-enough-pass');
	await screen.getByLabelText('Confirm password').fill('a-long-enough-pass');
	await screen.getByRole('button', { name: 'Continue' }).click();
	return screen;
}

const openProvider = async (): Promise<Screen> =>
	render(FinishSignup, { name: 'Made Up', onended: vi.fn(), onother: vi.fn(), places: places() });

/** Everything but the estimate, as a made-up adult would. */
async function fill(screen: Screen) {
	await screen.getByLabelText('Month').selectOptions('6');
	await screen.getByLabelText('Year').fill('1990');
	await screen.getByRole('button', { name: 'Continue' }).click();
	await screen.getByRole('radio', { name: 'Woman' }).click();
	await screen.getByLabelText('First name').fill('Tamsin');
	await screen.getByLabelText('Last name').fill('Vale');
	await screen.getByRole('checkbox', { name: /Terms of Service/ }).click();
	await screen.getByRole('checkbox', { name: /Privacy Policy/ }).click();
}

const box = (screen: Screen) => screen.getByLabelText(LABEL);
const create = (screen: Screen) => screen.getByRole('button', { name: 'Create account' }).click();
const signups = () => sent.filter(({ path }) => /signup$/.test(path)).map(({ body }) => body);

describe.each([
	['by email', openEmail],
	['with a provider', openProvider]
])('sign-up %s', (_name, open) => {
	it('has an empty box after the city, with its words and the decimal keyboard', async () => {
		const screen = await open();
		await fill(screen);
		await expect.element(box(screen)).toHaveValue('');
		await expect.element(box(screen)).toHaveAccessibleDescription(HINT);
		await expect.element(box(screen)).toHaveAttribute('inputmode', 'decimal');
		await expect.element(box(screen)).toHaveAttribute('autocomplete', 'off');
		await expect.element(box(screen)).not.toHaveAttribute('placeholder');
		await expect.element(box(screen)).not.toHaveAttribute('aria-invalid', 'true');
		const ids = [...document.querySelectorAll('form input')].map((input) => input.id);
		expect(ids.slice(ids.indexOf('signup-city'))).toEqual([
			'signup-city',
			'signup-estimated_rating',
			'signup-accepted_terms',
			'signup-accepted_privacy'
		]);
	});

	it('sends no key for an empty box', async () => {
		const screen = await open();
		await fill(screen);
		await create(screen);
		await expect.poll(signups).toHaveLength(1);
		expect(signups()[0]).toContain('"first_name":"Tamsin"');
		expect(signups()[0]).not.toContain('estimated_rating');
	});

	it.each(['3', '3.5', ' 3.50 '])('sends %j as the text typed', async (text) => {
		const screen = await open();
		await fill(screen);
		await box(screen).fill(text);
		await create(screen);
		await expect.poll(signups).toHaveLength(1);
		expect(signups()[0]).toContain(`"estimated_rating":"${text.trim()}"`);
	});

	it('refuses a wrong value on Enter, sends nothing and keeps the rest', async () => {
		const screen = await open();
		await fill(screen);
		await box(screen).fill('3,5');
		await userEvent.keyboard('{Enter}');
		await expect
			.element(box(screen))
			.toHaveAccessibleDescription('Use a point for decimals, not a comma.');
		await expect.element(box(screen)).toHaveAttribute('aria-invalid', 'true');
		await expect.element(box(screen)).toHaveFocus();
		await expect.element(box(screen)).toHaveValue('3,5');
		await expect.element(screen.getByLabelText('First name')).toHaveValue('Tamsin');
		await expect.element(screen.getByRole('radio', { name: 'Woman' })).toBeChecked();
		await expect.element(screen.getByRole('checkbox', { name: /Privacy/ })).toBeChecked();
		expect(signups()).toEqual([]);
	});

	it("shows the backend's own error on the field", async () => {
		refusal = { param: 'estimated_rating', code: 'max_value', message: RANGE };
		const screen = await open();
		await fill(screen);
		await box(screen).fill('3.5');
		await create(screen);
		await expect.element(box(screen)).toHaveAccessibleDescription(RANGE);
		await expect.element(box(screen)).toHaveFocus();
		await expect.element(box(screen)).toHaveValue('3.5');
	});
});
