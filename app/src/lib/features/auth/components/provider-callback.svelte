<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { inviteNext, loginUrl } from '../guard.js';
	import { goAfterSignIn } from '../navigation.js';
	import { callbackProblem } from '../provider-errors.js';
	import { session } from '../session.svelte.js';
	import CheckEmail from './check-email.svelte';
	import FinishSignup from './finish-signup.svelte';
	import SessionCheck from './session-check.svelte';

	/**
	 * Where the backend sends the player back to after a provider (frontend#765): an `error` in the
	 * address first, then whatever the session waits for. Leaving always replaces this page in the
	 * history, or the back button would send the player on again.
	 */
	let { search }: { search: Pick<URLSearchParams, 'get'> } = $props();

	/** Why a sign-up ended on this page. */
	let ended = $state<string | null>(null);
	/** On the way to another page. */
	let leaving = $state(false);

	const code = $derived(search.get('error') ?? ended);
	const connect = $derived(search.get('error_process') === 'connect' || session.isSignedIn);
	const problem = $derived(callbackProblem(code ?? 'unknown', connect));
	const login = $derived(loginUrl(search.get('next') ?? ''));

	const view = $derived.by(() => {
		if (code !== null) return 'problem';
		if (leaving || session.isSignedIn) return 'leaving';
		// Before an email or a code: those can be from an older sign-in in this browser.
		if (session.providerSignup) return 'signup';
		if (session.status === 'pending_mfa') return 'leaving';
		if (session.status === 'unknown') return 'unread';
		if (session.status === 'pending_verification') return 'email';
		return 'problem';
	});

	const TITLES = {
		problem: 'Sign in',
		leaving: 'Sign in',
		unread: 'Sign in',
		email: 'Check your email',
		signup: 'Finish creating your account'
	} as const;

	function toLogin() {
		leaving = true;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- loginUrl() gives a path of the app
		void goto(login, { replaceState: true });
	}

	// Follow the session: signed in goes on, and a code is asked for on Sign in.
	$effect(() => {
		if (view !== 'leaving' || untrack(() => leaving)) return;
		if (session.isSignedIn) {
			leaving = true;
			void goAfterSignIn(search, { replace: true });
		} else toLogin();
	});

	/** Tell screen reader users what the page says now. */
	const focus = (node: HTMLElement) => node.focus();
</script>

<svelte:head>
	<title>{TITLES[view]} · OPEN Pickleball</title>
</svelte:head>

<div class="contents" data-sveltekit-replacestate>
	{#if view === 'leaving'}
		<LoadingState label="Signing you in…" variant="page" />
	{:else if view === 'signup' && session.providerSignup}
		<FinishSignup
			name={session.providerSignup.name}
			onended={(reason) => (ended = reason)}
			onother={toLogin}
		/>
	{:else if view === 'email'}
		<CheckEmail loginHref={login} invited={inviteNext(search.get('next')) !== null} provider />
	{:else}
		<Card aria-labelledby="callback-title">
			{#if view === 'unread'}
				<CardHeader>
					<CardTitle level="h1" id="callback-title">Sign in</CardTitle>
				</CardHeader>
				<!-- Once it is read, the effect above goes on. -->
				<CardContent><SessionCheck onsignedin={() => {}} /></CardContent>
			{:else}
				<CardHeader>
					<CircleAlertIcon aria-hidden="true" class="size-10 text-muted" />
					<CardTitle
						level="h1"
						id="callback-title"
						tabindex={-1}
						class="outline-none"
						{@attach focus}
					>
						{problem.title}
					</CardTitle>
					<CardDescription>{problem.detail}</CardDescription>
				</CardHeader>
			{/if}
			<CardFooter>
				{#if view === 'problem' && connect}
					<Button href={resolve(ROUTES.security)} class="w-full whitespace-normal">
						Password and security
					</Button>
				{:else}
					<Button
						variant={view === 'unread' ? 'outline' : 'default'}
						href={login}
						class="w-full whitespace-normal"
					>
						Go to sign in
					</Button>
				{/if}
			</CardFooter>
		</Card>
	{/if}
</div>
