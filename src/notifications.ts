// Daily reminder (0008 §6). The Android app schedules it on the phone. A web app can't
// fire a notification at a set time while closed, so the web version only saves the choice.
import { t } from './i18n'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

export type NotifyResult = 'granted' | 'denied' | 'unsupported'

/** Local time of the reminder, on the 24-hour clock. */
const REMINDER_HOUR = 20
const REMINDER_MINUTE = 0
/** One fixed id, so scheduling again replaces the reminder instead of adding a second. */
const REMINDER_ID = 1

export const remindersOnDevice = () => Capacitor.isNativePlatform()

export const notificationsSupported = () => remindersOnDevice() || typeof Notification !== 'undefined'

/** Ask for permission. Call only from a user action (a click on the toggle). */
export async function requestNotifications(): Promise<NotifyResult> {
  if (remindersOnDevice()) {
    try { return (await LocalNotifications.requestPermissions()).display === 'granted' ? 'granted' : 'denied' } catch { return 'denied' }
  }
  if (!notificationsSupported()) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try { return (await Notification.requestPermission()) === 'granted' ? 'granted' : 'denied' } catch { return 'denied' }
}

/**
 * Make the phone's schedule match the saved setting. Never prompts: a setting that arrived by sync
 * or restore stays silent until the person allows notifications on this phone.
 */
export async function syncDailyReminder(enabled: boolean): Promise<void> {
  if (!remindersOnDevice()) return
  if (!enabled || (await LocalNotifications.checkPermissions()).display !== 'granted') {
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] })
    return
  }
  await LocalNotifications.schedule({
    notifications: [{
      id: REMINDER_ID,
      title: t('app_name'),
      body: t('reminder_body'),
      schedule: { on: { hour: REMINDER_HOUR, minute: REMINDER_MINUTE }, allowWhileIdle: true },
    }],
  })
}
