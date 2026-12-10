// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.
// Changed for devdeck: no Focalboard help link; the message says what to do in devdeck.
import React, {useEffect, useState} from 'react'
import {FormattedMessage} from 'react-intl'

import wsClient, {WSClient} from '../../wsclient'
import {useAppSelector} from '../../store/hooks'

import {getMe} from '../../store/users'
import {IUser} from '../../user'

const websocketTimeoutForBanner = 5000

// WebsocketConnection component checks the websockets client for
// state changes and if the connection is closed, shows a banner
// indicating that there has been a connection error
const WebsocketConnection = () => {
    const [websocketClosed, setWebsocketClosed] = useState(false)
    const me = useAppSelector<IUser|null>(getMe)

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>
        const updateWebsocketState = (_: WSClient, newState: 'init'|'open'|'close'): void => {
            if (timeout) {
                clearTimeout(timeout)
            }

            if (newState === 'close') {
                timeout = setTimeout(() => {
                    setWebsocketClosed(true)
                }, websocketTimeoutForBanner)
            } else {
                setWebsocketClosed(false)
            }
        }

        wsClient.addOnStateChange(updateWebsocketState)

        return () => {
            if (timeout) {
                clearTimeout(timeout)
            }
            wsClient.removeOnStateChange(updateWebsocketState)
        }
    }, [me?.id])

    if (websocketClosed) {
        return (
            <div className='WSConnection error'>
                <span>
                    <FormattedMessage
                        id='Error.websocket-closed'
                        defaultMessage='Live updates stopped: the connection to devdeck closed. Reload the page; if it persists, check that devdeck is running.'
                    />
                </span>
            </div>
        )
    }

    return null
}

export default WebsocketConnection
