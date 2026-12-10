// Added for devdeck: react-intl 12 no longer ships injectIntl, which two ported
// components use. This gives them the same `intl` prop from useIntl.
import React from 'react'
import {useIntl, type IntlShape} from 'react-intl'

export function injectIntl<P extends {intl: IntlShape}>(Component: React.ComponentType<P>): React.FC<Omit<P, 'intl'>> {
    const WithIntl = (props: Omit<P, 'intl'>) => {
        const intl = useIntl()
        return <Component {...(props as P)} intl={intl}/>
    }
    WithIntl.displayName = `injectIntl(${Component.displayName || Component.name || 'Component'})`
    return WithIntl
}
