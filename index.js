/**
 * Link2LastOpenPage entry point.
 */
import {AppRegistry, DeviceEventEmitter, Image} from 'react-native';
import App from './App';
import {name as appName} from './app.json';
import {PluginManager} from 'sn-plugin-lib';
import {startLastPageRuntime} from './src/lastPageRuntime';

AppRegistry.registerComponent(appName, () => App);
PluginManager.init();

// Lasso toolbar entry — NOTE files only.
PluginManager.registerButton(2, ['NOTE'], {
  id: 202,
  name: 'Link2LastOpenPage',
  icon: Image.resolveAssetSource(require('./assets/icon.png')).uri,
  editDataTypes: [0, 1, 2, 3, 4, 5],
  showType: 1,
});

// Register at module scope so the listener remains alive after the picker closes.
startLastPageRuntime();

// The PluginHost can keep the React view mounted between invocations. Emit a
// fresh-session event every time the lasso plugin button is pressed so the UI
// clears the previous destination and captures the new lasso selection.
PluginManager.registerButtonListener({
  onButtonPress: (event) => {
    if (event?.id === 202) {
      DeviceEventEmitter.emit('Link2LastOpenPage:open', Date.now());
    }
  },
});
