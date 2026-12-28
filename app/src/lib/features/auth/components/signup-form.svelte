<script lang="ts">
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import { ROUTES, signupAccountSchema, signupSchema } from '#lib/domain/index.js';
	import { PlaceSearch } from '#lib/features/places/index.js';
	import { Card } from '#lib/ui/card/index.js';
	import { createAuthForm } from '../form.svelte.js';
	import { profileNext } from '../guard.js';
	import { passwordRuleMessage } from '../password-rules.js';
	import { session } from '../session.svelte.js';
	import { checkSignupPassword, signup } from '../services.js';
	import { BIRTH_FIELDS, DETAILS_FIELDS, createAgeCheck } from '../signup-details.svelte.js';
	import CheckEmail from './check-email.svelte';
	import SignupAccountStep from './signup-account-step.svelte';
	import SignupDetailsStep, { type SignupValues } from './signup-details-step.svelte';

	let {
		onsuccess,
		loginHref = resolve(ROUTES.login),
		invited = false,
		next = null,
		places = new PlaceSearch()
	}: {
		/** Called if the backend signs the player in straight away. Normally they check their email. */
		onsuccess: () => void;
		/** Where Sign in goes. The page adds `next` for a player on the way to linking, an invite or a profile. */
		loginHref?: string;
		/** The player is on the way to an organizer's or a club's invite. */
		invited?: boolean;
		/** Where the player was going: `next` in the address. */
		next?: string | null;
		/** City suggestions. Tests pass one with a stand-in search. */
		places?: PlaceSearch;
	} = $props();

	/** Screen 1's fields, in page order. */
	const ACCOUNT_FIELDS = ['email', 'password', 'password_confirm'];

	// One state for both screens, so every value survives Back and a server error.
	let values = $state<SignupValues>({
		email: '',
		password: '',
		password_confirm: '',
		birth_month: '',
		birth_year: '',
		gender_division: '',
		first_name: '',
		last_name: '',
		city: { text: '', chosen: null },
		estimated_rating: '',
		accepted_terms: false,
		accepted_privacy: false
	});
	let step = $state<'account' | 'details'>('account');
	const form = createAuthForm('signup', [...ACCOUNT_FIELDS, ...DETAILS_FIELDS]);
	const age = createAgeCheck(form, () => values);

	/** Show the screen and focus its heading, once the page has updated. */
	async function goTo(next: 'account' | 'details') {
		step = next;
		form.problem = null;
		await tick();
		document.getElementById('signup-title')?.focus();
	}

	/**
	 * Show field messages on the screen they belong to. An account field sends the player back to
	 * screen 1; a birth field unlocks the birth fields so it can be fixed.
	 */
	async function showFields(messages: Record<string, string>) {
		if (ACCOUNT_FIELDS.some((name) => messages[name]) && step !== 'account') {
			step = 'account';
			await tick();
		}
		if (BIRTH_FIELDS.some((name) => messages[name])) age.unlock();
		await tick();
		form.showFields(messages);
	}

	function continueToDetails(event: SubmitEvent) {
		return form.submit(event, {
			parse: () => signupAccountSchema.safeParse(values),
			run: async (data) => {
				// The backend's password rules (too common, all numbers, like the email, found in a
				// data breach) run here, so the player hears about them before filling in screen 2.
				await checkSignupPassword(data);
				await goTo('details');
			},
			onError: (error, fields) => {
				if (fields.password) fields.password = passwordRuleMessage(error) ?? fields.password;
				if (ACCOUNT_FIELDS.some((name) => fields[name])) {
					form.showFields(fields);
					return;
				}
				// Offline, throttled, or a backend without the check: sign-up checks the password
				// again, so let the player go on.
				void goTo('details');
			}
		});
	}

	function createAccount(event: SubmitEvent) {
		return form.submit(event, {
			parse: () => signupSchema.safeParse(values),
			onInvalid: (messages) => {
				void showFields(messages);
				return true;
			},
			run: async (data) => {
				// A new address and one that already has an account get the same answer, so the
				// screen never says which it was.
				const state = await signup(data);
				// "Start over" from Check your email comes back to screen 1.
				step = 'account';
				if (state.status === 'signed_in') onsuccess();
			},
			onError: (error, fields) => {
				// The backend can name the region alone. It belongs to the City field.
				if (fields.region && !fields.city) fields.city = fields.region;
				if (fields.password) fields.password = passwordRuleMessage(error) ?? fields.password;
				if ([...ACCOUNT_FIELDS, ...DETAILS_FIELDS].some((name) => fields[name])) {
					void showFields(fields);
				} else {
					form.problem = { title: error.message };
				}
			}
		});
	}

	// The title follows the heading, so the tab and the history entry name the view.
	const title = $derived(
		session.status === 'pending_verification'
			? 'Check your email'
			: step === 'account'
				? 'Create account'
				: 'About you'
	);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

{#if session.status === 'pending_verification'}
	<CheckEmail {loginHref} {invited} toProfile={profileNext(next) !== null} />
{:else}
	<Card aria-labelledby="signup-title">
		{#if step === 'account'}
			<SignupAccountStep
				bind:values
				errors={form.errors}
				busy={form.busy}
				{loginHref}
				{next}
				oncontinue={continueToDetails}
			/>
		{:else}
			<SignupDetailsStep
				bind:values
				errors={form.errors}
				problem={form.problem}
				busy={form.busy}
				agePassed={age.passed}
				ageBusy={age.busy}
				{places}
				onback={() => goTo('account')}
				oncheckage={age.check}
				onchangeage={age.change}
				oncreate={createAccount}
			/>
		{/if}
	</Card>
{/if}
