import { Alert } from 'react-native';
import { api } from './api';
import { useSession } from './session';

/** Host: end the session for everyone (PIN deleted). Member: log out this device. */
export function confirmSignOut(owner: boolean) {
  Alert.alert(
    owner ? 'End the session?' : 'Log out?',
    owner ? 'Everyone is logged out and the PIN is deleted. You can start a new session with a new PIN.' : 'You can join again with the PIN.',
    [{ text: 'Cancel', style: 'cancel' }, {
      text: owner ? 'End session' : 'Log out', style: 'destructive',
      onPress: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); useSession.getState().signOut(); },
    }],
  );
}
