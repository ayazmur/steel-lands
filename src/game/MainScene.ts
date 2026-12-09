import Phaser from "phaser";
import { AudioSystem } from "./audio";
import { createGameTextures, mulberry32 } from "./art";
import { GAME, PALETTE, ZONES } from "./config";
import { touchControls } from "./controls";
import { highScore } from "./storage";
import type { GamePhase, HudState, UpgradeId } from "./types";

type EnemyKind = "watcher" | "strider" | "drone" | "boss";
type AttackType = "shot" | "charge" | "stomp" | "barrage" | "dive";

interface Enemy {
  kind: EnemyKind;
  sprite: Phaser.Physics.Arcade.Sprite;
  hp: number;
  maxHp: number;
  zone: number;
  alive: boolean;
  facing: number;
  homeX: number;
  homeY: number;
  cooldown: number;
  windup: number;
  attack: AttackType;
  chargeTime: number;
  stun: number;
  weakDamage: number;
  weakBroken: boolean;
  hitFlash: number;
  animOffset: number;
}

interface Projectile {
  sprite: Phaser.GameObjects.Image;
  active: boolean;
  hostile: boolean;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  groundWave: boolean;
}

interface Pickup {
  sprite: Phaser.GameObjects.Image;
  active: boolean;
  vx: number;
  vy: number;
  life: number;
}

interface ShockTrap {
  sprite: Phaser.GameObjects.Image;
  active: boolean;
  arm: number;
  life: number;
}

interface DataCache {
  sprite: Phaser.GameObjects.Image;
  collected: boolean;
}

const ENEMY_STATS = {
  watcher: { hp: 64, score: 180, damage: 12 },
  strider: { hp: 125, score: 320, damage: 19 },
  drone: { hp: 76, score: 240, damage: 14 },
  boss: { hp: 680, score: 2200, damage: 24 },
} as const;

export class MainScene extends Phaser.Scene {
  phase: GamePhase = "title";
  audio: AudioSystem;
  private player!: Phaser.Physics.Arcade.Sprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private gates: Phaser.Physics.Arcade.Image[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private traps: ShockTrap[] = [];
  private caches: DataCache[] = [];
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private fx!: Phaser.GameObjects.Graphics;
  private groundArt!: Phaser.GameObjects.Graphics;
  private sky!: Phaser.GameObjects.Image;
  private mountains!: Phaser.GameObjects.TileSprite;
  private ruins!: Phaser.GameObjects.TileSprite;
  private treeline!: Phaser.GameObjects.TileSprite;
  private emit: (state: HudState) => void;
  private random = mulberry32(20261209);
  private facing = 1;
  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private focus = 100;
  private focusActive = false;
  private focusPulse = 0;
  private shards = 0;
  private trapCount = 2;
  private maxTraps = 2;
  private trapMultiplier = 1;
  private bowMultiplier = 1;
  private score = 0;
  private kills = 0;
  private elapsed = 0;
  private invulnerable = 0;
  private dodgeTime = 0;
  private bowCooldown = 0;
  private spearCooldown = 0;
  private scanCooldown = 0;
  private trapCooldown = 0;
  private animationTime = 0;
  private hudTime = 0;
  private notice = "";
  private noticeTime = 0;
  private zoneIndex = 0;
  private upgradesTaken: UpgradeId[] = [];
  private boss: Enemy | null = null;
  private ending = false;
  private runFinalized = false;
  private frameCounter = 0;
  private fps = 60;

  constructor(audio: AudioSystem, emit: (state: HudState) => void) {
    super("SteelLands");
    this.audio = audio;
    this.emit = emit;
  }

  create(data: { autostart?: boolean }): void {
    this.phase = data.autostart ? "playing" : "title";
    this.ending = false;
    this.runFinalized = false;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.traps = [];
    this.caches = [];
    this.gates = [];
    this.boss = null;
    this.random = mulberry32(20261209 + (data.autostart ? Date.now() % 100000 : 0));
    this.resetRunValues();
    createGameTextures(this);
    this.createBackground();
    this.createWorld();
    this.createPlayer();
    this.createEnemies();
    this.createPools();
    this.createInput();
    this.createAtmosphere();
    this.cameras.main.setBounds(0, -350, GAME.width, 1250);
    this.cameras.main.startFollow(this.player, true, 0.085, 0.085);
    this.cameras.main.setDeadzone(170, 110);
    this.resize();
    this.scale.on("resize", this.resize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.resize, this));
    if (!data.autostart) {
      this.physics.world.pause();
      this.player.setPosition(500, 590);
      this.cameras.main.stopFollow();
      this.cameras.main.centerOn(560, 480);
    } else {
      this.audio.startMusic();
      this.setNotice("Сканер Q / F подсвечивает уязвимые узлы", 4.5);
    }
    this.emitHud(true);
  }

  private resetRunValues(): void {
    this.hp = 100; this.maxHp = 100; this.stamina = 100; this.focus = 100;
    this.focusActive = false; this.shards = 0; this.trapCount = 2; this.maxTraps = 2;
    this.trapMultiplier = 1; this.bowMultiplier = 1; this.score = 0; this.kills = 0;
    this.elapsed = 0; this.invulnerable = 0; this.dodgeTime = 0; this.bowCooldown = 0;
    this.spearCooldown = 0; this.scanCooldown = 0; this.trapCooldown = 0; this.zoneIndex = 0;
    this.upgradesTaken = []; this.facing = 1; this.notice = ""; this.noticeTime = 0;
  }

  private createBackground(): void {
    this.sky = this.add.image(0, 0, "sky").setOrigin(0).setScrollFactor(0).setDepth(-100);
    this.mountains = this.add.tileSprite(0, 120, 1600, 430, "mountains").setOrigin(0).setScrollFactor(0).setDepth(-90);
    this.ruins = this.add.tileSprite(0, 250, 1600, 380, "ruins").setOrigin(0).setScrollFactor(0).setDepth(-80).setAlpha(0.8);
    this.treeline = this.add.tileSprite(0, 340, 1600, 360, "treeline").setOrigin(0).setScrollFactor(0).setDepth(-70);
  }

