export type TabId = 'overview' | 'vram' | 'diffs' | 'build';

export interface DiffEntry {
  filePath: string;
  added: number;
  removed: number;
  isNew: boolean;
}

export interface BundleFileEntry {
  id: string;
  relPath: string;
  title: string;
  group: 'patch' | 'rust' | 'shader' | 'meshemu' | 'script';
  language: string;
  exists: boolean;
  bytes: number;
}

export interface BundleManifest {
  patchBytes: number;
  filesChanged: number;
  totalAdded: number;
  totalRemoved: number;
  diffs: DiffEntry[];
  files: BundleFileEntry[];
}

export interface Gtx1060Config {
  resolution: '1280x720' | '1600x900' | '1920x1080';
  scale: '0.50' | '0.59' | '0.67' | '0.77' | '0.90';
  textureDrop: 0 | 1 | 2;
  shadowMesh: 'off' | 'far' | 'all';
  frameGen: 'off' | '2x' | '3x';
  agility: '0' | '620';
  lowVram: '1' | '0';
  aliasShare: '1' | '0';
  texheapMb: 16 | 32;
  ambient: '0.8' | '0';
  skipIntro: '1' | '0';
}

export const DEFAULT_GTX1060_CONFIG: Gtx1060Config = {
  resolution: '1600x900',
  scale: '0.67',
  textureDrop: 1,
  shadowMesh: 'far',
  frameGen: 'off',
  agility: '0',
  lowVram: '1',
  aliasShare: '1',
  texheapMb: 16,
  ambient: '0.8',
  skipIntro: '1',
};
