import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';

const ROOT_DIR = process.cwd();
const BUNDLE_DIR = path.resolve(ROOT_DIR, 'patch-bundle');
const PATCH_FILE = path.resolve(BUNDLE_DIR, 'kovak-gtx1060-3gb-pascal.patch');

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_SCOPE = 'repo';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

interface AllowlistedFile {
  id: string;
  relPath: string;
  title: string;
  group: 'patch' | 'rust' | 'shader' | 'meshemu' | 'script';
  language: string;
}

const ALLOWLIST: AllowlistedFile[] = [
  { id: 'patch', relPath: 'kovak-gtx1060-3gb-pascal.patch', title: 'Unified Git Patch (wagnur/Project-Kovak)', group: 'patch', language: 'diff' },
  { id: 'apply', relPath: 'apply-gtx1060-3gb.ps1', title: 'Windows Patch & Build Script (apply-gtx1060-3gb.ps1)', group: 'script', language: 'powershell' },
  { id: 'cmd', relPath: 'Run-GTX1060-3GB.cmd', title: 'Default GTX 1060 3GB Launcher (Run-GTX1060-3GB.cmd)', group: 'script', language: 'bat' },
  { id: 'ambient-live', relPath: 'ambient-live.txt', title: 'Indirect Light Stand-in Config (ambient-live.txt)', group: 'meshemu', language: 'ini' },
  { id: 'meshemu-rs', relPath: 'sources/meshemu.rs', title: 'engine/renderer/src/meshemu.rs', group: 'rust', language: 'rust' },
  { id: 'ambient-rs', relPath: 'sources/ambient.rs', title: 'engine/renderer/src/ambient.rs', group: 'rust', language: 'rust' },
  { id: 'agility-rs', relPath: 'sources/agility.rs', title: 'runtime/src/agility.rs', group: 'rust', language: 'rust' },
  { id: 'cardmem-rs', relPath: 'sources/cardmem.rs', title: 'engine/renderer/src/cardmem.rs (3GB VRAM Policy)', group: 'rust', language: 'rust' },
  { id: 'texheap-rs', relPath: 'sources/texheap.rs', title: 'engine/renderer/src/texheap.rs (16 MiB Blocks)', group: 'rust', language: 'rust' },
  { id: 'pager-rs', relPath: 'sources/pager.rs', title: 'engine/renderer/src/pager.rs (1.5 GiB Elastic Cap)', group: 'rust', language: 'rust' },
  { id: 'trace-shadow', relPath: 'sources/trace_shadow_rays.hlsli', title: 'resources/shaders/replace/trace_shadow_rays.hlsli', group: 'shader', language: 'hlsl' },
  { id: 'check-install', relPath: 'sources/check-install.ps1', title: 'scripts/check-install.ps1', group: 'script', language: 'powershell' },
  { id: 'meshemu-skip', relPath: 'meshemu/skip.txt', title: 'vendor/meshemu/meshemu/skip.txt', group: 'meshemu', language: 'text' },
  { id: 'meshemu-corner', relPath: 'meshemu/corner.txt', title: 'vendor/meshemu/meshemu/corner.txt', group: 'meshemu', language: 'text' },
  { id: 'meshemu-batch', relPath: 'meshemu/batch.txt', title: 'vendor/meshemu/meshemu/batch.txt', group: 'meshemu', language: 'text' },
  { id: 'meshemu-wave', relPath: 'meshemu/wave-reads-all.txt', title: 'vendor/meshemu/meshemu/wave-reads-all.txt', group: 'meshemu', language: 'text' },
  { id: 'meshemu-readme', relPath: 'meshemu/README.md', title: 'vendor/meshemu/meshemu/README.md', group: 'meshemu', language: 'markdown' },
];

interface ParsedDiffFile {
  filePath: string;
  added: number;
  removed: number;
  isNew: boolean;
  diffText: string;
}

function parsePatchFile(raw: string): ParsedDiffFile[] {
  const sections = raw.split(/^diff --git /m).filter(Boolean);
  return sections.map((section) => {
    const firstLineEnd = section.indexOf('\n');
    const header = firstLineEnd === -1 ? section : section.slice(0, firstLineEnd);
    const match = header.match(/^a\/(.+?)\s+b\/(.+)$/);
    const filePath = match ? match[2] : header.trim();
    const lines = section.split('\n');
    let added = 0;
    let removed = 0;
    let isNew = false;
    for (const line of lines) {
      if (line.startsWith('new file mode')) isNew = true;
      else if (line.startsWith('+') && !line.startsWith('+++')) added++;
      else if (line.startsWith('-') && !line.startsWith('---')) removed++;
    }
    return {
      filePath,
      added,
      removed,
      isNew,
      diffText: 'diff --git ' + section,
    };
  });
}