  private createWorld(): void {
    this.physics.world.setBounds(0, -200, GAME.width, 1100);
    this.platforms = this.physics.add.staticGroup();
    this.addPlatform(GAME.width / 2, GAME.groundY + 85, GAME.width, 170);
    const ledges = [
      [720, 535, 250, 28], [1220, 475, 230, 28], [1770, 540, 260, 28],
      [2650, 515, 280, 28], [3240, 440, 250, 28], [3870, 525, 290, 28],
      [4870, 510, 250, 28], [5430, 445, 260, 28],
    ];
    ledges.forEach(([x, y, w, h]) => this.addPlatform(x, y, w, h));

    this.groundArt = this.add.graphics().setDepth(-4);
    this.groundArt.fillStyle(0x102f31, 1);
    this.groundArt.fillRect(0, GAME.groundY, GAME.width, 1600);
    this.groundArt.fillStyle(0x285445, 1);
    this.groundArt.fillRect(0, GAME.groundY, GAME.width, 16);
    this.groundArt.fillStyle(0x4d7450, 1);
    this.groundArt.fillRect(0, GAME.groundY, GAME.width, 4);
    for (const [x, y, w, h] of ledges) {
      this.groundArt.fillStyle(0x233f3e, 1);
      this.groundArt.fillRoundedRect(x - w / 2, y - h / 2, w, h + 22, 7);
      this.groundArt.fillStyle(0x668261, 1);
      this.groundArt.fillRect(x - w / 2 + 5, y - h / 2, w - 10, 5);
      this.groundArt.fillStyle(0x182f34, 0.8);
      for (let bx = x - w / 2 + 18; bx < x + w / 2 - 10; bx += 35) this.groundArt.fillRect(bx, y, 18, 10);
    }

    // Broken highway markings and rails make the ground read as reclaimed infrastructure.
    this.groundArt.lineStyle(3, 0x80917a, 0.18);
    for (let x = 100; x < GAME.width; x += 250) this.groundArt.lineBetween(x, GAME.groundY + 56, x + 95, GAME.groundY + 56);
    this.groundArt.lineStyle(7, 0x1a3638, 0.8);
    for (let x = 2450; x < 4300; x += 420) {
      this.groundArt.lineBetween(x, GAME.groundY, x + 30, 360);
      this.groundArt.lineBetween(x + 30, 360, x + 120, 390);
      this.groundArt.lineStyle(3, 0x557068, 0.45);
      for (let y = 395; y < 620; y += 38) this.groundArt.lineBetween(x + 8, y, x + 33, y + 3);
      this.groundArt.lineStyle(7, 0x1a3638, 0.8);
    }

    const random = mulberry32(8401);
    for (let x = 45; x < GAME.width; x += 52 + random() * 75) {
      const grass = this.add.image(x, GAME.groundY + 3, random() > 0.88 ? "flowers" : "grass").setOrigin(0.5, 1).setDepth(3);
      grass.setScale(0.45 + random() * 0.55).setAlpha(0.55 + random() * 0.4);
      grass.setFlipX(random() > 0.5);
    }
    // Signal camp and zone beacons.
    for (const x of [180, 2320, 4620]) {
      this.groundArt.fillStyle(0x1a3034, 1);
      this.groundArt.fillRoundedRect(x - 45, GAME.groundY - 30, 90, 28, 5);
      this.groundArt.lineStyle(4, PALETTE.cyan, 0.5);
      this.groundArt.strokeCircle(x, GAME.groundY - 18, 23);
      this.groundArt.fillStyle(PALETTE.amber, 0.9);
      this.groundArt.fillTriangle(x - 7, GAME.groundY - 18, x + 9, GAME.groundY - 22, x + 2, GAME.groundY - 48);
    }
    this.createGate(2180);
    this.createGate(4480);
    for (const x of [1370, 3380, 5080]) {
      const sprite = this.add.image(x, GAME.groundY - 30, "cache").setDepth(1).setAlpha(0.72);
      this.caches.push({ sprite, collected: false });
    }
    this.fx = this.add.graphics().setDepth(20);
  }

  private addPlatform(x: number, y: number, width: number, height: number): void {
    const body = this.platforms.create(x, y, "pixel") as Phaser.Physics.Arcade.Image;
    body.setDisplaySize(width, height).setVisible(false).refreshBody();
  }

  private createGate(x: number): void {
    const gate = this.physics.add.staticImage(x, GAME.groundY - 115, "pixel");
    gate.setDisplaySize(22, 230).setTint(PALETTE.cyan).setAlpha(0.25).refreshBody();
    gate.setDepth(8);
    this.gates.push(gate);
  }

  private createPlayer(): void {
    this.player = this.physics.add.sprite(180, 585, "hunter-idle-0");
    this.player.setCollideWorldBounds(true);
    this.player.setMaxVelocity(900, 1000);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(30, 62).setOffset(33, 37);
    this.physics.add.collider(this.player, this.platforms);
    for (const gate of this.gates) this.physics.add.collider(this.player, gate);
    this.player.setDepth(10);
  }

  private createEnemies(): void {
    const specs: Array<[EnemyKind, number, number, number]> = [
      ["watcher", 900, 585, 0], ["strider", 1510, 590, 0], ["drone", 1900, 390, 0],
      ["watcher", 2650, 585, 1], ["strider", 3140, 590, 1], ["drone", 3560, 360, 1], ["strider", 4060, 590, 1],
      ["watcher", 4850, 585, 2], ["drone", 5260, 370, 2], ["boss", 6050, 540, 2],
    ];
    for (const [kind, x, y, zone] of specs) {
      const stats = ENEMY_STATS[kind];
      const sprite = this.physics.add.sprite(x, y, kind);
      sprite.setCollideWorldBounds(true).setDepth(7);
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      if (kind === "watcher") body.setSize(64, 60).setOffset(26, 35);
      if (kind === "strider") body.setSize(112, 58).setOffset(22, 37);
      if (kind === "drone") { body.setSize(58, 38).setOffset(31, 20); body.setAllowGravity(false); }
      if (kind === "boss") { body.setSize(220, 128).setOffset(50, 72); body.setMass(3); }
      this.physics.add.collider(sprite, this.platforms);
      const enemy: Enemy = {
        kind, sprite, hp: stats.hp, maxHp: stats.hp, zone, alive: true, facing: -1,
        homeX: x, homeY: y, cooldown: 0.7 + this.random(), windup: 0, attack: "shot",
        chargeTime: 0, stun: 0, weakDamage: 0, weakBroken: false, hitFlash: 0, animOffset: this.random() * 10,
      };
      this.enemies.push(enemy);
      if (kind === "boss") this.boss = enemy;
    }
  }

