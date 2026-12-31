<script lang="ts">
	import PictureSection from './picture-section.svelte';
	import type { ProfileStore } from './profile-store.svelte.js';

	/**
	 * Profile details' "Profile picture" section. It shows only when the player has a picture or the
	 * backend says they may add one, so nothing shows while pictures are off.
	 */
	let { store }: { store: ProfileStore } = $props();
</script>

{#if store.profile}
	<PictureSection
		title="Profile picture"
		name={store.profile.displayName}
		picture={store.picture}
		mayUpload={store.profile.pictureUploadAllowed}
		busy={store.pictureBusy}
		error={store.pictureError}
		onupload={async (file) => ((await store.uploadPicture(file)) ? 'saved' : 'retry')}
		onremove={() => store.removePicture()}
		onclear={() => store.clearPictureError()}
		confirm={{ title: 'Remove your picture?', text: 'Your initials will show in its place.' }}
		addId="profile-picture-add"
	/>
{/if}
