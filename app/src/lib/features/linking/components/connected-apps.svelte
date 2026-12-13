<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount, tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { AGREEMENTS_REQUIRED_MESSAGE, toAppError, type AppError } from '#lib/api/index.js';
	import { failedOnHold, refreshSession, session } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialog,
		AlertDialogAction,
		AlertDialogCancel,
		AlertDialogContent,
		AlertDialogDescription,
		AlertDialogFooter,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { problemText } from '../problem-text.js';
	import { listLinkedApps, removeLinkedApp, type LinkedApp } from '../services.js';
	import LinkOwner from './link-owner.svelte';

	/**
	 * The apps the signed-in player linked with Log in with OPEN, and a way to remove each one. The
	 * page mounts a new one for another account. The backend decides what is linked: this only asks.
	 */
	const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

	/** Null until the list is read. */
	let apps = $state<LinkedApp[] | null>(null);
	/** Why the list could not be read. The template decides what to say, as a hold can come later. */
	let loadFailure = $state<Pick<AppError, 'kind' | 'code'> | null>(null);

	/** The app the confirm is for. It stays set while the dialog closes, so its text stays too. */
	let asked = $state<LinkedApp | null>(null);
	let open = $state(false);
	let busy = $state(false);
	let problem = $state<string | null>(null);
	/** What opened the confirm. Not every browser focuses a pressed button, so it is kept here. */
	let opener: HTMLElement | null = null;

	/** The last removed app's name. */
	let removed = $state<string | null>(null);
	let removals = $state(0);
	/** The confirm closes because the app was removed, so its button is gone. */
	let closesRemoved = false;

	let content = $state<HTMLDivElement | null>(null);
	let notice = $state<HTMLDivElement | null>(null);

	// A late answer must not act for another account, or after the page is gone.
	const email = untrack(() => session.email);
	let mounted = true;
	const current = () => mounted && session.isSignedIn && session.email === email;

	onMount(() => {
		void load();
		return () => {
			mounted = false;
		};
	});

	async function load() {
		loadFailure = null;
		try {
			const found = await listLinkedApps();
			if (current()) apps = found;
		} catch (cause) {
			if (!current()) return;
			const { kind, code } = toAppError(cause);
			loadFailure = { kind, code };
		}
	}

	async function loadAgain() {
		void load();
		// The button is gone. The content stays, whatever it shows next, so focus stays with it.
		await tick();
		content?.focus();
	}

	function ask(app: LinkedApp, button: HTMLElement) {
		asked = app;
		opener = button;
		problem = null;
		closesRemoved = false;
		open = true;
	}

	/**
	 * Is the account this list belongs to still the one signed in? Another tab shares the cookie, so
	 * a removal sent without asking could take an app away from another account. Throws when the
	 * backend can't say.
	 */
	async function stillSameAccount(): Promise<boolean> {
		const state = await refreshSession();
		if (state.status === 'signed_in') return state.email === email;
		// The guard sends the player to sign in and back. Only an ended session says that it ended.
		if (state.status === 'signed_out') session.expire();
		void invalidateAll();
		return false;
	}

	async function remove() {
		const app = asked;
		if (!app || busy) return;
		busy = true;
		problem = null;
		/** The removal went out, so a 404 is about the app and not about who is signed in. */
		let sent = false;
		try {
			// For another account, the page shows that account's list in place of this one.
			if (!(await stillSameAccount()) || !current()) return;
			sent = true;
			await removeLinkedApp(app.application);
		} catch (cause) {
			if (!current()) return;
			const error = toAppError(cause);
			// Not linked any more is what the player asked for, as after an answer that got lost.
			if (!sent || error.kind !== 'not_found') {
				problem = problemText(error);
				return;
			}
		} finally {
			busy = false;
		}
		if (!current()) return;
		apps = (apps ?? []).filter((other) => other.application !== app.application);
		removed = app.name;
		removals += 1;
		closesRemoved = true;
		open = false;
	}

	/** No way out while the removal is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (busy) blocked.preventDefault();
	}

	function afterClose(event: Event) {
		event.preventDefault();
		(closesRemoved ? notice : opener)?.focus();
	}
</script>

<div bind:this={content} tabindex="-1" class="flow-root outline-none">
	{#key removals}
		{#if removed !== null}
			<!-- Focus scrolls here, so leave room for the sticky top bar. -->
			<div
				bind:this={notice}
				tabindex="-1"
				class="my-8 max-w-md scroll-mt-(--header-height) outline-none"
			>
				<Alert variant="success">
					<CircleCheckIcon aria-hidden="true" />
					<AlertTitle class="wrap-anywhere">
						{removed} is no longer linked to your OPEN account.
					</AlertTitle>
				</Alert>
			</div>
		{/if}
	{/key}

	{#if loadFailure}
		<Alert variant="destructive" class="mt-8 max-w-md">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>
				{failedOnHold(loadFailure.kind, loadFailure.code)
					? AGREEMENTS_REQUIRED_MESSAGE
					: "We can't load your connected apps right now. Check your connection and try again."}
			</AlertTitle>
		</Alert>
		<Button variant="outline" size="sm" class="mt-4" onclick={() => void loadAgain()}>
			Try again
		</Button>
	{:else if apps === null}
		<LoadingState label="Loading your connected apps…" variant="page" />
	{:else if apps.length === 0}
		<div class="mt-8 grid max-w-md gap-2">
			<p>No apps are linked to your OPEN account.</p>
			<p class="text-muted">
				If you link your account to an app with Log in with OPEN, you can see it and remove it here.
			</p>
		</div>
	{:else}
		<p class="mt-4 max-w-md text-muted">
			These apps are linked to your OPEN account. You can remove an app's access at any time.
		</p>
		<ItemGroup class="mt-8" aria-label="Connected apps">
			{#each apps as app (app.application)}
				<li data-testid="linked-app">
					<Item>
						<ItemContent class="gap-4 wrap-anywhere">
							<div class="grid gap-1">
								<ItemTitle>{app.name}</ItemTitle>
								<p class="text-sm text-muted"><LinkOwner owner={app.owner} /></p>
							</div>
							{#if app.scopes.length > 0}
								<div class="grid max-w-md gap-1 text-sm">
									<p>It can:</p>
									<ul class="grid list-disc gap-1 pl-5">
										{#each app.scopes as scope (scope.scope)}
											<li>{scope.description}</li>
										{/each}
									</ul>
								</div>
							{/if}
							<div class="text-sm text-muted">
								<p>Linked {dateFormat.format(new Date(app.linked_at))}</p>
								<p>
									{app.last_used_at === null
										? 'Not used yet'
										: `Last used ${dateFormat.format(new Date(app.last_used_at))}`}
								</p>
							</div>
							<Button
								variant="destructive"
								size="sm"
								class="self-start"
								onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
									ask(app, event.currentTarget)}
							>
								Remove access<span class="sr-only">{` for ${app.name}`}</span>
							</Button>
						</ItemContent>
					</Item>
				</li>
			{/each}
		</ItemGroup>
	{/if}
</div>

<AlertDialog bind:open={() => open, setOpen}>
	<AlertDialogContent
		class="max-h-svh overflow-y-auto wrap-anywhere"
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		<AlertDialogHeader>
			<AlertDialogTitle>Remove access for {asked?.name}?</AlertDialogTitle>
			<AlertDialogDescription>
				It can't use its link to your OPEN account any more, and has to ask you before it can link
				again. It keeps what it has already seen. Like any partner app, it can still look up your
				ratings with your OPEN Code.
			</AlertDialogDescription>
		</AlertDialogHeader>
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		<AlertDialogFooter>
			<AlertDialogCancel aria-disabled={busy}>Cancel</AlertDialogCancel>
			<AlertDialogAction aria-disabled={busy} aria-busy={busy} onclick={remove}>
				{#if busy}<Spinner />{/if}
				Remove access
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
