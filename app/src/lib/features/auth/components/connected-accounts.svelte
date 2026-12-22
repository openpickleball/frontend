<script lang="ts">
	import { onMount, tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { loadFailedText, type AppErrorKind } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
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
	import { asAppError } from '../forms.js';
	import {
		disconnectAccount,
		listConnectedAccounts,
		offeredProviders,
		type ConnectedAccount
	} from '../provider-sign-in.js';
	import { ReauthCancelled, canConfirm, confirmItsYou, withReauth } from '../reauth.svelte.js';
	import { createRoundTrip } from '../round-trip.svelte.js';
	import { watchSameAccount } from '../same-account.js';
	import { endedHere } from '../session-ended.js';
	import { session, type Provider } from '../session.svelte.js';

	/**
	 * The accounts the player can sign in to OPEN with, on Password and security. It shows only when
	 * there is a provider to offer. A row names the provider and never the account at it. These are
	 * not the apps on Connected apps, which the player let see their OPEN account.
	 */
	let offered = $state<Provider[]>([]);
	/** Null until the list is read. */
	let accounts = $state<ConnectedAccount[] | null>(null);
	/** Why the list didn't load, or null when it did or is still loading. */
	let failed = $state<AppErrorKind | null>(null);

	let problem = $state('');
	let notice = $state<string | null>(null);
	/** Counted so a second one is announced again. */
	let notices = $state(0);
	let noticeElement = $state<HTMLDivElement | null>(null);

	/** The account the confirm is for. It stays set while the dialog closes, so its text stays. */
	let asked = $state<ConnectedAccount | null>(null);
	let open = $state(false);
	let busy = $state(false);
	let dialogProblem = $state('');
	let opener: HTMLElement | null = null;
	/** The dialog closes because the account is gone, so its button is too. */
	let closesDone = false;

	const trip = createRoundTrip('connect', () => ROUTES.security);
	const { current, stillSameAccount } = watchSameAccount();

	const unconnected = $derived(
		offered.filter(({ id }) => !accounts?.some(({ provider }) => provider.id === id))
	);
	/** The backend keeps the last way to sign in. */
	const lastWay = $derived(session.passwordless && accounts?.length === 1);
	/** Null while it is not known: then no button and no reason. `PasswordSection` reads it. */
	const confirms = $derived(canConfirm());

	onMount(async () => {
		try {
			offered = await offeredProviders();
		} catch {
			// Nothing to offer, as far as anyone can tell. The rest of the page works without it.
			return;
		}
		if (offered.length > 0) await load();
	});

	async function load() {
		failed = null;
		const sent = session.mark();
		try {
			const found = await listConnectedAccounts();
			if (current()) accounts = found;
		} catch (cause) {
			if (current() && !endedHere(cause, sent)) failed = asAppError(cause).kind;
		}
	}

	async function connect(provider: string) {
		problem = '';
		notice = null;
		try {
			await trip.start(provider, async () => {
				await confirmItsYou();
				return (await stillSameAccount()) && current();
			});
		} catch (cause) {
			if (cause instanceof ReauthCancelled || !current()) return;
			problem = asAppError(cause).message;
		}
	}

	function ask(account: ConnectedAccount, button: HTMLElement) {
		asked = account;
		opener = button;
		closesDone = false;
		problem = '';
		open = true;
	}

	async function disconnect() {
		const account = asked;
		if (!account || busy) return;
		busy = true;
		dialogProblem = '';
		const sent = session.mark();
		try {
			if (!(await stillSameAccount()) || !current()) return;
			const left = await withReauth(() => disconnectAccount(account));
			if (!current()) return;
			accounts = left;
		} catch (cause) {
			if (cause instanceof ReauthCancelled || !current() || endedHere(cause, sent)) return;
			const error = asAppError(cause);
			if (error.code !== 'account_not_found') {
				dialogProblem =
					error.code === 'no_password'
						? 'Your account has no password, so you need this account to sign in.'
						: error.message;
				return;
			}
			// It is gone already, from another tab say. The list decides.
			await load();
			if (!current()) return;
			if (accounts?.some(({ uid }) => uid === account.uid)) {
				dialogProblem = error.message;
				return;
			}
		} finally {
			busy = false;
		}
		notice = `${account.provider.name} is disconnected.`;
		notices += 1;
		await tick();
		closesDone = true;
		open = false;
	}
</script>

{#if offered.length > 0}
	<Section title="Sign-in accounts">
		<p class="max-w-md text-muted">
			You can use these accounts to sign in to OPEN. We don't share your matches or ratings with
			them.
		</p>

		{#key notices}
			{#if notice}
				<div
					bind:this={noticeElement}
					tabindex="-1"
					class="mt-8 max-w-md scroll-mt-(--header-height) outline-none"
				>
					<Alert variant="success">
						<CircleCheckIcon aria-hidden="true" />
						<AlertTitle>{notice}</AlertTitle>
					</Alert>
				</div>
			{/if}
		{/key}

		{#if failed}
			<div class="mt-8 grid max-w-md justify-items-start gap-4">
				<p class="text-muted">{loadFailedText(failed, 'your sign-in accounts')}</p>
				<Button variant="outline" size="sm" onclick={() => void load()}>Try again</Button>
			</div>
		{:else if accounts === null}
			<LoadingState label="Loading your sign-in accounts…" class="mt-8" />
		{:else}
			<ItemGroup class="mt-8" aria-label="Sign-in accounts">
				{#each accounts as account (`${account.provider.id} ${account.uid}`)}
					<li>
						<Item class="flex-wrap">
							<ItemContent>
								<ItemTitle>{account.provider.name}</ItemTitle>
								<ItemDescription>
									{lastWay
										? "Connected. You can't disconnect it, because your account has no password."
										: 'Connected'}
								</ItemDescription>
							</ItemContent>
							{#if confirms === true && !lastWay}
								<ItemActions>
									<Button
										variant="outline"
										size="sm"
										aria-disabled={trip.busy !== null}
										onclick={(event: MouseEvent & { currentTarget: HTMLElement }) => {
											if (trip.busy === null) ask(account, event.currentTarget);
										}}
									>
										Disconnect<span class="sr-only">{` ${account.provider.name}`}</span>
									</Button>
								</ItemActions>
							{/if}
						</Item>
					</li>
				{/each}
				{#each unconnected as { id, name } (id)}
					<li>
						<Item class="flex-wrap">
							<ItemContent>
								<ItemTitle>{name}</ItemTitle>
								<ItemDescription>Not connected</ItemDescription>
							</ItemContent>
							{#if confirms === true}
								<ItemActions>
									<Button
										variant="outline"
										size="sm"
										aria-disabled={trip.busy !== null}
										aria-busy={trip.busy === id}
										onclick={() => connect(id)}
									>
										{#if trip.busy === id}<Spinner />{/if}
										Connect<span class="sr-only">{` ${name}`}</span>
									</Button>
								</ItemActions>
							{/if}
						</Item>
					</li>
				{/each}
			</ItemGroup>
			{#if confirms === false}
				<p class="mt-4 max-w-md text-sm text-muted">
					Set a password first to change these. We need it to confirm it's you.
				</p>
			{/if}
		{/if}

		{#if problem}
			<Alert variant="destructive" class="mt-8 max-w-md">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
	</Section>
{/if}

<ConfirmDialog
	bind:open
	bind:problem={dialogProblem}
	{busy}
	action="Disconnect"
	onconfirm={disconnect}
	onclosed={() => (closesDone ? noticeElement : opener)?.focus()}
>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>Disconnect {asked?.provider.name}?</AlertDialogTitle>
			<AlertDialogDescription>
				You won't be able to sign in to OPEN with it any more. You can connect it again later.
			</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
