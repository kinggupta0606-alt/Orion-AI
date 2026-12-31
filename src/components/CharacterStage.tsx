import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CHARACTER_STATE_META,
  MAIN_CHARACTER,
  describeCharacterClips,
  resolveCharacterClip,
  type CharacterModelInfo,
  type CharacterRigInfo,
  type CharacterSource,
  type CharacterState,
} from '../orionCharacter';

/**
 * Camera framing. The GLB is ~1.78 m tall with its feet at y = 0, so the camera is
 * placed on +Z looking at chest height. The distance is recomputed on every resize so
 * the full body always fits, whether the stage is a wide hero banner or a narrow phone.
 */
const VIEWER_FOV = 32;
const VIEWER_FIT_HEIGHT = 1.82;
const VIEWER_FIT_WIDTH = 1.36;
const VIEWER_TARGET_Y = 0.92;
const VIEWER_CAMERA_Y = 1.0;
const VIEWER_MARGIN = 0.02;

/**
 * Performance budget for integrated graphics (Intel UHD):
 * - frameloop="demand": nothing renders while the character is paused or off-screen.
 * - While animating, we request at most 30 frames per second.
 * - No shadow maps, no post-processing, DPR capped at 1.5.
 */
const MAX_ANIMATION_FPS = 30;
const MAX_FRAME_DELTA = 0.1;
const CROSSFADE_SECONDS = 0.35;
const MAX_DPR = 1.5;

/* -------------------------------------------------------------------------- */
/*  Environment hooks                                                         */
/* -------------------------------------------------------------------------- */

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return visible;
}

function useElementInView(ref: RefObject<HTMLElement>): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '80px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  return inView;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*  Scene components                                                          */
/* -------------------------------------------------------------------------- */

/** Throttled invalidate() pump for frameloop="demand". Stops completely when inactive. */
function FramePump({ active, fps }: { active: boolean; fps: number }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!active) return;

    const interval = 1000 / fps;
    let last = 0;
    let raf = 0;

    const tick = (now: number) => {
      if (now - last >= interval - 2) {
        last = now;
        invalidate();
      }
      raf = requestAnimationFrame(tick);
    };

    invalidate();
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, fps, invalidate]);

  return null;
}

/** Fits the whole character in frame for the current stage aspect ratio. */
function CameraRig() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const aspect = Math.max(size.width, 1) / Math.max(size.height, 1);
    const halfFov = THREE.MathUtils.degToRad(VIEWER_FOV) / 2;
    const distanceForHeight = VIEWER_FIT_HEIGHT / 2 / Math.tan(halfFov);
    const distanceForWidth = VIEWER_FIT_WIDTH / 2 / (Math.tan(halfFov) * aspect);
    const distance = Math.max(distanceForHeight, distanceForWidth) + VIEWER_MARGIN;

    camera.position.set(0, VIEWER_CAMERA_Y, distance);
    camera.lookAt(0, VIEWER_TARGET_Y, 0);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = VIEWER_FOV;
      camera.near = 0.1;
      camera.far = 30;
      camera.updateProjectionMatrix();
    }
    invalidate();
  }, [camera, size.width, size.height, invalidate]);

  return null;
}

function collectRigInfo(scene: THREE.Object3D, clips: THREE.AnimationClip[]): CharacterRigInfo {
  let hasSkeleton = false;
  let bones = 0;
  const morphs = new Set<string>();

  scene.traverse((obj) => {
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      hasSkeleton = true;
      bones = Math.max(bones, skinned.skeleton.bones.length);
    }
    const mesh = obj as THREE.Mesh;
    const attributes = (mesh.geometry as THREE.BufferGeometry | undefined)?.morphAttributes;
    for (const name of Object.keys(attributes ?? {})) morphs.add(name);
  });

  const morphTargets = [...morphs];
  return {
    hasSkeleton,
    bones,
    morphTargets,
    blinkCapable: morphTargets.some((name) => /blink/i.test(name)),
    clipsAnimateMorphs: clips.some((clip) =>
      clip.tracks.some((track) => /morphTarget/i.test(track.name)),
    ),
  };
}

type CharacterSceneProps = {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  state: CharacterState;
  animating: boolean;
  onModelInfo?: (info: CharacterModelInfo) => void;
};

