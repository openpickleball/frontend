<script lang="ts">
	let { own, kind, fixing }: { own: string; kind: string; fixing?: unknown } = $props();
</script>

<p>{kind} form for {own}{fixing ? ', fixing' : ''}</p>
