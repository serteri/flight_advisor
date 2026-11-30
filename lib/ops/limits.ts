// lib/ops/limits.ts
//
// Spend and abuse ceilings of the ops module. Accounts are open to anyone, the
// flight-data quota is shared with trip monitoring, and alerts go to addresses
// and numbers the operator types. The counters live in ApiQuotaState, so
// deleting guest flights does not give anything back.

import type { CapStore } from '@/lib/flightData/anonLookupCap';

type Env = Record<string, string | undefined>;
type Rule = { key: string; env: string; fallback: number; period: 'day' | 'month'; perUser: boolean };

// Each action passes every rule, in order: the account first, so a refused
// account does not spend the module's month.
const RULES = {
    add: [{ key: 'OPS_ADD_DAY', env: 'OPS_ADD_DAILY_CAP', fallback: 40, period: 'day', perUser: true }],
    // With the default quota (300 calls a month) the module gets at most half.
    lookup: [
        { key: 'OPS_LOOKUP_DAY', env: 'OPS_LOOKUP_DAILY_CAP', fallback: 60, period: 'day', perUser: true },
        { key: 'OPS_LOOKUP_MONTH', env: 'OPS_LOOKUP_MONTHLY_CAP', fallback: 150, period: 'month', perUser: false },
    ],
    email: [
        { key: 'OPS_EMAIL_DAY', env: 'OPS_EMAIL_DAILY_CAP', fallback: 100, period: 'day', perUser: true },
        { key: 'OPS_EMAIL_MONTH', env: 'OPS_EMAIL_MONTHLY_CAP', fallback: 2000, period: 'month', perUser: false },
    ],
    // SMS costs money per message.
    sms: [
        { key: 'OPS_SMS_DAY', env: 'OPS_SMS_DAILY_CAP', fallback: 20, period: 'day', perUser: true },
        { key: 'OPS_SMS_MONTH', env: 'OPS_SMS_MONTHLY_CAP', fallback: 200, period: 'month', perUser: false },
    ],
} satisfies Record<string, Rule[]>;

export type OpsAction = keyof typeof RULES;

export interface OpsLimits {
    /** Counts one action of this user; false when a ceiling is reached. */
    reserve(action: OpsAction, userId: string): Promise<boolean>;
}

// 0 switches the action off; anything unreadable means the default.
const cap = (raw: string | undefined, fallback: number): number => {
    const value = Number(raw);
    return raw?.trim() && Number.isInteger(value) && value >= 0 ? value : fallback;
};

export function createOpsLimits(store: CapStore, now: () => Date = () => new Date(), env: Env = process.env): OpsLimits {
    return {
        async reserve(action, userId) {
            const day = now().toISOString().slice(0, 10);
            for (const rule of RULES[action]) {
                const provider = rule.perUser ? `${rule.key}:${userId}` : rule.key;
                const period = rule.period === 'day' ? day : day.slice(0, 7);
                if (!(await store.takeSlot(provider, period, cap(env[rule.env], rule.fallback)))) {
                    console.warn(`[OpsLimits] ${rule.key} reached (user ${userId})`);
                    return false;
                }
            }
            return true;
        },
    };
}
