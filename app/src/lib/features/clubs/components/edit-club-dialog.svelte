<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, isAppError, type AppError } from '#lib/api/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { TwoFactorNeeded, isUnclear } from '#lib/features/organizer/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { ClubForm } from '../club-form.svelte.js';
	import {
		CLUB_FIELDS,
		CLUB_SAVED,
		CLUB_TWO_FACTOR_TEXT,
		CLUB_TWO_FACTOR_TITLE,
		EDIT_TITLE,
		clubProblem,
		editNotAllowed,
		type ClubField
	} from '../copy.js';
	import { updateClub, type ClubChanges, type ClubProfile } from '../services.js';
	import ClubFields from './club-fields.svelte';

	/**
	 * Changes a club's name, city and region, and sends only what changed. The backend refuses a new
	 * name once the club's name is in use, and never says for what, so neither does this. Display only:
	 * the backend decides.
	 */
	let {
		open = $bindable(false),
		club,
		onclosed
	}: {
		open?: boolean;
		club: ClubProfile;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	const ID = 'edit-club';
	const form = new ClubForm();
	/** The backend said so. It stays true while the page is open. */
	let nameLocked = $state(false);
	/**
	 * The club as the dialog opened with it. `club` can change while the dialog is open, and is null
	 * once the account is no admin any more. So nothing reads `club` after a save was sent.
	 */
	let opened: Required<ClubChanges> = { name: '', city: '', region: '' };
	let code = '';
	/**
	 * The fields of saves with no clear answer. The backend may hold those changes, so each next save
	 * sends these fields too, also when they look unchanged here, until one succeeds. Opening the
	 * dialog again after a good read of the clubs forgets them: the club shown is current then.
	 */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only read in the save
	const unsure = new Set<ClubField>();
	let needsTwoFactor = $state(false);
	let message = $state<HTMLDivElement | null>(null);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// Each time it opens, and only then: the club as it is, and no earlier failure.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			opened = { name: club.name, city: club.city, region: club.region };
			code = club.club;
			form.reset(opened);
			// The club is the backend's again, once the clubs were read.
			if (!session.clubsFailed && !session.clubsHeld) unsure.clear();
			needsTwoFactor = false;
		});
	});

	/** What the player changed, so a value another admin changed meanwhile is not sent back. */
	const changesOf = (values: Required<ClubChanges>): ClubChanges =>
		Object.fromEntries(
			CLUB_FIELDS.filter((field) => unsure.has(field) || values[field] !== opened[field]).map(
				(field) => [field, values[field]]
			)
		);

	function explain(error: AppError): string {
		if (error.code === MFA_REQUIRED) {
			needsTwoFactor = true;
			return '';
		}
		if (error.code === 'name_locked') {
			nameLocked = true;
			// The name may be newer than the one the dialog opened with.
			opened.name = form.values.name = session.clubFor(code)?.name ?? opened.name;
			unsure.delete('name');
			// The field says why, for as long as it is locked.
			return '';
		}
		return clubProblem(error, editNotAllowed(opened.name));
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		let changed = false;
		const outcome = await form.submit(async (values) => {
			const changes = changesOf(values);
			changed = Object.keys(changes).length > 0;
			if (!changed) return;
			try {
				await updateClub(code, changes);
				unsure.clear();
			} catch (error) {
				if (isAppError(error) && isUnclear(error)) {
					for (const field of CLUB_FIELDS) if (field in changes) unsure.add(field);
				}
				throw error;
			}
		}, explain);
		if (destroyed) return;
		if (outcome === 'done') {
			open = false;
			if (changed) toast(CLUB_SAVED);
			return;
		}
		if (outcome !== 'invalid' && outcome !== 'refused') return;
		await tick();
		const onlyLocked = nameLocked && !needsTwoFactor && form.problem === '';
		const target = form.firstError ?? (onlyLocked ? 'name' : null);
		(target ? document.getElementById(`${ID}-${target}`) : message)?.focus();
	}

	/** No way out while the change is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !form.busy) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (form.busy) blocked.preventDefault();
	}

	function focusName(event: Event) {
		const field = document.getElementById(`${ID}-name`);
		if (!field) return;
		event.preventDefault();
		field.focus();
	}

	function afterClose(event: Event) {
		event.preventDefault();
		onclosed();
	}
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogContent
		class="max-h-svh overflow-y-auto wrap-anywhere"
		onOpenAutoFocus={focusName}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		<DialogHeader>
			<DialogTitle>{EDIT_TITLE}</DialogTitle>
		</DialogHeader>
		{#if needsTwoFactor}
			<div bind:this={message} tabindex="-1" class="outline-none">
				<TwoFactorNeeded title={CLUB_TWO_FACTOR_TITLE} text={CLUB_TWO_FACTOR_TEXT} />
			</div>
			<DialogFooter>
				<Button variant="outline" onclick={() => setOpen(false)}>Close</Button>
			</DialogFooter>
		{:else}
			<form method="post" onsubmit={save} novalidate class="grid gap-8">
				<div class="grid gap-4">
					<ClubFields {form} idPrefix={ID} {nameLocked} />
				</div>
				{#if form.problem}
					<Alert variant="destructive" bind:ref={message} tabindex={-1} class="outline-none">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{form.problem}</AlertTitle>
					</Alert>
				{/if}
				<DialogFooter>
					<Button variant="outline" aria-disabled={form.busy} onclick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button type="submit" aria-disabled={form.busy} aria-busy={form.busy}>
						{#if form.busy}<Spinner />{/if}
						Save
					</Button>
				</DialogFooter>
			</form>
		{/if}
	</DialogContent>
</Dialog>
