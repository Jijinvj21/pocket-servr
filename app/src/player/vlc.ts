import type { VLCPlayer as VLCPlayerComponent } from 'react-native-vlc-media-player';

// The package's index also loads its bundled control UI, which uses React Native APIs that
// no longer exist; load only the bare player view.
export const VLCPlayer: typeof VLCPlayerComponent = require('react-native-vlc-media-player/VLCPlayer').default;
