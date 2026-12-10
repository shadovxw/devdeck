// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.
// Changed for devdeck: shows the name Tracker; no Focalboard logo, version, About link or account menu.

import React from 'react'

import './sidebarUserMenu.scss'

const SidebarUserMenu = () => {
    return (
        <div className='SidebarUserMenu'>
            <div className='logo'>
                <div className='logo-title'>
                    <span>{'Tracker'}</span>
                </div>
            </div>
        </div>
    )
}

export default React.memo(SidebarUserMenu)
