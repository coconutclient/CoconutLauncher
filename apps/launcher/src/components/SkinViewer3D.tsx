import { Zap } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  PlayerAnimation,
  type PlayerObject,
  SkinViewer,
  WalkingAnimation
} from 'skinview3d';

interface SkinViewer3DProps {
  username: string;
  skinUrl?: string;
  capeUrl?: string;
  model?: 'default' | 'slim';
  animation?: 'idle' | 'walk' | 'wave';
  width?: number;
  height?: number;
  showNametag?: boolean;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

interface KeyframePose {
  t: number; // 0..1 normalized loop
  bodyYaw: number;
  bodyPitch: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  lArmX: number;
  lArmZ: number;
  rArmX: number;
  rArmZ: number;
  lLegX: number;
  rLegX: number;
}

const BLOCKBENCH_LOOP_SEC = 7.2;
const KEYFRAMES: KeyframePose[] = [
  { t: 0.0, bodyYaw: -0.08, bodyPitch: 0.02, headYaw: 0.05, headPitch: -0.04, headRoll: 0.06, lArmX: -0.10, lArmZ: 0.08, rArmX: 0.12, rArmZ: -0.08, lLegX: 0.06, rLegX: -0.06 },
  { t: 0.22, bodyYaw: 0.06, bodyPitch: 0.04, headYaw: 0.28, headPitch: -0.08, headRoll: 0.17, lArmX: -0.18, lArmZ: 0.12, rArmX: 0.06, rArmZ: -0.10, lLegX: 0.02, rLegX: -0.02 },
  { t: 0.48, bodyYaw: 0.14, bodyPitch: 0.01, headYaw: -0.26, headPitch: 0.06, headRoll: -0.15, lArmX: 0.05, lArmZ: 0.07, rArmX: -0.22, rArmZ: -0.14, lLegX: -0.05, rLegX: 0.05 },
  { t: 0.72, bodyYaw: 0.02, bodyPitch: 0.03, headYaw: 0.18, headPitch: 0.10, headRoll: -0.08, lArmX: -0.14, lArmZ: 0.11, rArmX: 0.16, rArmZ: -0.07, lLegX: 0.04, rLegX: -0.04 },
  { t: 1.0, bodyYaw: -0.08, bodyPitch: 0.02, headYaw: 0.05, headPitch: -0.04, headRoll: 0.06, lArmX: -0.10, lArmZ: 0.08, rArmX: 0.12, rArmZ: -0.08, lLegX: 0.06, rLegX: -0.06 }
];

function lerpPose(a: KeyframePose, b: KeyframePose, alpha: number): KeyframePose {
  const m = (x: number, y: number) => x + (y - x) * alpha;
  return {
    t: 0,
    bodyYaw: m(a.bodyYaw, b.bodyYaw),
    bodyPitch: m(a.bodyPitch, b.bodyPitch),
    headYaw: m(a.headYaw, b.headYaw),
    headPitch: m(a.headPitch, b.headPitch),
    headRoll: m(a.headRoll, b.headRoll),
    lArmX: m(a.lArmX, b.lArmX),
    lArmZ: m(a.lArmZ, b.lArmZ),
    rArmX: m(a.rArmX, b.rArmX),
    rArmZ: m(a.rArmZ, b.rArmZ),
    lLegX: m(a.lLegX, b.lLegX),
    rLegX: m(a.rLegX, b.rLegX)
  };
}

class ExpressiveIdleAnimation extends PlayerAnimation {
  protected animate(player: PlayerObject): void {
    const progress = this.progress;
    const u = (progress % BLOCKBENCH_LOOP_SEC) / BLOCKBENCH_LOOP_SEC;
    let a = KEYFRAMES[0];
    let b = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (u >= KEYFRAMES[i].t && u <= KEYFRAMES[i + 1].t) {
        a = KEYFRAMES[i];
        b = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const alpha = smoothstep((u - a.t) / span);
    const p = lerpPose(a, b, alpha);

    // Secondary breathing & follow-through motion
    const breath = Math.sin(progress * 2.4);
    player.position.y = breath * 0.28;
    player.skin.rotation.y = p.bodyYaw;
    player.skin.rotation.x = p.bodyPitch + breath * 0.015;

    player.skin.head.rotation.y = p.headYaw;
    player.skin.head.rotation.x = p.headPitch + Math.sin(progress * 2.4 - 0.5) * 0.03;
    player.skin.head.rotation.z = p.headRoll;

    player.skin.leftArm.rotation.x = p.lArmX + Math.sin(progress * 2.4 - 0.4) * 0.04;
    player.skin.leftArm.rotation.z = p.lArmZ + breath * 0.02;
    player.skin.rightArm.rotation.x = p.rArmX - Math.sin(progress * 2.4 - 0.4) * 0.04;
    player.skin.rightArm.rotation.z = p.rArmZ - breath * 0.02;

    player.skin.leftLeg.rotation.x = p.lLegX;
    player.skin.leftLeg.rotation.z = 0.02;
    player.skin.rightLeg.rotation.x = p.rLegX;
    player.skin.rightLeg.rotation.z = -0.02;

    if (player.cape) {
      player.cape.rotation.x = 0.18 + Math.sin(progress * 2.4 - 0.8) * 0.07;
    }
  }
}

class WaveAnimation extends PlayerAnimation {
  protected animate(player: PlayerObject): void {
    const t = this.progress * 3.0;
    player.skin.head.rotation.y = -0.15 + Math.sin(t * 0.6) * 0.1;
    player.skin.head.rotation.z = 0.12;
    player.skin.rightArm.rotation.x = -2.65;
    player.skin.rightArm.rotation.z = -0.35 + Math.sin(t * 2.4) * 0.45;
    player.skin.leftArm.rotation.x = 0.1;
    player.skin.leftArm.rotation.z = 0.08;
    player.skin.leftLeg.rotation.x = 0.06;
    player.skin.rightLeg.rotation.x = -0.06;
  }
}

export function SkinViewer3D({
  username,
  skinUrl,
  capeUrl,
  model = 'default',
  animation = 'idle',
  width = 250,
  height = 320,
  showNametag = true
}: SkinViewer3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const viewer = new SkinViewer({
      canvas: canvasRef.current,
      width,
      height
    });

    void viewer.loadSkin(skinUrl ?? `https://mc-heads.net/skin/${encodeURIComponent(username)}`, {
      model
    });
    if (capeUrl) {
      void viewer.loadCape(capeUrl);
    }

    // Crisp studio perspective & 3/4 angle like NoRiskClient
    viewer.fov = 35;
    viewer.zoom = 0.90;
    viewer.playerObject.rotation.y = -0.28;
    viewer.playerObject.rotation.x = 0.04;
    viewer.globalLight.intensity = 2.6;
    viewer.cameraLight.intensity = 1.1;
    viewer.autoRotate = false;
    viewer.controls.enableZoom = false;
    viewer.controls.enablePan = false;

    if (animation === 'walk') {
      viewer.animation = new WalkingAnimation();
    } else if (animation === 'wave') {
      viewer.animation = new WaveAnimation();
    } else {
      viewer.animation = new ExpressiveIdleAnimation();
    }

    return () => {
      viewer.dispose();
    };
  }, [username, skinUrl, capeUrl, model, animation, width, height]);

