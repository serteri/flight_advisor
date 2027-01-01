'use client';

// Counts the first interaction with a free tool on a page view. Nothing the
// visitor types is sent; trackConversion itself respects the consent choice.

import { useRef, type ReactNode } from 'react';
import { trackConversion, type ConversionParams } from '@/lib/analytics/conversions';

export function ToolUsage({ tool, children }: { tool: ConversionParams['tool_used']['tool']; children: ReactNode }) {
    const sent = useRef(false);
    const record = () => {
        if (sent.current) return;
        sent.current = true;
        trackConversion('tool_used', { tool });
    };
    return (
        <div onChangeCapture={record} onClickCapture={record}>
            {children}
        </div>
    );
}