function sanitizeConfig(query: Record<string, unknown>) {
  const allowedRes = new Set(['1280x720', '1600x900', '1920x1080']);
  const resolution = typeof query['resolution'] === 'string' && allowedRes.has(query['resolution'])
    ? query['resolution']
    : '1600x900';

  const allowedScale = new Set(['0.50', '0.59', '0.67', '0.77', '0.90']);
  const scale = typeof query['scale'] === 'string' && allowedScale.has(query['scale'])
    ? query['scale']
    : '0.67';

  const texDropNum = Number(query['textureDrop']);
  const textureDrop = Number.isInteger(texDropNum) && texDropNum >= 0 && texDropNum <= 2
    ? texDropNum
    : 1;

  const allowedShadow = new Set(['off', 'far', 'all']);
  const shadowMesh = typeof query['shadowMesh'] === 'string' && allowedShadow.has(query['shadowMesh'])
    ? query['shadowMesh']
    : 'far';

  const allowedFg = new Set(['off', '2x', '3x']);
  const frameGen = typeof query['frameGen'] === 'string' && allowedFg.has(query['frameGen'])
    ? query['frameGen']
    : 'off';

  const agility = query['agility'] === '620' ? '620' : '0';
  const lowVram = query['lowVram'] === '0' ? '0' : '1';
  const aliasShare = query['aliasShare'] === '0' ? '0' : '1';
  const texheapMbNum = Number(query['texheapMb']);
  const texheapMb = texheapMbNum === 16 || texheapMbNum === 32 ? texheapMbNum : 16;
  const ambient = query['ambient'] === '0' ? '0' : '0.8';
  const skipIntro = query['skipIntro'] === '0' ? '0' : '1';

  return {
    resolution,
    scale,
    textureDrop,
    shadowMesh,
    frameGen,
    agility,
    lowVram,
    aliasShare,
    texheapMb,
    ambient,
    skipIntro,
  };
}

