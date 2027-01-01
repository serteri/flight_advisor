'use client';

// Whether the public may start monitoring, decided on the server and handed to
// client components so that no button promises something that is closed.

import { createContext, useContext, type ReactNode } from 'react';

const MonitoringOpenContext = createContext(false);

export function MonitoringOpenProvider({ open, children }: { open: boolean; children: ReactNode }) {
    return <MonitoringOpenContext.Provider value={open}>{children}</MonitoringOpenContext.Provider>;
}

export const useMonitoringOpen = () => useContext(MonitoringOpenContext);
