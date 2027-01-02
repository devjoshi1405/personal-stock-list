import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stockbill.app',
  appName: 'Stock Bill',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#f6f5f1',
    allowMixedContent: false,
  },
};

export default config;
