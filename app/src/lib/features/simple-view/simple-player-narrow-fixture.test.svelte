<script lang="ts">
	import SimplePlayerView from './simple-player-view.svelte';
	import { BOTH, owner } from './testing/simple-player.js';

	// A made-up player with a long name and place, so the page has to wrap.
	const deps = {
		fetchProfile: async () => ({
			code: 'P-4RWN-8TQ3',
			displayName: 'Maximiliana Wolfeschlegelsteinhausen-Bergdorff',
			city: 'Llanfairpwllgwyngyllgogerychwyrndrobwll',
			region: 'Ostrevain',
			genderDivision: null,
			age: null,
			picture: null
		}),
		fetchRatings: async () => BOTH as never,
		engineVersion: async () => null
	};
</script>

<!-- A 320px phone, in the app's body font, as the Simple layout gives a Simple page. -->
<div data-testid="frame" class="font-body" style="width: 320px">
	<SimplePlayerView code="P-4RWN-8TQ3" owner={owner()} {deps} />
</div>
