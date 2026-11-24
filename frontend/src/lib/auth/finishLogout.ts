import { logout } from '@/lib/features/auth/authSlice';
import { disconnectSocket } from '@/lib/hooks/useSocket';
import type { AppDispatch } from '@/lib/store';

/**
 * Ends the session in this tab after the server has been asked to sign out
 * (whether or not that request succeeded): closes the live chat connection,
 * wipes all cached data, and loads the page fresh so nothing from the old
 * account stays in memory for the next person who signs in.
 */
export const finishLogout = (dispatch: AppDispatch, to = '/') => {
  disconnectSocket();
  dispatch(logout());
  window.location.replace(to);
};
