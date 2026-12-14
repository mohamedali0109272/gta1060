import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import type { BundleManifest } from '../types/workbench';

interface PatchDiffsTabProps {
  manifest: BundleManifest | null;
  selectedDiffFile: string;
  onSelectDiffFile: (filePath: string) => void;
}

type InspectorMode = 'diffs' | 'sources';

export function PatchDiffsTab({
  manifest,
  selectedDiffFile,
  onSelectDiffFile,
}: PatchDiffsTabProps) {
  const [mode, setMode] = useState<InspectorMode>('diffs');
  const [search, setSearch] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState('cardmem-rs');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const filteredDiffs = useMemo(() => {
    const list = manifest?.diffs ?? [];
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter((d) => d.filePath.toLowerCase().includes(q));
  }, [manifest, search]);

  const filteredFiles = useMemo(() => {
    const list = manifest?.files ?? [];
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (f) => f.title.toLowerCase().includes(q) || f.relPath.toLowerCase().includes(q),
    );
  }, [manifest, search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const url =
      mode === 'diffs'
        ? `/api/diff?file=${encodeURIComponent(selectedDiffFile)}`
        : `/api/file?id=${encodeURIComponent(selectedSourceId)}`;

    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (!active) return;
        setContent(mode === 'diffs' ? (data.diffText ?? '') : (data.content ?? ''));
      })
      .catch(() => {
        if (!active) return;
        setContent('');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, selectedDiffFile, selectedSourceId]);

  const handleCopy = async () => {
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-4 lg:col-span-4">
        <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setMode('diffs')}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
              mode === 'diffs'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Git Diffs ({manifest?.filesChanged ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setMode('sources')}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
              mode === 'sources'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Bundle Files ({manifest?.files.length ?? 0})
          </button>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter path or module..."
            className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="mt-3 max-h-[560px] space-y-1 overflow-y-auto pr-1">
          {mode === 'diffs'
            ? filteredDiffs.map((d) => {
                const isSelected = d.filePath === selectedDiffFile;
                return (
                  <button
                    key={d.filePath}
                    type="button"
                    onClick={() => onSelectDiffFile(d.filePath)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate font-mono">{d.filePath}</span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] text-emerald-400 tabular-nums">
                      +{d.added}
                    </span>
                  </button>
                );
              })
            : filteredFiles.map((f) => {
                const isSelected = f.id === selectedSourceId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedSourceId(f.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate font-mono">{f.title}</span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                      {(f.bytes / 1024).toFixed(1)}K
                    </span>
                  </button>
                );
              })}
        </div>
      </aside>

      <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 lg:col-span-8 flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="min-w-0">
            <div className="truncate font-mono text-sm font-medium text-slate-100">
              {mode === 'diffs'
                ? selectedDiffFile
                : manifest?.files.find((f) => f.id === selectedSourceId)?.title ?? selectedSourceId}
            </div>
            <div className="text-xs text-slate-400">
              {mode === 'diffs'
                ? 'Unified diff against wagnur/Project-Kovak HEAD'
                : 'Complete patched file snapshot'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!content}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        <div className="max-h-[640px] flex-1 overflow-auto bg-[#080b11] p-5">
          {loading ? (
            <div className="font-mono text-xs text-slate-400">Loading source...</div>
          ) : !content ? (
            <div className="font-mono text-xs text-slate-400">No content available.</div>
          ) : mode === 'diffs' ? (
            <pre className="font-mono text-xs leading-relaxed">
              {content.split('\n').map((line, i) => {
                let cls = 'text-slate-300';
                if (line.startsWith('+') && !line.startsWith('+++')) {
                  cls = 'bg-emerald-500/10 text-emerald-300';
                } else if (line.startsWith('-') && !line.startsWith('---')) {
                  cls = 'bg-rose-500/10 text-rose-300';
                } else if (line.startsWith('@@')) {
                  cls = 'text-sky-400';
                } else if (line.startsWith('diff --git')) {
                  cls = 'font-semibold text-slate-100';
                }
                return (
                  <div key={i} className={`px-2 ${cls}`}>
                    {line || ' '}
                  </div>
                );
              })}
            </pre>
          ) : (
            <pre className="font-mono text-xs leading-relaxed text-slate-200">{content}</pre>
          )}
        </div>
      </div>
    </div>
  );
}
