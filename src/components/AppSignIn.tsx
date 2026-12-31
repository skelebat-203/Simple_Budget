import { t } from '../i18n'
import { useState } from 'react'
import { Button } from './ui'
import { plainError } from './syncActions'
import { accessToken, pickSpreadsheet, redirectResult, signInRedirect, tokenDetails } from '../storage/sync/googleSheets'
import { returnUrl, type HandoffRequest } from '../storage/sync/handoff'

/** The web version's page while it signs in for the Android app (see storage/sync/handoff.ts). */
export function AppSignIn({ request }: { request: HandoffRequest }) {
  const [arrival] = useState(() => redirectResult())
  const [link, setLink] = useState('')
  const [error, setError] = useState(arrival?.error ?? '')
  const signedIn = !!accessToken()

  async function finish() {
    setError('')
    try {
      const sheetId = request.pick ? await pickSpreadsheet() : undefined
      if (sheetId === null) return
      setLink(await returnUrl(request, { ...tokenDetails()!, sheetId }))
    } catch (e) { setError(plainError(e)) }
  }

  return (
    <main className="main">
      <h1 className="title">{t('app_sign_title')}</h1>
      <p className="help">{t('app_sign_help')}</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {link ? <a className="btn" href={link}>{t('return_app')}</a>
          : !signedIn ? <Button type="button" onClick={() => { try { signInRedirect('app') } catch (e) { setError(plainError(e)) } }}>{t('continue_google')}</Button>
          : <Button type="button" onClick={() => void finish()}>{request.pick ? t('choose_your_sheet') : t('finish')}</Button>}
      </div>
    </main>
  )
}
