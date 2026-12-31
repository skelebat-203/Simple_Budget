import { t } from '../i18n'
import { nameLabel } from '../i18n/names'

/** Message shown (banner and live region) when Charity purchases move to Miscellaneous (0009 §6). */
export const charityMovedText = (count: number) =>
  count === 1
    ? t('charity_moved_one', nameLabel('Charity'), nameLabel('Miscellaneous'))
    : t('charity_moved_many', count, nameLabel('Miscellaneous'), nameLabel('Charity'))
