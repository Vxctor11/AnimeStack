import { api } from './client.js'

// PATCH de preferencias de la cuenta (C-12): { lang?, emailNotifications? } → { user }.
export const PREFERENCES_PATH = '/account/preferences'

export function savePreferences(body) {
  return api(PREFERENCES_PATH, { method: 'PATCH', body })
}
