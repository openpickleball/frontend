<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import MailIcon from '@lucide/svelte/icons/mail';
	import { LEVEL_MEANINGS } from '#lib/features/players/index.js';
	import { DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';
	import { HELP_EMAIL, HELP_LINKS } from '#lib/ui/help.js';
	import { ReliabilityMeter, type ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
	import { SimpleButton, SimplePage } from '#lib/ui/simple/index.js';
	import UseStandardView from './use-standard-view.svelte';

	const writeHref = HELP_LINKS.find((link) => link.subject === 'Player help')?.href ?? '';
	const LEVELS: readonly ReliabilityLevel[] = ['new', 'building', 'reliable'];
</script>

<!-- Get help in Simple view (frontend#763): the address, two ways to use it, then questions. -->
<SimplePage title="Get help">
	<div class="grid gap-2">
		<p>Write to the OPEN team at this email address:</p>
		<p class="text-3xl font-semibold text-secondary">{HELP_EMAIL}</p>
	</div>

	<div class="grid gap-4">
		<SimpleButton variant="filled" icon={MailIcon} href={writeHref}>
			Write an email to OPEN
		</SimpleButton>
		<SimpleButton icon={CopyIcon}>Copy the email address</SimpleButton>
	</div>

	<section class="grid gap-8" aria-labelledby="simple-help-questions">
		<h2 id="simple-help-questions" class="text-2xl font-semibold">Common questions</h2>

		<div class="grid gap-4">
			<h3 class="font-semibold">How do I go back to the standard view?</h3>
			<p class="max-w-md">
				Choose Use the standard view, here or at the bottom of Home. Nothing you saved changes. You
				can turn Simple view on again in Settings.
			</p>
			<UseStandardView />
		</div>

		<div class="grid gap-4">
			<h3 class="font-semibold">Why does my rating say Demonstration?</h3>
			<p class="max-w-md">No OPEN rating is live yet. {DEMONSTRATION_TEXT}</p>
		</div>

		<div class="grid gap-4">
			<h3 class="font-semibold">What do New, Building and Reliable mean?</h3>
			<p class="max-w-md">
				They say how settled a rating is, and how much varied play it rests on.
			</p>
			<ul class="grid gap-4">
				{#each LEVELS as level (level)}
					<li class="grid gap-2">
						<ReliabilityMeter {level} class="text-simple text-secondary" />
						<p class="max-w-md text-muted">{LEVEL_MEANINGS[level]}</p>
					</li>
				{/each}
			</ul>
		</div>
	</section>
</SimplePage>
