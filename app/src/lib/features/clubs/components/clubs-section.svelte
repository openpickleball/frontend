<script lang="ts">
	import { resolve } from '$app/paths';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { ROUTES } from '#lib/domain/index.js';
	import { loadClubs, session } from '#lib/features/auth/index.js';
	import { ListUnread } from '#lib/features/organizer/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		CLUBS_EMPTY_TEXT,
		CLUBS_EMPTY_TITLE,
		CLUBS_ERROR,
		CLUBS_LOADING,
		CLUBS_TITLE,
		CREATE_CLUB
	} from '../copy.js';
	import ClubRow from './club-row.svelte';

	/** The last section of Organize: the clubs the account is an admin of. Display only. */
	let content = $state<HTMLDivElement | null>(null);

	/** The read failed, or the updated terms held it and the app has none. */
	const unread = $derived(session.clubsFailed || (session.clubs === null && session.clubsHeld));
	const clubs = $derived(
		session.clubs?.toSorted((a, b) => a.name.localeCompare(b.name, 'en')) ?? null
	);
</script>

<Section title={CLUBS_TITLE}>
	<div bind:this={content} tabindex="-1" class="grid gap-8 outline-none">
		{#if unread}
			<ListUnread
				message={CLUBS_ERROR}
				held={!session.clubsFailed}
				read={loadClubs}
				onretried={() => content?.focus()}
			/>
		{:else if clubs === null}
			<LoadingState label={CLUBS_LOADING} variant="list" />
		{:else if clubs.length === 0}
			<Empty>
				<EmptyHeader>
					<EmptyTitle>{CLUBS_EMPTY_TITLE}</EmptyTitle>
					<EmptyDescription>{CLUBS_EMPTY_TEXT}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		{/if}
		{#if clubs && clubs.length > 0}
			<ItemGroup>
				{#each clubs as club (club.club)}
					<ClubRow {club} href={resolve(ROUTES.clubManage, { code: club.club })} />
				{/each}
			</ItemGroup>
		{/if}
		<div>
			<Button variant="outline" href={resolve(ROUTES.clubNew)}>
				<PlusIcon aria-hidden="true" />
				{CREATE_CLUB}
			</Button>
		</div>
	</div>
</Section>
