// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.
import {vi, describe, test, expect, afterEach} from 'vitest'
import {render} from '@testing-library/react'
import React from 'react'

import {TestBlockFactory} from '../../test/testBlockFactory'
import {wrapDNDIntl} from '../../testUtils'

import ShareBoardLoginButton from './shareBoardLoginButton'
vi.useFakeTimers()

const boardId = '1'

const board = TestBlockFactory.createBoard()
board.id = boardId

vi.mock('react-router-dom', async () => {
    const originalModule = await vi.importActual<any>('react-router-dom')

    return {
        ...originalModule,
        useRouteMatch: vi.fn(() => {
            return {
                teamId: 'team1',
                boardId: 'boardId1',
                viewId: 'viewId1',
                cardId: 'cardId1',
            }
        }),
    }
})

describe('src/components/shareBoard/shareBoardLoginButton', () => {
    const savedLocation = window.location

    afterEach(() => {
        window.location = savedLocation as any
    })

    test('should match snapshot', async () => {
        // delete window.location
        window.location = Object.assign(new URL('https://example.org/mattermost'))
        const result = render(
            wrapDNDIntl(
                <ShareBoardLoginButton/>,
            ))
        const renderer = result.container

        expect(renderer).toMatchSnapshot()
    })
})
