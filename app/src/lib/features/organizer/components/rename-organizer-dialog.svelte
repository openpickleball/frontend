<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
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
	import { TextField } from '#lib/ui/field/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { ENTER_ORGANIZER_NAME, ORGANIZER_NAME_LABEL, ORGANIZER_NAME_MAX } from '../copy.js';
	import {
		NAME_REFUSED,
		NAME_TOO_LONG,
		RENAMED,
		RENAME_MEANS,
		RENAME_TITLE,
		RENAME_TWO_FACTOR_TITLE,
		membersProblem,
		nameLocked,
		renameNotAllowed
	} from '../members-copy.js';
	import { PLATFORMS_TWO_FACTOR_LINK, PLATFORMS_TWO_FACTOR_TEXT } from '../platforms-copy.js';
	import { AccountChanged, renameOrganizer } from '../services.js';

	/**
	 * Changes an organizer's name, for an admin. OPEN verifies an organizer under its name, so a
	 * verified one gets the reason in place of the form. Display only: the backend decides.
	 */
	let {
		open = $bindable(false),
		membership,
		onclosed
	}: {
		open?: boolean;
		/** It stays set while the dialog closes, so its text stays too. */
		membership: OrganizerMembership | null;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	const FIELD_ID = 'rename-organizer-name';

	let name = $state('');
	let fieldError = $state('');
	let problem = $state('');
	let busy = $state(false);
	/** The backend said so, whatever the app knew when the dialog opened. */
	let locked = $state(false);
	let needsTwoFactor = $state(false);
	let message = $state<HTMLDivElement | null>(null);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// Each time it opens, and only then: the name as it is, and no earlier failure.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = membership?.name ?? '';
			fieldError = '';
			problem = '';
			locked = membership?.verified ?? false;
			needsTwoFactor = session.mfaEnrolled === false;
		});
	});

	async function refuseField(text: string) {
		fieldError = text;
		await tick();
		document.getElementById(FIELD_ID)?.focus();
	}

	async function refused(error: AppError, organizer: string) {
		if (error.status === 422) return refuseField(error.fields.name?.[0] ?? NAME_REFUSED);
		if (error.code === MFA_REQUIRED) needsTwoFactor = true;
		else if (error.code === 'name_locked') locked = true;
		else problem = membersProblem(error, renameNotAllowed(organizer));
		await tick();
		message?.focus();
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const target = membership;
		if (!target || busy) return;
		const next = name.trim();
		fieldError = '';
		problem = '';
		if (next === '') return refuseField(ENTER_ORGANIZER_NAME);
		if ([...next].length > ORGANIZER_NAME_MAX) return refuseField(NAME_TOO_LONG);
		busy = true;
		try {
			await renameOrganizer(target.organizer, next);
			if (destroyed) return;
			busy = false;
			open = false;
			toast(RENAMED, { description: next });
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged) return;
			await refused(toAppError(cause), target.name);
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

	function focusName(event: Event) {
		const field = document.getElementById(FIELD_ID);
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
		class="wrap-anywhere"
		onOpenAutoFocus={focusName}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		{#if membership && (locked || needsTwoFactor)}
			<DialogHeader>
				<DialogTitle>{RENAME_TITLE}</DialogTitle>
			</DialogHeader>
			<div bind:this={message} tabindex="-1" class="outline-none">
				{#if locked}
					<p>{nameLocked(membership.name)}</p>
				{:else}
					<Alert>
						<ShieldAlertIcon aria-hidden="true" />
						<AlertTitle>{RENAME_TWO_FACTOR_TITLE}</AlertTitle>
						<AlertDescription>
							{PLATFORMS_TWO_FACTOR_TEXT}
							<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
								{PLATFORMS_TWO_FACTOR_LINK}
							</Button>
						</AlertDescription>
					</Alert>
				{/if}
			</div>
			<DialogFooter>
				<Button variant="outline" onclick={() => setOpen(false)}>Close</Button>
			</DialogFooter>
		{:else if membership}
			<form method="post" onsubmit={save} novalidate class="grid gap-8">
				<DialogHeader>
					<DialogTitle>{RENAME_TITLE}</DialogTitle>
					<DialogDescription>{RENAME_MEANS}</DialogDescription>
				</DialogHeader>
				<TextField
					id={FIELD_ID}
					name="name"
					label={ORGANIZER_NAME_LABEL}
					autocomplete="off"
					required
					readonly={busy}
					bind:value={name}
					error={fieldError}
				/>
				{#if problem}
					<Alert variant="destructive" bind:ref={message} tabindex={-1} class="outline-none">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{problem}</AlertTitle>
					</Alert>
				{/if}
				<DialogFooter>
					<Button variant="outline" aria-disabled={busy} onclick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button type="submit" aria-disabled={busy} aria-busy={busy}>
						{#if busy}<Spinner />{/if}
						Save
					</Button>
				</DialogFooter>
			</form>
		{/if}
	</DialogContent>
</Dialog>
