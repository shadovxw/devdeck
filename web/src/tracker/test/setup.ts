// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.
// Setup for the tracker's tests (devdeck): what Focalboard's Jest config provided.
import '../globalShim'
import '@testing-library/jest-dom/vitest'

// Testing Library's waitFor only advances fake timers when it finds Jest; give it the
// one call it uses, so tests that combine fake timers and waitFor keep working.
import {vi} from 'vitest'
;(globalThis as any).jest = {advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms)}
