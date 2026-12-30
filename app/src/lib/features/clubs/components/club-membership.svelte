<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import type { ClubView } from '../club-view.svelte.js';
	import {
		JOIN,
		JOIN_NEEDS_PROFILE,
		LEAVE,
		REMOVE_HOME_CLUB,
		SET_HOME_CLUB,
		unlistedNote
	} from '../copy.js';
	import type { Membership } from '../membership.svelte.js';
	import MembershipDialog from './membership-dialog.svelte';

	/**
	 * Join, or Leave and the home club for a member, first in the page's row of buttons, with what the
	 * last change did under it. The backend says whether the player is a member (`is_member`), never
	 * the list, because a member can be missing from it.
	 */
	let {
		view,
		membership,
		titleId,
		row
	}: {
		view: ClubView;
		membership: Membership;
		/** The page's title, which takes focus when a change left no button. */
		titleId: string;
		/** The row, which puts these buttons before its own. */
		row: Snippet<[Snippet]>;
	} = $props();

	let first = $state<HTMLElement | null>(null);
	let home = $state<HTMLElement | null>(null);

	const club = $derived(view.club);
	const member = $derived(club?.is_member === true);
	const down = $derived(club?.taken_down === true);
	const note = $derived(member && !down ? unlistedNote(view.settings) : null);

	/** The button that asked, or the one in its place. */
	async function focusBack() {
		const asked = membership.ask?.kind;
		membership.closed();
		await tick();
		const target = asked === 'home' ? (home ?? first) : first;
		(target ?? document.getElementById(titleId))?.focus();
	}

	/** Focus stays on the button, whose words change, unless the button went. */
	async function changeHome() {
		await membership.home();
		await tick();
		if (membership.open || document.activeElement !== document.body) return;
		(home ?? first ?? document.getElementById(titleId))?.focus();
	}
</script>

{#snippet of(name: string)}<span class="sr-only">{name}</span>{/snippet}

{#snippet buttons()}
	{#if club}
		{#if member || (!down && !view.noPlayer)}
			<!-- One button, so focus stays on it when Join becomes Leave. -->
			<Button
				bind:ref={first}
				variant={member ? 'outline' : 'default'}
				aria-disabled={membership.busy}
				onclick={() => (member ? membership.leave() : membership.join())}
			>
				<span>{member ? LEAVE : JOIN}{@render of(` ${club.name}`)}</span>
			</Button>
		{:else if !down}
			<Button variant="outline" href={resolve(ROUTES.profileDetails)}>{JOIN_NEEDS_PROFILE}</Button>
		{/if}
		{#if member && !down && view.homeClub !== undefined}
			{const busy = $derived(membership.busy && !membership.open)}
			<Button
				bind:ref={home}
				variant="outline"
				aria-disabled={membership.busy}
				aria-busy={busy}
				onclick={() => void changeHome()}
			>
				{#if busy}<Spinner />{/if}
				<span>
					{view.isHome ? REMOVE_HOME_CLUB : SET_HOME_CLUB}{@render of(` (${club.name})`)}
				</span>
			</Button>
		{/if}
	{/if}
{/snippet}

<div class="relative grid gap-4">
	{@render row(buttons)}
	{#if membership.problem}
		<p role="alert" class="max-w-md text-sm text-danger">{membership.problem}</p>
	{/if}
	<!-- Here from the start, so a screen reader hears what is put in it. Out of the flow while empty. -->
	<p
		role="status"
		data-testid="membership-status"
		class="max-w-md wrap-anywhere text-secondary empty:absolute"
	>
		{#if membership.said}{membership.said}{/if}
	</p>
	{#if note}
		<p class="max-w-md text-muted">{note}</p>
	{/if}
</div>

<MembershipDialog {membership} onclosed={() => void focusBack()} />
