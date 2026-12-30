import { Image, Layers } from "lucide-react";

interface LayerSidebarProps {
  photoIds: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function LayerSidebar({ photoIds, selectedId, onSelect }: LayerSidebarProps) {
  return (
    <aside className="w-60 shrink-0 border-r border-zinc-800 bg-zinc-900/70 flex flex-col">
      <div className="px-3.5 py-2.5 border-b border-zinc-800 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
        <Layers className="w-3.5 h-3.5" />
        <span>Layers ({photoIds.length})</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {photoIds.length === 0 ? (
          <p className="text-xs text-zinc-500 px-2 py-4">
            No &lt;hl-photo&gt; elements with an id found in index.html.
          </p>
        ) : (
          photoIds.map((id) => {
            const active = id === selectedId;
            return (
              <button
                key={id}
                onClick={() => onSelect(id)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-left text-xs transition-colors ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/40"
                    : "text-zinc-300 hover:bg-zinc-800 border border-transparent"
                }`}
              >
                <Image className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span className="truncate font-mono">{id}</span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
