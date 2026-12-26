import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.pruthviraj141.save365',
  appName: 'Save365',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_save365',
      iconColor: '#C8286B',
    },
    SystemBars: {
      insetsHandling: 'css',
    },
  },
}

export default config
