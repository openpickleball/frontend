<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { invalidateAll } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import { reauthFlowsOf, toAppError } from '#lib/api/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { REAUTH_FAILED_CODE, ReauthCancelled, withReauth } from '../reauth.svelte.js';
	import { session, type AccountMark } from '../session.svelte.js';
	import { approximateTime, endSessions, listSessions, type SignedInSession } from '../sessions.js';

	/**
	 * The signed-in devices page (`/account/sessions`): the account's sessions, this one marked,
	 * and a sign out for each other one or all of them. The backend decides which sessions exist
	 * and which may be ended; this only asks.
	 */
	let {
		deps = {}
	}: {
		/** For tests. The page uses the real services. */
		deps?: Partial<{
			listSessions: () => Promise<SignedInSession[]>;
			endSessions: (ids: readonly string[]) => Promise<SignedInSession[]>;
			/** Re-run the guard once this session has ended. */
			invalidateAll: () => Promise<void>;
		}>;
	} = $props();

	type View =
		{ status: 'loading' } | { status: 'error' } | { status: 'ready'; sessions: SignedInSession[] };

	let view = $state<View>({ status: 'loading' });
	/** The session being signed out, `all` for every other one, or null. */
	let pending = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let problem = $state<string | null>(null);
	/** Counted so a repeat result renders a new notice or alert, which is announced again. */
	let notices = $state(0);
	let problems = $state(0);
	let noticeElement = $state<HTMLElement | null>(null);
	let problemElement = $state<HTMLElement | null>(null);

	const LIST_CHANGED = 'The list changed. Check it and try again.';
	const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' });

	const others = $derived(view.status === 'ready' ? view.sessions.filter((s) => !s.current) : []);

	function nameOf(session: SignedInSession): string {
		return session.device ?? (session.userAgent.trim() || 'Unknown browser');
	}

	/**
	 * A 401 that is not a request to reauthenticate: this session has ended, here or from another
	 * device. allauth's answers don't reach `watchSessionExpiry`, which watches the OPEN API, so
	 * mark this device signed out and re-run the guard, which sends the player to sign in and back.
	 * `sent` is the session's mark from when the call was sent: an answer for an account that has
	 * left since changes nothing for whoever is signed in now (frontend#609).
	 */
	function endedHere(cause: unknown, sent: AccountMark): boolean {
		const error = toAppError(cause);
		// A refusal right after the prompt (`reauthentication_failed`) keeps the 401 status but no
		// flows: the session is still live, so it is an error to show, not an ended session.
		if (error.status !== 401 || error.code === REAUTH_FAILED_CODE || reauthFlowsOf(error)) {
			return false;
		}
		if (!session.isCurrent(sent)) return true;
		if (session.isSignedIn) session.expire(sent);
		void (deps.invalidateAll ?? invalidateAll)();
		return true;
	}

	async function load() {
		view = { status: 'loading' };
		const sent = session.mark();
		try {
			view = { status: 'ready', sessions: await (deps.listSessions ?? listSessions)() };
		} catch (cause) {
			if (endedHere(cause, sent)) return;
			view = { status: 'error' };
		}
	}

	onMount(() => void load());

	async function signOut(ids: string[], key: string, done: string) {
		if (pending || ids.length === 0) return;
		pending = key;
		const end = deps.endSessions ?? endSessions;
		const sent = session.mark();
		try {
			const sessions = await withReauth(() => end(ids));
			view = { status: 'ready', sessions };
			problem = null;
			notice = done;
			notices += 1;
			await tick();
			noticeElement?.focus();
		} catch (cause) {
			// Cancelling the prompt changed nothing, so the page stays as it was.
			if (cause instanceof ReauthCancelled || endedHere(cause, sent)) return;
			const error = toAppError(cause);
			notice = null;
			problems += 1;
			if (error.kind === 'validation') {
				// A session in the list had already ended, so the whole request was refused. The
				// reload removes the pressed button, so focus goes to the message instead.
				problem = LIST_CHANGED;
				await load();
				await tick();
				problemElement?.focus();
			} else {
				problem = error.message;
			}
		} finally {
			pending = null;
		}
	}

	function signOutOne(session: SignedInSession) {
		return signOut([session.id], session.id, `Signed out of ${nameOf(session)}.`);
	}

	function signOutOthers() {
		const count = others.length;
		return signOut(
			others.map((s) => s.id),
			'all',
			count === 1 ? 'Signed out of 1 other device.' : `Signed out of ${count} other devices.`
		);
	}
