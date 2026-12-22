<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		SignupForm,
		goAfterSignIn,
		inviteNext,
		keepAuthorizeNext
	} from '#lib/features/auth/index.js';
</script>

<SignupForm
	onsuccess={() => void goAfterSignIn(page.url.searchParams)}
	loginHref={browser ? keepAuthorizeNext(resolve(ROUTES.login), page.url.searchParams) : undefined}
	next={browser ? page.url.searchParams.get('next') : null}
	invited={browser && inviteNext(page.url.searchParams.get('next')) !== null}
/>
