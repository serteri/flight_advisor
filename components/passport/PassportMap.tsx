'use client';

// A dot map drawn from airfield positions, with great-circle route arcs.
// Everything is inline SVG: no tiles, no map service, no external requests.

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useTranslations } from 'next-intl';
import landDots from '@/lib/passport/landDots.generated.json';
import type { Airport, Route } from '@/lib/passport/stats';

const WORLD = { x: 0, y: 5, w: 360, h: 150 };
const x = (lon: number) => lon + 180;
const y = (lat: number) => 90 - lat;

// One path for all land dots keeps the DOM small.
const LAND = (landDots as number[][]).map(([lon, lat]) => `M${x(lon)} ${y(lat)}h0`).join('');

/** Points along the great circle, split where it crosses the date line. */
export function arcPath(from: Pick<Airport, 'lat' | 'lon'>, to: Pick<Airport, 'lat' | 'lon'>): string {
    const rad = Math.PI / 180;
    const vector = (p: Pick<Airport, 'lat' | 'lon'>) => [
        Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad),
    ];
    const a = vector(from);
    const b = vector(to);
    const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
    if (angle < 1e-6) return '';
    let path = '';
    let previous: number | null = null;
    for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const p = Math.sin((1 - t) * angle) / Math.sin(angle);
        const q = Math.sin(t * angle) / Math.sin(angle);
        const [vx, vy, vz] = [0, 1, 2].map((k) => p * a[k] + q * b[k]);
        const px = x(Math.atan2(vy, vx) / rad);
        const py = y(Math.atan2(vz, Math.hypot(vx, vy)) / rad);
        path += `${previous === null || Math.abs(px - previous) > 180 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`;
        previous = px;
    }
    return path;
}

function fit(points: Airport[], aspect: number) {
    if (!points.length) return WORLD;
    const xs = points.map((p) => x(p.lon));
    const ys = points.map((p) => y(p.lat));
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const w = Math.min(WORLD.w, Math.max(60, (maxX - minX) * 1.25, (maxY - minY) * 1.4 * aspect));
    const h = w / aspect;
    return { x: (minX + maxX) / 2 - w / 2, y: (minY + maxY) / 2 - h / 2, w, h };
}

export function PassportMap({ routes, airports, selected, onSelect }: {
    routes: Route[];
    airports: Record<string, Airport>;
    selected: string | null;
    onSelect: (iata: string | null) => void;
}) {
    const t = useTranslations('Passport.map');
    const codes = useMemo(() => [...new Set(routes.flatMap((r) => [r.a, r.b]))].filter((c) => airports[c]), [routes, airports]);
    // The drawn size, so the view fills the box and labels stay readable on phones.
    const svg = useRef<SVGSVGElement>(null);
    const [size, setSize] = useState({ w: 960, h: 400 });
    useEffect(() => {
        const node = svg.current;
        if (!node) return;
        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            if (width && height) setSize({ w: width, h: height });
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    const aspect = size.w / size.h;
    const home = useMemo(() => fit(codes.map((c) => airports[c]), aspect), [codes, airports, aspect]);
    const [moved, setMoved] = useState<{ home: typeof WORLD; view: typeof WORLD } | null>(null);
    // A new year filter refits the map.
    const view = moved && moved.home === home ? moved.view : home;
    const setView = (next: typeof WORLD) => setMoved({ home, view: next });
    const drag = useRef<{ px: number; py: number; view: typeof WORLD } | null>(null);

    const zoom = (factor: number) => {
        const w = Math.min(WORLD.w, Math.max(30, view.w * factor));
        const h = w / aspect;
        setView({ x: view.x + (view.w - w) / 2, y: view.y + (view.h - h) / 2, w, h });
    };
    const down = (e: PointerEvent<SVGSVGElement>) => {
        drag.current = { px: e.clientX, py: e.clientY, view };
    };
    const move = (e: PointerEvent<SVGSVGElement>) => {
        const start = drag.current;
        if (!start || !e.buttons) return;
        const scale = start.view.w / e.currentTarget.clientWidth;
        const dx = (e.clientX - start.px) * scale;
        const dy = (e.clientY - start.py) * scale;
        if (Math.abs(dx) + Math.abs(dy) > scale * 3) setView({ ...start.view, x: start.view.x - dx, y: start.view.y - dy });
    };

    // Map units per screen pixel.
    const px = Math.max(view.w / size.w, view.h / size.h);
    const dot = 5 * px;
    const button = 'h-9 min-w-9 rounded-lg border border-white/20 bg-slate-900/80 px-3 text-sm font-semibold text-white hover:bg-slate-700';
    const maxCount = Math.max(1, ...routes.map((r) => r.count));

    return (
        <div className="relative overflow-hidden rounded-2xl bg-slate-950">
            <svg
                ref={svg}
                viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
                className="block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing aspect-[4/3] md:aspect-[16/10] xl:aspect-[12/5]"
                preserveAspectRatio="xMidYMid meet"
                role="group"
                aria-label={t('label', { routes: routes.length, airports: codes.length })}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={() => { drag.current = null; }}
            >
                <path d={LAND} fill="none" stroke="#334155" strokeWidth={1.5} strokeLinecap="round" />
                {routes.map((r) => {
                    const from = airports[r.a];
                    const to = airports[r.b];
                    if (!from || !to) return null;
                    const active = !selected || r.a === selected || r.b === selected;
                    return (
                        <path key={`${r.a}-${r.b}`} d={arcPath(from, to)} fill="none" stroke="#38bdf8" strokeLinecap="round"
                            strokeWidth={1.25 + (2 * r.count) / maxCount} vectorEffect="non-scaling-stroke" opacity={active ? 0.9 : 0.15}>
                            <title>{`${r.a} – ${r.b}: ${t('times', { count: r.count })}`}</title>
                        </path>
                    );
                })}
                {codes.map((iata) => {
                    const a = airports[iata];
                    const on = iata === selected;
                    const toggle = () => onSelect(on ? null : iata);
                    return (
                        <g key={iata} role="button" tabIndex={0} aria-pressed={on} aria-label={`${iata} ${a.city || a.name}`} className="cursor-pointer focus:outline-none [&:focus-visible>circle]:stroke-white"
                            onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
                            <circle cx={x(a.lon)} cy={y(a.lat)} r={dot * (on ? 1.5 : 1)} fill={on ? '#fbbf24' : '#e0f2fe'} stroke="#0ea5e9" strokeWidth={2} vectorEffect="non-scaling-stroke">
                                <title>{`${iata} · ${a.name}`}</title>
                            </circle>
                            {(on || codes.length <= 8) && (
                                <text x={x(a.lon) + dot * 1.6} y={y(a.lat) + dot} fontSize={12 * px} fill="#f8fafc" fontWeight={700}>{iata}</text>
                            )}
                        </g>
                    );
                })}
            </svg>
            <div className="absolute right-2 top-2 flex gap-1">
                <button type="button" className={button} onClick={() => zoom(0.7)} aria-label={t('zoomIn')}>+</button>
                <button type="button" className={button} onClick={() => zoom(1 / 0.7)} aria-label={t('zoomOut')}>−</button>
                <button type="button" className={button} onClick={() => setMoved(null)}>{t('fit')}</button>
                <button type="button" className={button} onClick={() => setView(WORLD)}>{t('world')}</button>
            </div>
        </div>
    );
}
