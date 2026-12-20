<script lang="ts">
	import BellIcon from '@lucide/svelte/icons/bell';
	import { SimpleButton, SimpleChoices } from './index.js';

	let format = $state('doubles');
</script>

<!-- A 320px phone, in the app's body font (app.html sets it on the body), with the text size and
	wrapping a SimplePage root gives its parts. -->
<div data-testid="frame" class="font-body text-simple wrap-anywhere" style="width: 320px">
	<SimpleChoices
		legend="What did you play?"
		name="format"
		options={[
			{ value: 'singles', label: 'Singles' },
			{ value: 'doubles', label: 'Doubles' }
		]}
		bind:value={format}
	/>
	<SimpleButton icon={BellIcon}>Notifications</SimpleButton>
</div>
