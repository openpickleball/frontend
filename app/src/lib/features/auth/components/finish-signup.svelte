<script lang="ts">
	import { onMount } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { providerSignupSchema } from '#lib/domain/index.js';
	import { PlaceSearch } from '#lib/features/places/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { createAuthForm } from '../form.svelte.js';
	import { MATCHES_ARE_PERMANENT, asAppError } from '../forms.js';
	import {
		SIGNUP_GONE,
		endProviderSignup,
		finishProviderSignup,
		pendingProviderEmail
	} from '../provider-sign-in.js';
	import { session } from '../session.svelte.js';
	import { BIRTH_FIELDS, DETAILS_FIELDS, createAgeCheck } from '../signup-details.svelte.js';
	import SignupDetailsStep, { type SignupValues } from './signup-details-step.svelte';

	/**
	 * Finish a sign-up that started with a provider: the email, the age, the details and the two
	 * agreements, on one screen. Only the email is suggested. The session store says what comes next,
	 * and the page follows it.
	 */
	let {
		name,
		onended,
		onother,
		places = new PlaceSearch()
	}: {
		/** The provider's name. */
		name: string;
		/** The sign-up is over without an account: the `error` code that says why. */
		onended: (code: string) => void;
		/** The player wants to sign in another way, and the backend dropped this sign-up. */
		onother: () => void;
		/** City suggestions. Tests pass one with a stand-in search. */
		places?: PlaceSearch;
	} = $props();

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
	const FIELDS = ['email', ...DETAILS_FIELDS];
	const form = createAuthForm('signup', FIELDS);
	const age = createAgeCheck(form, () => values);

	let loading = $state(true);
	/** The address that needs no check by email, because the provider made one. */
	let verified = $state<string | null>(null);
	const needsCheck = $derived(values.email.trim().toLowerCase() !== verified);

	let leaving = $state(false);
	let leaveProblem = $state('');

	onMount(async () => {
		try {
			const suggested = await pendingProviderEmail();
			if (!suggested) return onended(SIGNUP_GONE);
			values.email = suggested.email;
			if (suggested.verified) verified = suggested.email.trim().toLowerCase();
		} catch {
			// It is only a suggestion: the player can type the address.
		}
		loading = false;
	});

	function showFields(messages: Record<string, string>) {
		if (BIRTH_FIELDS.some((field) => messages[field])) age.unlock();
		form.showFields(messages);
	}

	function create(event: SubmitEvent) {
		if (leaving) return event.preventDefault();
		return form.submit(event, {
			parse: () => providerSignupSchema.safeParse(values),
			onInvalid: (messages) => {
				showFields(messages);
				return true;
			},
			run: async (data) => {
				await finishProviderSignup(data);
			},
			onError: (error, fields) => {
				if (error.code === SIGNUP_GONE || error.code === 'connected_other') {
					onended(error.code);
					return;
				}
				// The backend can name the region alone. It belongs to the City field.
				if (fields.region && !fields.city) fields.city = fields.region;
				if (FIELDS.some((field) => fields[field])) showFields(fields);
				else form.problem = { title: error.message };
			}
		});
	}

	async function another() {
		if (leaving || form.busy) return;
		leaving = true;
		leaveProblem = '';
		try {
			await endProviderSignup();
			// Another tab signed in: the page follows that account.
			if (!session.isSignedIn) onother();
		} catch (cause) {
			leaveProblem = asAppError(cause).message;
			leaving = false;
		}
	}
</script>

{#snippet header()}
	<CardHeader>
		<CardTitle level="h1" id="signup-title">Finish creating your account</CardTitle>
		<CardDescription>
			You signed in with {name}. OPEN needs a few more details to make your account. It's free.
		</CardDescription>
		<CardDescription>{MATCHES_ARE_PERMANENT}</CardDescription>
		<CardDescription>
			Already have an OPEN account? Sign in to it first. Then you can connect {name} in Password and security.
		</CardDescription>
	</CardHeader>
{/snippet}

{#snippet email()}
	<TextField
		id="signup-email"
		name="email"
		label="Email"
		type="email"
		autocomplete="email"
		placeholder="you@example.com"
		hint={needsCheck ? "We'll send you a link to verify this email." : ''}
		bind:value={values.email}
		error={form.errors.email}
	/>
{/snippet}

{#if loading}
	<LoadingState label="Loading your details…" variant="page" />
{:else}
	<Card aria-labelledby="signup-title">
		<SignupDetailsStep
			bind:values
			errors={form.errors}
			problem={form.problem}
			busy={form.busy}
			agePassed={age.passed}
			ageBusy={age.busy}
			{places}
			{header}
			first={email}
			oncheckage={age.check}
			onchangeage={age.change}
			oncreate={create}
		/>
		<CardFooter>
			<Button
				variant="outline"
				class="w-full whitespace-normal"
				aria-disabled={leaving || form.busy}
				aria-busy={leaving}
				onclick={another}
			>
				{#if leaving}<Spinner />{/if}
				Use another way to sign in
			</Button>
			{#if leaveProblem}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{leaveProblem}</AlertTitle>
				</Alert>
			{/if}
		</CardFooter>
	</Card>
{/if}
