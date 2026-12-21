<script lang="ts">
	import { buildCode, type PlayerCode } from '#lib/domain/index.js';
	import type { SearchResult } from './search.js';
	import SimpleFindPlayer from './simple-find-player.svelte';

	// A made-up player with a new Doubles rating, so the ring has empty parts.
	const found: SearchResult = {
		ok: true,
		items: [
			{
				code: buildCode('player', 'KQ3M7XW') as PlayerCode,
				name: 'Tamsin Vale',
				city: 'Plinthaven',
				region: 'Ostrevain',
				ratings: [{ format: 'doubles', value: 3.4, reliabilityLevel: 'new', demonstration: true }]
			}
		]
	};
</script>

<SimpleFindPlayer
	query="tamsin"
	onsearch={() => {}}
	search={async () => found}
	lookup={async () => found}
/>
