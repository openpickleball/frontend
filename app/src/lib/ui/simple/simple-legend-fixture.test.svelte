<script lang="ts">
	import { SimpleChoices } from './index.js';

	let when = $state('');
</script>

<!-- A 320px phone with the layout's 20px gutters, in the app's body font and Simple view's text
	size, as on a Simple page. -->
<div
	data-testid="frame"
	class="font-body text-simple"
	style="box-sizing: border-box; width: 320px; padding-inline: 20px"
>
	<SimpleChoices
		legend="Recommendations"
		name="when"
		options={[
			{ value: 'now', label: 'Now' },
			{ value: 'later', label: 'Later' }
		]}
		bind:value={when}
	/>
</div>
