<script lang="ts">
	import { MyClubs } from '#lib/features/clubs/index.js';
	import { MyRatings } from '#lib/features/players/index.js';
	import SimpleHome from './simple-home.svelte';

	type Waiting = {
		status: 'loading' | 'ready' | 'error';
		count: number;
		matches: { code: string }[];
	};

	let {
		control,
		ratings
	}: {
		/** The test replaces the Needs you list, as a read again or a `reset()` does. */
		control: { set?: (next: Waiting) => void };
		ratings: MyRatings;
	} = $props();

	// The Needs you list, read once with one match.
	let waiting = $state<Waiting>({
		status: 'ready',
		count: 1,
		matches: [{ code: 'M-TEST-0001' }]
	});

	// svelte-ignore state_referenced_locally
	control.set = (next) => {
		waiting = next;
	};
</script>

<SimpleHome
	{ratings}
	clubs={new MyClubs(async () => [])}
	waiting={waiting as never}
	keptDraft={() => false}
/>
