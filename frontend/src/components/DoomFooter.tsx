import { API_BASE_URL } from "@/lib/api";

export function DoomFooter() {
  return (
    <footer className="border-t border-doom-border bg-doom-obsidian">
      <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-doom-dim sm:flex-row sm:items-center sm:px-6">
        <span>Meds before Doomsday</span>
      </div>
    </footer>
  );
}
