<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { LINK_NOT_ALLOWED, toAppError, type AppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { waitText } from '#lib/features/find-players/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { CardContent, CardFooter } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { leave } from '../leave.js';
	import { httpsAddress } from '../link-values.js';
	import {
		approveLinkRequest,
		denyLinkRequest,
		getLinkRequest,
		type LinkRequest
	} from '../services.js';
	import EndedNotice from './ended-notice.svelte';
	import SignedInAs from './signed-in-as.svelte';

	/**
	 * One link request of the signed-in account: who asks, for what, and Allow or Don't allow.
	 * `LinkConsent` mounts a new one for another account or request. An answer is sent only by a
	 * press of its button, one at a time, and never again by itself.
	 */
	let {
		handle,
		onsignedout
	}: {
		handle: string;
		/** After "Not you? Sign out". This component is gone by then. */
		onsignedout: (worked: boolean) => unknown;
	} = $props();

	type Answer = 'allow' | 'deny';
	/**
	 * Nothing is left to press: it ended, it may have been answered, its address can't be opened, or
	 * the answer was sent and the browser is still here.
	 */
	type Over = 'ended' | 'maybe-answered' | 'unsafe' | 'sent';

	let request = $state<LinkRequest | null>(null);
	/** Why the last call failed, when it can be tried again. */
	let problem = $state<string | null>(null);
	/** The backend's reason why this account can't be linked. Allow is gone then. */
	let refusal = $state<string | null>(null);
	let over = $state<Over | null>(null);
	/** The answer being sent. It stays set while the browser leaves, so nothing is sent twice. */
	let sending = $state<Answer | null>(null);
	let signingOut = $state(false);
	/** An answer got lost or failed on the way, so the backend may have taken it all the same. */
	let unclear = false;

	const blocked = $derived(sending !== null || signingOut);
	// Only these mean the account has no player. An unread or failed code says nothing.
	const noPlayer = $derived(
		myCode.status === 'needs-details' || myCode.status === 'confirm-details'
	);

	let notice = $state<HTMLDivElement | null>(null);
	let wait = $state<HTMLDivElement | null>(null);

	// A late answer must not act for another account, or after the page is gone.
	const email = untrack(() => session.email);
	let mounted = true;
	let stopWaiting = () => {};
	const current = () => mounted && session.isSignedIn && session.email === email;

	onMount(() => {
		if (myCode.status === 'idle') void myCode.load();
		void read();
		return () => {
			mounted = false;
			stopWaiting();
		};
	});

	function problemText(error: AppError): string {
		return error.kind === 'throttled'
			? `Too many tries. Try again ${waitText(error.retryAfter ?? null)}.`
			: error.message;
	}

	async function read() {
		problem = null;
		try {
			const found = await getLinkRequest(handle);
			if (current()) request = found;
		} catch (cause) {
			if (!current()) return;
			const error = toAppError(cause);
			if (error.kind === 'not_found') over = 'ended';
			else problem = problemText(error);
		}
	}

	async function readAgain() {
		void read();
		// The button is gone: keep a keyboard player here, on what replaced it.
		await tick();
		wait?.focus();
	}

	async function send(answer: Answer) {
		if (blocked || over) return;
		sending = answer;
		problem = null;
		let raw: string;
		try {
			raw = await (answer === 'allow' ? approveLinkRequest : denyLinkRequest)(handle);
		} catch (cause) {
			if (!current()) return;
			const error = toAppError(cause);
			if (error.kind === 'not_found') {
				await finish(unclear ? 'maybe-answered' : 'ended');
				return;
			}
			sending = null;
			if (error.code === LINK_NOT_ALLOWED) {
				refusal = error.message;
				if (myCode.status !== 'ready' && !noPlayer) void myCode.load();
				await focusNotice();
				return;
			}
			// The other refusals come before the backend looks at the request.
			if (['network', 'server', 'throttled'].includes(error.kind)) unclear = true;
			problem = problemText(error);
			return;
		}
		if (!current()) return;
		// The answer is in and can't be given twice. From here on nothing may look like a failed call.
		const address = httpsAddress(raw);
		try {
			if (!address) throw new TypeError('Not an https address');
			stopWaiting = leave(address, () => void finish('sent'));
		} catch {
			await finish('unsafe');
		}
	}

	async function finish(how: Over) {
		sending = null;
		over = how;
		await focusNotice();
	}

	/** The pressed button is gone, so focus goes to what took its place, never to a button. */
	async function focusNotice() {
		await tick();
		notice?.focus();
	}
</script>

{#if over === 'ended'}
	<CardContent><EndedNotice bind:ref={notice} /></CardContent>
{:else if over === 'maybe-answered'}
	<CardContent>
		<EndedNotice
			bind:ref={notice}
			title="This request may already have been answered."
			text="Go back to the app you came from to check. If your account isn't linked, start again there."
		/>
	</CardContent>
{:else if over === 'unsafe'}
	<CardContent>
		<EndedNotice
			bind:ref={notice}
			title="We can't open the address this app gave us."
			text="Your answer was sent, but the address isn't safe to open. Go back to the app yourself."
		/>
	</CardContent>
{:else if over === 'sent'}
	<CardContent>
		<EndedNotice
			bind:ref={notice}
			title="Your answer was sent."
			text="Go back to the app you came from."
		/>
	</CardContent>
{:else if request}
	<CardContent class="gap-8 wrap-anywhere">
		<div class="grid gap-2">
			<p>
				<strong class="font-semibold">{request.application}</strong> wants to link to your OPEN account.
			</p>
			<p class="text-muted">
				{#if request.owner.kind === 'organizer'}
					It is run by {request.owner.name} ({request.owner.organizer}).
				{:else}
					It's a partner platform. OPEN doesn't run it.
				{/if}
			</p>
		</div>
		<div class="grid gap-2">
			<h2 class="text-base font-semibold text-secondary">If you allow it, it can:</h2>
			<ul class="grid list-disc gap-2 pl-5">
				{#each request.scopes as scope (scope.scope)}
					<li>{scope.description}</li>
				{/each}
			</ul>
		</div>
		<SignedInAs held={sending !== null} bind:signingOut {onsignedout} />
		{#if refusal}
			<Alert bind:ref={notice} variant="destructive" tabindex={-1} class="outline-none">
				<CircleAlertIcon aria-hidden="true" />
				<AlertDescription>
					<p>{refusal}</p>
					{#if noPlayer}
						<Button variant="link" href={resolve(ROUTES.home)} class="min-h-11 px-0">
							Create your profile
						</Button>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertDescription>{problem}</AlertDescription>
			</Alert>
		{/if}
	</CardContent>
	<CardFooter>
		{#if !refusal}
			{@render answerButton('allow', 'Allow')}
		{/if}
		{@render answerButton('deny', "Don't allow")}
	</CardFooter>
{:else if problem}
	<CardContent>
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertDescription>{problem}</AlertDescription>
		</Alert>
	</CardContent>
	<CardFooter>
		<Button class="w-full" onclick={() => void readAgain()}>Try again</Button>
	</CardFooter>
{:else}
	<CardContent>
		<div bind:this={wait} tabindex="-1" class="outline-none">
			<LoadingState label="Loading the request…" />
		</div>
	</CardContent>
{/if}

{#snippet answerButton(answer: Answer, label: string)}
	<Button
		variant={answer === 'allow' ? 'default' : 'outline'}
		aria-disabled={blocked}
		aria-busy={sending === answer}
		onclick={() => void send(answer)}
		class="w-full"
	>
		{#if sending === answer}<Spinner />{/if}
		{label}
	</Button>
{/snippet}
