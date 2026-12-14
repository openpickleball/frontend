<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { toAppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		SignOutButton,
		loginUrl,
		refreshSession,
		session,
		type OrganizerMembership
	} from '#lib/features/auth/index.js';
	import { SignOutUnsure } from '#lib/features/linking/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		ACCEPT_ADDRESS,
		ACCEPT_AFTER_SIGN_OUT,
		ACCEPT_INVITE,
		ACCEPT_MEANS,
		ACCEPT_TITLE,
		ALREADY_MEMBER,
		FINISH_DETAILS,
		GO_TO_EVENTS,
		INVITE_REFUSED,
		INVITE_REFUSED_TITLE,
		NO_PLAYER_YET,
		membersProblem,
		notYet,
		organizerStage,
		youNeedTwoFactor,
		yourRoleChanged
	} from '../members-copy.js';
	import { PLATFORMS_TWO_FACTOR_LINK } from '../platforms-copy.js';
	import { AccountChanged, acceptInvite, isUnclear, readMemberships } from '../services.js';

	/**
	 * An invite to act for an organizer, for the signed-in account. The route mounts a new one for
	 * another invite or account. It is accepted only by a press, one at a time, and never again by
	 * itself. The key is a secret: it goes into the accept and, after a sign out, into `next`.
	 */
	let { inviteKey }: { inviteKey: string } = $props();

	let accepting = $state(false);
	let signingOut = $state(false);
	/** "Sign out" was pressed here, and the backend never confirmed it. */
	let unsure = $state(false);
	/** What ended it: the new membership, or 'already' for a member. */
	let over = $state<OrganizerMembership | 'already' | null>(null);
	let refused = $state(false);
	let problem = $state('');
	let notice = $state<HTMLDivElement | null>(null);

	// Only these mean the account has no player. An unread or failed code says nothing.
	const noPlayer = $derived(
		myCode.status === 'needs-details' || myCode.status === 'confirm-details'
	);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/** The page belongs to this account. Another tab shares the cookie and can change it. */
	const email = untrack(() => session.email);

	/** The organizers the account was in right before the first try that may have worked. */
	let known: string[] = [];
	/** A try got no clear answer, so the invite may be accepted already. `known` stays from then on. */
	let maybeAccepted = false;

	/**
	 * Is the account on this page still the one signed in? The invite works once, so it must not go
	 * to another account. When it isn't, the page or the guard follows the account that is. Throws
	 * when the backend can't say.
	 */
	async function stillSameAccount(): Promise<boolean> {
		const state = await refreshSession();
		if (state.status === 'signed_in') return state.email === email;
		// The guard goes to Sign in with this invite. Only an ended session says that it ended.
		if (state.status === 'signed_out') session.expire();
		void invalidateAll();
		return false;
	}

	async function accept() {
		if (accepting || signingOut) return;
		accepting = true;
		refused = false;
		problem = '';
		/** The invite went out, so a failure is about it and not about the reads before it. */
		let sent = false;
		try {
			if (!(await stillSameAccount()) || destroyed) return;
			if (!maybeAccepted) known = (await readMemberships()).map((m) => m.organizer);
			if (destroyed) return;
			sent = true;
			await finish(await acceptInvite(inviteKey, known, { retry: maybeAccepted }));
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			if (error.code === 'already_member') return finish('already');
			if (sent && isUnclear(error)) maybeAccepted = true;
			if (sent && error.kind === 'not_found') {
				refused = true;
				// Having no player is one of the causes.
				if (myCode.status !== 'ready' && !noPlayer) void myCode.load();
			} else {
				problem = membersProblem(error, error.message);
			}
		} finally {
			accepting = false;
		}
	}

	/** The pressed button is gone, so focus goes to what took its place. */
	async function finish(how: OrganizerMembership | 'already') {
		if (destroyed) return;
		over = how;
		await tick();
		notice?.focus();
	}

	/** On the way to Sign in, so nothing else here goes there too. */
	let leaving = false;

	// The guard sends a signed-out player away before they get here. But a session can end while this
	// page still loads: the guard then runs for the page before, and nothing would come for this one.
	// The card's own sign out goes on by itself, once it is confirmed.
	$effect(() => {
		if (session.isSignedIn) leaving = false;
		else if (session.status !== 'unknown' && !signingOut && !unsure && !leaving) void toSignIn();
	});

	function signedOut(worked: boolean) {
		unsure = !worked;
		if (worked) return toSignIn();
	}

	/** The invite may be for another account of the same person, so it goes along. */
	function toSignIn() {
		leaving = true;
		const invite = resolve(ROUTES.organizerInvite, { key: inviteKey });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- loginUrl() gives a path of the app
		return goto(loginUrl(invite), { replaceState: true });
	}
