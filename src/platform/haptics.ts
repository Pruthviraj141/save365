import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

export async function triggerSaveHaptic(enabled: boolean): Promise<void> {
  if (!enabled || !Capacitor.isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Native haptic failure must never invalidate saved money.
  }
}

export async function triggerCompleteAllHaptic(enabled: boolean): Promise<void> {
  if (!enabled || !Capacitor.isNativePlatform()) return
  try {
    await Haptics.notification({ type: NotificationType.Success })
  } catch {
    // Ignore haptic errors.
  }
}

