<script lang="ts">
	import { MyClubs } from '#lib/features/clubs/index.js';
	import { MyRatings } from '#lib/features/players/index.js';
	import SimpleHome from './simple-home.svelte';

	let {
		control,
		ratings
	}: {
		/** The test sets the Needs you list's status, as a read again does: loading, then ready. */
		control: { set?: (status: 'loading' | 'ready' | 'error') => void };
		ratings: MyRatings;
	} = $props();

	// The Needs you list, read once with one match. A read again keeps the match while it loads,
	// as `NeedsYouView` does.
	let waiting = $state({
		status: 'ready' as 'loading' | 'ready' | 'error',
		count: 1,
		matches: [{ code: 'M-TEST-0001' }]
	});

	// svelte-ignore state_referenced_locally
	control.set = (status) => {
		waiting = { ...waiting, status };
	};
</script>

<SimpleHome
	{ratings}
	clubs={new MyClubs(async () => [])}
	waiting={waiting as never}
	keptDraft={() => false}
/>
