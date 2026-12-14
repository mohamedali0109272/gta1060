import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { BuildGuideTab } from './components/BuildGuideTab';
import { OverviewTab } from './components/OverviewTab';
import { PatchDiffsTab } from './components/PatchDiffsTab';
import { VramBudgetTab } from './components/VramBudgetTab';
import {
  DEFAULT_GTX1060_CONFIG,
  type BundleManifest,
  type Gtx1060Config,
  type TabId,
} from './types/workbench';

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'vram', label: 'VRAM Budget' },
  { id: 'diffs', label: 'Patch Diffs' },
  { id: 'build', label: 'GitHub & Build' },
];

export default function App() {
  const [tab, setTab] = useState<TabId>('build');
  const [manifest, setManifest] = useState<BundleManifest | null>(null);
  const [selectedDiffFile, setSelectedDiffFile] = useState('engine/renderer/src/cardmem.rs');
  const [config, setConfig] = useState<Gtx1060Config>(DEFAULT_GTX1060_CONFIG);

  useEffect(() => {
    fetch('/api/bundle-manifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BundleManifest | null) => {
        if (!data) return;
        setManifest(data);
        if (data.diffs.length > 0 && !data.diffs.some((d) => d.filePath === selectedDiffFile)) {
          setSelectedDiffFile(data.diffs[0].filePath);
        }
      })
      .catch(() => {});
  }, []);

  const handleInspectFile = (filePath: string) => {
    setSelectedDiffFile(filePath);
    setTab('diffs');
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0f17]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="shrink-0 whitespace-nowrap font-display text-base font-bold tracking-tight text-slate-100"
          >
            Kovak Pascal 3GB
          </button>

          <nav className="flex items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <a
            href="/api/download/patch"
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Download className="h-3.5 w-3.5" />
            Download Patch
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
              Project Kovak — GTX 1060 3GB & Pascal Mesh Port
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm text-slate-400">
              Combines Pascal mesh-shader emulation, indirect lighting stand-ins, and DXR &lt; 1.1 miss shaders from{' '}
              <span className="font-mono text-slate-300">CheatoOfficial/pascalvodka</span> with 3 GB DXGI memory-budget tuning for{' '}
              <span className="font-mono text-slate-300">wagnur/Project-Kovak</span>.
            </p>
          </div>
          {manifest && (
            <div className="font-mono text-xs text-slate-400 tabular-nums">
              Patch size {(manifest.patchBytes / 1024).toFixed(1)} KiB · {manifest.filesChanged} files
            </div>
          )}
        </div>

        {tab === 'overview' && (
          <OverviewTab
            manifest={manifest}
            onNavigate={setTab}
            onInspectFile={handleInspectFile}
          />
        )}
        {tab === 'vram' && <VramBudgetTab config={config} onChange={setConfig} />}
        {tab === 'diffs' && (
          <PatchDiffsTab
            manifest={manifest}
            selectedDiffFile={selectedDiffFile}
            onSelectDiffFile={setSelectedDiffFile}
          />
        )}
        {tab === 'build' && <BuildGuideTab config={config} />}
      </main>
    </div>
  );
}
