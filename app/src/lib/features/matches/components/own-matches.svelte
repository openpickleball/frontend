<script lang="ts">
	import { untrack } from 'svelte';
	import type { MatchFormat, PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		PlayerDetail,
		PlayerProfile,
		myCode,
		playerTrail,
		type PageOwner,
		type ProfileSection
	} from '#lib/features/players/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { fetcherFor, type StateFilter } from '../filter.js';
	import { MatchListView } from '../list-view.svelte.js';
	import { PAGE_SIZE } from '../services.js';
	import HistoryView from './history-view.svelte';

	/**
	 * Your own match list under your profile header (`/players/{your code}/matches`). The list and the
	 * profile are read at the same time (frontend#865), and the page shows once both are in. Show it
	 * only on your own page and once `myCode` has settled: it reads your list as it opens.
	 */
	let {
		code,
		owner,
		page,
		states,
		format
	}: {
		/** Your code, as the address has it. */
		code: string;
		owner: PageOwner;
		/** The page and the picks from the address, as `HistoryView` takes them. */
		page: number;
		states: StateFilter[];
		format: MatchFormat | null;
	} = $props();

	const list = new MatchListView(
		matchCache,
		fetcherFor(
			() => states,
			() => format
		)
	);
	/** The newest read of the list, settled or not. It never rejects. */
	let reading: Promise<unknown> = Promise.resolve();
	const read = (you: PlayerCode) => (reading = list.load(you, (page - 1) * PAGE_SIZE));

	// Reads again when the player, the page or the picks change. A pre effect, so it runs before
	// `PlayerProfile` is there to read the profile. Leaving, or a sign out, drops what is out.
	const picks = $derived([page, format, ...states].join());
	$effect.pre(() => {
		void picks;
		const you = myCode.status === 'ready' ? myCode.code : null;
		if (!you || session.signOutPending) return;
		untrack(() => void read(you));
		return () => list.cancel();
	});

	// What the page waits for next to the profile. The read is out already, so this starts one only
	// for Try again after both failed. A pick made meanwhile is waited for too.
	const section: ProfileSection = {
		load: async () => {
			if (list.status === 'error' && myCode.code && !session.signOutPending) void read(myCode.code);
			let waited;
			do {
				waited = reading;
				await waited;
			} while (waited !== reading);
		},
		// The effect above drops the list's reads.
		cancel: () => {}
	};
</script>

<PlayerProfile {code} {section} detail={PlayerDetail} pageName="Matches" loadingDelay={250} {owner}>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own: true,
				code,
				name: profile?.displayName ?? null,
				steps: [{ label: 'Matches' }]
			})}
		/>
	{/snippet}
	<HistoryView {page} {states} {format} {list} />
</PlayerProfile>
