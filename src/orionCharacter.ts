/**
 * Shared character/appearance configuration for ORION.
 *
 * The built-in ORION character ships with the clips: Idle, Walk, Run.
 * There are no dedicated Listening / Thinking / Speaking clips, so those interface
 * states resolve to the real Idle clip. If a model adds dedicated clips (e.g. a
 * Mixamo FBX with "Talking" or "Listening"), they are picked up automatically.
 * Clips are never invented.
 */

export type CharacterState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type CharacterAssetKind = 'builtin' | 'library' | 'uploaded';

export type CharacterFormat = 'glb' | 'fbx';

export type CharacterSource = {
  id: string;
  name: string;
  url: string;
  kind: CharacterAssetKind;
  format: CharacterFormat;
  description?: string;
  thumbnail?: string;
  size?: number;
};

export type CharacterRigInfo = {
  hasSkeleton: boolean;
  bones: number;
  morphTargets: string[];
  blinkCapable: boolean;
  clipsAnimateMorphs: boolean;
};

export type CharacterModelInfo = {
  /** Stable identity of the resolved clip set, used to avoid redundant state updates. */
  key: string;
  clips: string[];
  resolved: Record<CharacterState, string | null>;
  rig: CharacterRigInfo;
};

/** Asset id used for the ORION orb. Character assets use their own string ids. */
export const ORB_SELECTION = 'orb';
export type AppearanceSelection = typeof ORB_SELECTION | string;
export type OrionAppearance = AppearanceSelection;

export const MAIN_CHARACTER_ID = 'orion-character';

export const CHARACTER_STATE_META: Record<CharacterState, { label: string; caption: string }> = {
  idle: { label: 'Idle', caption: 'Standing by' },
  listening: { label: 'Listening', caption: 'Listening for your command' },
  thinking: { label: 'Thinking', caption: 'Working on your request' },
  speaking: { label: 'Speaking', caption: 'Delivering ORION’s response' },
};

export const CHARACTER_STATE_ORDER: CharacterState[] = ['idle', 'listening', 'thinking', 'speaking'];

/** Vite's BASE_URL keeps assets reachable if the app is deployed under a sub-path. */
export const BASE_URL = import.meta.env.BASE_URL;
export const MAIN_CHARACTER_URL = `${BASE_URL}models/ORION_Character.glb`;
export const LIBRARY_BASE_URL = `${BASE_URL}models/library/`;

export const MAIN_CHARACTER: CharacterSource = {
  id: MAIN_CHARACTER_ID,
  name: 'ORION Character',
  url: MAIN_CHARACTER_URL,
  kind: 'builtin',
  format: 'glb',
  description: 'Main ORION humanoid with a rigged skeleton, textures and Idle / Walk / Run clips.',
};

export const CHARACTER_SOURCES: CharacterSource[] = [
  MAIN_CHARACTER,
  {
    id: 'orion-alt-outfit',
    name: 'ORION · Alt Outfit',
    url: `${LIBRARY_BASE_URL}ORION_Alt_Outfit.glb`,
    kind: 'library',
    format: 'glb',
    description: 'Alternate outfit and beard skin on the same ORION rig.',
  },
  {
    id: 'orion-casual',
    name: 'ORION · Casual',
    url: `${LIBRARY_BASE_URL}ORION_Casual.glb`,
    kind: 'library',
    format: 'glb',
    description: 'Casual jeans and oversized tee on the same ORION rig.',
  },
  {
    id: 'athletic-man',
    name: 'Athletic Man',
    url: `${LIBRARY_BASE_URL}Athletic_Man.fbx`,
    kind: 'library',
    format: 'fbx',
    description: 'Athletic character from the supplied 3D library.',
  },
];

/**
 * Clip names to look for per interface state, in priority order.
 * Only clips that actually exist in the loaded model are ever used.
 */
const PREFERRED_CLIPS: Record<CharacterState, string[]> = {
  idle: ['Idle', 'Breathing Idle', 'Breathing', 'Standing Idle', 'Stand'],
  listening: ['Listening', 'Listen', 'Listening Idle', 'Idle'],
  thinking: ['Thinking', 'Think', 'Thinking Idle', 'Idle'],
  speaking: ['Speaking', 'Talk', 'Talking', 'Talking Idle', 'Speech', 'Idle'],
};

export function resolveCharacterClip(
  state: CharacterState,
  clips: ReadonlyArray<{ name: string }>,
): string | null {
  const normalized = clips.map((clip) => ({ name: clip.name, lower: clip.name.toLowerCase() }));

  // 1. Exact name match, in priority order.
  for (const candidate of PREFERRED_CLIPS[state]) {
    const match = normalized.find((clip) => clip.lower === candidate.toLowerCase());
    if (match) return match.name;
  }
  // 2. Substring match (handles names like "Armature|Idle" or "mixamo.com|Talking").
  for (const candidate of PREFERRED_CLIPS[state]) {
    const needle = candidate.toLowerCase();
    const match = normalized.find((clip) => clip.lower.includes(needle));
    if (match) return match.name;
  }
  // 3. Last resort for unknown rigs: first clip, and only for Idle.
  return state === 'idle' ? (clips[0]?.name ?? null) : null;
}

export function describeCharacterClips(
  clips: ReadonlyArray<{ name: string; tracks?: ReadonlyArray<{ name: string }> }>,
  rig: CharacterRigInfo,
): CharacterModelInfo {
  const names = clips.map((clip) => clip.name);
  const resolved: Record<CharacterState, string | null> = {
    idle: resolveCharacterClip('idle', clips),
    listening: resolveCharacterClip('listening', clips),
    thinking: resolveCharacterClip('thinking', clips),
    speaking: resolveCharacterClip('speaking', clips),
  };
  return {
    key: `${names.join('|')}#${Object.values(resolved).join('|')}#${rig.bones}#${rig.morphTargets.length}`,
    clips: names,
    resolved,
    rig,
  };
}

/* -------------------------------------------------------------------------- */
/*  Persisted appearance selection                                             */
/* -------------------------------------------------------------------------- */

const APPEARANCE_STORAGE_KEY = 'orion.appearance.v3';
const LEGACY_APPEARANCE_KEY = 'orion.appearance.v1';

export function readStoredAppearance(): AppearanceSelection {
  try {
    if (typeof window === 'undefined') return MAIN_CHARACTER_ID;
    const stored = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (stored) return stored;
    const legacy = window.localStorage.getItem(LEGACY_APPEARANCE_KEY);
    if (legacy === ORB_SELECTION) return ORB_SELECTION;
    return MAIN_CHARACTER_ID;
  } catch {
    return MAIN_CHARACTER_ID;
  }
}

export function storeAppearance(appearance: AppearanceSelection): void {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, appearance);
  } catch {
    // Private browsing or blocked storage: the choice simply won't persist.
  }
}