</script>

{#snippet when(label: string, at: Date)}
	<span class="block">
		{label}
		<time datetime={at.toISOString()} title={dateFormat.format(at)}>{approximateTime(at)}</time>
	</span>
{/snippet}

<div class="flow-root" aria-busy={pending !== null}>
	<p class="mt-4 max-w-md text-base text-muted">
		These are the browsers and apps signed in to your account. If you don't recognize one, sign it
		out.
	</p>

	{#key notices}
		{#if notice}
			<div bind:this={noticeElement} tabindex="-1" class="mt-8 max-w-md outline-none">
				<Alert variant="success">
					<CircleCheckIcon aria-hidden="true" />
					<AlertTitle>{notice}</AlertTitle>
				</Alert>
			</div>
		{/if}
	{/key}

	{#key problems}
		{#if problem}
			<div bind:this={problemElement} tabindex="-1" class="mt-8 max-w-md outline-none">
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem}</AlertTitle>
				</Alert>
			</div>
		{/if}
	{/key}

	{#if view.status === 'loading'}
		<LoadingState label="Loading your signed-in devices…" variant="page" />
	{:else if view.status === 'error'}
		<div class="mt-8">
			<p class="max-w-md text-base text-muted">
				We can't load your signed-in devices right now. Check your connection and try again.
			</p>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => load()}>Try again</Button>
		</div>
	{:else}
		<Section title="Devices">
			<ItemGroup>
				{#each view.sessions as session (session.id)}
					<li data-testid="session-row">
						<Item>
							<ItemContent>
								<ItemTitle class="wrap-anywhere">{nameOf(session)}</ItemTitle>
								<ItemDescription>
									{@render when('Signed in', session.signedInAt)}
									{#if session.lastSeenAt}{@render when('Last used', session.lastSeenAt)}{/if}
									<span class="block">IP address {session.ip}</span>
								</ItemDescription>
							</ItemContent>
							<ItemActions>
								{#if session.current}
									<Badge>This device</Badge>
								{:else}
									<Button
										variant="outline"
										size="sm"
										aria-disabled={pending !== null}
										aria-busy={pending === session.id}
										onclick={() => signOutOne(session)}
									>
										{#if pending === session.id}<Spinner />{/if}
										Sign out<span class="sr-only">
											{` ${nameOf(session)}, signed in ${approximateTime(session.signedInAt)}`}
										</span>
									</Button>
								{/if}
							</ItemActions>
						</Item>
					</li>
				{/each}
			</ItemGroup>
			{#if others.length > 0}
				<Button
					variant="outline"
					class="mt-8"
					aria-disabled={pending !== null}
					aria-busy={pending === 'all'}
					onclick={signOutOthers}
				>
					{#if pending === 'all'}<Spinner />{/if}
					Sign out of all other devices
				</Button>
			{:else}
				<p class="mt-8 max-w-md text-base text-muted">
					This is the only device signed in to your account.
				</p>
			{/if}
		</Section>
	{/if}

	<Section title="How long you stay signed in">
		<div class="grid max-w-md gap-4 text-base text-muted">
			<p>
				A device stays signed in for 30 days after you sign in, or until it goes 7 days without
				being used, whichever comes first. If you help run an organizer or a club, devices are
				signed out sooner.
			</p>
			<p>
				Changing your password signs out your other devices. Resetting it signs out every device,
				this one too.
			</p>
		</div>
	</Section>
</div>
