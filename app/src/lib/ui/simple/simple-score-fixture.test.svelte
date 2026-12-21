<script lang="ts">
	import { SimpleScoreField } from './index.js';

	let {
		start = ['', ''],
		narrow = false,
		invalid = false
	}: { start?: [string, string]; narrow?: boolean; invalid?: boolean } = $props();

	// svelte-ignore state_referenced_locally
	let yours = $state(start[0]);
	// svelte-ignore state_referenced_locally
	let theirs = $state(start[1]);
</script>

<!-- One game's two scores, in a 320px phone when `narrow`, in the body font and the Simple text
	size a SimplePage root gives its parts. -->
<div
	data-testid="frame"
	class="font-body text-simple wrap-anywhere"
	style={narrow ? 'width: 320px' : 'width: 1280px'}
>
	{#if invalid}<p id="game-error">Game 1: enter both scores.</p>{/if}
	<div class="flex flex-wrap gap-4">
		<SimpleScoreField
			label="Your team"
			name="your team, game 1"
			bind:value={yours}
			maxlength={3}
			invalid={invalid && yours === ''}
			describedBy={invalid ? 'game-error' : undefined}
		/>
		<SimpleScoreField
			label="Other team"
			name="other team, game 1"
			bind:value={theirs}
			maxlength={3}
			invalid={invalid && theirs === ''}
			describedBy={invalid ? 'game-error' : undefined}
		/>
	</div>
	<output data-testid="values">{yours}|{theirs}</output>
</div>
