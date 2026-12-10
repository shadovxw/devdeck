// Added for devdeck: how devdeck mounts the tracker.
//
// The ported web app reads its server and page addresses from window.baseURL and
// window.frontendBaseURL, as it did when Focalboard was hosted under a path. Here:
// the API and WebSocket are under /api/tracker, the pages under /tracker.
// devdeck has one local user; the server's single-user token is kept as the
// session token, which the app sends on its WebSocket.
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'

import './globalShim'
import TrackerRoot from './main'
import type {IAppWindow} from './types'

declare let window: IAppWindow

export const API_BASE = '/api/tracker'
export const PAGE_BASE = '/tracker'
const SESSION_KEY = 'focalboardSessionId'

window.baseURL = API_BASE
window.frontendBaseURL = PAGE_BASE

export default function DevdeckTracker(): JSX.Element | null {
    const [ready, setReady] = useState(false)
    const [failed, setFailed] = useState(false)
    const boxRef = useRef<HTMLDivElement>(null)
    const [height, setHeight] = useState<number>()

    // Focalboard lays out to a fixed height (it owned the whole page). devdeck's page
    // area grows with its content, so fill from the tracker's top to the window's bottom.
    useLayoutEffect(() => {
        const box = boxRef.current
        if (!box) {
            return undefined
        }
        const fit = () => {
            const parent = box.parentElement
            const bottomPad = parent ? parseFloat(getComputedStyle(parent).paddingBottom) || 0 : 0
            setHeight(Math.max(320, window.innerHeight - box.getBoundingClientRect().top - bottomPad))
        }
        fit()
        window.addEventListener('resize', fit)
        return () => window.removeEventListener('resize', fit)
    }, [ready])

    useEffect(() => {
        let cancelled = false
        fetch(`${API_BASE}/token`, {headers: {'X-Requested-With': 'XMLHttpRequest'}}).
            then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status))))).
            then((body: {token: string}) => {
                if (cancelled) {
                    return
                }
                localStorage.setItem(SESSION_KEY, body.token)
                setReady(true)
            }).
            catch(() => !cancelled && setFailed(true))
        return () => {
            cancelled = true
        }
    }, [])

    if (failed) {
        return <p>The tracker could not reach devdeck’s server.</p>
    }
    if (!ready) {
        return null
    }
    return (
        <div
            ref={boxRef}
            className='tracker focalboard-body'
            style={{height}}
        >
            <div id='focalboard-app'>
                <TrackerRoot/>
            </div>
            {/* Dialogs and menus render here (Focalboard's page had this element). */}
            <div id='focalboard-root-portal'/>
        </div>
    )
}
