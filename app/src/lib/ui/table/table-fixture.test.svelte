<script lang="ts">
	import {
		Table,
		TableBody,
		TableCaption,
		TableCell,
		TableFooter,
		TableHead,
		TableHeader,
		TableRow
	} from './index.js';

	let { region }: { region?: string } = $props();
</script>

<Table {region}>
	<TableCaption>Made-up rows</TableCaption>
	<TableHeader>
		<TableRow><TableHead>Row</TableHead></TableRow>
	</TableHeader>
	<TableBody>
		<TableRow><TableCell>2</TableCell></TableRow>
	</TableBody>
	<TableFooter>
		<TableRow><TableCell>1 row</TableCell></TableRow>
	</TableFooter>
</Table>