  private createPools(): void {
    for (let i = 0; i < GAME.maxProjectiles; i++) {
      const sprite = this.add.image(-100, -100, "arrow").setVisible(false).setDepth(12);
      this.projectiles.push({ sprite, active: false, hostile: false, vx: 0, vy: 0, damage: 0, life: 0, groundWave: false });
    }
    for (let i = 0; i < 32; i++) {
      const sprite = this.add.image(-100, -100, "shard").setVisible(false).setDepth(11);
      this.pickups.push({ sprite, active: false, vx: 0, vy: 0, life: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const sprite = this.add.image(-100, -100, "trap").setVisible(false).setDepth(6);
      this.traps.push({ sprite, active: false, arm: 0, life: 0 });
    }
  }

  private createInput(): void {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys("A,D,W,S,SPACE,SHIFT,J,K,Q,F,E,P,ESC") as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard.addCapture("A,D,W,S,SPACE,SHIFT,J,K,Q,F,E,P,ESC,UP,DOWN,LEFT,RIGHT");
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.phase !== "playing") return;
      const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.fireBow(point.x, point.y);
    });
  }

  private createAtmosphere(): void {
    const emitter = this.add.particles(0, 0, "spark", {
      x: { min: 0, max: Math.max(400, this.scale.width) },
      y: { min: 30, max: Math.max(300, this.scale.height * 0.7) },
      lifespan: 7000,
      speedX: { min: -8, max: 14 },
      speedY: { min: -10, max: -2 },
      scale: { min: 0.08, max: 0.28 },
      alpha: { start: 0.35, end: 0 },
      quantity: 1,
      frequency: 180,
      maxParticles: 40,
    });
    emitter.setScrollFactor(0).setDepth(15);
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.034);
    this.animationTime += dt;
    this.frameCounter++;
    if (delta > 0) this.fps = Phaser.Math.Linear(this.fps, 1000 / delta, 0.04);
    this.updateBackground();
    this.fx.clear();

    if (this.phase === "title") {
      this.player.setTexture(`hunter-idle-${Math.floor(this.animationTime * 1.4) % 2}`);
      const drone = this.enemies.find((enemy) => enemy.kind === "drone");
      if (drone) drone.sprite.y = drone.homeY + Math.sin(this.animationTime * 1.3) * 12;
      window.__GAME_READY__ = true;
      return;
    }
    if (this.phase !== "playing") {
      this.drawFx();
      this.emitHud();
      return;
    }

    this.elapsed += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.bowCooldown = Math.max(0, this.bowCooldown - dt);
    this.spearCooldown = Math.max(0, this.spearCooldown - dt);
    this.scanCooldown = Math.max(0, this.scanCooldown - dt);
    this.trapCooldown = Math.max(0, this.trapCooldown - dt);
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    if (this.noticeTime === 0) this.notice = "";
    this.stamina = Math.min(100, this.stamina + dt * (this.dodgeTime > 0 ? 4 : 24));
    this.focusPulse += dt;

    if (this.focusActive) {
      this.focus = Math.max(0, this.focus - dt * 15);
      if (this.focus <= 0) { this.focusActive = false; this.setNotice("Фокус разряжен", 1.8); }
    } else {
      this.focus = Math.min(100, this.focus + dt * 10);
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt, time / 1000);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateTraps(dt);
    this.updateCaches();
    this.updateProgress();
    this.drawFx();
    this.emitHud();
    this.audio.setIntensity(this.boss?.alive && Math.abs(this.boss.sprite.x - this.player.x) < 900 ? 1 : 0.2);
    window.__GAME_READY__ = true;
  }

  private updateBackground(): void {
    const camera = this.cameras.main;
    this.mountains.tilePositionX = camera.scrollX * 0.12;
    this.ruins.tilePositionX = camera.scrollX * 0.28;
    this.treeline.tilePositionX = camera.scrollX * 0.48;
  }

  private resize(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const zoom = Phaser.Math.Clamp(Math.min(width / 960, height / 620), 0.62, 1.15);
    this.cameras.main.setZoom(zoom);
    // Scroll-factor-zero layers still inherit camera zoom. Counter-size and
    // counter-position them so the sky covers the viewport on narrow phones.
    this.sky.setDisplaySize(width / zoom, height / zoom);
    this.mountains.setSize(width / zoom + 8, Math.min(430, height * 0.58) / zoom);
    this.ruins.setSize(width / zoom + 8, Math.min(380, height * 0.52) / zoom);
    this.treeline.setSize(width / zoom + 8, Math.min(360, height * 0.5) / zoom);
    const fixedX = width / 2 - width / (2 * zoom);
    const fixedY = (desired: number) => height / 2 + (desired - height / 2) / zoom;
    this.sky.setPosition(fixedX, fixedY(0));
    this.mountains.setPosition(fixedX, fixedY(height * 0.1));
    this.ruins.setPosition(fixedX, fixedY(height * 0.32));
    this.treeline.setPosition(fixedX, fixedY(height * 0.45));
  }

  private updatePlayer(dt: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const left = this.keys.A?.isDown || this.cursors.left.isDown || touchControls.left;
    const right = this.keys.D?.isDown || this.cursors.right.isDown || touchControls.right;
    const direction = (right ? 1 : 0) - (left ? 1 : 0);

    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || Phaser.Input.Keyboard.JustDown(this.keys.W) || Phaser.Input.Keyboard.JustDown(this.cursors.up)) this.jump();
    if (Phaser.Input.Keyboard.JustDown(this.keys.SHIFT)) this.dodge();
    if (Phaser.Input.Keyboard.JustDown(this.keys.J)) this.fireBow();
    if (Phaser.Input.Keyboard.JustDown(this.keys.K)) this.spear();
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q) || Phaser.Input.Keyboard.JustDown(this.keys.F)) this.toggleFocus();
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.placeTrap();
    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.pause();

    if (this.dodgeTime > 0) {
      this.dodgeTime -= dt;
      body.setVelocityX(this.facing * GAME.dodgeSpeed);
      this.player.setTexture("hunter-dodge-0");
      if (this.frameCounter % 3 === 0) this.burst(this.player.x - this.facing * 20, this.player.y + 15, 1, 0x79d7c5, 45);
    } else {
      body.setVelocityX(direction * GAME.playerSpeed);
      if (direction !== 0) this.facing = direction;
      if (!body.blocked.down && !body.touching.down) this.player.setTexture("hunter-jump-0");
      else if (direction !== 0) this.player.setTexture(`hunter-run-${Math.floor(this.animationTime * 12) % 6}`);
      else this.player.setTexture(`hunter-idle-${Math.floor(this.animationTime * 1.5) % 2}`);
    }
    this.player.setFlipX(this.facing < 0);
    if (this.invulnerable > 0 && this.dodgeTime <= 0) this.player.setAlpha(Math.floor(this.invulnerable * 16) % 2 ? 0.35 : 1);
    else this.player.setAlpha(1);
    if (this.player.y > 820) {
      this.player.setPosition(this.zoneIndex === 0 ? 180 : this.zoneIndex === 1 ? 2320 : 4620, 540);
      body.setVelocity(0, 0);
      this.damagePlayer(18);
    }
  }

  jump(): void {
    if (this.phase !== "playing") return;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.down || body.touching.down) {
      body.setVelocityY(-GAME.jumpSpeed);
      this.audio.sfx("jump");
      this.burst(this.player.x, GAME.groundY - 2, 4, 0x91b78a, 85);
    }
  }

  dodge(): void {
    if (this.phase !== "playing" || this.dodgeTime > 0 || this.stamina < 32) return;
    this.stamina -= 32;
    this.dodgeTime = 0.34;
    this.invulnerable = Math.max(this.invulnerable, 0.4);
    this.audio.sfx("dodge");
  }

  private nearestEnemy(maxDistance = 850): Enemy | null {
    let nearest: Enemy | null = null;
    let best = maxDistance;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.sprite.x - this.player.x;
      const dy = enemy.sprite.y - this.player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < best && (Math.sign(dx) === this.facing || distance < 260)) { best = distance; nearest = enemy; }
    }
    return nearest;
  }

  fireBow(targetX?: number, targetY?: number): void {
    if (this.phase !== "playing" || this.bowCooldown > 0 || this.dodgeTime > 0) return;
    const target = this.nearestEnemy();
    let tx = targetX ?? this.player.x + this.facing * 600;
    let ty = targetY ?? this.player.y - 25;
    if (targetX === undefined && target) {
      tx = target.sprite.x;
      ty = target.sprite.y - (target.kind === "boss" ? 25 : 5);
      if (this.focusActive && !target.weakBroken) {
        tx = target.sprite.x + this.weakOffsetX(target) * target.facing;
        ty = target.sprite.y + this.weakOffsetY(target);
      }
    }
    const x = this.player.x + this.facing * 26;
    const y = this.player.y - 18;
    const angle = Math.atan2(ty - y, tx - x);
    const projectile = this.projectiles.find((item) => !item.active);
    if (!projectile) return;
    projectile.active = true; projectile.hostile = false; projectile.groundWave = false;
    projectile.vx = Math.cos(angle) * GAME.arrowSpeed;
    projectile.vy = Math.sin(angle) * GAME.arrowSpeed - 18;
    projectile.damage = 23 * this.bowMultiplier;
    projectile.life = 1.6;
    projectile.sprite.setTexture("arrow").setPosition(x, y).setRotation(angle).setScale(1).setVisible(true).setAlpha(1);
    this.facing = Math.cos(angle) >= 0 ? 1 : -1;
    this.player.setTexture("hunter-shoot-0");
    this.bowCooldown = 0.34;
    this.audio.sfx("bow");
  }

  spear(): void {
    if (this.phase !== "playing" || this.spearCooldown > 0 || this.dodgeTime > 0) return;
    this.spearCooldown = 0.52;
    this.player.setTexture("hunter-spear-0");
    this.audio.sfx("spear");
    let connected = false;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.sprite.x - this.player.x;
      const dy = Math.abs(enemy.sprite.y - this.player.y);
      const range = enemy.kind === "boss" ? 145 : 105;
      if (Math.sign(dx) === this.facing && Math.abs(dx) < range && dy < 100) {
        this.damageEnemy(enemy, 31, false);
        const body = enemy.sprite.body as Phaser.Physics.Arcade.Body;
        if (enemy.kind !== "boss") body.setVelocityX(this.facing * 260);
        connected = true;
      }
    }
    if (connected) { this.cameras.main.shake(70, 0.004); this.score += 12; }
    this.burst(this.player.x + this.facing * 60, this.player.y - 12, connected ? 8 : 3, connected ? PALETTE.cyan : PALETTE.bone, 150);
  }

  toggleFocus(): void {
    if (this.phase !== "playing" || this.scanCooldown > 0) return;
    if (!this.focusActive && this.focus < 12) { this.setNotice("Недостаточно заряда фокуса", 1.5); return; }
    this.focusActive = !this.focusActive;
    this.scanCooldown = 0.25;
    this.audio.sfx("scan");
    if (this.focusActive) {
      this.setNotice("Уязвимые узлы подсвечены — стреляйте точнее", 2.4);
      this.focusPulse = 0;
    }
  }

  placeTrap(): void {
    if (this.phase !== "playing" || this.trapCooldown > 0) return;
    if (this.trapCount <= 0) {
      if (this.shards >= 3) { this.shards -= 3; this.trapCount = 1; this.setNotice("Ловушка собрана из 3 осколков", 1.6); }
      else { this.setNotice("Нужно 3 осколка для сборки ловушки", 1.8); return; }
    }
    const trap = this.traps.find((item) => !item.active);
    if (!trap) return;
    this.trapCount--;
    this.trapCooldown = 0.5;
    trap.active = true; trap.arm = 0.45; trap.life = 16;
    trap.sprite.setPosition(this.player.x + this.facing * 45, GAME.groundY - 9).setVisible(true).setAlpha(1).setScale(1);
    this.audio.sfx("trap");
  }

  private updateEnemies(dt: number, time: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const sprite = enemy.sprite;
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      enemy.cooldown = Math.max(0, enemy.cooldown - dt);
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      if (enemy.hitFlash > 0) sprite.setTintFill(0xe9fff5);
      else if (enemy.stun > 0) sprite.setTint(0x74e8dc);
      else sprite.clearTint();

      if (Math.abs(sprite.x - this.player.x) > 1250 && enemy.kind !== "boss") {
        body.setVelocityX(0);
        continue;
      }
      if (enemy.stun > 0) {
        enemy.stun -= dt;
        body.setVelocityX(0);
        sprite.setAngle(Math.sin(time * 35 + enemy.animOffset) * 2);
        if (enemy.kind === "drone") body.setVelocityY(40);
        continue;
      }
      sprite.setAngle(0);
      const dx = this.player.x - sprite.x;
      const distance = Math.abs(dx);
      if (enemy.kind === "drone" && distance < 62 && Math.abs(sprite.y - this.player.y) < 58) this.damagePlayer(ENEMY_STATS.drone.damage);
      if (Math.abs(dx) > 5) enemy.facing = Math.sign(dx);
      sprite.setFlipX(enemy.facing < 0);

      if (enemy.chargeTime > 0) {
        enemy.chargeTime -= dt;
        body.setVelocityX(enemy.facing * (enemy.kind === "boss" ? 540 : 610));
        if (distance < (enemy.kind === "boss" ? 150 : 85)) this.damagePlayer(ENEMY_STATS[enemy.kind].damage);
        if (body.blocked.left || body.blocked.right) { enemy.chargeTime = 0; enemy.stun = 0.8; }
        if (this.frameCounter % 4 === 0) this.burst(sprite.x - enemy.facing * 40, GAME.groundY - 5, 2, 0x9c815b, 100);
        continue;
      }

      if (enemy.windup > 0) {
        enemy.windup -= dt;
        body.setVelocityX(0);
        if (enemy.kind === "drone") body.setVelocityY(Math.sin(time * 18) * 15);
        if (enemy.windup <= 0) this.performAttack(enemy);
        continue;
      }

      const detection = enemy.kind === "boss" ? 1200 : enemy.kind === "drone" ? 800 : 690;
      if (distance > detection) {
        if (enemy.kind !== "drone") {
          if (Math.abs(sprite.x - enemy.homeX) > 160) enemy.facing = sprite.x > enemy.homeX ? -1 : 1;
          body.setVelocityX(enemy.facing * 38);
        } else {
          body.setVelocityX(Math.sin(time + enemy.animOffset) * 35);
          body.setVelocityY((enemy.homeY - sprite.y) * 1.2);
        }
        continue;
      }

      if (enemy.kind === "drone") {
        body.setVelocityX(Phaser.Math.Clamp(dx * 0.65, -145, 145));
        const desiredY = this.player.y - 155 + Math.sin(time * 2 + enemy.animOffset) * 30;
        body.setVelocityY(Phaser.Math.Clamp((desiredY - sprite.y) * 1.8, -130, 130));
        if (enemy.cooldown <= 0 && distance < 540) {
          enemy.attack = distance < 170 && this.random() > 0.45 ? "dive" : "shot";
          enemy.windup = 0.55;
          enemy.cooldown = 2.1;
        }
      } else if (enemy.kind === "watcher") {
        if (distance > 115) body.setVelocityX(enemy.facing * (distance < 460 ? 35 : 85));
        else body.setVelocityX(0);
        if (enemy.cooldown <= 0 && distance < 570) {
          enemy.attack = "shot"; enemy.windup = 0.62; enemy.cooldown = enemy.weakBroken ? 2.8 : 1.85;
        }
        if (distance < 82 && enemy.cooldown < 0.8) this.damagePlayer(ENEMY_STATS.watcher.damage);
      } else if (enemy.kind === "strider") {
        body.setVelocityX(distance > 220 ? enemy.facing * 82 : 0);
        if (enemy.cooldown <= 0 && distance < 610) {
          enemy.attack = "charge"; enemy.windup = 0.78; enemy.cooldown = 2.6;
        }
      } else if (enemy.kind === "boss") {
        body.setVelocityX(distance > 260 ? enemy.facing * 64 : 0);
        if (enemy.cooldown <= 0) {
          if (distance < 210) enemy.attack = "stomp";
          else enemy.attack = this.random() > (enemy.weakBroken ? 0.8 : 0.48) ? "barrage" : "charge";
          enemy.windup = enemy.attack === "stomp" ? 0.9 : 0.82;
          enemy.cooldown = enemy.hp < enemy.maxHp * 0.45 ? 1.45 : 2.05;
        }
      }
    }
  }

  private performAttack(enemy: Enemy): void {
    if (!enemy.alive || this.phase !== "playing") return;
    const sprite = enemy.sprite;
    if (enemy.attack === "charge") {
      enemy.chargeTime = enemy.kind === "boss" ? 0.85 : 0.68;
      this.audio.sfx("spear");
      return;
    }
    if (enemy.attack === "dive") {
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(enemy.facing * 420, 400);
      return;
    }
    if (enemy.attack === "stomp") {
      this.cameras.main.shake(280, 0.012);
      this.audio.sfx("explosion");
      this.burst(sprite.x, GAME.groundY - 10, 22, 0xe5ad64, 270);
      this.spawnProjectile(true, sprite.x - 70, GAME.groundY - 24, -390, 0, 20, true);
      this.spawnProjectile(true, sprite.x + 70, GAME.groundY - 24, 390, 0, 20, true);
      if (Math.abs(this.player.x - sprite.x) < 190 && this.player.y > 510) this.damagePlayer(24);
      return;
    }
    if (enemy.attack === "barrage") {
      for (let i = -2; i <= 2; i++) {
        const dx = this.player.x - sprite.x;
        const dy = this.player.y - sprite.y;
        const angle = Math.atan2(dy, dx) + i * 0.13;
        this.spawnProjectile(true, sprite.x + enemy.facing * 75, sprite.y - 75, Math.cos(angle) * 430, Math.sin(angle) * 430 - 110, 15);
      }
      this.audio.sfx("bow");
      return;
    }
    const dx = this.player.x - sprite.x;
    const dy = this.player.y - 20 - sprite.y;
    const angle = Math.atan2(dy, dx);
    this.spawnProjectile(true, sprite.x + enemy.facing * 35, sprite.y - 20, Math.cos(angle) * 470, Math.sin(angle) * 470, ENEMY_STATS[enemy.kind].damage);
    this.audio.sfx("bow");
  }

  private spawnProjectile(hostile: boolean, x: number, y: number, vx: number, vy: number, damage: number, groundWave = false): void {
    const projectile = this.projectiles.find((item) => !item.active);
    if (!projectile) return;
    projectile.active = true; projectile.hostile = hostile; projectile.groundWave = groundWave;
    projectile.vx = vx; projectile.vy = vy; projectile.damage = damage; projectile.life = groundWave ? 2.2 : 3;
    projectile.sprite.setTexture(groundWave ? "ring" : "plasma").setPosition(x, y).setVisible(true).setAlpha(1);
    projectile.sprite.setScale(groundWave ? 0.45 : 1).setRotation(groundWave ? 0 : Math.atan2(vy, vx));
  }

  private updateProjectiles(dt: number): void {
    for (const projectile of this.projectiles) {
      if (!projectile.active) continue;
      projectile.life -= dt;
      if (!projectile.hostile) projectile.vy += 155 * dt;
      if (projectile.hostile && !projectile.groundWave && Math.abs(projectile.vy) > 0) projectile.vy += 45 * dt;
      projectile.sprite.x += projectile.vx * dt;
      projectile.sprite.y += projectile.vy * dt;
      if (!projectile.groundWave) projectile.sprite.rotation = Math.atan2(projectile.vy, projectile.vx);
      else projectile.sprite.setScale(projectile.sprite.scaleX + dt * 0.25, 0.18);

      if (projectile.hostile) {
        if (Math.abs(projectile.sprite.x - this.player.x) < (projectile.groundWave ? 48 : 24) && Math.abs(projectile.sprite.y - this.player.y) < (projectile.groundWave ? 70 : 42)) {
          this.damagePlayer(projectile.damage);
          this.deactivateProjectile(projectile);
          continue;
        }
      } else {
        let hit = false;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          const wx = enemy.sprite.x + this.weakOffsetX(enemy) * enemy.facing;
          const wy = enemy.sprite.y + this.weakOffsetY(enemy);
          const weakRadius = enemy.kind === "boss" ? 29 : 19;
          if (!enemy.weakBroken && Phaser.Math.Distance.Between(projectile.sprite.x, projectile.sprite.y, wx, wy) < weakRadius) {
            enemy.weakDamage += projectile.damage * 1.5;
            this.damageEnemy(enemy, projectile.damage * 2.15, true);
            if (enemy.weakDamage > enemy.maxHp * 0.24) this.breakWeakPoint(enemy);
            hit = true;
            break;
          }
          const width = enemy.kind === "boss" ? 125 : enemy.kind === "strider" ? 68 : 48;
          const height = enemy.kind === "boss" ? 85 : enemy.kind === "drone" ? 36 : 50;
          if (Math.abs(projectile.sprite.x - enemy.sprite.x) < width && Math.abs(projectile.sprite.y - enemy.sprite.y) < height) {
            this.damageEnemy(enemy, projectile.damage * (enemy.weakBroken ? 1.25 : 1), false);
            hit = true;
            break;
          }
        }
        if (hit) { this.deactivateProjectile(projectile); continue; }
      }
      if (projectile.life <= 0 || projectile.sprite.y > GAME.groundY + 25 || projectile.sprite.x < 0 || projectile.sprite.x > GAME.width) this.deactivateProjectile(projectile);
    }
  }

  private deactivateProjectile(projectile: Projectile): void {
    projectile.active = false;
    projectile.sprite.setVisible(false).setPosition(-100, -100);
  }

  private weakOffsetX(enemy: Enemy): number {
    if (enemy.kind === "watcher") return 42;
    if (enemy.kind === "strider") return -26;
    if (enemy.kind === "boss") return -32;
    return 0;
  }

  private weakOffsetY(enemy: Enemy): number {
    if (enemy.kind === "watcher") return -37;
    if (enemy.kind === "strider") return -12;
    if (enemy.kind === "boss") return -10;
    return 0;
  }

  private breakWeakPoint(enemy: Enemy): void {
    if (enemy.weakBroken) return;
    enemy.weakBroken = true;
    enemy.stun = enemy.kind === "boss" ? 1.5 : 2.2;
    this.score += enemy.kind === "boss" ? 350 : 120;
    this.setNotice(enemy.kind === "boss" ? "Энергетическое ядро вскрыто!" : "Узел машины отключён", 2);
    this.audio.sfx("weak");
    this.burst(enemy.sprite.x + this.weakOffsetX(enemy) * enemy.facing, enemy.sprite.y + this.weakOffsetY(enemy), 18, PALETTE.amber, 230);
    this.spawnShards(enemy.sprite.x, enemy.sprite.y, enemy.kind === "boss" ? 4 : 2);
  }

  private damageEnemy(enemy: Enemy, amount: number, weak: boolean): void {
    if (!enemy.alive) return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.09;
    this.score += Math.round(amount * (weak ? 2 : 0.45));
    this.audio.sfx(weak ? "weak" : "hit");
    this.burst(enemy.sprite.x, enemy.sprite.y - 15, weak ? 10 : 5, weak ? PALETTE.cyan : PALETTE.orange, weak ? 210 : 130);
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    enemy.hp = 0;
    enemy.sprite.setVisible(false);
    (enemy.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    this.kills++;
    this.score += ENEMY_STATS[enemy.kind].score;
    this.audio.sfx("explosion");
    this.cameras.main.shake(enemy.kind === "boss" ? 650 : 180, enemy.kind === "boss" ? 0.014 : 0.006);
    this.burst(enemy.sprite.x, enemy.sprite.y, enemy.kind === "boss" ? 45 : 20, PALETTE.orange, enemy.kind === "boss" ? 360 : 230);
    this.spawnShards(enemy.sprite.x, enemy.sprite.y, enemy.kind === "boss" ? 8 : enemy.kind === "strider" ? 4 : 3);
    if (enemy.kind === "boss" && !this.ending) {
      this.ending = true;
      this.time.delayedCall(950, () => this.endRun(true));
    }
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== "playing" || this.invulnerable > 0 || this.ending) return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerable = 0.78;
    this.audio.sfx("hurt");
    this.cameras.main.shake(180, 0.009);
    this.cameras.main.flash(100, 190, 55, 40, false);
    this.burst(this.player.x, this.player.y - 15, 10, PALETTE.danger, 170);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(-this.facing * 190);
    if (this.hp <= 0) this.endRun(false);
  }

  private spawnShards(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const pickup = this.pickups.find((item) => !item.active);
      if (!pickup) return;
      pickup.active = true; pickup.life = 14;
      pickup.vx = (this.random() - 0.5) * 280;
      pickup.vy = -160 - this.random() * 180;
      pickup.sprite.setPosition(x, y).setVisible(true).setAlpha(1).setScale(0.7 + this.random() * 0.35);
    }
  }

  private updatePickups(dt: number): void {
    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      pickup.life -= dt;
      const dx = this.player.x - pickup.sprite.x;
      const dy = this.player.y - pickup.sprite.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 210) {
        pickup.vx += (dx / Math.max(distance, 1)) * 950 * dt;
        pickup.vy += (dy / Math.max(distance, 1)) * 950 * dt;
      } else {
        pickup.vy += 640 * dt;
        pickup.vx *= 0.99;
      }
      pickup.sprite.x += pickup.vx * dt;
      pickup.sprite.y += pickup.vy * dt;
      pickup.sprite.rotation += dt * 2.5;
      if (pickup.sprite.y > GAME.groundY - 13) { pickup.sprite.y = GAME.groundY - 13; pickup.vy *= -0.28; }
      if (distance < 34) {
        pickup.active = false; pickup.sprite.setVisible(false);
        this.shards++;
        this.score += 25;
        if (this.shards % 4 === 0 && this.trapCount < this.maxTraps) { this.trapCount++; this.setNotice("Осколки собраны в ловушку", 1.5); }
        this.audio.sfx("pickup");
      } else if (pickup.life <= 0) { pickup.active = false; pickup.sprite.setVisible(false); }
    }
  }

  private updateTraps(dt: number): void {
    for (const trap of this.traps) {
      if (!trap.active) continue;
      trap.arm -= dt; trap.life -= dt;
      trap.sprite.setAlpha(trap.arm > 0 ? 0.55 : 0.85 + Math.sin(this.animationTime * 10) * 0.15);
      if (trap.arm <= 0) {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (Math.abs(enemy.sprite.x - trap.sprite.x) < (enemy.kind === "boss" ? 145 : 85) && Math.abs(enemy.sprite.y - trap.sprite.y) < 120) {
            enemy.stun = (enemy.kind === "boss" ? 1.25 : 2.8) * this.trapMultiplier;
            this.damageEnemy(enemy, 34 * this.trapMultiplier, true);
            this.score += 60;
            this.burst(trap.sprite.x, trap.sprite.y - 10, 20, PALETTE.cyan, 250);
            this.audio.sfx("trap");
            trap.life = 0;
            break;
          }
        }
      }
      if (trap.life <= 0) { trap.active = false; trap.sprite.setVisible(false); }
    }
  }

  private updateCaches(): void {
    for (const cache of this.caches) {
      if (cache.collected) continue;
      cache.sprite.setAlpha(this.focusActive ? 1 : 0.65);
      cache.sprite.setScale(this.focusActive ? 1 + Math.sin(this.animationTime * 6) * 0.08 : 1);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, cache.sprite.x, cache.sprite.y) < 55) {
        cache.collected = true;
        cache.sprite.setVisible(false);
        this.score += 250;
        this.shards += 2;
        this.focus = Math.min(100, this.focus + 35);
        this.setNotice("Данные предтеч: +250 очков, заряд фокуса", 2.2);
        this.audio.sfx("pickup");
        this.burst(cache.sprite.x, cache.sprite.y, 14, PALETTE.amber, 180);
      }
    }
  }

  private updateProgress(): void {
    const nextZone = this.player.x >= 4500 ? 2 : this.player.x >= 2200 ? 1 : 0;
    if (nextZone !== this.zoneIndex) {
      this.zoneIndex = nextZone;
      this.setNotice(ZONES[nextZone].name, 2.4);
      this.hp = Math.min(this.maxHp, this.hp + 20);
    }
    for (let zone = 0; zone < 2; zone++) {
      const gate = this.gates[zone];
      if (!gate.visible) continue;
      const cleared = this.enemies.every((enemy) => enemy.zone !== zone || !enemy.alive);
      if (cleared) {
        gate.setVisible(false);
        (gate.body as Phaser.Physics.Arcade.StaticBody).enable = false;
        this.score += 400;
        this.hp = Math.min(this.maxHp, this.hp + 28);
        this.audio.sfx("gate");
        this.openUpgrade();
        break;
      }
    }
  }

  private openUpgrade(): void {
    if (this.phase !== "playing") return;
    this.phase = "upgrade";
    this.physics.world.pause();
    touchControls.reset();
    this.emitHud(true);
  }

  applyUpgrade(id: UpgradeId): void {
    if (this.phase !== "upgrade") return;
    if (id === "health") { this.maxHp += 30; this.hp = this.maxHp; }
    if (id === "bow") this.bowMultiplier += 0.35;
    if (id === "trap") { this.maxTraps++; this.trapCount = this.maxTraps; this.trapMultiplier += 0.45; }
    if (!this.upgradesTaken.includes(id)) this.upgradesTaken.push(id);
    this.phase = "playing";
    this.physics.world.resume();
    this.audio.sfx("pickup");
    this.setNotice(id === "health" ? "Плетёная броня: +30 здоровья" : id === "bow" ? "Усиленная тетива: +35% урона" : "Разрядник: больше ловушек и оглушения", 2.8);
    this.emitHud(true);
  }

  private drawFx(): void {
    const graphics = this.fx;
    if (this.focusActive) {
      const radius = ((this.focusPulse * 480) % 650) + 30;
      graphics.lineStyle(2, PALETTE.cyan, Math.max(0, 0.45 - radius / 1600));
      graphics.strokeCircle(this.player.x, this.player.y - 15, radius);
      graphics.lineStyle(1, PALETTE.cyan, 0.08);
      for (let y = Math.floor(this.player.y - 220); y < this.player.y + 180; y += 18) graphics.lineBetween(this.player.x - 240, y, this.player.x + 240, y);
    }

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const sprite = enemy.sprite;
      const distance = Math.abs(sprite.x - this.player.x);
      if (distance > 1100) continue;
      if (this.focusActive) {
        const wx = sprite.x + this.weakOffsetX(enemy) * enemy.facing;
        const wy = sprite.y + this.weakOffsetY(enemy);
        const pulse = 15 + Math.sin(this.animationTime * 7 + enemy.animOffset) * 4;
        graphics.lineStyle(2, enemy.weakBroken ? PALETTE.metalLight : PALETTE.cyan, 0.9);
        graphics.strokeCircle(wx, wy, pulse);
        graphics.lineStyle(1, PALETTE.cyan, 0.4);
        graphics.lineBetween(wx - 24, wy, wx - 9, wy);
        graphics.lineBetween(wx + 9, wy, wx + 24, wy);
        graphics.lineBetween(wx, wy - 24, wx, wy - 9);
        graphics.lineBetween(wx, wy + 9, wx, wy + 24);
      }
      if (enemy.windup > 0) {
        const color = enemy.attack === "shot" || enemy.attack === "barrage" ? PALETTE.amber : PALETTE.danger;
        graphics.lineStyle(3, color, 0.75);
        const radius = enemy.kind === "boss" ? 145 : 70;
        graphics.arc(sprite.x, sprite.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - enemy.windup), false);
        if (enemy.attack === "shot" || enemy.attack === "barrage") graphics.lineBetween(sprite.x, sprite.y - 20, this.player.x, this.player.y - 20);
      }
      if ((enemy.hp < enemy.maxHp || this.focusActive) && enemy.kind !== "boss") {
        const width = enemy.kind === "strider" ? 88 : 66;
        const y = sprite.y - (enemy.kind === "drone" ? 48 : 65);
        graphics.fillStyle(0x071b22, 0.75); graphics.fillRect(sprite.x - width / 2, y, width, 6);
        graphics.fillStyle(enemy.stun > 0 ? PALETTE.cyan : PALETTE.orange, 1); graphics.fillRect(sprite.x - width / 2 + 1, y + 1, (width - 2) * Math.max(0, enemy.hp / enemy.maxHp), 4);
      }
    }
    for (const gate of this.gates) {
      if (!gate.visible) continue;
      graphics.lineStyle(2, PALETTE.cyan, 0.5);
      for (let y = GAME.groundY - 220; y < GAME.groundY; y += 24) graphics.lineBetween(gate.x - 12, y, gate.x + 12, y + 12);
    }
  }

  private burst(x: number, y: number, quantity: number, color: number, speed: number): void {
    const emitter = this.add.particles(x, y, "spark", {
      speed: { min: speed * 0.25, max: speed },
      angle: { min: 0, max: 360 },
      lifespan: { min: 180, max: 520 },
      quantity,
      scale: { start: 0.75, end: 0 },
      alpha: { start: 0.95, end: 0 },
      tint: color,
      maxParticles: quantity,
      emitting: false,
    });
    emitter.setDepth(18);
    emitter.explode(quantity, x, y);
    this.time.delayedCall(600, () => emitter.destroy());
  }

  private setNotice(text: string, duration: number): void {
    this.notice = text;
    this.noticeTime = duration;
    this.emitHud(true);
  }

  pause(): void {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.physics.world.pause();
    touchControls.reset();
    this.emitHud(true);
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.phase = "playing";
    this.physics.world.resume();
    this.emitHud(true);
  }

  startRun(): void {
    touchControls.reset();
    this.scene.restart({ autostart: true });
  }

  returnToTitle(): void {
    touchControls.reset();
    this.scene.restart({ autostart: false });
  }

  private endRun(victory: boolean): void {
    if (this.runFinalized) return;
    this.runFinalized = true;
    this.ending = true;
    if (victory) this.score += Math.max(0, 4000 - Math.floor(this.elapsed * 5)) + Math.round(this.hp * 8);
    this.phase = victory ? "victory" : "gameover";
    this.physics.world.pause();
    touchControls.reset();
    this.focusActive = false;
    this.audio.sfx(victory ? "win" : "lose");
    this.audio.setIntensity(0);
    if (this.score > highScore.get()) highScore.set(this.score);
    this.emitHud(true);
  }

  private emitHud(force = false): void {
    const now = this.time.now;
    if (!force && now - this.hudTime < GAME.hudInterval) return;
    this.hudTime = now;
    this.emit({
      phase: this.phase,
      hp: Math.ceil(this.hp), maxHp: this.maxHp, stamina: Math.round(this.stamina), focus: Math.round(this.focus),
      focusActive: this.focusActive, shards: this.shards, traps: this.trapCount, score: this.score,
      kills: this.kills, totalMachines: this.enemies.length, zone: ZONES[this.zoneIndex].name,
      objective: this.phase === "victory" ? "Сигнал предтеч восстановлен" : this.phase === "gameover" ? "Экспедиция прервана" : ZONES[this.zoneIndex].objective,
      elapsed: this.elapsed, muted: this.audio.muted,
      bossHp: this.boss?.alive ? Math.max(0, this.boss.hp) : 0, bossMaxHp: this.boss?.maxHp ?? 0,
      bossName: "ГРОМОЗВЕРЬ · ПРОТОТИП М-09", upgradeAvailable: this.phase === "upgrade", upgrades: [...this.upgradesTaken], notice: this.notice,
    });
  }

  emitPublic(): void {
    this.emitHud(true);
  }

  getProbe(): { x: number; y: number; z: number; phase: GamePhase; hp: number; score: number; enemies: number } {
    return { x: this.player?.x ?? 0, y: this.player?.y ?? 0, z: 0, phase: this.phase, hp: this.hp, score: this.score, enemies: this.enemies.filter((enemy) => enemy.alive).length };
  }

  getMetrics(): { fps: number; enemies: number; projectiles: number; particles: number; renderer: string } {
    const renderer = this.game.renderer;
    const gl = renderer.type === Phaser.WEBGL ? (renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl : null;
    let rendererName = "Canvas 2D";
    if (gl) {
      const extension = gl.getExtension("WEBGL_debug_renderer_info");
      rendererName = extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    }
    return {
      fps: Math.round(this.fps), enemies: this.enemies.filter((enemy) => enemy.alive).length,
      projectiles: this.projectiles.filter((item) => item.active).length,
      particles: this.children.list.filter((child) => child.type === "ParticleEmitter").length,
      renderer: rendererName,
    };
  }

  debugTeleport(x: number, y = 560): void {
    this.player.setPosition(x, y);
    (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
  }

  debugDefeatZone(zone: number): void {
    for (const enemy of this.enemies) if (enemy.zone === zone && enemy.alive && enemy.kind !== "boss") this.killEnemy(enemy);
  }

  debugEnd(victory: boolean): void {
    if (victory && this.boss?.alive) this.killEnemy(this.boss);
    else { this.invulnerable = 0; this.damagePlayer(9999); }
  }
}
