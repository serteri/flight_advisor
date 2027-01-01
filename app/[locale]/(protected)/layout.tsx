import Navbar from "@/components/Navbar";
import { NO_INDEX } from '@/lib/seo/pageMetadata';

export const metadata = NO_INDEX;

export default function ProtectedLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <Navbar />
            <main className="flex-1 pt-20">
                {children}
            </main>
        </div>
    )
}
