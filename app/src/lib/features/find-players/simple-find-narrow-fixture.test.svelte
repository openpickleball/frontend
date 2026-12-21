<script lang="ts">
	import { buildCode, type PlayerCode } from '#lib/domain/index.js';
	import type { SearchResult } from './search.js';
	import SimpleFindPlayer from './simple-find-player.svelte';

	// A made-up player with a long name and place, so the result has to wrap.
	const found: SearchResult = {
		ok: true,
		items: [
			{
				code: buildCode('player', 'KQ3M7XW') as PlayerCode,
				name: 'Maximiliana Wolfeschlegelsteinhausen-Bergdorff',
				city: 'Llanfairpwllgwyngyllgogerychwyrndrobwll',
				region: 'Ostrevain',
				ratings: [
					{ format: 'doubles', value: 3.4, reliabilityLevel: 'reliable', demonstration: true }
				]
			}
		]
	};
</script>

<!-- A 320px phone, in the app's body font, as the Simple layout gives a Simple page. -->
<div data-testid="frame" class="font-body" style="width: 320px">
	<SimpleFindPlayer
		query="maximiliana"
		onsearch={() => {}}
		search={async () => found}
		lookup={async () => found}
	/>
</div>
