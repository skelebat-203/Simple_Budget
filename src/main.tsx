// The words are loaded first, in the phone's language, because other modules read them as they load.
import { loadStrings } from './i18n'

void loadStrings().then(() => import('./start'))
