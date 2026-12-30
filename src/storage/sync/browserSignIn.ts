import { App } from '@capacitor/app'
import { AuthError } from './adapter'
import { WEB_APP_URL } from './googleConfig'
import { newRequest, readReturn, requestUrl, type HandoffResult } from './handoff'

/** After the app comes back to the front, how long the return link gets to arrive before the sign-in counts as given up. */
const RETURN_WAIT_MS = 1500
const NOT_FINISHED = 'Google sign-in didn’t finish. Try again, and select “Return to Simple Budget” at the end.'

let giveUp: (() => void) | null = null

/** Android app: signs in (and picks a sheet) in the phone's browser and waits for the link back. */
export async function signInThroughBrowser(pick: boolean): Promise<HandoffResult> {
  giveUp?.() // only one request waits at a time
  const { request, secret } = await newRequest(pick)
  let done!: (r: HandoffResult) => void, fail!: (e: Error) => void
  const answer = new Promise<HandoffResult>((resolve, reject) => { done = resolve; fail = reject })
  let timer: ReturnType<typeof setTimeout> | undefined
  const handles = await Promise.all([
    App.addListener('appUrlOpen', ({ url }) => {
      clearTimeout(timer)
      void readReturn(url, request, secret).then(r => { if (r) done(r) })
    }),
    App.addListener('resume', () => { timer = setTimeout(() => fail(new AuthError(NOT_FINISHED)), RETURN_WAIT_MS) }),
  ])
  giveUp = () => fail(new AuthError(NOT_FINISHED))
  try {
    location.assign(requestUrl(WEB_APP_URL, request)) // an outside address: Android opens it in the browser
    return await answer
  } finally {
    clearTimeout(timer)
    giveUp = null
    handles.forEach(h => void h.remove())
  }
}