function CharacterScene({ scene, clips, state, animating, onModelInfo }: CharacterSceneProps) {
  const invalidate = useThree((s) => s.invalidate);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(scene);
    mixerRef.current = mixer;

    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of clips) {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      action.enabled = true;
      actions.set(clip.name, action);
    }
    actionsRef.current = actions;

    const idleName = resolveCharacterClip('idle', clips);
    const idleAction = idleName ? actions.get(idleName) : undefined;
    if (idleAction) {
      idleAction.reset().setEffectiveWeight(1).play();
      currentActionRef.current = idleAction;
    }
    mixer.update(0);
    invalidate();

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      mixerRef.current = null;
      actionsRef.current = new Map();
      currentActionRef.current = null;
    };
  }, [scene, clips, invalidate]);

  useEffect(() => {
    const mixer = mixerRef.current;
    const actions = actionsRef.current;
    if (!mixer || actions.size === 0) return;

    const clipName = resolveCharacterClip(state, clips);
    if (!clipName) return;
    const next = actions.get(clipName);
    if (!next) return;

    const previous = currentActionRef.current;
    if (previous === next) return;

    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (previous && previous.isRunning()) previous.crossFadeTo(next, CROSSFADE_SECONDS, false);
    else next.fadeIn(CROSSFADE_SECONDS);

    currentActionRef.current = next;
    mixer.update(0);
    invalidate();
  }, [state, clips, invalidate]);

  useFrame((_, delta) => {
    if (animating) mixerRef.current?.update(Math.min(delta, MAX_FRAME_DELTA));
  });

  const modelInfo = useMemo(
    () => describeCharacterClips(clips, collectRigInfo(scene, clips)),
    [scene, clips],
  );

  useEffect(() => {
    onModelInfo?.(modelInfo);
  }, [modelInfo, onModelInfo]);

  return (
    <>
      <CameraRig />
      <FramePump active={animating} fps={MAX_ANIMATION_FPS} />
      <hemisphereLight args={['#dff4ff', '#071a2e', 1.25]} />
      <directionalLight position={[2.4, 3.2, 3.8]} intensity={2.3} color="#fff4e6" />
      <directionalLight position={[-2.8, 2.6, -1.6]} intensity={2.6} color="#22c7ff" />
      <directionalLight position={[1.8, 0.9, -2.4]} intensity={0.9} color="#3f7dff" />
      <primitive object={scene} />
    </>
  );
}

function GLTFCharacterScene(props: Omit<CharacterSceneProps, 'scene' | 'clips'> & { source: CharacterSource }) {
  const gltf = useLoader(GLTFLoader, props.source.url) as GLTF;
  return <CharacterScene {...props} scene={gltf.scene} clips={gltf.animations} />;
}

function FBXCharacterScene(props: Omit<CharacterSceneProps, 'scene' | 'clips'> & { source: CharacterSource }) {
  const model = useLoader(FBXLoader, props.source.url) as THREE.Group;
  return <CharacterScene {...props} scene={model} clips={model.animations} />;
}

function LoadedCharacterScene(props: Omit<CharacterSceneProps, 'scene' | 'clips'> & { source: CharacterSource }) {
  return props.source.format === 'fbx' ? <FBXCharacterScene {...props} /> : <GLTFCharacterScene {...props} />;
}

/* -------------------------------------------------------------------------- */
/*  Error handling                                                            */
/* -------------------------------------------------------------------------- */

