import { useState } from 'react'
import { useI18n } from '../i18n'
import { standalone } from '../lib/install'
import { useOnline } from '../lib/offline'
import { enablePush, usePush } from '../lib/push'
import { useSession } from '../lib/session'
import { Icon } from './Icon'

const ASKED = 'fin.pushAsked'
const asked = () => { try { return localStorage.getItem(ASKED) === '1' } catch { return true } }
const onPhone = () => standalone() || window.matchMedia('(pointer: coarse)').matches

/** Phones: offer alerts once, on top of the page. Closing it is final; Settings keeps the switch (and so doesn't show this). */
export function PushPrompt() {
  const { t } = useI18n()
  const { user, toast } = useSession()
  const state = usePush()
  const online = useOnline()
  const [hidden, setHidden] = useState(() => asked() || !onPhone())
  if (hidden || !online || !user || (state !== 'off' && state !== 'install')) return null

  const close = () => {
    try { localStorage.setItem(ASKED, '1') } catch { /* private mode */ }
    setHidden(true)
  }
  const enable = () => enablePush(user.id).then(close).catch(() => toast(t('error')))

  return (
    <div className="push-bar" role="region" aria-label={t('notifications')}>
      <Icon name="bell" />
      <span>{t(state === 'install' ? 'pushInstall' : 'pushAsk')}</span>
      {state === 'off' && <button type="button" className="btn sm" onClick={enable}>{t('pushEnable')}</button>}
      <button type="button" className="icon-btn sm" aria-label={t('close')} title={t('close')} onClick={close}><Icon name="close" /></button>
    </div>
  )
}
