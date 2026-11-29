import { Alert } from 'react-native';
import { useSession } from './session';

export function confirmDisconnect() {
  Alert.alert('Disconnect?', 'You can join again by scanning the host’s code.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: () => useSession.getState().disconnect() },
  ]);
}
