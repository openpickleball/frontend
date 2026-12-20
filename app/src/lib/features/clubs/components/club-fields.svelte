<script lang="ts">
	import { TextField } from '#lib/ui/field/index.js';
	import { CLUB_FIELD_MAX, type ClubForm } from '../club-form.svelte.js';
	import {
		CITY_LABEL,
		CLUB_NAME_HINT,
		CLUB_NAME_LABEL,
		NAME_LOCKED,
		REGION_LABEL
	} from '../copy.js';

	/** The name, city and region, for a new club and for a change of one. */
	let {
		form,
		idPrefix,
		nameLocked = false
	}: {
		form: ClubForm;
		/** Each field's id is this and the field's name, such as `club-name`. */
		idPrefix: string;
		/** Only OPEN can change the name, and the field's hint says so. */
		nameLocked?: boolean;
	} = $props();
</script>

<!-- autocomplete off: a browser would offer the player's own address. -->
<TextField
	id={`${idPrefix}-name`}
	name="name"
	label={CLUB_NAME_LABEL}
	autocomplete="off"
	maxlength={CLUB_FIELD_MAX.name}
	required
	readonly={form.busy || nameLocked}
	bind:value={form.values.name}
	error={form.errors.name}
	hint={nameLocked ? NAME_LOCKED : CLUB_NAME_HINT}
/>
<TextField
	id={`${idPrefix}-city`}
	name="city"
	label={CITY_LABEL}
	autocomplete="off"
	maxlength={CLUB_FIELD_MAX.city}
	readonly={form.busy}
	bind:value={form.values.city}
	error={form.errors.city}
/>
<TextField
	id={`${idPrefix}-region`}
	name="region"
	label={REGION_LABEL}
	autocomplete="off"
	maxlength={CLUB_FIELD_MAX.region}
	readonly={form.busy}
	bind:value={form.values.region}
	error={form.errors.region}
/>
