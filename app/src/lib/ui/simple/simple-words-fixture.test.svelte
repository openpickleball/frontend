<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house';
	import { SimpleButton, SimpleChoices } from './index.js';

	let format = $state('doubles');
</script>

<!-- A 320px phone with the layout's 20px gutters, in the app's body font (app.html sets it on
	the body), with the text size and wrapping a SimplePage root gives its parts, and the labels
	Simple pages use. -->
<div
	data-testid="frame"
	class="font-body text-simple wrap-anywhere"
	style="box-sizing: border-box; width: 320px; padding-inline: 20px"
>
	<SimpleButton href="/" icon={HouseIcon}>Back to Home</SimpleButton>
	<SimpleButton>Use the standard view</SimpleButton>
	<SimpleChoices
		legend="What did you play?"
		name="format"
		options={[
			{ value: 'singles', label: 'Singles' },
			{ value: 'doubles', label: 'Doubles' }
		]}
		bind:value={format}
	/>
</div>
