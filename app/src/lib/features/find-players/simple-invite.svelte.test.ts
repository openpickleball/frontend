import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the buttons need the app styles
import SimpleInvite from './simple-invite.svelte';
import { inviteCases } from './testing/invite-cases.js';

inviteCases(SimpleInvite);
