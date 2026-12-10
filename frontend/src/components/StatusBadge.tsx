import type { AdminBookingStatus, BookingStatus } from "@/types/hospital";

export function StatusBadge({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, string> = {
    confirmed: "border-doom-cloak/50 bg-doom-cloak/15 text-doom-glow",
    completed: "border-doom-border-bright bg-doom-plate text-doom-muted",
    cancelled: "border-doom-border bg-doom-armor text-doom-dim line-through",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${styles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "confirmed"
            ? "bg-doom-glow"
            : status === "completed"
              ? "bg-doom-muted"
              : "bg-doom-dim"
        }`}
      />
      {status}
    </span>
  );
}

export function AdminStatusBadge({ status }: { status: AdminBookingStatus }) {
  const styles: Record<AdminBookingStatus, string> = {
    waiting: "border-doom-border-bright bg-doom-armor text-doom-muted",
    consulting: "border-doom-arc/60 bg-doom-cloak/15 text-doom-glow",
    done: "border-doom-border-bright bg-doom-plate text-doom-text",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${styles[status]}`}
    >
      Queue: {status}
    </span>
  );
}
