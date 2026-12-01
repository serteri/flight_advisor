import type { Aircraft, Cabin, CabinClass } from './types';
import { narrowbody, widebody } from './zones';

export * from './types';

// Typical baselines written from general knowledge, not from an airline or
// manufacturer data feed. Present them as estimates, never as a specific seat map.

export const CONFIGURATION_NOTE =
    'Typical baseline for this aircraft type. Row numbers, seat counts, pitch, width and which cabins are fitted vary by airline and by individual aircraft. Check your airline’s seat map before paying for a seat.';

const cab = (cls: CabinClass, layout: string, pitch: [number, number], width: [number, number], comfortNote: string, otherLayouts?: string[]): Cabin =>
    ({ class: cls, layout, pitchInches: pitch, widthInches: width, comfortNote, ...(otherLayouts ? { otherLayouts } : {}) });

const plane = (
    base: Pick<Aircraft, 'slug' | 'name' | 'manufacturer' | 'bodyType' | 'typicalRange' | 'summary'>,
    shape: Pick<Aircraft, 'cabins' | 'schematic' | 'bestZones' | 'avoidZones'>,
): Aircraft => ({ ...base, ...shape, configurationNote: CONFIGURATION_NOTE });

export const AIRCRAFT: Aircraft[] = [
    plane(
        { slug: 'boeing-787-9', name: 'Boeing 787-9 Dreamliner', manufacturer: 'Boeing', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'Long-haul twin with large dimmable windows and a lower cabin altitude than older jets; economy is usually nine across.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 62], [20, 23], 'Usually lie-flat seats; designs differ a lot between airlines.', ['2-2-2']),
                cab('PREMIUM_ECONOMY', '2-3-2', [36, 38], [18.5, 20], 'Wider recliners with more legroom than economy.'),
                cab('ECONOMY', '3-3-3', [30, 32], [17, 17.5], 'Nine across is snug on this fuselage: noticeably narrower than nine across on an A350 or 777.', ['2-4-2']),
            ],
            exitNote: 'The rows facing a door give open floor space to stretch out on a long sector.',
            quietNote: 'Forward of the engines and away from the main galleys. The large windows dim electronically.',
            pairs: { where: 'PREMIUM', note: 'Economy is normally 3-3-3, so the side pairs in 2-3-2 Premium Economy are the way to get two seats to yourselves.' },
            middleNote: 'With 17-inch-class seats, being boxed in on both sides is felt more here than on wider cabins.',
        }),
    ),
    plane(
        { slug: 'boeing-787-8', name: 'Boeing 787-8 Dreamliner', manufacturer: 'Boeing', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'The shortest Dreamliner, common on thinner long-haul routes, with the same cabin cross-section as the 787-9.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 62], [20, 23], 'Often lie-flat; some airlines fit 2-2-2.', ['2-2-2']),
                cab('PREMIUM_ECONOMY', '2-3-2', [36, 38], [18.5, 20], 'A small cabin, not fitted by every airline.'),
                cab('ECONOMY', '3-3-3', [30, 32], [17, 17.5], 'Nine across leaves little shoulder room; a few airlines fly a roomier eight across.', ['2-4-2']),
            ],
            exitNote: 'Door rows offer the most stretching room in economy on this shorter cabin.',
            quietNote: 'Ahead of the wing, with an unobstructed large window and less engine noise.',
            pairs: { where: 'PREMIUM', note: 'Where fitted, Premium Economy side pairs give a couple their own two seats; most economy cabins have none.' },
            middleNote: 'Narrow nine-across seats make middle positions hard going overnight.',
        }),
    ),
    plane(
        { slug: 'boeing-777-300er', name: 'Boeing 777-300ER', manufacturer: 'Boeing', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'High-capacity long-haul workhorse; many airlines now seat ten across in economy.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 64], [20, 23], 'Ranges from direct-aisle suites to older 2-3-2 layouts.', ['2-3-2', '2-2-2']),
                cab('PREMIUM_ECONOMY', '2-4-2', [36, 40], [18, 20], 'Extra pitch and recline; not fitted by every airline.'),
                cab('ECONOMY', '3-4-3', [31, 34], [17, 17.5], '3-4-3 fits one more seat into the same width as 3-3-3, so seats are roughly 1 inch narrower and aisles tighter. 3-3-3 777s feel clearly roomier.', ['3-3-3', '2-4-2']),
            ],
            exitNote: 'Door exit rows are generous, which matters most in a dense ten-across cabin.',
            quietNote: 'Ahead of the large engines, where cabin noise is lower than over or behind the wing.',
            pairs: { where: 'TAIL', tailLayout: '2-4-2', note: 'Some airlines narrow the side blocks to two seats where the fuselage tapers, giving a window pair with extra space by the wall.' },
            middleNote: 'In the centre block of four, the inner seats are two places from the aisle in the tightest economy seat width.',
        }),
    ),
    plane(
        { slug: 'boeing-737-800', name: 'Boeing 737-800', manufacturer: 'Boeing', bodyType: 'NARROWBODY', typicalRange: 'SHORT_TO_MEDIUM_HAUL', summary: 'One of the most common single-aisle jets, with three seats each side in economy.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 38], [20, 21], 'Recliner seats where fitted; many low-cost airlines have no business cabin.'),
                cab('ECONOMY', '3-3', [28, 32], [17, 17.3], 'The 737 fuselage is a little narrower than the A320 family, so seats are typically slimmer.'),
            ],
            exitNote: 'Overwing exit rows add clear legroom on an otherwise tight single-aisle cabin.',
            windowNote: 'An unobstructed view, ahead of the engines where it is quieter than the rear.',
        }),
    ),
    plane(
        { slug: 'boeing-737-max-8', name: 'Boeing 737 MAX 8', manufacturer: 'Boeing', bodyType: 'NARROWBODY', typicalRange: 'SHORT_TO_MEDIUM_HAUL', summary: 'Newer-engined 737 with updated cabin interiors; the economy cross-section matches the 737-800.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 40], [20, 21], 'Recliners where fitted; a few airlines install lie-flat seats.'),
                cab('ECONOMY', '3-3', [28, 32], [17, 17.3], 'Slimline seats are common; width is the same narrow 737 baseline.'),
            ],
            exitNote: 'The recliner-capable exit row is the best legroom for an economy fare.',
            windowNote: 'Ahead of the wing and the quieter new engines, with a clear view down.',
            rearNote: 'The rear galley and lavatory area on many MAX cabins is compact, so queues spill alongside the last rows.',
        }),
    ),
    plane(
        { slug: 'airbus-a350-900', name: 'Airbus A350-900', manufacturer: 'Airbus', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'Modern long-haul twin known for a quiet cabin and a comfortable nine-across economy.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 64], [20, 23], 'Usually direct-aisle lie-flat seats.'),
                cab('PREMIUM_ECONOMY', '2-4-2', [38, 40], [18.5, 19.5], 'Noticeably more pitch and recline than economy.', ['2-3-2']),
                cab('ECONOMY', '3-3-3', [31, 33], [17.5, 18], 'Nine across is comfortably wide here. A few high-density operators fit ten across, which is much tighter.', ['3-4-3']),
            ],
            exitNote: 'Door rows give open space to stand and stretch on very long flights.',
            quietNote: 'A quiet cabin type overall; forward economy windows are about as calm as economy gets.',
            pairs: { where: 'PREMIUM', note: 'Economy is usually 3-3-3, so Premium Economy side pairs are the reliable two-seat option.' },
            middleNote: 'Even with wider seats, the middle of three or the centre block means climbing past someone to get up.',
        }),
    ),
    plane(
        { slug: 'airbus-a350-1000', name: 'Airbus A350-1000', manufacturer: 'Airbus', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'Stretched A350 for busy long-haul routes, with a longer economy cabin and more doors.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 64], [20, 23], 'Often suites or lie-flat seats with direct aisle access.'),
                cab('PREMIUM_ECONOMY', '2-4-2', [38, 40], [18.5, 19.5], 'A separate quieter cabin with wider recliners.', ['2-3-2']),
                cab('ECONOMY', '3-3-3', [31, 32], [17.5, 18], 'Same width as the A350-900; the longer cabin makes seat position matter more for getting off.', ['3-4-3']),
            ],
            exitNote: 'More door positions than the shorter A350, so more extra-legroom rows may be on sale.',
            quietNote: 'Forward of the engines and far from the rear galleys of this long fuselage.',
            pairs: { where: 'PREMIUM', note: 'Choose Premium Economy side pairs to avoid sharing a row with a stranger.' },
            middleNote: 'Deep in a long cabin, a middle seat is slow to leave for both lavatory trips and arrival.',
        }),
    ),
    plane(
        { slug: 'airbus-a330-300', name: 'Airbus A330-300', manufacturer: 'Airbus', bodyType: 'WIDEBODY', typicalRange: 'MEDIUM_TO_LONG_HAUL', summary: 'A favourite for couples: the usual 2-4-2 economy puts a two-seat block at every window.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [38, 62], [20, 22], 'Varies from modern lie-flat to angled or recliner 2-2-2.', ['2-2-2']),
                cab('PREMIUM_ECONOMY', '2-3-2', [36, 38], [18.5, 19.5], 'Fitted by a minority of airlines.'),
                cab('ECONOMY', '2-4-2', [31, 32], [17, 18], 'Eight across: no passenger is more than one seat from an aisle except in rare high-density 3-3-3 versions.', ['3-3-3']),
            ],
            exitNote: 'Door rows add stretching room; some positions have no seat in front at all.',
            quietNote: 'Ahead of the wing, where engine noise is lower.',
            pairs: { where: 'ECONOMY', note: 'In 2-4-2 the side blocks are pairs: window plus aisle with nobody else in between.' },
            middleNote: 'The two inner seats of the centre four are the only ones without a window or an aisle.',
        }),
    ),
    plane(
        { slug: 'airbus-a330-900neo', name: 'Airbus A330-900neo', manufacturer: 'Airbus', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'Re-engined A330 with quieter engines and a refreshed cabin, usually still 2-4-2 in economy.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [40, 64], [20, 23], 'Commonly lie-flat with direct aisle access.'),
                cab('PREMIUM_ECONOMY', '2-3-2', [36, 38], [18.5, 20], 'Offered by many operators of this newer type.'),
                cab('ECONOMY', '2-4-2', [31, 32], [17, 18], 'Eight across with larger overhead bins; some leisure airlines squeeze in nine.', ['3-3-3']),
            ],
            exitNote: 'The door rows are the roomiest economy seats on board.',
            quietNote: 'The neo engines are quieter, and forward windows benefit the most.',
            pairs: { where: 'ECONOMY', note: 'Window pairs run through most of the economy cabin: ideal for two travelling together.' },
            middleNote: 'Inner centre seats sit between strangers if you are not a group of three or four.',
        }),
    ),
    plane(
        { slug: 'airbus-a321neo', name: 'Airbus A321neo', manufacturer: 'Airbus', bodyType: 'NARROWBODY', typicalRange: 'SHORT_TO_MEDIUM_HAUL', summary: 'Long single-aisle jet now flying everything from city hops to some long overwater routes.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 40], [20, 21], 'Recliners on short routes; some long-range versions have lie-flat 1-1 or 2-2.', ['1-1']),
                cab('ECONOMY', '3-3', [28, 32], [17, 18], 'A slightly wider fuselage than the 737, but many cabins are dense.'),
            ],
            exitNote: 'Door and exit positions vary between A321neo versions; the extra-legroom rows are worth checking on the seat map.',
            windowNote: 'Forward of the wing: a clear view and less noise in this long cabin.',
        }),
    ),
    plane(
        { slug: 'airbus-a320neo', name: 'Airbus A320neo', manufacturer: 'Airbus', bodyType: 'NARROWBODY', typicalRange: 'SHORT_TO_MEDIUM_HAUL', summary: 'Quieter-engined A320, standard on many short-haul networks.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 38], [19, 21], 'Recliners where fitted; European airlines often block the middle seat instead.'),
                cab('ECONOMY', '3-3', [28, 31], [17, 18], 'Slimline seats and tight pitch are common, especially on low-cost airlines.'),
            ],
            exitNote: 'The rear of the two overwing rows usually reclines and has the extra space.',
            windowNote: 'Clear views ahead of the wing, and the new engines are quietest from here.',
        }),
    ),
    plane(
        { slug: 'airbus-a320-200', name: 'Airbus A320-200', manufacturer: 'Airbus', bodyType: 'NARROWBODY', typicalRange: 'SHORT_HAUL', summary: 'The original-engine A320, still very widely flown on short routes.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 38], [19, 21], 'Not fitted by many short-haul airlines.'),
                cab('ECONOMY', '3-3', [28, 32], [17, 18], 'Comfort depends heavily on how recently the airline refitted the cabin.'),
            ],
            exitNote: 'Overwing rows are the usual extra-legroom product.',
            windowNote: 'Ahead of the older, louder engines, with nothing blocking the view.',
        }),
    ),
    plane(
        { slug: 'airbus-a380-800', name: 'Airbus A380-800', manufacturer: 'Airbus', bodyType: 'WIDEBODY', typicalRange: 'LONG_HAUL', summary: 'Double-deck giant with a very quiet cabin; deck and class placement differ by airline.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-2-1', [40, 64], [20, 24], 'Usually upstairs, with suites or lie-flat seats; some fit 2-2-2.', ['2-2-2']),
                cab('PREMIUM_ECONOMY', '2-4-2', [38, 40], [18.5, 20], 'Offered by several A380 operators.', ['2-3-2']),
                cab('ECONOMY', '3-4-3', [31, 34], [18, 18.5], 'Ten across on the very wide main deck still gives wider seats than ten across on a 777. Upper deck economy is often a calmer 2-4-2.', ['2-4-2']),
            ],
            exitNote: 'The A380 has many doors, so several extra-legroom rows are usually available.',
            quietNote: 'One of the quietest types; forward windows away from stairs and galleys are very restful.',
            pairs: { where: 'UPPER', upperLayout: '2-4-2', note: 'Upper deck economy side blocks are pairs, with sidewall storage beside the window on many aircraft.' },
            middleNote: 'Inner seats in a block of four mean passing two people to reach an aisle.',
        }),
    ),
    plane(
        { slug: 'airbus-a220-300', name: 'Airbus A220-300', manufacturer: 'Airbus', bodyType: 'NARROWBODY', typicalRange: 'SHORT_TO_MEDIUM_HAUL', summary: 'Smaller modern jet with wide seats, large windows and a 2-3 economy layout.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '2-2', [36, 38], [20, 21], 'Fitted by some airlines.'),
                cab('ECONOMY', '2-3', [30, 32], [18.5, 19], 'Wider than typical single-aisle seats, and only one middle seat per row.'),
            ],
            exitNote: 'Overwing rows add legroom to an already comfortable cabin.',
            windowNote: 'Large windows and a quiet cabin make the forward window seats a highlight.',
            pairsNote: 'The two-seat side of the 2-3 layout gives a window and aisle pair with no third passenger.',
        }),
    ),
    plane(
        { slug: 'embraer-e190', name: 'Embraer E190', manufacturer: 'Embraer', bodyType: 'NARROWBODY', typicalRange: 'SHORT_HAUL', summary: 'Regional jet with a 2-2 economy cabin and no middle seats.' },
        narrowbody({
            cabins: [
                cab('BUSINESS', '1-2', [36, 38], [18, 20], 'A small cabin on some airlines; others use economy seats with space kept free.', ['2-2']),
                cab('ECONOMY', '2-2', [30, 32], [18, 18.5], 'Every seat is a window or an aisle. Overhead bins are smaller than on larger jets.'),
            ],
            exitNote: 'Exit rows give extra knee room on this regional jet.',
            windowNote: 'Ahead of the underwing engines, so quieter and with a clear view.',
            pairsNote: 'Every economy row is two pairs, so any row gives a couple their own side.',
        }),
    ),
    plane(
        { slug: 'boeing-767-300er', name: 'Boeing 767-300ER', manufacturer: 'Boeing', bodyType: 'WIDEBODY', typicalRange: 'MEDIUM_TO_LONG_HAUL', summary: 'Older twin-aisle jet whose 2-3-2 economy is popular: few middle seats and pairs at the windows.' },
        widebody({
            cabins: [
                cab('BUSINESS', '1-1-1', [38, 60], [20, 22], 'Layouts differ widely, from 1-1-1 suites to 2-1-2.', ['2-1-2', '2-2-2']),
                cab('PREMIUM_ECONOMY', '2-3-2', [36, 38], [18.5, 20], 'Only on some airlines.', ['2-2-2']),
                cab('ECONOMY', '2-3-2', [30, 32], [17, 18], 'Only one true middle seat in seven. Cabins on older aircraft may have dated screens and smaller bins.'),
            ],
            exitNote: 'Door rows give the extra stretch on this narrower widebody.',
            quietNote: 'Ahead of the wing, with less engine noise than the rear of this older design.',
            pairs: { where: 'ECONOMY', note: 'Both window blocks are pairs throughout the typical 2-3-2 cabin.' },
            middleNote: 'The centre seat of the middle three has a neighbour on both sides and no window or aisle.',
        }),
    ),
];

export function findAircraft(slug: string): Aircraft | undefined {
    return AIRCRAFT.find((a) => a.slug === slug);
}
