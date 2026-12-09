import Phaser from "phaser";
import { MainScene } from "./MainScene";
import { AudioSystem } from "./audio";
import { touchControls } from "./controls";
import type { GameCommand, HudState, TouchControl, UpgradeId } from "./types";
import { GAME } from "./config";

declare global {
  interface Window {
    __gameProbe?: () => { x: number; y: number; z: number; phase?: string; hp?: number; score?: number; enemies?: number };
    __GAME_READY__?: boolean;
    __gameMetrics?: () => { fps: number; enemies: number; projectiles: number; particles: number; renderer: string };
    __gameTest?: {
      teleport: (x: number, y?: number) => void;
      defeatZone: (zone: number) => void;
      end: (victory: boolean) => void;
      probe: () => unknown;
    };
  }
}

interface Session {
  game: Phaser.Game;
  scene: MainScene;
  audio: AudioSystem;
  dispose: () => void;
}

let session: Session | null = null;

export function startGame(canvas: HTMLCanvasElement, emit: (state: HudState) => void): void {
  stopGame();
  window.__GAME_READY__ = false;
  const audio = new AudioSystem();
  const scene = new MainScene(audio, emit);
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    canvas,
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: "#0b2d35",
    scene,
    physics: {
      default: "arcade",
      arcade: { gravity: { x: 0, y: GAME.gravity }, debug: false, fps: 60 },
    },
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.NO_CENTER },
    render: {
      antialias: true,
      pixelArt: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    },
    fps: { target: 60, smoothStep: true },
    disableContextMenu: true,
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
    if (event.code === "Space" && scene.phase === "title") { event.preventDefault(); scene.startRun(); }
    else if ((event.code === "Escape" || event.code === "KeyP") && scene.phase === "paused") scene.resume();
    else if (event.code === "Escape" && scene.phase === "playing") scene.pause();
    else if (event.code === "KeyM") { audio.toggleMute(); scene.emitPublic(); }
  };
  window.addEventListener("keydown", onKeyDown);
  const onBlur = () => { touchControls.reset(); if (scene.phase === "playing") scene.pause(); };
  window.addEventListener("blur", onBlur);

  session = {
    game, scene, audio,
    dispose: () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
      touchControls.reset();
      // Preserve the React-owned canvas during StrictMode's mount → cleanup → mount cycle.
      game.destroy(false);
      audio.dispose();
      delete window.__gameProbe;
      delete window.__gameMetrics;
      delete window.__gameTest;
      window.__GAME_READY__ = false;
    },
  };
  window.__gameProbe = () => scene.getProbe();
  window.__gameMetrics = () => scene.getMetrics();
  if (new URLSearchParams(window.location.search).has("test")) {
    window.__gameTest = {
      teleport: (x, y) => scene.debugTeleport(x, y),
      defeatZone: (zone) => scene.debugDefeatZone(zone),
      end: (victory) => scene.debugEnd(victory),
      probe: () => scene.getProbe(),
    };
  }
}

export function stopGame(): void {
  session?.dispose();
  session = null;
}

export function gameCommand(command: GameCommand): void {
  const scene = session?.scene;
  if (!scene) return;
  switch (command) {
    case "start": case "restart": scene.startRun(); break;
    case "pause": scene.pause(); break;
    case "resume": scene.resume(); break;
    case "title": scene.returnToTitle(); break;
    case "jump": scene.jump(); break;
    case "dodge": scene.dodge(); break;
    case "bow": scene.fireBow(); break;
    case "spear": scene.spear(); break;
    case "scan": scene.toggleFocus(); break;
    case "trap": scene.placeTrap(); break;
    case "mute": session?.audio.toggleMute(); scene.emitPublic(); break;
    case "upgrade-health": scene.applyUpgrade("health" satisfies UpgradeId); break;
    case "upgrade-bow": scene.applyUpgrade("bow" satisfies UpgradeId); break;
    case "upgrade-trap": scene.applyUpgrade("trap" satisfies UpgradeId); break;
  }
}

export function setTouchControl(control: TouchControl, active: boolean): void {
  touchControls[control] = active;
}