function buildRunCmd(cfg: ReturnType<typeof sanitizeConfig>): string {
  const fgGenLine = cfg.frameGen === 'off'
    ? 'set "KOVAK_FRAME_GENERATOR=off"\r\nset "KOVAK_FRAME_GENERATION=off"'
    : `set "KOVAK_FRAME_GENERATOR=mvfg"\r\nset "KOVAK_FRAME_GENERATION=${cfg.frameGen}"\r\nset "KOVAK_FG_HUDLESS=1"\r\nset "KOVAK_FG_TURN_RESET=8"`;

  const shadowLine = cfg.shadowMesh === 'off'
    ? 'rem KOVAK_SKIP_SHADOW_MESH disabled'
    : `set "KOVAK_SKIP_SHADOW_MESH=${cfg.shadowMesh}"`;

  const agilityLine = cfg.agility === '0'
    ? 'set "KOVAK_AGILITY=0"'
    : 'rem Using Agility SDK 1.620.2 if D3D12\\D3D12Core.dll exists';

  const ambientLines = cfg.ambient === '0'
    ? 'rem KOVAK_AMBIENT disabled'
    : [
        'set "KOVAK_AMBIENT=0.8"',
        'set "KOVAK_AMBIENT_ASIDE=1"',
        'if exist "%~dp0ambient-live.txt" set "KOVAK_AMBIENT_LIVE=%~dp0ambient-live.txt"',
      ].join('\r\n');

  return [
    '@echo off',
    'setlocal',
    'rem ---------------------------------------------------------------',
    'rem  Project Kovak - GTX 1060 3GB (Pascal + Mesh Emulation) Launcher',
    `rem  Generated preset: ${cfg.resolution} @ FSR ${cfg.scale}, TexDrop=${cfg.textureDrop}, Block=${cfg.texheapMb}MiB`,
    'rem ---------------------------------------------------------------',
    '',
    'set "GAME=%~1"',
    'set "KOVAK_RESOLUTION=%~2"',
    'if defined GAME (',
    '    if exist "%GAME%\\" (',
    '        set "GAMEDIR=%GAME%"',
    '    ) else (',
    '        set "GAMEDIR=%~dp1"',
    '    )',
    ')',
    'if not defined GAMEDIR (',
    '    echo.',
    '    echo   Usage: Run-GTX1060-3GB.cmd "F:\\Games\\YourGameFolder"',
    '    echo          or:  Run-GTX1060-3GB.cmd "F:\\Games\\YourGameFolder\\game_scarlett_master.exe"',
    '    echo.',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'set "GAME_EXE=%GAMEDIR%\\game_scarlett_master.exe"',
    'if not exist "%GAME_EXE%" (',
    '    echo   No game_scarlett_master.exe in "%GAMEDIR%"',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    `if "%KOVAK_RESOLUTION%"=="" set "KOVAK_RESOLUTION=${cfg.resolution}"`,
    '',
    'if exist "%~dp0fsr\\amd_fidelityfx_loader_dx12.dll" set "KOVAK_FSR_PATH=%~dp0fsr"',
    '',
    'rem --- GTX 1060 3GB VRAM budget & Pascal D3D12 compatibility ---',
    agilityLine,
    `set "KOVAK_LOW_VRAM=${cfg.lowVram}"`,
    `set "KOVAK_ALIAS_SHARE=${cfg.aliasShare}"`,
    `set "KOVAK_TEXHEAP_MB=${cfg.texheapMb}"`,
    `set "KOVAK_TEXTURE_DETAIL=${cfg.textureDrop}"`,
    '',
    'rem --- Upscaling & frame pacing ---',
    'set "KOVAK_UPSCALER=fsr"',
    `set "KOVAK_UPSCALER_SCALE=${cfg.scale}"`,
    'set "KOVAK_SHARPENING=0.5"',
    fgGenLine,
    shadowLine,
    'set "KOVAK_FRAME_RATE=60"',
    'set "KOVAK_REFLEX=boost"',
    'set "KOVAK_DISPLAY_MODE=windowed"',
    'set "KOVAK_PROMPTS=xbox"',
    '',
    'rem --- Indirect lighting stand-in (Pascal / < DXR 1.1) ---',
    ambientLines,
    'set "KOVAK_SKIP_PIPELINES=f22a76fcb967ee59,b58eb3ca6ee46427,f607780aa8e502d0"',
    '',
    'rem --- Startup & hitch reporting ---',
    `set "KOVAK_SKIP_INTRO=${cfg.skipIntro}"`,
    'set "KOVAK_HITCH_MS=70"',
    '',
    '"%~dp0kovak.exe" run "%GAME_EXE%" --execute --console series-s',
    'exit /b %ERRORLEVEL%',
    '',
  ].join('\r\n');
}

function buildEnvConfigText(cfg: ReturnType<typeof sanitizeConfig>): string {
  return [
    '# Project Kovak - GTX 1060 3GB Preset Reference',
    `KOVAK_RESOLUTION=${cfg.resolution}`,
    'KOVAK_UPSCALER=fsr',
    `KOVAK_UPSCALER_SCALE=${cfg.scale}`,
    `KOVAK_TEXTURE_DETAIL=${cfg.textureDrop}`,
    `KOVAK_LOW_VRAM=${cfg.lowVram}`,
    `KOVAK_ALIAS_SHARE=${cfg.aliasShare}`,
    `KOVAK_TEXHEAP_MB=${cfg.texheapMb}`,
    `KOVAK_SKIP_SHADOW_MESH=${cfg.shadowMesh}`,
    `KOVAK_FRAME_GENERATOR=${cfg.frameGen === 'off' ? 'off' : 'mvfg'}`,
    `KOVAK_FRAME_GENERATION=${cfg.frameGen}`,
    `KOVAK_AGILITY=${cfg.agility}`,
    `KOVAK_AMBIENT=${cfg.ambient}`,
    'KOVAK_AMBIENT_ASIDE=1',
    'KOVAK_SKIP_PIPELINES=f22a76fcb967ee59,b58eb3ca6ee46427,f607780aa8e502d0',
    `KOVAK_SKIP_INTRO=${cfg.skipIntro}`,
    '',
  ].join('\n');
}

