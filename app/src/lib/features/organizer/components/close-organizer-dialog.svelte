<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		ReauthCancelled,
		dropMembershipsRead,
		loadAccountState,
		session,
		settledClubs,
		watchSameAccount,
		type OrganizerMembership
	} from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { HELP_EMAIL } from '#lib/ui/help.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		CLOSE_MEANS,
		CLOSE_ORGANIZER,
		CLOSE_TWO_FACTOR_TITLE,
		OK,
		WRITE_TO,
		closeProblem,
		closeTitle,
		closeUnclear,
		closedText,
		goneText,
		isCloseRefused
	} from '../close-copy.js';
	import { closeBegins, isClosing } from '../closes-out.svelte.js';
	import { MEMBERS_TWO_FACTOR_TEXT } from '../members-copy.js';
	import { AccountChanged, closeOrganizer, isUnclearClose, looseCode } from '../services.js';
	import { SEE_THE_REQUEST } from '../verification-copy.js';
	import TwoFactorNeeded from './two-factor-needed.svelte';

	/**
	 * Closes an organizer for good, for an admin (frontend#994). Nobody can undo it, so it says first
	 * what goes and what stays, and opens on Cancel. Display only: the backend decides who may close
	 * it, and refuses one that is in use.
	 */
	let {
		open = $bindable(false),
		membership,
		onclosed,
		onlast,
		onseerequest
	}: {
		open?: boolean;
		/** It stays set while the dialog closes, so its text stays too. */
		membership: OrganizerMembership | null;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
		/**
		 * The account's last membership went, and Organize stays because of its clubs. The section this
		 * dialog belongs to is gone then: put focus on the page.
		 */
		onlast?: () => void;
		/** On the request's own page: show the open request there. Otherwise the refusal links to it. */
		onseerequest?: () => void;
	} = $props();

	let name = $state('');
	let problem = $state('');
	/** The code of a refusal that another press can't change. */
	let refused = $state<string | null>(null);
	let busy = $state(false);
	let needsTwoFactor = $state(false);
	let cancel = $state<HTMLElement | null>(null);
	let message = $state<HTMLDivElement | null>(null);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/** Another tab shares the cookie and can change the account. */
	const { stillSameAccount } = watchSameAccount();

	// Each time it opens, and only then: the name as it is, and no earlier failure.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = membership?.name ?? '';
			problem = '';
			refused = null;
			needsTwoFactor = session.mfaEnrolled === false;
		});
	});

	async function close() {
		const target = membership;
		if (!target || busy || isClosing(target.organizer)) return;
		const sender = session.mark();
		problem = '';
		busy = true;
		const ends = closeBegins(target.organizer);
		/** The last send went out, so a failure is about it and not about the check before it. */
		let sent = false;
		// Before each send: "Confirm it's you" can stay open while the player goes Back, or while another
		// tab signs in. Nobody can undo a close, so it goes out only from an open dialog.
		const check = async () => {
			sent = false;
			if (!(await stillSameAccount()) || destroyed) throw new ReauthCancelled();
			sent = true;
		};
		try {
			const outcome = await closeOrganizer(target.organizer, { check });
			const text = outcome === 'closed' ? closedText(name) : goneText(name);
			const current = () => session.isCurrent(sender);
			if (current()) await leave(target.organizer, text, current);
		} catch (cause) {
			if (cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			await failed(toAppError(cause), target, sent, () => session.isCurrent(sender));
		} finally {
			ends();
			busy = false;
		}
	}

	/**
	 * The organizer is gone. A page that can't stay without its membership is left first, and only
	 * then is the membership dropped: dropping it there would show the page as not found.
	 */
	async function leave(organizer: string, text: string, current: () => boolean) {
		const others = () => (session.organizers ?? []).filter((m) => m.organizer !== organizer);
		// Without a membership the clubs decide whether there is an Organize page, as in its load.
		if (others().length === 0) await settledClubs();
		if (!current()) return;
		const organize = others().length > 0 || session.isClubAdmin || session.clubsFailed;
		// Where the player is now: Back works while the close is out.
		const onOrganize = page.route.id === ROUTES.organizer;
		const onRequest =
			page.route.id === '/organizer/verification/[code]' &&
			looseCode(page.params.code ?? '') === looseCode(organizer);
		if (onRequest || (onOrganize && !organize)) {
			await goto(resolve(organize ? ROUTES.organizer : ROUTES.home), { replaceState: true });
			if (!current()) return;
		}
		const last = onOrganize && organize && others().length === 0 ? onlast : undefined;
		// Whatever a read that is out answers.
		dropMembershipsRead();
		session.organizers = others();
		busy = false;
		open = false;
		void loadAccountState();
		toast(text);
		await tick();
		last?.();
	}

	async function failed(
		error: AppError,
		target: OrganizerMembership,
		sent: boolean,
		current: () => boolean
	) {
		// The failure can have brought a new name.
		name = session.organizers?.find((m) => m.organizer === target.organizer)?.name ?? target.name;
		const reason =
			sent && isUnclearClose(error) ? closeUnclear(error.kind) : closeProblem(error, name);
		if (error.code === MFA_REQUIRED) needsTwoFactor = true;
		else problem = reason;
		if (isCloseRefused(error)) refused = error.code;
		await tick();
		if (!destroyed) message?.focus();
		// The page is gone, and this dialog with it.
		else if (sent && current()) toast(reason);
	}

	/** No way out while the close is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
	}

	function seeRequest() {
		open = false;
		onseerequest?.();
	}

	function holdWhileBusy(blocked: Event) {
		if (busy) blocked.preventDefault();
	}

	/** On Cancel, as every confirm opens. */
	function focusCancel(event: Event) {
		event.preventDefault();
		cancel?.focus();
	}

	function afterClose(event: Event) {
		event.preventDefault();
		onclosed();
	}
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogContent
		class="max-h-svh overflow-y-auto wrap-anywhere"
		onOpenAutoFocus={focusCancel}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		<DialogHeader>
			<DialogTitle>{closeTitle(name)}</DialogTitle>
			{#if !needsTwoFactor && !refused}
				<DialogDescription class="grid gap-4">
					{#each CLOSE_MEANS as paragraph (paragraph)}
						<span>{`${paragraph} `}</span>
					{/each}
				</DialogDescription>
			{/if}
		</DialogHeader>
		{#if needsTwoFactor}
			<div bind:this={message} tabindex="-1" class="outline-none">
				<TwoFactorNeeded title={CLOSE_TWO_FACTOR_TITLE} text={MEMBERS_TWO_FACTOR_TEXT} />
			</div>
		{:else if problem}
			<Alert variant="destructive" bind:ref={message} tabindex={-1} class="outline-none">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
				{#if refused === 'request_open' && membership}
					<AlertDescription>
						{#if onseerequest}
							<Button variant="link" size="inline" onclick={seeRequest}>{SEE_THE_REQUEST}</Button>
						{:else}
							<Button
								variant="link"
								size="inline"
								href={resolve('/organizer/verification/[code]', { code: membership.organizer })}
							>
								{SEE_THE_REQUEST}
							</Button>
						{/if}
					</AlertDescription>
				{:else if refused === 'organizer_owns_application'}
					<AlertDescription>
						{WRITE_TO}
						<Button variant="link" size="inline" href="mailto:{HELP_EMAIL}">{HELP_EMAIL}</Button>.
					</AlertDescription>
				{/if}
			</Alert>
		{/if}
		<DialogFooter>
			{#if refused}
				<Button variant="outline" onclick={() => setOpen(false)}>{OK}</Button>
			{:else}
				<Button
					bind:ref={cancel}
					variant="outline"
					aria-disabled={busy}
					onclick={() => setOpen(false)}
				>
					Cancel
				</Button>
				{#if !needsTwoFactor}
					<Button variant="destructive-solid" aria-disabled={busy} aria-busy={busy} onclick={close}>
						{#if busy}<Spinner />{/if}
						{CLOSE_ORGANIZER}
					</Button>
				{/if}
			{/if}
		</DialogFooter>
	</DialogContent>
</Dialog>
