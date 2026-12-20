<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, type AppError } from '#lib/api/index.js';
	import { TwoFactorNeeded } from '#lib/features/organizer/index.js';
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
		editNotAllowed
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
	/** The club as the dialog opened with it. It can change here while the dialog is open. */
	let opened: Required<ClubChanges> = { name: '', city: '', region: '' };
	let needsTwoFactor = $state(false);
	let message = $state<HTMLDivElement | null>(null);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// Each time it opens, and only then: the club as it is, and no earlier failure.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			opened = { name: club.name, city: club.city, region: club.region };
			form.reset(opened);
			needsTwoFactor = false;
		});
	});

	/** What the player changed, so a value another admin changed meanwhile is never sent back. */
	const changesOf = (values: Required<ClubChanges>): ClubChanges =>
		Object.fromEntries(
			CLUB_FIELDS.filter((field) => values[field] !== opened[field]).map((f) => [f, values[f]])
		);

	function explain(error: AppError): string {
		if (error.code === MFA_REQUIRED) {
			needsTwoFactor = true;
			return '';
		}
		if (error.code === 'name_locked') {
			nameLocked = true;
			form.values.name = opened.name;
			// The field says why, for as long as it is locked.
			return '';
		}
		return clubProblem(error, editNotAllowed(club.name));
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		let changed = false;
		const outcome = await form.submit(async (values) => {
			const changes = changesOf(values);
			changed = Object.keys(changes).length > 0;
			if (changed) await updateClub(club.club, changes);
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
