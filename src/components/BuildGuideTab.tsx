import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { Gtx1060Config } from '../types/workbench';
import { GitHubPublishPanel } from './GitHubPublishPanel';

interface BuildGuideTabProps {
  config: Gtx1060Config;
}

export function BuildGuideTab({ config }: BuildGuideTabProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const applySnippet = `mkdir kovak-3gb && cd kovak-3gb
# Place downloaded kovak-gtx1060-3gb-pascal.patch and apply-gtx1060-3gb.ps1 here
powershell -ExecutionPolicy Bypass -File .\\apply-gtx1060-3gb.ps1`;

  const manualBuildSnippet = `git clone https://github.com/wagnur/Project-Kovak.git
git clone --depth 1 https://github.com/CheatoOfficial/pascalvodka.git

git -C Project-Kovak apply --check ..\\kovak-gtx1060-3gb-pascal.patch
git -C Project-Kovak apply ..\\kovak-gtx1060-3gb-pascal.patch

mkdir Project-Kovak\\vendor\\meshemu\\meshemu\\tools -Force
copy pascalvodka\\third-party\\meshemu\\d3d12.dll Project-Kovak\\vendor\\meshemu\\d3d12.dll
copy pascalvodka\\third-party\\meshemu\\meshemu\\tools\\* Project-Kovak\\vendor\\meshemu\\meshemu\\tools\\

cd Project-Kovak
.\\scripts\\build-release.ps1
.\\dist\\kovak-win64\\scripts\\check-install.ps1`;

  const launchSnippet = `# Replace with your installed game folder containing game_scarlett_master.exe
.\\dist\\kovak-win64\\Run-GTX1060-3GB.cmd "F:\\Games\\YourGameFolder"`;

  const copyBlock = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="space-y-6">
      <GitHubPublishPanel config={config} />

      <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
        <h2 className="text-lg font-semibold text-slate-100">
          Windows Patch, Binary Staging & Compilation Workflow
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
          Compiling the Windows x64 D3D12 runtime requires Rust, MSVC Build Tools, the Windows 10/11 SDK (with{' '}
          <code className="text-emerald-300">dxc.exe</code>), and the prebuilt{' '}
          <code className="text-emerald-300">d3d12.dll</code> / <code className="text-emerald-300">meshemu-conv.exe</code>{' '}
          binaries from <code className="text-slate-200">CheatoOfficial/pascalvodka</code>. Download the bundle artifacts below and run them on your Windows PC.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <a
            href="/api/download/patch"
            className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
          >
            <span>kovak-gtx1060-3gb-pascal.patch</span>
            <Download className="h-4 w-4 shrink-0" />
          </a>

          <a
            href="/api/download/apply-script"
            className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <span>apply-gtx1060-3gb.ps1</span>
            <Download className="h-4 w-4 shrink-0 text-slate-400" />
          </a>

          <a
            href={`/api/download/cmd?${queryParams}`}
            className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <span>Run-GTX1060-3GB.cmd</span>
            <Download className="h-4 w-4 shrink-0 text-slate-400" />
          </a>

          <a
            href="/api/download/ambient-live"
            className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <span>ambient-live.txt</span>
            <Download className="h-4 w-4 shrink-0 text-slate-400" />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-100">
              1. One-Command Automated Setup (Windows PowerShell)
            </h3>
            <button
              type="button"
              onClick={() => copyBlock('auto', applySnippet)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'auto' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'auto' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Clones both repositories, checks and applies the patch, copies meshemu proxy binaries, builds the release ZIP/folder, and verifies everything with check-install.ps1.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#080b11] p-4 font-mono text-xs leading-relaxed text-slate-200">
            {applySnippet}
          </pre>

          <div className="mt-6 flex items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-100">
              3. Launch on GTX 1060 3GB
            </h3>
            <button
              type="button"
              onClick={() => copyBlock('launch', launchSnippet)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'launch' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'launch' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Uses your tuned Run-GTX1060-3GB.cmd preset ({config.resolution}, FSR {config.scale}, Texture Drop {config.textureDrop}, {config.texheapMb} MiB blocks, System32 D3D12Core.dll).
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#080b11] p-4 font-mono text-xs leading-relaxed text-slate-200">
            {launchSnippet}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-100">
              2. Manual Step-by-Step Commands
            </h3>
            <button
              type="button"
              onClick={() => copyBlock('manual', manualBuildSnippet)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'manual' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'manual' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Note: Keep <code className="text-emerald-300">d3d12.dll</code>,{' '}
            <code className="text-emerald-300">meshemu\</code>, and{' '}
            <code className="text-emerald-300">tools\meshemu-conv.exe</code> directly beside{' '}
            <code className="text-slate-200">kovak.exe</code>, and avoid placing a custom{' '}
            <code className="text-slate-200">D3D12\</code> Agility folder there unless{' '}
            <code className="text-emerald-300">KOVAK_AGILITY=0</code> is set.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#080b11] p-4 font-mono text-xs leading-relaxed text-slate-200">
            {manualBuildSnippet}
          </pre>

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-xs leading-relaxed text-slate-300">
            <div className="font-semibold text-slate-100">Check-Install Verification Items</div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
              <li><code className="text-emerald-300">d3d12.dll</code> (698,880 bytes) beside <code className="text-slate-200">kovak.exe</code> for DispatchMesh slot 79 hooking.</li>
              <li><code className="text-emerald-300">tools\meshemu-conv.exe</code> &amp; <code className="text-slate-200">dxcompiler.dll</code> present for MS-to-CS shader translation.</li>
              <li><code className="text-emerald-300">shader-replace\*.miss.dxil</code> generated by <code className="text-slate-200">runtime\build.rs</code> for <code className="text-slate-200">KOVAK_RT_MISS</code>.</li>
              <li><code className="text-emerald-300">ambient-live.txt</code> + <code className="text-slate-200">KOVAK_AMBIENT=0.8</code> for indirect light stand-in without DXR.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
