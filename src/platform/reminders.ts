import { Capacitor } from '@capacitor/core'
import {
  LocalNotifications,
  type PermissionStatus,
} from '@capacitor/local-notifications'
import { isValidReminderTime } from '@/domain/ledger'

export const REMINDER_CHANNEL_ID = 'save365-daily'
export const DAILY_REMINDER_ID = 36501
export const TEST_REMINDER_ID = 36502

export interface ReminderSyncState {
  enabled: boolean
  time: string
  isComplete: boolean
  hasSavedToday: boolean
}

export type ReminderResult = {
  ok: boolean
  permission: 'granted' | 'denied' | 'prompt' | 'unsupported'
  message?: string
}

function parseTime(time: string): { hour: number; minute: number } {
  if (!isValidReminderTime(time)) return { hour: 8, minute: 0 }
  const [h, m] = time.split(':')
  return { hour: Number(h), minute: Number(m) }
}

async function ensureChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return
  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: 'Daily reminder',
    description: 'Neutral daily reminder to choose any unmarked amount.',
    importance: 4,
    visibility: 0, // VISIBILITY_PRIVATE — no lock-screen details
  })
}

export async function checkReminderPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted'
      if (Notification.permission === 'denied') return 'denied'
      return 'prompt'
    }
    return 'unsupported'
  }
  try {
    const status: PermissionStatus = await LocalNotifications.checkPermissions()
    if (status.display === 'granted') return 'granted'
    if (status.display === 'denied') return 'denied'
    return 'prompt'
  } catch {
    return 'unsupported'
  }
}

export async function requestReminderPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const res = await Notification.requestPermission()
        if (res === 'granted') return 'granted'
        if (res === 'denied') return 'denied'
        return 'prompt'
      } catch {
        return 'unsupported'
      }
    }
    return 'unsupported'
  }
  try {
    const status: PermissionStatus =
      await LocalNotifications.requestPermissions()
    if (status.display === 'granted') return 'granted'
    if (status.display === 'denied') return 'denied'
    return 'prompt'
  } catch {
    return 'unsupported'
  }
}

export async function cancelDailyReminder(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_REMINDER_ID }],
    })
  } catch {
    // Ignore cancel errors if nothing is scheduled.
  }
}

/**
 * Reconciles the single OS-managed daily recurring reminder.
 * Uses inexact scheduling (isExactNotification: false) so we never require
 * SCHEDULE_EXACT_ALARM privilege for a routine daily habit.
 *
 * When all 100 blocks are complete, future reminders are suppressed.
 * When removed/reset, the next sync restores eligibility automatically.
 */
export async function syncDailyReminder(
  state: ReminderSyncState,
  requestPermissionIfNeeded = false,
): Promise<ReminderResult> {
  if (!Capacitor.isNativePlatform()) {
    let permission = await checkReminderPermission()
    if (state.enabled && requestPermissionIfNeeded && permission === 'prompt') {
      permission = await requestReminderPermission()
    }
    return {
      ok: true,
      permission,
      message: state.enabled
        ? `Daily reminder saved for ${state.time}. OS background scheduling runs on the Android app.`
        : undefined,
    }
  }

  try {
    if (!state.enabled || state.isComplete) {
      await cancelDailyReminder()
      return {
        ok: true,
        permission: await checkReminderPermission(),
      }
    }

    let permission = await checkReminderPermission()
    if (permission !== 'granted' && requestPermissionIfNeeded) {
      permission = await requestReminderPermission()
    }
    if (permission !== 'granted') {
      await cancelDailyReminder()
      return {
        ok: false,
        permission,
        message:
          'Notification permission is off. Enable it in Android settings to receive reminders.',
      }
    }

    await ensureChannel()
    await cancelDailyReminder()

    const { hour, minute } = parseTime(state.time)
    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_REMINDER_ID,
          title: 'Save365 · Morning check-in',
          body: 'Good morning! Pick any unmarked amount for today.',
          largeBody:
            'Open your Sakura board and mark whichever ₹20–₹2,000 block fits today.',
          summaryText: 'Daily saving reminder',
          channelId: REMINDER_CHANNEL_ID,
          smallIcon: 'ic_stat_save365',
          iconColor: '#FF2D55',
          autoCancel: true,
          isExactNotification: false,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    })

    return { ok: true, permission: 'granted' }
  } catch (err) {
    return {
      ok: false,
      permission: await checkReminderPermission(),
      message:
        err instanceof Error
          ? err.message
          : 'Could not update the reminder schedule.',
    }
  }
}

export async function sendTestReminder(): Promise<ReminderResult> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      let permission = await checkReminderPermission()
      if (permission === 'prompt') {
        permission = await requestReminderPermission()
      }
      if (permission === 'granted') {
        new Notification('Save365 · Morning check-in', {
          body: 'Good morning! Pick any unmarked amount for today.',
          icon: '/favicon.svg',
        })
        return {
          ok: true,
          permission: 'granted',
          message: 'Preview notification sent: "Good morning! Pick any unmarked amount for today."',
        }
      }
      return {
        ok: false,
        permission,
        message:
          'Browser notifications are blocked. Allow them in site settings or test on Android.',
      }
    }
    return {
      ok: true,
      permission: 'unsupported',
      message: 'Preview: "Save365 — Pick any unmarked amount for today."',
    }
  }
  try {
    let permission = await checkReminderPermission()
    if (permission !== 'granted') {
      permission = await requestReminderPermission()
    }
    if (permission !== 'granted') {
      return {
        ok: false,
        permission,
        message: 'Allow notifications in Android settings to test reminders.',
      }
    }
    await ensureChannel()
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_REMINDER_ID,
          title: 'Save365 · Morning check-in',
          body: 'Good morning! Pick any unmarked amount for today.',
          largeBody:
            'Open your board and mark whichever ₹20–₹2,000 block fits today.',
          summaryText: 'Daily saving reminder',
          channelId: REMINDER_CHANNEL_ID,
          smallIcon: 'ic_stat_save365',
          iconColor: '#FF2D55',
          autoCancel: true,
          isExactNotification: false,
          schedule: { at: new Date(Date.now() + 2000) },
        },
      ],
    })
    return {
      ok: true,
      permission: 'granted',
      message: 'Test notification will arrive in 2 seconds.',
    }
  } catch (err) {
    return {
      ok: false,
      permission: await checkReminderPermission(),
      message:
        err instanceof Error ? err.message : 'Unable to send test reminder.',
    }
  }
}

export async function registerReminderTapListener(
  onTap: () => void,
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => {}
  const handle = await LocalNotifications.addListener(
    'localNotificationActionPerformed',
    () => {
      onTap()
    },
  )
  return () => {
    void handle.remove()
  }
}
