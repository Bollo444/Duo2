import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android shell for DuoConnect.
 *
 * The app loads the production origin directly instead of bundling the SPA:
 * the server authenticates with an httpOnly, SameSite=Strict session cookie, so
 * the page and the API must share an origin. Loading `https://localhost` from a
 * bundled copy would make every API call cross-site and break sign-in.
 */
const PRODUCTION_URL = 'https://duo2.decouvertquatrieme.online';

const config: CapacitorConfig = {
  appId: 'online.decouvertquatrieme.duo2',
  appName: 'DuoConnect',
  webDir: 'dist',
  server: {
    url: PRODUCTION_URL,
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: ['duo2.decouvertquatrieme.online'],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
