// AeroDataBox's free plan requires a visible credit with a working link that
// does not block the referrer (terms 5.4): no "noreferrer" here. "origin" sends
// only the site address, so private paths such as driver links stay private.

export function FlightDataAttribution({ label = 'Flight data:', className = '' }: { label?: string; className?: string }) {
    return (
        <p className={className}>
            {label}{' '}
            <a href="https://aerodatabox.com/" target="_blank" rel="noopener" referrerPolicy="origin" className="underline">
                AeroDataBox
            </a>
        </p>
    );
}
