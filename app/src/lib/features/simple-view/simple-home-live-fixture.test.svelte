<script lang="ts">
	import { MyClubs } from '#lib/features/clubs/index.js';
	import { MyRatings } from '#lib/features/players/index.js';
	import SimpleHome from './simple-home.svelte';

	let {
		control,
		ratings
	}: {
		/** The test calls `arrive` to have the Needs you list answer with one match. */
		control: { arrive?: () => void };
		ratings: MyRatings;
	} = $props();

	// The Needs you list, still loading when the page opens, as on a slow connection.
	let waiting = $state({
		status: 'loading' as 'loading' | 'ready' | 'error',
		count: 0,
		matches: [] as { code: string }[]
	});

	// The test's handle on the list. Only set once, when the fixture opens.
	// svelte-ignore state_referenced_locally
	control.arrive = () => {
		waiting = { status: 'ready', count: 1, matches: [{ code: 'M-TEST-0001' }] };
	};
</script>

<SimpleHome
	{ratings}
	clubs={new MyClubs(async () => [])}
	waiting={waiting as never}
	keptDraft={() => false}
/>
