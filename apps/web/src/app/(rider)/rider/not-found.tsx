import Link from 'next/link';

export default function RiderNotFound() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-6 text-center space-y-3 bg-background">
      <h1 className="text-2xl font-extrabold text-text-primary">404 — Page Not Found</h1>
      <p className="text-sm text-text-secondary">This Rider screen does not exist.</p>
      <Link
        href="/rider"
        className="min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold inline-flex items-center"
      >
        Back to Deliveries
      </Link>
    </div>
  );
}
