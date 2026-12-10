// Added for devdeck: React 19's types no longer declare a global JSX namespace.
// The ported code uses `JSX.Element` throughout, so map it to React's.
import type React from 'react'

declare global {
    namespace JSX {
        type Element = React.JSX.Element
        type IntrinsicElements = React.JSX.IntrinsicElements
    }
}
