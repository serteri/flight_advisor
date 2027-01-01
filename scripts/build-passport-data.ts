// Builds the Flight Passport's static data from data/airports.csv (OurAirports,
// public domain). No network access.
//
//   npx tsx scripts/build-passport-data.ts

import { createReadStream, writeFileSync } from 'node:fs';
import csv from 'csv-parser';

/** Degrees per land dot: dots mark every cell that has an airfield in it. */
const CELL = 2.5;

const airports: Record<string, [number, number, string, string, string]> = {};
const land = new Set<string>();

createReadStream('data/airports.csv')
    .pipe(csv())
    .on('data', (row: Record<string, string>) => {
        const lat = Number(row.latitude_deg);
        const lon = Number(row.longitude_deg);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || row.type === 'closed') return;
        land.add(`${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`);
        const iata = row.iata_code?.trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(iata ?? '')) return;
        // A scheduled airport wins over another field sharing the code.
        if (airports[iata] && row.scheduled_service !== 'yes') return;
        airports[iata] = [Number(lat.toFixed(4)), Number(lon.toFixed(4)), row.iso_country, row.name, row.municipality];
    })
    .on('end', () => {
        const dots = [...land].map((key) => key.split(',').map((n) => (Number(n) + 0.5) * CELL)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        writeFileSync('lib/passport/airports.generated.json', JSON.stringify(Object.fromEntries(Object.entries(airports).sort())));
        writeFileSync('lib/passport/landDots.generated.json', JSON.stringify(dots));
        console.log(`${Object.keys(airports).length} airports, ${dots.length} land dots`);
    });
