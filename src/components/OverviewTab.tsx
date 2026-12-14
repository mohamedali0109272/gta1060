import type { BundleManifest, TabId } from '../types/workbench';

interface OverviewTabProps {
  manifest: BundleManifest | null;
  onNavigate: (tab: TabId) => void;
  onInspectFile: (filePath: string) => void;
}

const PORT_MODULES = [
  {
    subsystem: 'Mesh Shader Proxy & Corner Batches',
    source: 'CheatoOfficial/pascalvodka',
    files: 'engine/renderer/src/meshemu.rs, draw.rs, list.rs, host.rs',
    summary:
      'Loads d3d12.dll beside kovak.exe to emulate D3D12 Mesh Shaders (DispatchMesh slot 79) via compute + meshemu-conv.exe, plus single-pass GPU corner indirect draw expansion.',
  },
  {
    subsystem: 'Indirect Light Stand-In & Specular Fallback',
    source: 'CheatoOfficial/pascalvodka',
    files: 'engine/renderer/src/ambient.rs, pipeline.rs, draw.rs',
    summary:
      'Ports the ambient diffuse/specular resolve stand-in (KOVAK_AMBIENT, KOVAK_AMBIENT_LIVE) and skips broken ray-walking pipelines (KOVAK_SKIP_PIPELINES) on GPUs below DXR 1.1.',
  },
  {
    subsystem: 'DXR < 1.1 RayQuery & Shader Miss Variants',
    source: 'CheatoOfficial/pascalvodka',
    files: 'engine/translation/src/emit/rayquery.rs, sites.rs, shader_replace.rs, runtime/build.rs',
    summary:
      'Auto-detects RaytracingTier < 1.1 at device creation, replaces RayQuery ops with synthetic misses, and compiles .miss.dxil variants (-D KOVAK_RT_MISS=1) for shadow ray passes.',
  },
  {
    subsystem: 'Windows System32 Agility Selection',
    source: 'CheatoOfficial/pascalvodka',
    files: 'runtime/src/agility.rs, runtime/src/main.rs',
    summary:
      'Checks KOVAK_AGILITY=0 or missing D3D12Core.dll before D3D12 loads so Pascal cards cleanly pair System32 D3D12Core.dll with the meshemu d3d12.dll proxy.',
  },
  {
    subsystem: 'GTX 1060 3GB VRAM Budget & Allocator Tuning',
    source: 'Custom 3 GB Policy',
    files: 'engine/renderer/src/cardmem.rs, texheap.rs, pager.rs',
    summary:
      'Detects <= 3600 MiB GPUs at adapter init, sets 96 MiB target margin, 128 MiB trim reserve, 192 MiB upscaler room, 16 MiB D3D12MA blocks, 1536 MiB pager cap, and texture_drop=1.',
  },
  {
    subsystem: 'Far Shadow Cascade Mesh Culling',
    source: 'CheatoOfficial/pascalvodka',
    files: 'engine/renderer/src/draw.rs (KOVAK_SKIP_SHADOW_MESH)',
    summary:
      'Drops indirect and direct meshlet dispatches targeting distant shadow cascades while preserving near cascades, reducing Pascal compute-emulated vertex pressure.',
  },
];

const ENV_DIFF_ROWS = [
  { key: 'Block Size (texheap.rs)', stock: '32 MiB (retained 96 MiB slack)', gtx3gb: '16 MiB (BLOCK_ULTRA_COMPACT)' },
  { key: 'Target Margin (cardmem.rs)', stock: '160 MiB below DXGI budget', gtx3gb: '96 MiB below DXGI budget' },
  { key: 'Trim Reserve (cardmem.rs)', stock: '256 MiB floor', gtx3gb: '128 MiB floor' },
  { key: 'Upscaler Room (placement_cap)', stock: '512 MiB reserved', gtx3gb: '192 MiB reserved' },
  { key: 'Streaming Elastic Cap (pager.rs)', stock: 'Unbounded (up to full arena)', gtx3gb: 'Capped at 1,536 MiB' },
  { key: 'Default Texture Drop', stock: '0 (Full mip bands)', gtx3gb: '1 (Auto if KOVAK_TEXTURE_DETAIL unset)' },
];

export function OverviewTab({ manifest, onNavigate, onInspectFile }: OverviewTabProps) {
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Target Adapter
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
            GTX 1060 3GB
          </div>
          <div className="mt-1 text-xs text-slate-400">
            GP106 Pascal · SM 6.1 · 2,450 MiB DXGI budget
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Patch Footprint
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            {manifest ? `${manifest.filesChanged} files` : '—'}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {manifest
              ? `+${manifest.totalAdded.toLocaleString()} / -${manifest.totalRemoved.toLocaleString()} lines`
              : 'Loading patch manifest...'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Texheap Granularity
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            16 MiB
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Halves D3D12MA fragmentation slack vs 32 MiB
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Mesh Shader Strategy
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
            meshemu + Corners
          </div>
          <div className="mt-1 text-xs text-slate-400">
            d3d12.dll compute proxy + GPU corner batching
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                Ported Pascal & GTX 1060 3GB Architecture
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Verified source-level integration from CheatoOfficial/pascalvodka onto wagnur/Project-Kovak.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('diffs')}
              className="shrink-0 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              Inspect Diffs
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-800/70">
            {PORT_MODULES.map((mod) => (
              <div key={mod.subsystem} className="py-4 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">{mod.subsystem}</h3>
                  <span className="font-mono text-xs text-emerald-400">{mod.source}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{mod.summary}</p>
                <div className="mt-1.5 font-mono text-[11px] text-slate-400">{mod.files}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
            <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  3 GB vs 6 GB Policy Deltas
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Why PascalVODKA defaults spill on 3 GB cards and how Kovak fixes it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('vram')}
                className="shrink-0 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
              >
                Tune VRAM
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2 font-medium">Policy Parameter</th>
                    <th className="pb-2 font-medium">Stock (6 GB+)</th>
                    <th className="pb-2 font-medium text-emerald-300">GTX 1060 3GB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {ENV_DIFF_ROWS.map((row) => (
                    <tr key={row.key}>
                      <td className="py-2.5 pr-3 font-medium text-slate-200">{row.key}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-400">{row.stock}</td>
                      <td className="py-2.5 font-mono text-emerald-300">{row.gtx3gb}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
            <h2 className="text-base font-semibold text-slate-100">Key Modified Files</h2>
            <p className="mt-1 text-xs text-slate-400">
              Click any patched file to inspect its exact diff in the explorer.
            </p>
            <div className="mt-3 space-y-1.5">
              {(manifest?.diffs ?? []).slice(0, 8).map((d) => (
                <button
                  key={d.filePath}
                  type="button"
                  onClick={() => onInspectFile(d.filePath)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800/70 bg-slate-900/60 px-3 py-2 text-left text-xs transition hover:border-slate-700 hover:bg-slate-800/70"
                >
                  <span className="truncate font-mono text-slate-200">{d.filePath}</span>
                  <span className="ml-3 shrink-0 font-mono text-[11px] text-emerald-400 tabular-nums">
                    +{d.added} / -{d.removed}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