function buildBundleReadme(cfg: ReturnType<typeof sanitizeConfig>): string {
  return [
    '# Project Kovak — GTX 1060 3GB & Pascal Mesh-Shader Support',
    '',
    'Ports Pascal mesh-shader emulation (`meshemu`), indirect lighting stand-in (`ambient.rs`), DXR < 1.1 miss shaders (`KOVAK_RT_MISS`), and System32 Agility SDK selection from `CheatoOfficial/pascalvodka` onto `wagnur/Project-Kovak`, tuned specifically for 3 GB VRAM GPUs (GTX 1060 3GB).',
    '',
    '## Quick Build & Launch (Windows)',
    '',
    '```powershell',
    'powershell -ExecutionPolicy Bypass -File .\\apply-gtx1060-3gb.ps1',
    '```',
    '',
    'Then launch your game:',
    '',
    '```cmd',
    'dist\\kovak-win64\\Run-GTX1060-3GB.cmd "F:\\Games\\YourGameFolder"',
    '```',
    '',
    '## Included Preset Defaults',
    `- Resolution: \`${cfg.resolution}\` (FSR scale \`${cfg.scale}\`)`,
    `- Texture Detail Drop: \`${cfg.textureDrop}\` (\`KOVAK_TEXTURE_DETAIL\`)`,
    `- D3D12MA Texheap Block Size: \`${cfg.texheapMb} MiB\` (\`KOVAK_TEXHEAP_MB\`)`,
    `- Far Shadow Mesh Culling: \`${cfg.shadowMesh}\` (\`KOVAK_SKIP_SHADOW_MESH\`)`,
    `- Agility SDK Override: \`${cfg.agility}\` (\`KOVAK_AGILITY\`)`,
    '',
  ].join('\n');
}

