'use client';

import type { ReactNode } from 'react';
import { useSelectedLayoutSegments } from 'next/navigation';

/**
 * Keeps consumer-site furniture out of the transfers module. Used by the root
 * layout, so the segments start below [locale].
 *  - 'transfers-module': hidden on /transfers and /ops (e.g. the consumer footer)
 *  - 'driver-view': hidden only on the public driver link
 */
export function ConsumerChrome({ hideOn, children }: { hideOn: 'transfers-module' | 'driver-view'; children: ReactNode }) {
    const [first, second] = useSelectedLayoutSegments();
    const hidden = hideOn === 'driver-view'
        ? first === 'ops' && second === 'share'
        : first === 'transfers' || first === 'ops';
    return hidden ? null : <>{children}</>;
}
