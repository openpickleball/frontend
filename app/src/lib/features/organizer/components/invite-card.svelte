<script lang="ts" generics="T">
	import { onDestroy, tick, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { toAppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		SignedInAs,
		leaveWhenSignedOut,
		session,
		signingOutFrom,
		watchSameAccount
	} from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		ACCEPT_ADDRESS,
		ACCEPT_INVITE,
		FINISH_DETAILS,
		GO_TO_ORGANIZE,
		INVITE_REFUSED_TITLE,
		NO_PLAYER_YET,
		membersProblem
	} from '../members-copy.js';
	import { TWO_FACTOR_LINK } from '../copy.js';
	import { AccountChanged, isUnclear } from '../services.js';

	/**
	 * An invite for the signed-in account, to act for an organizer or to manage a club. The route
	 * mounts a new one for another invite or account. It is accepted only by a press, one at a time,
	 * and never again by itself. The key is a secret: it goes into the accept and, after a sign out,
	 * into `next`.
	 */
	let {
		path,
		title,
		means,
		refusedText,
		alreadyCode,
		alreadyTitle,
		readKnown,
		accept,
		doneTitle,
		doneText,
		needsTwoFactor,
		next = () => ({ href: resolve(ROUTES.organizer), label: GO_TO_ORGANIZE })
	}: {
		/** This page's own address, with the key. */
		path: string;
		title: string;
		/** What accepting does. */
		means: string;
		/** Under "This invite can't be accepted": one text for every cause. */
		refusedText: string[];
		/** The 409 for an account that has it already, and what that says. */
		alreadyCode: string;
		alreadyTitle: string;
		/** The codes of what the account has now. */
		readKnown: () => Promise<string[]>;
		/** Sends the key. `acceptOnce` in `services.ts` says what `known` and `retry` are for. */
		accept: (known: string[], options: { retry: boolean }) => Promise<T>;
		doneTitle: (got: T) => string;
		/** More about what comes next. */
		doneText?: Snippet<[T]>;
		/** Said with the link to set it up, for an account that has none. */
		needsTwoFactor: (got: T) => string;
		/** Where the button goes after an accept. With no clue what it was, that is Organize. */
		next?: (got: T) => { href: string; label: string };
	} = $props();

	let accepting = $state(false);
	/** What ended it: what the account got, or 'already' when it had that before. */
	let over = $state<{ got: T } | 'already' | null>(null);
	let refused = $state(false);
	let problem = $state('');
	let notice = $state<HTMLDivElement | null>(null);

	// Only these mean the account has no player. An unread or failed code says nothing.
	const noPlayer = $derived(
		myCode.status === 'needs-details' || myCode.status === 'confirm-details'
	);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/**
	 * The page belongs to this account. Another tab shares the cookie and can change it. It also says
	 * no while a sign out is under way, so an accept pressed then sends nothing.
	 */
	const { stillSameAccount } = watchSameAccount();

	/** What the account had right before the first try that may have worked. */
	let known: string[] = [];
	/** A try got no clear answer, so the invite may be accepted already. `known` stays from then on. */
	let maybeAccepted = false;

	async function press() {
		if (accepting || signingOut) return;
		accepting = true;
		refused = false;
		problem = '';
		/** The invite went out, so a failure is about it and not about the reads before it. */
		let sent = false;
		try {
			if (!(await stillSameAccount()) || destroyed) return;
			if (!maybeAccepted) known = await readKnown();
			if (destroyed) return;
			sent = true;
			await finish({ got: await accept(known, { retry: maybeAccepted }) });
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			if (error.code === alreadyCode) return finish('already');
			if (sent && isUnclear(error)) maybeAccepted = true;
			if (sent && error.kind === 'not_found') {
				refused = true;
				// Having no player is one of the causes.
				if (myCode.status !== 'ready' && !noPlayer && !session.signOutPending) void myCode.load();
			} else {
				problem = membersProblem(error, error.message);
			}
		} finally {
			accepting = false;
		}
	}

	/** The pressed button is gone, so focus goes to what took its place. */
	async function finish(how: { got: T } | 'already') {
		if (destroyed) return;
		over = how;
		await tick();
		notice?.focus();
	}

	// The invite may be for another account of the same person, so it goes along after a sign out.
	const from = () => ({ pathname: path, search: '' });
	/** This card's own sign out is out. Another one, such as the terms notice's, doesn't hold Accept. */
	const signingOut = $derived(signingOutFrom(path));
	// The guard can have run for the page before, when the session ends while this one opens.
	leaveWhenSignedOut(from);

	const button = $derived(
		over && over !== 'already'
			? next(over.got)
			: { href: resolve(ROUTES.organizer), label: GO_TO_ORGANIZE }
	);
</script>

<Card aria-labelledby="invite-title">
	<CardHeader>
		<CardTitle level="h1" id="invite-title">{title}</CardTitle>
	</CardHeader>
	{#if !session.isSignedIn}
		<!-- On the way to another page, by `leaveWhenSignedOut` or the guard. -->
		<CardContent><LoadingState label="Loading…" /></CardContent>
	{:else if over}
		<CardContent class="wrap-anywhere">
			<Alert bind:ref={notice} variant="success" tabindex={-1} class="outline-none">
				<CircleCheckIcon aria-hidden="true" />
				<AlertTitle>{over === 'already' ? alreadyTitle : doneTitle(over.got)}</AlertTitle>
				{#if over !== 'already' && (doneText || session.mfaEnrolled === false)}
					<AlertDescription class="grid gap-2">
						{@render doneText?.(over.got)}
						{#if session.mfaEnrolled === false}
							<p>
								{needsTwoFactor(over.got)}
								<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
									{TWO_FACTOR_LINK}
								</Button>
							</p>
						{/if}
					</AlertDescription>
				{/if}
			</Alert>
		</CardContent>
		<CardFooter>
			<Button href={button.href} class="w-full">{button.label}</Button>
		</CardFooter>
	{:else}
		<CardContent class="gap-8 wrap-anywhere">
			<p>{means}</p>
			<SignedInAs held={accepting} {from}>
				<p class="text-muted">{ACCEPT_ADDRESS}</p>
			</SignedInAs>
			{#if refused}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{INVITE_REFUSED_TITLE}</AlertTitle>
					<AlertDescription class="grid gap-2">
						{#each refusedText as line (line)}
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
				onclick={() => void press()}
				class="w-full"
			>
				{#if accepting}<Spinner />{/if}
				{ACCEPT_INVITE}
			</Button>
		</CardFooter>
	{/if}
</Card>
