// react-native-vector-icons comes in with react-native-vlc-media-player for its bundled
// controls, which this app does not use (we import only the bare player), so do not link it.
module.exports = {
  dependencies: {
    'react-native-vector-icons': { platforms: { android: null, ios: null } },
  },
};
