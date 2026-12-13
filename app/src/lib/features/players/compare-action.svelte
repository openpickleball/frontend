<script lang="ts">
	import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';

	/**
	 * "Compare with you" on another player's profile: a link to the compare page, which shows your
	 * record with them. Display only, since the backend decides what either of you may see. It shows
	 * only when you have a player and the profile is not yours, so there is never a link to a page
	 * with nothing to show.
	 */
	let {
		code,
		viewer
	}: {
		/** The profile player's code, as the backend sent it. */
		code: string;
		/** Your own code, or null while it is unknown or when you have no player. */
		viewer: string | null;
	} = $props();
</script>

{#if viewer && viewer !== code}
	<div class="mt-4">
		<Button variant="outline" href={resolve(ROUTES.playerCompare, { code })}>
			<ArrowLeftRightIcon class="size-4" aria-hidden="true" />Compare with you
		</Button>
	</div>
{/if}
