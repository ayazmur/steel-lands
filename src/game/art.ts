import Phaser from "phaser";

type Ctx = CanvasRenderingContext2D;

export function mulberry32(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texture(scene: Phaser.Scene, key: string, width: number, height: number, draw: (ctx: Ctx, w: number, h: number) => void): void {
  if (scene.textures.exists(key)) return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, width, height);
  scene.textures.addCanvas(key, canvas);
}

function line(ctx: Ctx, color: string, width: number, points: number[][]): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function polygon(ctx: Ctx, color: string | CanvasGradient, points: number[][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function circle(ctx: Ctx, x: number, y: number, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawHunter(ctx: Ctx, pose: string, frame: number): void {
  const run = pose === "run" ? Math.sin((frame / 6) * Math.PI * 2) : 0;
  const dodge = pose === "dodge";
  const air = pose === "jump";
  const breathe = pose === "idle" ? Math.sin(frame * Math.PI) * 1.2 : 0;
  ctx.save();
  ctx.translate(48, dodge ? 82 : 94);
  if (dodge) ctx.rotate(-0.32);

  const rearLeg = air ? -0.7 : run * 0.72;
  const frontLeg = air ? 0.65 : -run * 0.72;
  const leg = (angle: number, back: boolean) => {
    ctx.save();
    ctx.translate(back ? -5 : 5, -34);
    ctx.rotate(angle);
    line(ctx, back ? "#162b31" : "#243c40", 9, [[0, 0], [0, 19], [back ? -3 : 4, 34]]);
    line(ctx, "#101e25", 10, [[back ? -3 : 4, 32], [back ? -9 : 10, 35]]);
    ctx.restore();
  };
  leg(rearLeg, true);

  // Spear and bow silhouette behind the hunter.
  line(ctx, "#a97645", 3, [[-18, -78], [18, -5]]);
  polygon(ctx, "#b9d5cd", [[-22, -86], [-16, -77], [-20, -73], [-25, -82]]);
  ctx.strokeStyle = "#d2a45c";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(13, -51, 29, -Math.PI * 0.62, Math.PI * 0.58);
  ctx.stroke();
  line(ctx, "#d9e1cf", 1, [[24, -76], [4, -51], [25, -24]]);

  // Hair, torso and layered tribal armour.
  polygon(ctx, "#6d352d", [[-12, -81], [-23, -69], [-20, -43], [-11, -56], [-4, -75]]);
  polygon(ctx, "#163f46", [[-12, -68], [9, -70], [16, -40], [3, -29], [-13, -37]]);
  polygon(ctx, "#2b7c7a", [[-14, -63], [3, -69], [14, -57], [7, -44], [-10, -48]]);
  polygon(ctx, "#d29a55", [[-14, -47], [15, -44], [12, -36], [-11, -37]]);
  for (let i = 0; i < 4; i++) polygon(ctx, i % 2 ? "#b7c8b6" : "#6f9186", [[-11 + i * 7, -44], [-7 + i * 7, -44], [-8 + i * 7, -32], [-13 + i * 7, -36]]);

  leg(frontLeg, false);

  // Arms change silhouette when drawing the bow or striking.
  if (pose === "shoot") {
    line(ctx, "#b77859", 7, [[-4, -62], [14, -55], [31, -57]]);
    line(ctx, "#c88d69", 7, [[-5, -60], [-15, -51], [4, -53]]);
    line(ctx, "#e6d8af", 2, [[-2, -53], [39, -57]]);
    polygon(ctx, "#dfe8d5", [[42, -57], [35, -60], [36, -54]]);
  } else if (pose === "spear") {
    line(ctx, "#c88d69", 7, [[-2, -62], [17, -53], [34, -46]]);
    line(ctx, "#a97645", 4, [[3, -69], [58, -34]]);
    polygon(ctx, "#d4e8df", [[63, -31], [53, -34], [58, -40]]);
  } else {
    line(ctx, "#b77859", 7, [[-5, -61], [-14, -47], [-4, -35]]);
    line(ctx, "#c88d69", 7, [[5, -62], [15, -48], [12, -34]]);
  }

  // Face, hair braid and Focus earpiece.
  circle(ctx, 0, -79 + breathe, 11, "#c98b68");
  polygon(ctx, "#382d2c", [[-11, -82], [-7, -94], [6, -92], [12, -82], [5, -85], [-3, -83]]);
  line(ctx, "#6d352d", 5, [[-8, -84], [-15, -69], [-13, -54]]);
  circle(ctx, 10, -79 + breathe, 3.2, "#78fff0");
  circle(ctx, 11, -79 + breathe, 1.2, "#eafffa");
  line(ctx, "#202c30", 2, [[4, -78 + breathe], [8, -77 + breathe]]);
  ctx.restore();
}

function metalGradient(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  gradient.addColorStop(0, "#8c9d96");
  gradient.addColorStop(0.45, "#3d5156");
  gradient.addColorStop(1, "#1b3037");
  return gradient;
}

function drawWatcher(ctx: Ctx): void {
  ctx.save();
  ctx.translate(58, 91);
  line(ctx, "#263a40", 9, [[-17, -35], [-23, -16], [-31, 0]]);
  line(ctx, "#3f5558", 9, [[14, -35], [20, -15], [28, 0]]);
  line(ctx, "#9ba69a", 3, [[-35, 0], [-25, 0]]);
  line(ctx, "#9ba69a", 3, [[24, 0], [34, 0]]);
  polygon(ctx, metalGradient(ctx, -35, -70, 35, -25), [[-31, -60], [-15, -74], [20, -68], [34, -45], [19, -29], [-20, -31], [-35, -45]]);
  polygon(ctx, "#d5d2b8", [[-28, -60], [-12, -70], [7, -66], [-4, -49], [-28, -46]]);
  line(ctx, "#263a40", 7, [[17, -59], [33, -78]]);
  polygon(ctx, "#586d6d", [[22, -83], [40, -88], [51, -79], [39, -66], [24, -70]]);
  circle(ctx, 42, -78, 6, "#62f7e7");
  circle(ctx, 43, -79, 2, "#effff8");
  circle(ctx, -18, -46, 7, "#e88a3f");
  line(ctx, "#192c32", 3, [[-28, -40], [-41, -24], [-45, -12]]);
  ctx.restore();
}

function drawStrider(ctx: Ctx): void {
  ctx.save();
  ctx.translate(78, 91);
  for (const x of [-39, -12, 22, 44]) {
    line(ctx, "#23383e", 9, [[x, -35], [x + (x < 0 ? -6 : 6), -15], [x + (x < 0 ? -12 : 12), 0]]);
    line(ctx, "#82938c", 3, [[x + (x < 0 ? -17 : 7), 0], [x + (x < 0 ? -7 : 17), 0]]);
  }
  polygon(ctx, metalGradient(ctx, -55, -72, 55, -25), [[-55, -52], [-36, -70], [17, -72], [51, -52], [39, -30], [-35, -29]]);
  polygon(ctx, "#d7d3b9", [[-48, -56], [-30, -67], [2, -67], [-8, -49], [-39, -43]]);
  polygon(ctx, "#536a6b", [[34, -61], [60, -72], [70, -59], [54, -39], [37, -42]]);
  circle(ctx, 59, -59, 5, "#ff684e");
  // Blaze canister is a real weak point in combat.
  circle(ctx, -26, -53, 10, "#e98c3f");
  circle(ctx, -26, -53, 5, "#ffd66b");
  line(ctx, "#273d42", 6, [[-50, -48], [-67, -37], [-72, -23]]);
  line(ctx, "#d8c98f", 4, [[54, -69], [66, -86]]);
  line(ctx, "#d8c98f", 4, [[46, -70], [48, -88]]);
  ctx.restore();
}

function drawDrone(ctx: Ctx): void {
  ctx.save();
  ctx.translate(60, 40);
  polygon(ctx, "#263e45", [[-52, -5], [-24, -18], [-8, -10], [-29, 5]]);
  polygon(ctx, "#425e60", [[52, -5], [24, -18], [8, -10], [29, 5]]);
  polygon(ctx, metalGradient(ctx, -25, -20, 25, 20), [[-23, -14], [0, -26], [25, -12], [20, 13], [0, 25], [-22, 12]]);
  circle(ctx, 0, 0, 10, "#61f4e4");
  circle(ctx, 0, 0, 4, "#effff9");
  line(ctx, "#df9b48", 4, [[-35, -8], [-48, -18]]);
  line(ctx, "#df9b48", 4, [[35, -8], [48, -18]]);
  polygon(ctx, "#d6d1b7", [[-11, 18], [0, 32], [11, 18]]);
  ctx.restore();
}

function drawBoss(ctx: Ctx): void {
  ctx.save();
  ctx.translate(160, 201);
  for (const x of [-91, -42, 48, 96]) {
    line(ctx, "#1d333a", 19, [[x, -74], [x + (x < 0 ? -12 : 12), -34], [x + (x < 0 ? -23 : 23), 0]]);
    polygon(ctx, "#687b78", [[x - 15, -75], [x + 14, -79], [x + 18, -56], [x - 12, -52]]);
  }
  polygon(ctx, metalGradient(ctx, -110, -165, 115, -60), [[-119, -117], [-83, -157], [9, -170], [89, -145], [121, -104], [90, -65], [-74, -63], [-124, -86]]);
  polygon(ctx, "#d7d1b4", [[-102, -126], [-74, -151], [-8, -159], [-23, -118], [-87, -99]]);
  polygon(ctx, "#71837e", [[-10, -159], [45, -153], [90, -132], [64, -99], [4, -112]]);
  for (let i = 0; i < 5; i++) circle(ctx, -55 + i * 29, -142 + Math.abs(i - 2) * 5, 4, "#263a3e");
  // Horns and armoured head.
  polygon(ctx, "#314b50", [[73, -135], [123, -157], [148, -137], [134, -102], [98, -92]]);
  line(ctx, "#d8c98e", 8, [[118, -149], [144, -187], [153, -193]]);
  line(ctx, "#d8c98e", 7, [[101, -153], [109, -189], [103, -198]]);
  circle(ctx, 133, -130, 9, "#ff6048");
  circle(ctx, 135, -132, 3, "#fff2cf");
  // Exposed power core and canisters.
  circle(ctx, -32, -101, 24, "#20383d");
  circle(ctx, -32, -101, 16, "#e7863e");
  circle(ctx, -32, -101, 9, "#ffd977");
  circle(ctx, 50, -112, 12, "#64f4e4");
  line(ctx, "#243b41", 11, [[-114, -102], [-145, -79], [-151, -48]]);
  ctx.restore();
}

export function createGameTextures(scene: Phaser.Scene): void {
  const poses = ["idle", "run", "jump", "dodge", "shoot", "spear"];
  for (const pose of poses) {
    const count = pose === "run" ? 6 : pose === "idle" ? 2 : 1;
    for (let i = 0; i < count; i++) texture(scene, `hunter-${pose}-${i}`, 96, 104, (ctx) => drawHunter(ctx, pose, i));
  }
  texture(scene, "watcher", 116, 100, drawWatcher);
  texture(scene, "strider", 156, 100, drawStrider);
  texture(scene, "drone", 120, 80, drawDrone);
  texture(scene, "boss", 320, 220, drawBoss);

  texture(scene, "pixel", 4, 4, (ctx) => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 4, 4); });
  texture(scene, "arrow", 34, 8, (ctx) => {
    line(ctx, "#e4d6aa", 2, [[1, 4], [28, 4]]);
    polygon(ctx, "#e9fff5", [[34, 4], [26, 0], [27, 4], [26, 8]]);
    polygon(ctx, "#d57b43", [[2, 4], [8, 0], [7, 4], [8, 8]]);
  });
  texture(scene, "plasma", 20, 20, (ctx) => {
    const g = ctx.createRadialGradient(10, 10, 1, 10, 10, 10);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, "#75fff0"); g.addColorStop(0.55, "#e97143"); g.addColorStop(1, "rgba(231,113,67,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 20, 20);
  });
  texture(scene, "spark", 10, 10, (ctx) => {
    const g = ctx.createRadialGradient(5, 5, 0, 5, 5, 5);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.3, "#8affed"); g.addColorStop(1, "rgba(105,244,229,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 10, 10);
  });
  texture(scene, "shard", 22, 26, (ctx) => {
    polygon(ctx, "#69f4e5", [[11, 1], [20, 9], [14, 24], [4, 20], [2, 8]]);
    polygon(ctx, "#d9fff5", [[11, 3], [15, 10], [10, 18], [7, 9]]);
  });
  texture(scene, "trap", 44, 24, (ctx) => {
    line(ctx, "#819b94", 4, [[5, 20], [13, 7], [31, 7], [39, 20]]);
    line(ctx, "#d8cfae", 3, [[13, 7], [22, 18], [31, 7]]);
    circle(ctx, 22, 8, 5, "#68f8e6");
  });
  texture(scene, "cache", 46, 52, (ctx) => {
    polygon(ctx, "#304a4d", [[8, 15], [22, 5], [38, 15], [35, 45], [10, 45]]);
    polygon(ctx, "#b0b9a5", [[12, 17], [22, 10], [34, 17], [31, 34], [14, 34]]);
    circle(ctx, 23, 24, 7, "#f5b942");
    line(ctx, "#fff0ae", 2, [[23, 18], [23, 29]]);
  });
  texture(scene, "ring", 96, 96, (ctx) => {
    ctx.strokeStyle = "#79ffee"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(48, 48, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(121,255,238,.35)"; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(48, 48, 36, 0, Math.PI * 2); ctx.stroke();
  });
  texture(scene, "grass", 90, 90, (ctx) => {
    const random = mulberry32(92);
    for (let i = 0; i < 19; i++) {
      const x = 5 + random() * 80; const h = 25 + random() * 58;
      line(ctx, i % 3 ? "#2c6652" : "#6b8b58", 2 + random() * 2, [[x, 90], [x + (random() - 0.5) * 14, 90 - h * 0.55], [x + (random() - 0.5) * 22, 90 - h]]);
    }
  });
  texture(scene, "flowers", 60, 70, (ctx) => {
    line(ctx, "#39644d", 3, [[30, 70], [25, 32]]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; circle(ctx, 25 + Math.cos(a) * 9, 28 + Math.sin(a) * 9, 6, "#e78a54"); }
    circle(ctx, 25, 28, 5, "#f7cf68");
  });

  texture(scene, "sky", 1280, 800, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#092b39"); g.addColorStop(0.42, "#285b64"); g.addColorStop(0.72, "#d18a66"); g.addColorStop(1, "#e9b873");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const sun = ctx.createRadialGradient(970, 260, 10, 970, 260, 180);
    sun.addColorStop(0, "rgba(255,238,174,.85)"); sun.addColorStop(0.2, "rgba(255,206,132,.32)"); sun.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = sun; ctx.fillRect(760, 50, 420, 420);
    circle(ctx, 970, 260, 42, "#f8db9c");
    const random = mulberry32(41);
    for (let i = 0; i < 55; i++) circle(ctx, random() * w, random() * h * 0.5, 0.5 + random() * 1.5, `rgba(195,242,226,${0.12 + random() * 0.3})`);
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = `rgba(206,231,211,${0.04 + random() * 0.06})`; ctx.lineWidth = 20 + random() * 30; ctx.beginPath();
      const y = 120 + random() * 320; ctx.moveTo(-50, y); ctx.bezierCurveTo(350, y - 60, 760, y + 70, 1350, y - 20); ctx.stroke();
    }
  });
  texture(scene, "mountains", 1600, 430, (ctx, w, h) => {
    const random = mulberry32(18);
    polygon(ctx, "#214c53", [[0, h], [0, 280], [130, 140], [220, 260], [380, 90], [530, 265], [680, 160], [790, 250], [990, 65], [1120, 230], [1280, 130], [1450, 260], [1600, 155], [1600, h]]);
    ctx.fillStyle = "#173e47";
    ctx.beginPath(); ctx.moveTo(0, h); ctx.moveTo(0, 340);
    for (let x = 0; x <= w; x += 90) ctx.lineTo(x, 280 - random() * 100);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  });
  texture(scene, "ruins", 1600, 380, (ctx, w, h) => {
    const random = mulberry32(72);
    ctx.fillStyle = "#15383d";
    for (let x = 20; x < w; x += 85 + random() * 90) {
      const bw = 45 + random() * 65; const bh = 90 + random() * 210; const y = h - bh;
      ctx.fillRect(x, y, bw, bh);
      polygon(ctx, "#15383d", [[x, y], [x + bw * 0.3, y - 20 - random() * 35], [x + bw * 0.55, y], [x + bw, y - 12], [x + bw, y + 10], [x, y + 10]]);
      ctx.fillStyle = "rgba(222,157,92,.16)";
      for (let wy = y + 25; wy < h - 15; wy += 28) for (let wx = x + 12; wx < x + bw - 8; wx += 20) if (random() > 0.55) ctx.fillRect(wx, wy, 5, 9);
      ctx.fillStyle = "#15383d";
    }
  });
  texture(scene, "treeline", 1600, 360, (ctx, w, h) => {
    const random = mulberry32(133);
    for (let x = 0; x < w; x += 35 + random() * 35) {
      const th = 100 + random() * 210;
      line(ctx, "#123a38", 8 + random() * 8, [[x, h], [x + 5, h - th]]);
      for (let j = 0; j < 4; j++) circle(ctx, x + (random() - 0.5) * 80, h - th + random() * 75, 35 + random() * 45, j % 2 ? "#16443d" : "#1b4d41");
    }
  });
}
