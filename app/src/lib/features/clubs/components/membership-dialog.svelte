<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import { CHANGE_WHO_SEES, JOIN, LEAVE, SET_HOME_CLUB } from '../copy.js';
	import type { Membership } from '../membership.svelte.js';

	/**
	 * Asks before a player joins or leaves a club, or gives another home club up. One dialog for the
	 * three, because only the words differ. It stays open until the club was read again.
	 */
	let {
		membership,
		onclosed
	}: {
		membership: Membership;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	const ACTIONS = { join: JOIN, leave: LEAVE, home: SET_HOME_CLUB } as const;
	const ask = $derived(membership.ask);
</script>

<ConfirmDialog
	bind:open={membership.open}
	bind:problem={membership.dialogProblem}
	busy={membership.busy}
	held={membership.held}
	action={ask ? ACTIONS[ask.kind] : ''}
	actionVariant={ask?.kind === 'leave' ? 'destructive-solid' : 'default'}
	onconfirm={() => void membership.confirm()}
	{onclosed}
	class="max-h-svh overflow-y-auto wrap-anywhere"
>
	{#snippet header()}
		{#if ask}
			<AlertDialogHeader>
				<AlertDialogTitle>{ask.text.title}</AlertDialogTitle>
				<!-- The question can change while it is open, and a screen reader hears it then. -->
				<AlertDialogDescription class="grid gap-2" aria-live="polite" aria-atomic="true">
					{#each ask.text.means as line (line)}
						<span>{`${line} `}</span>
					{/each}
				</AlertDialogDescription>
				{#if ask.kind === 'join'}
					<p>
						<Button
							variant="link"
							size="inline"
							href={`${resolve(ROUTES.profilePrivacy)}#privacy-club`}
						>
							{CHANGE_WHO_SEES}
						</Button>
					</p>
				{/if}
			</AlertDialogHeader>
		{/if}
	{/snippet}
</ConfirmDialog>