async function githubFetch(token: string, apiPath: string, init: RequestInit = {}) {
  const resp = await fetch(`https://api.github.com${apiPath}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'Kovak-Pascal-3GB-Workbench',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.headers || {}),
    },
  });
  const text = await resp.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: resp.ok, status: resp.status, json, text };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());

  const patchRaw = fs.existsSync(PATCH_FILE) ? fs.readFileSync(PATCH_FILE, 'utf8') : '';
  const parsedDiffs = parsePatchFile(patchRaw);

  // --- OAuth Endpoints ---
  app.get('/api/auth/url', (_req, res) => {
    const clientId = process.env['GITHUB_CLIENT_ID'];
    if (!clientId) {
      res.status(500).json({ error: 'GITHUB_CLIENT_ID is not configured in Settings > Secrets.' });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: GITHUB_SCOPE,
      state,
    });
    res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const tokenResp = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env['GITHUB_CLIENT_ID'] || '',
          client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string; error_description?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionToken(sessionId, tokenData.access_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
    }
  });

  app.get('/api/auth/status', async (req, res) => {
    const configured = Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']);
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.json({ configured, connected: false, user: null });
      return;
    }

    try {
      const userRes = await githubFetch(token, '/user');
      if (!userRes.ok) {
        deleteSessionToken(sid);
        res.json({ configured, connected: false, user: null });
        return;
      }
      const user = userRes.json as { login?: string; avatar_url?: string };
      res.json({
        configured,
        connected: true,
        user: { login: user.login || '', avatarUrl: user.avatar_url || '' },
      });
    } catch {
      res.json({ configured, connected: false, user: null });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  app.post('/api/github/publish', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.status(401).json({ error: 'Connect your GitHub account first.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawRepoName = typeof body['repoName'] === 'string' ? body['repoName'].trim() : '';
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(rawRepoName)) {
      res.status(400).json({ error: 'Repository name must be 1-100 characters (letters, digits, ., _, -).' });
      return;
    }
    const isPrivate = body['visibility'] === 'private';
    const cfg = sanitizeConfig((body['config'] && typeof body['config'] === 'object' ? body['config'] : {}) as Record<string, unknown>);

    try {
      const userRes = await githubFetch(token, '/user');
      const owner = (userRes.json as { login?: string } | null)?.login;
      if (!userRes.ok || !owner) {
        res.status(401).json({ error: 'GitHub session expired. Reconnect your account.' });
        return;
      }

      const ownerEnc = encodeURIComponent(owner);
      const repoEnc = encodeURIComponent(rawRepoName);
      let repoRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}`);
      let defaultBranch = 'main';

      if (repoRes.status === 404) {
        repoRes = await githubFetch(token, '/user/repos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: rawRepoName,
            private: isPrivate,
            description: 'GTX 1060 3GB and Pascal mesh-shader emulation port for wagnur/Project-Kovak',
            auto_init: true,
          }),
        });
        if (!repoRes.ok) {
          const msg = (repoRes.json as { message?: string } | null)?.message || 'Could not create GitHub repository';
          res.status(400).json({ error: msg });
          return;
        }
      } else if (!repoRes.ok) {
        const msg = (repoRes.json as { message?: string } | null)?.message || 'Could not access GitHub repository';
        res.status(400).json({ error: msg });
        return;
      }

      const repoData = repoRes.json as { default_branch?: string; html_url?: string };
      defaultBranch = repoData.default_branch || 'main';
      const repoUrl = repoData.html_url || `https://github.com/${owner}/${rawRepoName}`;

      // Ensure branch ref exists (handles empty repos created without auto_init)
      let refRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/ref/heads/${encodeURIComponent(defaultBranch)}`);
      if (refRes.status === 404 || refRes.status === 409) {
        const seedRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/contents/README.md`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: 'Initialize repository',
            content: Buffer.from(buildBundleReadme(cfg), 'utf8').toString('base64'),
            branch: defaultBranch,
          }),
        });
        if (!seedRes.ok) {
          res.status(400).json({ error: 'Failed to initialize empty repository branch.' });
          return;
        }
        refRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/ref/heads/${encodeURIComponent(defaultBranch)}`);
      }

      const headSha = (refRes.json as { object?: { sha?: string } } | null)?.object?.sha;
      if (!refRes.ok || !headSha) {
        res.status(400).json({ error: `Could not resolve branch heads/${defaultBranch}.` });
        return;
      }

      const headCommitRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/commits/${encodeURIComponent(headSha)}`);
      const baseTreeSha = (headCommitRes.json as { tree?: { sha?: string } } | null)?.tree?.sha;
      if (!headCommitRes.ok || !baseTreeSha) {
        res.status(400).json({ error: 'Could not resolve base tree SHA.' });
        return;
      }

      const uploadEntries: { repoPath: string; content: string }[] = [
        { repoPath: 'README.md', content: buildBundleReadme(cfg) },
        { repoPath: 'Run-GTX1060-3GB.cmd', content: buildRunCmd(cfg) },
        { repoPath: 'kovak-gtx1060-3gb.env', content: buildEnvConfigText(cfg) },
      ];

      for (const item of ALLOWLIST) {
        if (item.relPath === 'Run-GTX1060-3GB.cmd') continue;
        const resolved = path.resolve(BUNDLE_DIR, item.relPath);
        if (!resolved.startsWith(BUNDLE_DIR + path.sep) || !fs.existsSync(resolved)) continue;
        uploadEntries.push({
          repoPath: item.relPath,
          content: fs.readFileSync(resolved, 'utf8'),
        });
      }

      const treeItems: { path: string; mode: string; type: string; sha: string }[] = [];
      for (const entry of uploadEntries) {
        const blobRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/blobs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: Buffer.from(entry.content, 'utf8').toString('base64'),
            encoding: 'base64',
          }),
        });
        const blobSha = (blobRes.json as { sha?: string } | null)?.sha;
        if (!blobRes.ok || !blobSha) {
          res.status(400).json({ error: `Failed to upload ${entry.repoPath} blob.` });
          return;
        }
        treeItems.push({ path: entry.repoPath, mode: '100644', type: 'blob', sha: blobSha });
      }

      const treeRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/trees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
      });
      const newTreeSha = (treeRes.json as { sha?: string } | null)?.sha;
      if (!treeRes.ok || !newTreeSha) {
        res.status(400).json({ error: 'Failed to create Git tree.' });
        return;
      }

      const commitRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/commits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'Add Project Kovak GTX 1060 3GB + Pascal meshemu patch bundle',
          tree: newTreeSha,
          parents: [headSha],
        }),
      });
      const newCommitSha = (commitRes.json as { sha?: string } | null)?.sha;
      if (!commitRes.ok || !newCommitSha) {
        res.status(400).json({ error: 'Failed to create Git commit.' });
        return;
      }

      const updateRefRes = await githubFetch(token, `/repos/${ownerEnc}/${repoEnc}/git/refs/heads/${encodeURIComponent(defaultBranch)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha: newCommitSha }),
      });
      if (!updateRefRes.ok) {
        res.status(400).json({ error: 'Failed to update branch ref.' });
        return;
      }

      res.json({
        ok: true,
        repoUrl,
        branch: defaultBranch,
        commitSha: newCommitSha,
        filesUploaded: treeItems.length,
      });
    } catch (err) {
      console.error('GitHub publish error:', err);
      res.status(500).json({ error: 'Failed while publishing to GitHub.' });
    }
  });

  // --- Bundle & Config Endpoints ---
  app.get('/api/bundle-manifest', (_req, res) => {
    const totalAdded = parsedDiffs.reduce((acc, d) => acc + d.added, 0);
    const totalRemoved = parsedDiffs.reduce((acc, d) => acc + d.removed, 0);
    const patchBytes = fs.existsSync(PATCH_FILE) ? fs.statSync(PATCH_FILE).size : 0;

    res.json({
      patchBytes,
      filesChanged: parsedDiffs.length,
      totalAdded,
      totalRemoved,
      diffs: parsedDiffs.map(({ filePath, added, removed, isNew }) => ({
        filePath,
        added,
        removed,
        isNew,
      })),
      files: ALLOWLIST.map((item) => {
        const full = path.resolve(BUNDLE_DIR, item.relPath);
        const safe = full.startsWith(BUNDLE_DIR + path.sep);
        const exists = safe && fs.existsSync(full);
        const bytes = exists ? fs.statSync(full).size : 0;
        return { ...item, exists, bytes };
      }),
    });
  });

  app.get('/api/file', (req, res) => {
    const id = typeof req.query['id'] === 'string' ? req.query['id'] : '';
    const entry = ALLOWLIST.find((f) => f.id === id);
    if (!entry) {
      res.status(404).json({ error: 'Unknown file identifier' });
      return;
    }
    const full = path.resolve(BUNDLE_DIR, entry.relPath);
    if (!full.startsWith(BUNDLE_DIR + path.sep) || !fs.existsSync(full)) {
      res.status(404).json({ error: 'Bundle file missing' });
      return;
    }
    const content = fs.readFileSync(full, 'utf8');
    res.json({
      id: entry.id,
      title: entry.title,
      language: entry.language,
      bytes: Buffer.byteLength(content, 'utf8'),
      content,
    });
  });

  app.get('/api/diff', (req, res) => {
    const filePath = typeof req.query['file'] === 'string' ? req.query['file'] : '';
    const found = parsedDiffs.find((d) => d.filePath === filePath);
    if (!found) {
      res.status(404).json({ error: 'Diff entry not found' });
      return;
    }
    res.json(found);
  });

  app.get('/api/download/patch', (_req, res) => {
    if (!fs.existsSync(PATCH_FILE)) {
      res.status(404).send('Patch file missing');
      return;
    }
    res.setHeader('Content-Type', 'text/x-patch; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="kovak-gtx1060-3gb-pascal.patch"');
    res.sendFile(PATCH_FILE);
  });

  app.get('/api/download/apply-script', (_req, res) => {
    const scriptPath = path.resolve(BUNDLE_DIR, 'apply-gtx1060-3gb.ps1');
    if (!scriptPath.startsWith(BUNDLE_DIR + path.sep) || !fs.existsSync(scriptPath)) {
      res.status(404).send('Apply script missing');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="apply-gtx1060-3gb.ps1"');
    res.sendFile(scriptPath);
  });

  app.get('/api/download/ambient-live', (_req, res) => {
    const ambientPath = path.resolve(BUNDLE_DIR, 'ambient-live.txt');
    if (!ambientPath.startsWith(BUNDLE_DIR + path.sep) || !fs.existsSync(ambientPath)) {
      res.status(404).send('ambient-live.txt missing');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ambient-live.txt"');
    res.sendFile(ambientPath);
  });

  app.get('/api/download/cmd', (req, res) => {
    const cfg = sanitizeConfig(req.query as Record<string, unknown>);
    const content = buildRunCmd(cfg);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Run-GTX1060-3GB.cmd"');
    res.send(content);
  });

  app.get('/api/download/env-preset', (req, res) => {
    const cfg = sanitizeConfig(req.query as Record<string, unknown>);
    const content = buildEnvConfigText(cfg);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="kovak-gtx1060-3gb.env"');
    res.send(content);
  });

  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('Kovak Pascal 3GB Workbench listening on http://0.0.0.0:3000');
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
