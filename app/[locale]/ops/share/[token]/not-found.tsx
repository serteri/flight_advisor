export default function DriverLinkNotFound() {
    return (
        <main className="mx-auto max-w-md px-6 py-24 text-center">
            <h1 className="text-xl font-bold">This pickup link is not available</h1>
            <p className="mt-3 text-slate-600">It may have expired or been removed. Ask your dispatcher for a new link.</p>
        </main>
    );
}
