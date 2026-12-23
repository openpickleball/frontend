<script lang="ts">
	import { encode } from 'uqr';

	/**
	 * A QR code drawn as one inline SVG path, so it needs no image and no style attribute (the
	 * content security policy allows neither). Dark modules on a white square with a quiet zone,
	 * in both themes, so any camera can read it.
	 */
	let {
		value,
		label,
		class: className = 'w-48',
		boostEcc = false
	}: {
		value: string;
		/** What a screen reader says it is. */
		label: string;
		/** The width. It never grows past its box. */
		class?: string;
		/** Use the strongest error correction that fits without more modules. */
		boostEcc?: boolean;
	} = $props();

	const qr = $derived(encode(value, { border: 4, boostEcc }));
	const path = $derived.by(() => {
		let d = '';
		qr.data.forEach((row, y) => {
			row.forEach((dark, x) => {
				if (dark) d += `M${x} ${y}h1v1h-1z`;
			});
		});
		return d;
	});
</script>

<svg
	role="img"
	aria-label={label}
	viewBox="0 0 {qr.size} {qr.size}"
	shape-rendering="crispEdges"
	class={['h-auto max-w-full', className]}
>
	<rect width={qr.size} height={qr.size} class="fill-white" />
	<path d={path} class="fill-black" />
</svg>
