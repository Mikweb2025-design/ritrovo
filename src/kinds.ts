import { t } from './nc'
import type { Moment } from './types'

export const KIND: Record<Moment['kind'], [string, () => string]> = { decision: ['decide', () => t('Decision')], task: ['check', () => t('Task')], question: ['question', () => t('Open question')], note: ['edit', () => t('Note')] }
export const kindOf = (k: Moment['kind']) => ({ icon: KIND[k][0], label: KIND[k][1]() })
