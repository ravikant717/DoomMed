import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <section className="w-full max-w-md rounded-lg border border-doom-border bg-doom-armor p-6 sm:p-8">
        <span className="inline-flex items-center rounded-md border border-doom-border-bright bg-doom-obsidian px-2.5 py-0.5 font-mono text-xs font-medium text-doom-glow">
          404
        </span>

        <h1 className="mt-4 text-xl font-semibold tracking-tight text-doom-text">
          Page not found
        </h1>
        <p className="mt-1.5 text-sm text-doom-muted">
          The page you requested does not exist or may have been moved.
        </p>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            href="/"
            className="rounded-md bg-doom-cloak px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-doom-arc"
          >
            Book Appointment
          </Link>
          <Link
            href="/bookings"
            className="rounded-md border border-doom-border-bright bg-doom-obsidian px-4 py-2 text-xs font-medium text-doom-text transition-colors hover:border-doom-arc hover:text-doom-glow"
          >
            Manage Booking
          </Link>
          <Link
            href="/staff"
            className="rounded-md border border-doom-border bg-doom-obsidian px-4 py-2 text-xs font-medium text-doom-muted transition-colors hover:border-doom-border-bright hover:text-doom-text"
          >
            Staff Queue
          </Link>
        </div>
      </section>
    </div>
  );
}
