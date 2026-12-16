<script lang="ts">
	import { onDestroy } from 'svelte';
	import { MFA_REQUIRED, toAppError } from '#lib/api/index.js';
	import { ReauthCancelled } from '#lib/features/auth/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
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
</script>

<ConfirmDialog
	bind:open
	bind:problem
	{busy}
	action={REMOVE_ACCESS}
	onconfirm={remove}
	{onclosed}
	class="max-h-svh overflow-y-auto wrap-anywhere"
>
	{#snippet header()}
		{#if platform}
			<AlertDialogHeader>
				<AlertDialogTitle>{removeTitle(platform.name)}</AlertDialogTitle>
				<AlertDialogDescription>
					{owned ? removeMeansOwned(platform.name, name) : removeMeans(platform.name, name)}
				</AlertDialogDescription>
			</AlertDialogHeader>
		{/if}
	{/snippet}
</ConfirmDialog>