class CharacterErrorBoundary extends Component<
  { children: ReactNode; onError: (error: Error) => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function CharacterErrorOverlay({
  title,
  message,
  hint,
  actions,
}: {
  title: string;
  message: string;
  hint: string;
  actions?: ReactNode;
}) {
  return (
    <div className="character-overlay character-error" role="alert">
      <strong>{title}</strong>
      <p className="character-error-message">{message}</p>
      <p className="character-error-hint">{hint}</p>
      {actions ? <div className="character-error-actions">{actions}</div> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Public stage                                                              */
/* -------------------------------------------------------------------------- */

export type CharacterStageProps = {
  state: CharacterState;
  /** Lightweight / Gaming Mode pauses the 3D render loop entirely. */
  isGamingMode: boolean;
  source?: CharacterSource;
  onUseOrb?: () => void;
  onModelInfo?: (info: CharacterModelInfo) => void;
};

export function CharacterStage({ state, isGamingMode, source = MAIN_CHARACTER, onUseOrb, onModelInfo }: CharacterStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const inView = useElementInView(stageRef);
  const pageVisible = useDocumentVisible();
  const reducedMotion = useReducedMotion();

  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setWebglAvailable(supportsWebGL());
  }, []);

  const animating =
    webglAvailable === true &&
    loaded &&
    inView &&
    pageVisible &&
    !isGamingMode &&
    !reducedMotion;

  const meta = CHARACTER_STATE_META[state];

  const handleModelInfo = useCallback(
    (info: CharacterModelInfo) => {
      setLoaded(true);
      onModelInfo?.(info);
    },
    [onModelInfo],
  );

  const handleError = useCallback((error: Error) => {
    console.error('[ORION] Failed to load the 3D character:', error);
    setLoadError(error?.message || 'Unknown loading error');
  }, []);

  const handleRetry = () => {
    // Clear the cached rejected request so the GLB is fetched again.
    if (source.format === 'fbx') useLoader.clear(FBXLoader, source.url);
    else useLoader.clear(GLTFLoader, source.url);
    setLoaded(false);
    setLoadError(null);
    setRetryKey((key) => key + 1);
  };

  const handleCheckWebGL = () => {
    const ok = supportsWebGL();
    setWebglAvailable(ok);
    if (ok) {
      setLoaded(false);
      setLoadError(null);
      setRetryKey((key) => key + 1);
    }
  };

  let pauseNote: string | null = null;
  if (loaded && !loadError) {
    if (isGamingMode) pauseNote = 'Paused · Lightweight Mode';
    else if (reducedMotion) pauseNote = 'Paused · Reduced motion';
    else if (!pageVisible || !inView) pauseNote = 'Paused · Off screen';
  }

  const showCanvas = webglAvailable === true && !loadError;

  return (
    <div
      className="character-stage"
      ref={stageRef}
      role="group"
      aria-label={`ORION 3D character stage — ${meta.label} state`}
    >
      <div className="character-floor" aria-hidden="true" />

      {showCanvas ? (
        <div className="character-canvas" aria-hidden="true">
          <CharacterErrorBoundary key={retryKey} onError={handleError}>
            <Canvas
              frameloop="demand"
              dpr={[1, MAX_DPR]}
              camera={{ fov: VIEWER_FOV, near: 0.1, far: 30, position: [0, VIEWER_CAMERA_Y, 4.6] }}
              gl={{
                antialias: true,
                alpha: true,
                powerPreference: 'low-power',
                preserveDrawingBuffer: false,
              }}
            >
              <Suspense fallback={null}>
                <LoadedCharacterScene source={source} state={state} animating={animating} onModelInfo={handleModelInfo} />
              </Suspense>
            </Canvas>
          </CharacterErrorBoundary>
        </div>
      ) : null}

      {showCanvas ? (
        <div className="character-hud">
          <span className={`character-state-chip state-${state}`}>
            <i aria-hidden="true" />
            {meta.label}
            <small>{meta.caption}</small>
          </span>
          {pauseNote ? <span className="character-pause-chip">{pauseNote}</span> : null}
        </div>
      ) : null}

      {!loaded && webglAvailable && !loadError ? (
        <div className="character-loading" role="status">
          <span className="character-spinner" aria-hidden="true" />
          <span>Loading ORION character…</span>
        </div>
      ) : null}

      {webglAvailable === false ? (
        <CharacterErrorOverlay
          title="3D viewer unavailable"
          message={`WebGL is disabled in this browser, so ${source.name} cannot be displayed.`}
          hint="Enable hardware acceleration (browser settings → System) and reload, or keep using the ORION Orb."
          actions={
            <>
              <button type="button" className="character-overlay-button" onClick={handleCheckWebGL}>
                Check again
              </button>
              {onUseOrb ? (
                <button type="button" className="character-overlay-button primary" onClick={onUseOrb}>
                  Use ORION Orb
                </button>
              ) : null}
            </>
          }
        />
      ) : null}

      {loadError ? (
        <CharacterErrorOverlay
          title="3D character failed to load"
          message={loadError}
          hint={`Make sure ${source.name} is present in the character library and valid, then retry — or switch to the ORION Orb.`}
          actions={
            <>
              <button type="button" className="character-overlay-button" onClick={handleRetry}>
                Retry
              </button>
              {onUseOrb ? (
                <button type="button" className="character-overlay-button primary" onClick={onUseOrb}>
                  Use ORION Orb
                </button>
              ) : null}
            </>
          }
        />
      ) : null}
    </div>
  );
}