  return (
    <div className="relative flex flex-col items-center justify-center">
      {showNametag && (
        <div className="mb-[-10px] flex items-center gap-1.5 rounded-md border border-white/10 bg-black/60 px-2.5 py-0.5 text-xs font-bold tracking-wide text-white shadow-lg backdrop-blur-sm">
          <Zap className="h-3 w-3 fill-emerald-400 text-emerald-400" />
          <span>{username}</span>
        </div>
      )}
      <canvas ref={canvasRef} className="relative z-10 cursor-grab active:cursor-grabbing" />
    </div>
  );
}

const thumbCache = new Map<string, string>();

export async function renderSkinPoseThumbnail(
  skinUrl: string,
  model: 'default' | 'slim' = 'default'
): Promise<string> {
  const key = `${skinUrl}::${model}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 220;
  const viewer = new SkinViewer({ canvas, width: 180, height: 220 });
  try {
    await viewer.loadSkin(skinUrl, { model });
    viewer.fov = 38;
    viewer.zoom = 0.92;
    viewer.globalLight.intensity = 2.6;
    viewer.cameraLight.intensity = 1.0;
    viewer.playerObject.rotation.y = 0.42;
    viewer.playerObject.skin.head.rotation.z = 0.1;
    viewer.playerObject.skin.leftArm.rotation.x = -0.35;
    viewer.playerObject.skin.rightArm.rotation.x = 0.35;
    viewer.playerObject.skin.leftLeg.rotation.x = 0.22;
    viewer.playerObject.skin.rightLeg.rotation.x = -0.22;
    viewer.render();
    const out = canvas.toDataURL('image/png');
    thumbCache.set(key, out);
    return out;
  } finally {
    viewer.dispose();
  }
}
