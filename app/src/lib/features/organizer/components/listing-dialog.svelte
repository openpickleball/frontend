<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError } from '#lib/api/index.js';
	import { session, watchSameAccount, type OrganizerMembership } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { NEW_TAB } from '#lib/ui/legal.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		LISTING_TWO_FACTOR_TITLE,
		listingUnclear,
		ORGANIZER_LIST_URL,
		SEE_THE_LIST,
		listText,
		listingNotAllowed,
		listingProblem,
		listingUnverified,
		takeOffText
	} from '../listing-copy.js';
	import { MEMBERS_TWO_FACTOR_TEXT } from '../members-copy.js';
	import { AccountChanged, freshMembership, isUnclear, setOrganizerListing } from '../services.js';
	import TwoFactorNeeded from './two-factor-needed.svelte';

	/**
	 * Lists an organizer on openpb.org, or takes it off, for an admin. It says first what becomes
	 * public. It opens with `ask`. Display only: the backend decides who may, the age included.
	 */
	let {
		open = $bindable(false),
		checking = $bindable(null),
		onclosed
	}: {
		open?: boolean;
		/** The organizer `ask` reads now, by its code. */
		checking?: string | null;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	/** As it was when the dialog opened. It stays set while the dialog closes, so its text stays. */
	let membership = $state<OrganizerMembership | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let needsTwoFactor = $state(false);
	let cancel = $state<HTMLElement | null>(null);
	let message = $state<HTMLDivElement | null>(null);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/** The dialog belongs to this account. Another tab shares the cookie and can change it. */
	const { stillSameAccount } = watchSameAccount();
	const account = untrack(() => session.email);

	/** Says it in a toast, which stays when the page has dropped this dialog. Never to another account. */
	function say(reason: string) {
		if (session.isSignedIn && session.email === account) toast(reason);
	}

	const text = $derived.by(() => {
		if (!membership) return null;
		const { name, organizer, listed } = membership;
		return listed ? takeOffText(name) : listText(name, organizer);
	});

	// Each time it opens, and only then: no earlier failure.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			problem = '';
			needsTwoFactor = session.mfaEnrolled === false;
		});
	});

	/**
	 * Opens the dialog for the organizer as the backend has it now, since another admin can have
	 * listed or renamed it, and gives true. If there is nothing to ask any more, a toast says why.
	 * `known` is what the app knows, for when the backend can't say.
	 */
	export async function ask(known: OrganizerMembership): Promise<boolean> {
		if (checking !== null) return false;
		checking = known.organizer;
		let now: OrganizerMembership | null = known;
		try {
			if (!(await stillSameAccount()) || destroyed) return false;
			now = await freshMembership(known.organizer);
		} catch (cause) {
			if (cause instanceof AccountChanged) return false;
		} finally {
			if (!destroyed) checking = null;
		}
		// A club admin with no membership left keeps the page without this dialog, so say it first.
		if (!now) say(listingNotAllowed(known.name));
		if (destroyed || !now) return false;
		if (now.role !== 'admin') {
			say(listingNotAllowed(known.name));
			return false;
		}
		if (!now.verified && !now.listed) {
			say(listingUnverified(now.name));
			return false;
		}
		// Never over another dialog, such as Rename, that opened meanwhile.
		if (document.querySelector('[role$="dialog"][data-state="open"]')) return false;
		membership = now;
		open = true;
		return true;
	}

	async function change() {
		const target = membership;
		if (!target || !text || busy) return;
		const { done, doneMeans } = text;
		problem = '';
		busy = true;
		/** The change went out, so a failure is about it and not about the check before it. */
		let sent = false;
		try {
			if (!(await stillSameAccount()) || destroyed) return;
			sent = true;
			await setOrganizerListing(target.organizer, !target.listed);
			if (destroyed) return;
			busy = false;
			open = false;
			toast(done, { description: doneMeans });
		} catch (cause) {
			if (cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			// The failure can have brought a new name: another press must be about that one.
			const now = session.organizers?.find((m) => m.organizer === target.organizer) ?? target;
			membership = now;
			const reason =
				sent && isUnclear(error) ? listingUnclear(error.kind) : listingProblem(error, now.name);
			if (error.code === MFA_REQUIRED) needsTwoFactor = true;
			else problem = reason;
			// It can also have taken the membership, and the page this dialog with it.
			await tick();
			if (!destroyed) message?.focus();
			else if (sent) say(reason);
		} finally {
			busy = false;
		}
	}

	/** No way out while the change is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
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
		{#if text && needsTwoFactor}
			<DialogHeader>
				<DialogTitle>{text.title}</DialogTitle>
			</DialogHeader>
			<div bind:this={message} tabindex="-1" class="outline-none">
				<TwoFactorNeeded title={LISTING_TWO_FACTOR_TITLE} text={MEMBERS_TWO_FACTOR_TEXT} />
			</div>
			<DialogFooter>
				<Button bind:ref={cancel} variant="outline" onclick={() => setOpen(false)}>Close</Button>
			</DialogFooter>
		{:else if text}
			<DialogHeader>
				<DialogTitle>{text.title}</DialogTitle>
				<DialogDescription class="grid gap-2">
					{#each text.means as line (line)}
						<span>{`${line} `}</span>
					{/each}
				</DialogDescription>
			</DialogHeader>
			<!-- eslint-disable svelte/no-navigation-without-resolve -- an openpb.org page, not in the app -->
			<p>
				<a
					href={ORGANIZER_LIST_URL}
					target="_blank"
					rel="noopener"
					class="text-secondary underline underline-offset-4 hover:text-muted"
				>
					{SEE_THE_LIST}<span class="sr-only">{NEW_TAB}</span>
				</a>
			</p>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{#if problem}
				<Alert variant="destructive" bind:ref={message} tabindex={-1} class="outline-none">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem}</AlertTitle>
				</Alert>
			{/if}
			<DialogFooter>
				<Button
					bind:ref={cancel}
					variant="outline"
					aria-disabled={busy}
					onclick={() => setOpen(false)}
				>
					Cancel
				</Button>
				<Button aria-disabled={busy} aria-busy={busy} onclick={change}>
					{#if busy}<Spinner />{/if}
					{text.action}
				</Button>
			</DialogFooter>
		{/if}
	</DialogContent>
</Dialog>
