import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the buttons need the app styles
import InviteFriend from './invite-friend.svelte';
import { inviteCases } from './testing/invite-cases.js';

inviteCases(InviteFriend);
