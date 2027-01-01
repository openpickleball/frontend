<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import { loadFailedText } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { ListUnread } from '#lib/features/organizer/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { HOME_CLUB, YOUR_CLUBS } from '../copy.js';
	import type { MyClubs } from '../my-clubs.svelte.js';
	import ClubRow from './club-row.svelte';

	/**
	 * The last section of your own Home: the clubs you are in, in the order sent. Nothing at all
	 * with no club, and never on a player's page. The page loads the clubs and waits for them.
	 */
	let {
		clubs,
		onnone
	}: {
		clubs: MyClubs;
		/** Try again found no clubs, so this is gone: put focus on the page's title. */
		onnone: () => void;
	} = $props();

	let section = $state<HTMLElement | null>(null);

	// Focus moves only for an answer that this page still shows.
	let answered = false;
	let gone = false;
	onDestroy(() => (gone = true));

	async function read() {
		answered = false;
		answered = await clubs.retry();
	}

	/** The message and its button are gone. Focus that the player moved meanwhile stays there. */
	function retried() {
		const focused = document.activeElement;
		if (gone || !answered || (focused && focused !== document.body)) return;
		if (section) section.focus();
		else onnone();
	}
</script>

{#if clubs.status === 'error' || clubs.clubs.length > 0}
	<Section title={YOUR_CLUBS} bind:ref={section} tabindex={-1} class="outline-none">
		{#if clubs.status === 'error'}
			<ListUnread
				message={loadFailedText(clubs.errorKind, 'your clubs')}
				held={clubs.held}
				{read}
				onretried={retried}
			/>
		{:else}
			<ItemGroup>
				{#each clubs.clubs as club (club.club)}
					<ClubRow
						{club}
						href={resolve(ROUTES.club, { code: club.club })}
						note={club.home_club ? HOME_CLUB : undefined}
					/>
				{/each}
			</ItemGroup>
		{/if}
	</Section>
{/if}
