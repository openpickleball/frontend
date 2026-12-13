<script lang="ts">
	import { onDestroy } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError } from '#lib/api/index.js';
	import { ReauthCancelled } from '#lib/features/auth/index.js';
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
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		REMOVE_ACCESS,
		platformsNotShown,
		platformsProblem,
		removeMeans,
		removeMeansOwned,
		removeNotAllowed,
		removeTitle
	} from '../platforms-copy.js';
	import {
		AccountChanged,
		listOrganizerPlatforms,
		removePlatformGrant,
		type OrganizerPlatform
	} from '../services.js';

	/**
	 * Asks before it removes a platform's grant, and stays open until the backend answers. A 404 can
	 * mean that the grant is gone or that the account may not remove it, so the list decides.
	 * Display only: the backend decides who may remove one.
	 */
	let {
		open = $bindable(false),
		organizer,
		name,
		platform,
		owned,
		onremoved,
		onrows,
		onmfarequired,
		onclosed
	}: {
		open?: boolean;
		/** The organizer's code and name. */
		organizer: string;
		name: string;
		/** The granted row. It stays set while the dialog closes, so its text stays too. */
		platform: OrganizerPlatform | null;
		/** The organizer owns it as well, so it can act without the grant. */
		owned: boolean;
		/** The grant is gone. The dialog is closing. */
		onremoved: (platform: OrganizerPlatform) => void;
		/** The list, read again after a 404. */
		onrows: (rows: OrganizerPlatform[]) => void;
		/** The account has no two-factor. The dialog is closing. */
		onmfarequired: () => void;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// Each time it opens: no earlier failure.
	$effect.pre(() => {
		if (open) problem = '';
	});

	/** What a refusal means: of the removal, or of the list read after it. */
	let notAllowed = '';

	/** True when the grant is gone. False says why in the dialog. */
	async function removeGrant(target: OrganizerPlatform): Promise<boolean> {
		notAllowed = removeNotAllowed(target.name, name);
		try {
			await removePlatformGrant(organizer, target.application);
			return true;
		} catch (cause) {
			if (destroyed || toAppError(cause).kind !== 'not_found') throw cause;
		}
		notAllowed = platformsNotShown(name);
		const rows = await listOrganizerPlatforms(organizer);
		if (destroyed) return false;
		onrows(rows);
		const still = rows.some(
			(row) => row.relation === 'grant' && row.application === target.application
		);
		if (still) problem = removeNotAllowed(target.name, name);
		return !still;
	}

	async function remove() {
		const target = platform;
		if (!target || busy) return;
		busy = true;
		problem = '';
		try {
			if (!(await removeGrant(target)) || destroyed) return;
			open = false;
			onremoved(target);
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) {
				open = false;
				onmfarequired();
				return;
			}
			problem = platformsProblem(error, notAllowed);
		} finally {
			busy = false;
		}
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
		onclosed();
	}
</script>

<AlertDialog bind:open={() => open, setOpen}>
	<AlertDialogContent
		class="max-h-svh overflow-y-auto wrap-anywhere"
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		{#if platform}
			<AlertDialogHeader>
				<AlertDialogTitle>{removeTitle(platform.name)}</AlertDialogTitle>
				<AlertDialogDescription>
					{owned ? removeMeansOwned(platform.name, name) : removeMeans(platform.name, name)}
				</AlertDialogDescription>
			</AlertDialogHeader>
		{/if}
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
				{REMOVE_ACCESS}
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
