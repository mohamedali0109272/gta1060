import { useMemo } from 'react';
import { Download } from 'lucide-react';
import type { Gtx1060Config } from '../types/workbench';
import { DEFAULT_GTX1060_CONFIG } from '../types/workbench';

interface VramBudgetTabProps {
  config: Gtx1060Config;
  onChange: (next: Gtx1060Config) => void;
}

const DXGI_BUDGET_MIB = 2450;

export function VramBudgetTab({ config, onChange }: VramBudgetTabProps) {
  const model = useMemo(() => {
    const [outW, outH] = config.resolution.split('x').map(Number);
    const scaleNum = Number(config.scale);
    const intW = Math.round((outW * scaleNum) / 8) * 8;
    const intH = Math.round((outH * scaleNum) / 8) * 8;
    const outMp = (outW * outH) / 1_000_000;
    const intMp = (intW * intH) / 1_000_000;

    // Render targets & G-buffer scale with internal + output pixel counts
    const renderTargetsMib = Math.round(280 + intMp * 185 + outMp * 72);
    // Streamed textures driven by textureDrop + elastic cap + texheap block slack
    const texPoolMib = config.textureDrop === 0 ? 1140 : config.textureDrop === 1 ? 820 : 620;
    const texSlackMib = config.texheapMb === 16 ? 48 : 96;
    const geometryAndMeshemuMib = config.shadowMesh === 'all' ? 275 : config.shadowMesh === 'far' ? 305 : 345;
    const aliasAndCopiesMib = config.aliasShare === '1' ? 195 : 310;
    const upscalerAndFgMib = config.frameGen === 'off' ? 75 : config.frameGen === '2x' ? 235 : 275;
    const runtimeOverheadMib = config.ambient === '0.8' ? 155 : 125;

    const totalMib =
      renderTargetsMib +
      texPoolMib +
      texSlackMib +
      geometryAndMeshemuMib +
      aliasAndCopiesMib +
      upscalerAndFgMib +
      runtimeOverheadMib;

    // Real formulas from engine/renderer/src/cardmem.rs
    const marginMib = config.lowVram === '1' ? 96 : 160;
    const targetMib = DXGI_BUDGET_MIB - Math.max(Math.floor(DXGI_BUDGET_MIB / 32), marginMib);
    const reserveMib = config.lowVram === '1' ? 128 : 256;
    const upscalerRoomMib = config.frameGen !== 'off' ? (config.lowVram === '1' ? 192 : 512) : 0;
    const placementCapMib = Math.floor((DXGI_BUDGET_MIB * 8) / 10) - upscalerRoomMib;

    const headroomMib = DXGI_BUDGET_MIB - totalMib;
    const overTarget = totalMib > targetMib;
    const overBudget = totalMib > DXGI_BUDGET_MIB;

    const segments = [
      { label: 'Streamed Textures', mib: texPoolMib, color: 'bg-sky-500' },
      { label: 'Render Targets & FSR', mib: renderTargetsMib, color: 'bg-emerald-500' },
      { label: 'Geometry & Meshemu', mib: geometryAndMeshemuMib, color: 'bg-amber-500' },
      { label: 'Alias / Placed Copies', mib: aliasAndCopiesMib, color: 'bg-indigo-400' },
      { label: 'Frame Gen / Upscaler', mib: upscalerAndFgMib, color: 'bg-rose-400' },
      { label: 'D3D12MA Slack + Runtime', mib: texSlackMib + runtimeOverheadMib, color: 'bg-slate-500' },
    ];

    return {
      intW,
      intH,
      totalMib,
      targetMib,
      reserveMib,
      placementCapMib,
      headroomMib,
      overTarget,
      overBudget,
      segments,
    };
  }, [config]);

  const queryParams = new URLSearchParams({
    resolution: config.resolution,
    scale: config.scale,
    textureDrop: String(config.textureDrop),
    shadowMesh: config.shadowMesh,
    frameGen: config.frameGen,
    agility: config.agility,
    lowVram: config.lowVram,
    aliasShare: config.aliasShare,
    texheapMb: String(config.texheapMb),
    ambient: config.ambient,
    skipIntro: config.skipIntro,
  }).toString();

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              GTX 1060 3GB DXGI Budget & Allocator Simulator
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Models Windows WDDM 2,450 MiB DXGI budget using the patched cardmem.rs, texheap.rs, and pager.rs thresholds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_GTX1060_CONFIG)}
              className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              Reset 3GB Safe Preset
            </button>
            <a
              href={`/api/download/cmd?${queryParams}`}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Export Run-GTX1060-3GB.cmd
            </a>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Estimated Peak Commit</div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                model.overBudget
                  ? 'text-rose-400'
                  : model.overTarget
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {model.totalMib.toLocaleString()} MiB
            </div>
            <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
              {model.headroomMib >= 0
                ? `${model.headroomMib} MiB under 2,450 MiB ceiling`
                : `${Math.abs(model.headroomMib)} MiB OVER WDDM budget (paging risk)`}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">cardmem::Figures::target()</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {model.targetMib.toLocaleString()} MiB
            </div>
            <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
              Reserve floor: {model.reserveMib} MiB · Cap: {model.placementCapMib} MiB
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Internal Render Resolution</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {model.intW}×{model.intH}
            </div>
            <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
              FSR output: {config.resolution} (scale {config.scale})
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Safety Assessment</div>
            <div
              className={`mt-1 text-lg font-semibold ${
                model.overBudget
                  ? 'text-rose-400'
                  : model.overTarget
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {model.overBudget
                ? 'Device Removal Risk'
                : model.overTarget
                  ? 'Trimming Active (Tight)'
                  : 'Stable Inside Budget'}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {model.overBudget
                ? 'Enable Texture Drop >= 1 and disable MVFG.'
                : model.overTarget
                  ? 'Pressure level 1-3 will thin far mip bands.'
                  : 'Fits comfortably with zero WDDM thrashing.'}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>VRAM Pool Breakdown vs 2,450 MiB WDDM Budget</span>
            <span className="font-mono tabular-nums">
              Target: {model.targetMib} MiB · Ceiling: {DXGI_BUDGET_MIB} MiB
            </span>
          </div>
          <div className="relative h-6 w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950 flex">
            {model.segments.map((seg) => {
              const pct = Math.min(100, (seg.mib / 2800) * 100);
              return (
                <div
                  key={seg.label}
                  style={{ width: `${pct}%` }}
                  title={`${seg.label}: ${seg.mib} MiB`}
                  className={`${seg.color} h-full border-r border-slate-950/60 transition-all duration-200`}
                />
              );
            })}
            <div
              style={{ left: `${(model.targetMib / 2800) * 100}%` }}
              className="absolute inset-y-0 w-0.5 bg-amber-300/80"
              title={`Target: ${model.targetMib} MiB`}
            />
            <div
              style={{ left: `${(DXGI_BUDGET_MIB / 2800) * 100}%` }}
              className="absolute inset-y-0 w-0.5 bg-rose-400"
              title={`WDDM Ceiling: ${DXGI_BUDGET_MIB} MiB`}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {model.segments.map((seg) => (
              <div key={seg.label} className="flex items-center gap-2 text-xs text-slate-300">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${seg.color}`} />
                <span className="truncate">{seg.label}</span>
                <span className="ml-auto font-mono text-slate-400 tabular-nums">{seg.mib}M</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6 space-y-5">
          <h3 className="text-base font-semibold text-slate-100">Display & Shader Workload</h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-300">Output Resolution</span>
              <select
                value={config.resolution}
                onChange={(e) =>
                  onChange({ ...config, resolution: e.target.value as Gtx1060Config['resolution'] })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="1280x720">1280x720 (720p)</option>
                <option value="1600x900">1600x900 (900p Recommended)</option>
                <option value="1920x1080">1920x1080 (1080p)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">FSR Render Scale</span>
              <select
                value={config.scale}
                onChange={(e) =>
                  onChange({ ...config, scale: e.target.value as Gtx1060Config['scale'] })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="0.50">0.50 (Performance)</option>
                <option value="0.59">0.59 (Balanced)</option>
                <option value="0.67">0.67 (Quality · 3GB Sweet Spot)</option>
                <option value="0.77">0.77 (Ultra Quality)</option>
                <option value="0.90">0.90 (PascalVODKA 6GB+ Default)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Texture Detail Drop (KOVAK_TEXTURE_DETAIL)
              </span>
              <select
                value={config.textureDrop}
                onChange={(e) =>
                  onChange({
                    ...config,
                    textureDrop: Number(e.target.value) as Gtx1060Config['textureDrop'],
                  })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value={0}>0 (Stock High — exceeds 3 GB)</option>
                <option value={1}>1 (-1 mip band · 3 GB Default)</option>
                <option value={2}>2 (-2 mip bands · Max Headroom)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Shadow Cascade Mesh Culling
              </span>
              <select
                value={config.shadowMesh}
                onChange={(e) =>
                  onChange({ ...config, shadowMesh: e.target.value as Gtx1060Config['shadowMesh'] })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="far">far (Skip distant cascades — Recommended)</option>
                <option value="all">all (Skip all shadow meshlets)</option>
                <option value="off">off (Keep all shadow meshlets)</option>
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6 space-y-5">
          <h3 className="text-base font-semibold text-slate-100">
            3 GB Memory Policy & Pascal Runtime
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Texheap Block Size (KOVAK_TEXHEAP_MB)
              </span>
              <select
                value={config.texheapMb}
                onChange={(e) =>
                  onChange({ ...config, texheapMb: Number(e.target.value) as 16 | 32 })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value={16}>16 MiB (Ultra-Compact 3 GB)</option>
                <option value={32}>32 MiB (Standard Compact)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Frame Generation (KOVAK_FRAME_GENERATOR)
              </span>
              <select
                value={config.frameGen}
                onChange={(e) =>
                  onChange({ ...config, frameGen: e.target.value as Gtx1060Config['frameGen'] })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="off">off (Recommended for 3 GB VRAM)</option>
                <option value="2x">mvfg 2x (+~160 MiB VRAM)</option>
                <option value="3x">mvfg 3x (+~200 MiB VRAM)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                D3D12 Agility Mode (KOVAK_AGILITY)
              </span>
              <select
                value={config.agility}
                onChange={(e) =>
                  onChange({ ...config, agility: e.target.value as '0' | '620' })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="0">0 (System32 D3D12Core.dll — Pascal Safe)</option>
                <option value="620">620 (Bundled Agility SDK if present)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Alias Pool Sharing (KOVAK_ALIAS_SHARE)
              </span>
              <select
                value={config.aliasShare}
                onChange={(e) =>
                  onChange({ ...config, aliasShare: e.target.value as '1' | '0' })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="1">1 (Share aliased host heaps — saves ~115 MiB)</option>
                <option value="0">0 (Dedicated host copies)</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
