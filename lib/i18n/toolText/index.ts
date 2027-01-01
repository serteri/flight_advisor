// Server side only: pages pass the one dictionary they need to their client
// components, so English visitors download no translations.

import type { ToolDict } from './translate';
import { CONNECTIONS_TEXT } from './connections';
import { RESCUE_TEXT } from './rescue';
import { SEATS_TEXT } from './seats';

const ALL: Array<[english: string, tr: string, de: string]> = [...RESCUE_TEXT, ...CONNECTIONS_TEXT, ...SEATS_TEXT];
const DICTS: Record<string, ToolDict> = {
    tr: Object.fromEntries(ALL.map(([english, tr]) => [english, tr])),
    de: Object.fromEntries(ALL.map(([english, , de]) => [english, de])),
};

export const toolDict = (locale: string): ToolDict | undefined => DICTS[locale];
