// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.
// Changed for devdeck: one local user, so no login, register, change-password,
// shared-board, Mattermost channel or old workspace routes.
import React, {useEffect, useMemo} from 'react'
import {
    Router,
    Switch,
    useHistory,
} from 'react-router-dom'
import {createBrowserHistory, History} from 'history'

import BoardPage from './pages/boardPage/boardPage'
import ErrorPage from './pages/errorPage'
import {Utils} from './utils'
import {setGlobalError, getGlobalError} from './store/globalError'
import {useAppSelector, useAppDispatch} from './store/hooks'
import FBRoute from './route'

const UUID_REGEX = new RegExp(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/)

function GlobalErrorRedirect() {
    const globalError = useAppSelector<string>(getGlobalError)
    const dispatch = useAppDispatch()
    const history = useHistory()

    useEffect(() => {
        if (globalError) {
            dispatch(setGlobalError(''))
            history.replace(`/error?id=${globalError}`)
        }
    }, [globalError, history])

    return null
}

type Props = {
    history?: History<unknown>
}

const FocalboardRouter = (props: Props): JSX.Element => {
    let browserHistory: History<unknown>
    if (props.history) {
        browserHistory = props.history
    } else {
        browserHistory = useMemo(() => {
            return createBrowserHistory({basename: Utils.getFrontendBaseURL()})
        }, [])
    }

    return (
        <Router history={browserHistory}>
            <GlobalErrorRedirect/>
            <Switch>
                <FBRoute path='/error'>
                    <ErrorPage/>
                </FBRoute>


                <FBRoute
                    loginRequired={true}
                    path='/board/:boardId?/:viewId?/:cardId?'
                    getOriginalPath={({params: {boardId, viewId, cardId}}) => {
                        return `/board/${Utils.buildOriginalPath('', boardId, viewId, cardId)}`
                    }}
                >
                    <BoardPage/>
                </FBRoute>
                <FBRoute
                    loginRequired={true}
                    path='/team/:teamId/:boardId?/:viewId?/:cardId?'
                    getOriginalPath={({params: {teamId, boardId, viewId, cardId}}) => {
                        return `/team/${Utils.buildOriginalPath(teamId, boardId, viewId, cardId)}`
                    }}
                >
                    <BoardPage/>
                </FBRoute>

                <FBRoute
                    path='/:boardId?/:viewId?/:cardId?'
                    loginRequired={true}
                    getOriginalPath={({params: {boardId, viewId, cardId}}) => {
                        const boardIdIsValidUUIDV4 = UUID_REGEX.test(boardId || '')
                        if (boardIdIsValidUUIDV4) {
                            return `/${Utils.buildOriginalPath('', boardId, viewId, cardId)}`
                        }
                        return ''
                    }}
                >
                    <BoardPage/>
                </FBRoute>
            </Switch>
        </Router>
    )
}

export default React.memo(FocalboardRouter)
