<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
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
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { inviteNext, loginUrl, profileNext } from '../guard.js';
	import { goAfterSignIn } from '../navigation.js';
	import { callbackProblem, signedInProblem } from '../provider-errors.js';
	import { SIGNUP_GONE, callbackUrl } from '../provider-sign-in.js';
	import { refreshSession } from '../services.js';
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
	/** Asking the backend once more who is signed in, before Sign in opens. */
	let checking = $state(false);
	let mounted = true;
	onDestroy(() => (mounted = false));

	const code = $derived(search.get('error') ?? ended);
	const connect = $derived(search.get('error_process') === 'connect');
	/** A sign-in failed, or a connect that got lost, and the player is signed in. */
	const signedIn = $derived(!connect && session.isSignedIn);
	/** With no error, the problem is that nothing is left to finish. */
	const reason = $derived(code ?? SIGNUP_GONE);
	const problem = $derived(signedIn ? signedInProblem(reason) : callbackProblem(reason, connect));
	const login = $derived(loginUrl(search.get('next') ?? ''));

	const view = $derived.by(() => {
		if (leaving) return 'leaving';
		if (code !== null) return 'problem';
		if (session.isSignedIn) return 'leaving';
		// Before an email or a code: those can be from an older sign-in in this browser.
		if (session.providerSignup) return 'signup';
		if (session.status === 'pending_mfa') return 'leaving';
		if (session.status === 'unknown') return 'unread';
		if (session.status === 'pending_verification') return 'email';
		return 'problem';
	});

	const TITLES = {
		leaving: 'Sign in',
		unread: 'Sign in',
		email: 'Check your email',
		signup: 'Finish creating your account'
	} as const;

	/** The tab names the problem, as the heading does, without its full stop. */
	const title = $derived(view === 'problem' ? problem.title.replace(/\.$/, '') : TITLES[view]);

	function toLogin() {
		leaving = true;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- loginUrl() gives a path of the app
		void goto(login, { replaceState: true });
	}

	/**
	 * A return sent twice ends in `unknown`, and this page can open before the first one has signed the
	 * player in, or left a sign-up that waits for its details. So look again before Sign in opens, which
	 * has no way to that sign-up. A press for a new tab is the browser's: that tab reads the session
	 * itself, but it opens Sign in, so it doesn't show a sign-up that waits.
	 */
	async function checkFirst(event: MouseEvent) {
		if (code !== 'unknown' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		if (checking) return;
		checking = true;
		// Sign in says itself when there is no connection.
		await refreshSession().catch(() => undefined);
		if (!mounted) return;
		if (session.isSignedIn) {
			leaving = true;
			void goAfterSignIn(search, { replace: true });
		} else if (session.providerSignup) {
			// This page again without the error, which then shows the sign-up.
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- callbackUrl() gives a path of the app
			await goto(callbackUrl(search.get('next')), { replaceState: true });
			checking = false;
		} else toLogin();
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
	<title>{title} · OPEN Pickleball</title>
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
		<CheckEmail
			loginHref={login}
			invited={inviteNext(search.get('next')) !== null}
			toProfile={profileNext(search.get('next')) !== null}
			provider
		/>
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
				{#if view === 'problem' && signedIn}
					<Button href={resolve(ROUTES.home)} class="w-full text-center whitespace-normal">
						Go to Home
					</Button>
					<Button
						variant="outline"
						href={resolve(ROUTES.security)}
						class="w-full text-center whitespace-normal"
					>
						Password and security
					</Button>
				{:else if view === 'problem' && connect}
					<Button href={resolve(ROUTES.security)} class="w-full text-center whitespace-normal">
						Password and security
					</Button>
				{:else}
					<Button
						variant={view === 'unread' ? 'outline' : 'default'}
						href={login}
						class="w-full text-center whitespace-normal"
						aria-busy={checking || undefined}
						aria-disabled={checking || undefined}
						onclick={checkFirst}
					>
						{#if checking}<Spinner />{/if}
						Go to sign in
					</Button>
				{/if}
			</CardFooter>
		</Card>
	{/if}
</div>