</script>

<Card aria-labelledby="invite-title">
	<CardHeader>
		<CardTitle level="h1" id="invite-title">{ACCEPT_TITLE}</CardTitle>
	</CardHeader>
	{#if unsure && !session.isSignedIn}
		<SignOutUnsure onsignedout={toSignIn} before={ACCEPT_AFTER_SIGN_OUT} />
	{:else if !session.isSignedIn}
		<!-- On the way to Sign in, by the effect above or the guard. -->
		<CardContent><LoadingState label="Loading…" /></CardContent>
	{:else if over}
		<CardContent class="wrap-anywhere">
			<Alert bind:ref={notice} variant="success" tabindex={-1} class="outline-none">
				<CircleCheckIcon aria-hidden="true" />
				<AlertTitle>
					{over === 'already' ? ALREADY_MEMBER : yourRoleChanged(over.name, over.role)}
				</AlertTitle>
				{#if over !== 'already'}
					<AlertDescription class="grid gap-2">
						{#each notYet(over.name, organizerStage(over)) as line (line)}
							<p>{line}</p>
						{/each}
						{#if session.mfaEnrolled === false}
							<p>
								{youNeedTwoFactor(over.name)}
								<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
									{PLATFORMS_TWO_FACTOR_LINK}
								</Button>
							</p>
						{/if}
					</AlertDescription>
				{/if}
			</Alert>
		</CardContent>
		<CardFooter>
			<Button href={resolve(ROUTES.organizer)} class="w-full">{GO_TO_EVENTS}</Button>
		</CardFooter>
	{:else}
		<CardContent class="gap-8 wrap-anywhere">
			<p>{ACCEPT_MEANS}</p>
			<div class="grid gap-2">
				<p>Signed in as <strong class="font-semibold">{session.email}</strong></p>
				<p class="text-muted">{ACCEPT_ADDRESS}</p>
				<div class="flex flex-wrap items-center gap-3">
					<span class="text-muted">Not you?</span>
					<SignOutButton
						bind:busy={signingOut}
						held={accepting}
						onsignedout={signedOut}
						class="min-h-11"
					/>
				</div>
			</div>
			{#if refused}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{INVITE_REFUSED_TITLE}</AlertTitle>
					<AlertDescription class="grid gap-2">
						{#each INVITE_REFUSED as line (line)}
							<p>{line}</p>
						{/each}
						{#if noPlayer}
							<p>{NO_PLAYER_YET}</p>
							<p>
								<Button variant="link" href={resolve(ROUTES.home)} class="min-h-11 px-0">
									{FINISH_DETAILS}
								</Button>
							</p>
						{/if}
					</AlertDescription>
				</Alert>
			{:else if problem}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem}</AlertTitle>
				</Alert>
			{/if}
		</CardContent>
		<CardFooter>
			<Button
				aria-disabled={accepting || signingOut}
				aria-busy={accepting}
				onclick={() => void accept()}
				class="w-full"
			>
				{#if accepting}<Spinner />{/if}
				{ACCEPT_INVITE}
			</Button>
		</CardFooter>
	{/if}
</Card>
