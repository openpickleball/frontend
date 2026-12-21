<script lang="ts">
	import { SimpleGames } from './index.js';

	let {
		start = [{ a: '', b: '' }],
		errors = {},
		max = 3
	}: {
		start?: { a: string; b: string }[];
		errors?: Record<number, string>;
		max?: number;
	} = $props();

	// svelte-ignore state_referenced_locally
	let games = $state(start.map((game) => ({ ...game })));
</script>

<!-- The games editor with made-up labels, an error per game and a limit of `max` games. -->
<div class="font-body text-simple">
	<SimpleGames
		bind:games
		labels={{ a: 'Your team', b: 'Other team' }}
		errorOf={(index) => errors[index]}
		maxlength={3}
		canAdd={games.length < max}
		canRemove={games.length > 1}
		onadd={() => games.push({ a: '', b: '' })}
		onremove={(index) => games.splice(index, 1)}
	/>
	<output data-testid="values">{games.map((game) => `${game.a}-${game.b}`).join(',')}</output>
</div>
