<script lang="ts">
	import SimpleViewNote from './simple-view-note.svelte';
</script>

<!-- Home as the note sees it: the main area, the note, then the page title. -->
<main id="main">
	<SimpleViewNote />
	<h1 id="player-title" tabindex="-1">Tamsin Vale</h1>
</main>
