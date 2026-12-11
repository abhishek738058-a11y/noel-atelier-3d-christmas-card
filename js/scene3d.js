import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
import { THEMES } from "./share.js";

function createSoftSprite(innerColor, outerColor) {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.35, outerColor);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const paragraphs = String(text || "").split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

export class ChristmasScene3D {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.disposed = false;
    this.isOpened = false;
    this.isOpening = false;
    this.openProgress = 0; // 0 = sealed envelope, 1 = unfolded card
    this.inspectMode = false;
    this.studioOpen = false;
    this.themeKey = "midnight";
    this.cardData = {
      to: "Eleanor",
      from: "Julian Vance",
      msg: "",
      prefix: "Specially for",
      tag: "Season's Greetings · 2026",
      theme: "midnight"
    };

    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const narrow = window.innerWidth < 768;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.isLowEnd = narrow || cores <= 4 || mem <= 4 || reducedMotion;

    this.drag = { active: false, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: 0 };
    this.targetRot = { x: 0.04, y: 0 };
    this.currentRot = { x: 0.04, y: 0 };
    this.pointerNDC = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();

    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.qualityDownshifted = false;

    this.initRenderer();
    this.initScene();
    this.initLights();
    this.initParticles();
    this.initEnvelopeAndCard();
    this.initOrnamentTree();
    this.bindEvents();
    this.applyTheme("midnight");
    this.updateCardTextures(this.cardData);

    this.clock = new THREE.Clock();
    this.animate();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isLowEnd,
      alpha: true,
      powerPreference: "high-performance"
    });
    const maxDpr = this.isLowEnd ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x051018, 0.032);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.position.set(0, 0.25, this.getCameraDistance());

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.heroGroup = new THREE.Group();
    this.worldGroup.add(this.heroGroup);
  }

  getCameraDistance() {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    return aspect < 0.72 ? 8.6 : aspect < 1.1 ? 7.2 : 6.1;
  }

  initLights() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffe6b3, 2.2);
    this.keyLight.position.set(4, 6, 6);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(0x3ba89e, 3.2, 18);
    this.rimLight.position.set(-4, 2, -2);
    this.scene.add(this.rimLight);

    this.warmGlowLight = new THREE.PointLight(0xffd27a, 2.6, 15);
    this.warmGlowLight.position.set(2.5, -1.5, 4);
    this.scene.add(this.warmGlowLight);
  }

  initParticles() {
    const snowTex = createSoftSprite("rgba(255,255,255,1)", "rgba(225,242,255,0.45)");
    const bokehTex = createSoftSprite("rgba(255,244,204,0.95)", "rgba(232,196,104,0.22)");

    // 1. Multi-layer 3D Snowfall
    this.snowCount = this.isLowEnd ? 420 : 1100;
    const snowPos = new Float32Array(this.snowCount * 3);
    this.snowMeta = [];
    for (let i = 0; i < this.snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 22;
      snowPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
      this.snowMeta.push({
        speed: 0.45 + Math.random() * 0.9,
        sway: Math.random() * Math.PI * 2,
        amp: 0.15 + Math.random() * 0.35
      });
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      size: this.isLowEnd ? 0.16 : 0.14,
      map: snowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.scene.add(this.snowPoints);

    // 2. Warm Golden Bokeh Lights
    this.bokehCount = this.isLowEnd ? 22 : 52;
    const bokehPos = new Float32Array(this.bokehCount * 3);
    this.bokehMeta = [];
    for (let i = 0; i < this.bokehCount; i++) {
      bokehPos[i * 3] = (Math.random() - 0.5) * 18;
      bokehPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      bokehPos[i * 3 + 2] = -3 - Math.random() * 9;
      this.bokehMeta.push({
        baseY: bokehPos[i * 3 + 1],
        phase: Math.random() * Math.PI * 2,
        speed: 0.3 + Math.random() * 0.5
      });
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute("position", new THREE.BufferAttribute(bokehPos, 3));
    this.bokehMat = new THREE.PointsMaterial({
      size: 0.95,
      map: bokehTex,
      color: 0xffdf9a,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.bokehPoints = new THREE.Points(bokehGeo, this.bokehMat);
    this.scene.add(this.bokehPoints);

    // 3. Interactive Sparkle Burst Pool
    this.burstCount = 140;
    const burstPos = new Float32Array(this.burstCount * 3);
    this.burstVel = [];
    for (let i = 0; i < this.burstCount; i++) {
      burstPos[i * 3 + 1] = -999;
      this.burstVel.push(new THREE.Vector3());
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
    this.burstMat = new THREE.PointsMaterial({
      size: 0.24,
      map: bokehTex,
      color: 0xfff0b8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.burstPoints = new THREE.Points(burstGeo, this.burstMat);
    this.burstLife = 0;
    this.scene.add(this.burstPoints);
  }

  triggerBurst(origin = new THREE.Vector3(0, 0.2, 0.4)) {
    const posAttr = this.burstPoints.geometry.getAttribute("position");
    for (let i = 0; i < this.burstCount; i++) {
      posAttr.setXYZ(i, origin.x, origin.y, origin.z);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 3.8;
      this.burstVel[i].set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed + 1.1,
        Math.cos(phi) * speed
      );
    }
    posAttr.needsUpdate = true;
    this.burstLife = 1.0;
    this.burstMat.opacity = 1.0;
  }

  createCanvasTex(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.isLowEnd ? 2 : 8;
    return { canvas, ctx: canvas.getContext("2d"), tex };
  }

  initEnvelopeAndCard() {
    // --- A. 3D Luxury Sealed Envelope ---
    this.envelopeGroup = new THREE.Group();
    this.heroGroup.add(this.envelopeGroup);

    this.envBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0a1c26,
      roughness: 0.42,
      metalness: 0.18
    });
    this.goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe8c468,
      roughness: 0.22,
      metalness: 0.88
    });
    this.sealMat = new THREE.MeshStandardMaterial({
      color: 0xb01e31,
      roughness: 0.28,
      metalness: 0.25
    });

    const envBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 0.14), this.envBodyMat);
    this.envelopeGroup.add(envBody);

    // Gold Border Frame on Envelope
    const borderTop = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.045, 0.16), this.goldTrimMat);
    borderTop.position.y = 1.05;
    const borderBot = borderTop.clone();
    borderBot.position.y = -1.05;
    const borderLeft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.14, 0.16), this.goldTrimMat);
    borderLeft.position.x = -1.6;
    const borderRight = borderLeft.clone();
    borderRight.position.x = 1.6;
    this.envelopeGroup.add(borderTop, borderBot, borderLeft, borderRight);

    // Satin Ribbon Bands
    const ribbonH = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.16, 0.165), this.goldTrimMat);
    const ribbonV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.14, 0.165), this.goldTrimMat);
    this.envelopeGroup.add(ribbonH, ribbonV);

    // Hinged 3D Top Flap
    this.flapPivot = new THREE.Group();
    this.flapPivot.position.set(0, 1.05, 0.075);
    this.envelopeGroup.add(this.flapPivot);

    const flapShape = new THREE.Shape();
    flapShape.moveTo(-1.58, 0);
    flapShape.lineTo(1.58, 0);
    flapShape.lineTo(0, -1.16);
    flapShape.closePath();

    const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2
    });
    const flapMesh = new THREE.Mesh(flapGeo, this.envBodyMat);
    flapMesh.position.z = 0.01;
    this.flapPivot.add(flapMesh);

    // Embossed 3D Wax Seal on Flap Tip
    const sealGroup = new THREE.Group();
    sealGroup.position.set(0, -1.04, 0.07);
    const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.07, 32), this.sealMat);
    sealDisc.rotation.x = Math.PI / 2;
    const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 12, 32), this.goldTrimMat);
    sealRing.position.z = 0.035;
    const sealStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.goldTrimMat);
    sealStar.scale.set(1, 1, 0.35);
    sealStar.position.z = 0.04;
    sealGroup.add(sealDisc, sealRing, sealStar);
    this.flapPivot.add(sealGroup);

    // --- B. 3D Bi-Fold Luxury Greeting Card ---
    this.cardGroup = new THREE.Group();
    this.cardGroup.visible = false;
    this.heroGroup.add(this.cardGroup);

    const panelW = 1.9;
    const panelH = 2.65;
    const panelD = 0.036;

    this.coverSurface = this.createCanvasTex(760, 1060);
    this.insideLeftSurface = this.createCanvasTex(760, 1060);
    this.insideRightSurface = this.createCanvasTex(760, 1060);

    const coverMat = new THREE.MeshStandardMaterial({ map: this.coverSurface.tex, roughness: 0.35, metalness: 0.15 });
    const insideLeftMat = new THREE.MeshStandardMaterial({ map: this.insideLeftSurface.tex, roughness: 0.42, metalness: 0.1 });
    const insideRightMat = new THREE.MeshStandardMaterial({ map: this.insideRightSurface.tex, roughness: 0.42, metalness: 0.1 });

    // Right Base Panel (stationary relative to card center, shifted right when open)
    const rightGeo = new THREE.BoxGeometry(panelW, panelH, panelD);
    const rightMats = [
      this.goldTrimMat,
      this.goldTrimMat,
      this.goldTrimMat,
      this.goldTrimMat,
      insideRightMat,
      this.envBodyMat
    ];
    this.rightPanel = new THREE.Mesh(rightGeo, rightMats);
    this.rightPanel.position.set(panelW / 2, 0, 0);

    // Left Hinged Cover Panel
    this.leftPivot = new THREE.Group();
    this.leftPivot.position.set(0, 0, panelD / 2 + 0.005);

    const leftGeo = new THREE.BoxGeometry(panelW, panelH, panelD);
    const leftMats = [
      this.goldTrimMat,
      this.goldTrimMat,
      this.goldTrimMat,
      this.goldTrimMat,
      coverMat,
      insideLeftMat
    ];
    this.leftPanel = new THREE.Mesh(leftGeo, leftMats);
    this.leftPanel.position.set(panelW / 2, 0, 0);
    this.leftPivot.add(this.leftPanel);

    // Center Spine Wrapper so open card stays horizontally centered
    this.cardSpine = new THREE.Group();
    this.cardSpine.add(this.rightPanel, this.leftPivot);
    this.cardGroup.add(this.cardSpine);
  }

  initOrnamentTree() {
    this.ornamentGroup = new THREE.Group();
    this.ornamentGroup.position.set(-2.35, -0.35, -1.15);
    this.heroGroup.add(this.ornamentGroup);

    this.treeMat = new THREE.MeshStandardMaterial({
      color: 0x0f4d3f,
      roughness: 0.55,
      metalness: 0.12
    });

    const tiers = [
      { r: 0.82, h: 0.95, y: 0.25 },
      { r: 0.62, h: 0.82, y: 0.82 },
      { r: 0.42, h: 0.72, y: 1.32 }
    ];
    tiers.forEach(t => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 24), this.treeMat);
      cone.position.y = t.y;
      this.ornamentGroup.add(cone);
    });

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.45, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 })
    );
    trunk.position.y = -0.32;
    this.ornamentGroup.add(trunk);

    // Glowing Tree Topper Star
    this.treeStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfff0b8,
        emissive: 0xe8c468,
        emissiveIntensity: 1.4,
        roughness: 0.15,
        metalness: 0.9
      })
    );
    this.treeStar.position.y = 1.82;
    this.ornamentGroup.add(this.treeStar);

    // Floating Ornaments around Tree
    const baubleGeo = new THREE.SphereGeometry(0.075, 16, 16);
    const baubleCoords = [
      [0.48, 0.15, 0.42], [-0.46, 0.22, 0.36], [0.08, 0.65, 0.52],
      [-0.36, 0.78, 0.34], [0.34, 0.84, -0.28], [0.16, 1.24, 0.28], [-0.2, 1.3, 0.22]
    ];
    this.baubles = [];
    baubleCoords.forEach((p, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0xffdf9a : 0xd9384a,
        emissive: idx % 2 === 0 ? 0x6b4f12 : 0x4a0b15,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.85
      });
      const b = new THREE.Mesh(baubleGeo, mat);
      b.position.set(p[0], p[1], p[2]);
      this.ornamentGroup.add(b);
      this.baubles.push(b);
    });

    // Snow-Globe Golden Orbital Rings around the Hero Stage
    this.haloRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(3.25, 0.016, 12, 96),
      this.goldTrimMat
    );
    this.haloRing1.rotation.set(Math.PI * 0.38, 0.2, 0);
    this.haloRing1.position.z = -0.8;

    this.haloRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.65, 0.012, 12, 96),
      this.goldTrimMat
    );
    this.haloRing2.rotation.set(-Math.PI * 0.34, -0.25, 0);
    this.haloRing2.position.z = -1.0;

    this.heroGroup.add(this.haloRing1, this.haloRing2);
  }

  applyTheme(themeKey) {
    this.themeKey = THEMES[themeKey] ? themeKey : "midnight";
    const t = THEMES[this.themeKey];
    this.scene.fog.color.setHex(t.bgColor);
    this.envBodyMat.color.set(t.cardPrimary);
    this.goldTrimMat.color.set(t.accentHex);
    this.sealMat.color.setHex(t.sealColor);
    this.treeMat.color.setHex(t.treeTint);
    this.rimLight.color.setHex(t.lightAccent);
    this.keyLight.color.setHex(t.lightMain);
    this.bokehMat.color.setHex(t.lightMain);
    this.updateCardTextures(this.cardData);
  }

  drawCardFrame(ctx, w, h, t) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, t.cardPrimary);
    grad.addColorStop(1, t.cardSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w / 2, h * 0.28, 10, w / 2, h * 0.28, w * 0.6);
    glow.addColorStop(0, `${t.accentHex}33`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = t.accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `${t.accentBrightHex}77`;
    ctx.strokeRect(42, 42, w - 84, h - 84);
  }

  updateCardTextures(data) {
    this.cardData = { ...this.cardData, ...data };
    const t = THEMES[this.themeKey] || THEMES.midnight;
    const toName = (this.cardData.to || "Friend").trim() || "Friend";
    const fromName = (this.cardData.from || "Warm Wishes").trim() || "Warm Wishes";
    const prefix = (this.cardData.prefix || "Specially for").trim() || "Specially for";
    const tag = (this.cardData.tag || "Season's Greetings · 2026").trim();
    const msg = (this.cardData.msg || "").trim();

    // 1. Cover Texture
    {
      const { ctx, canvas, tex } = this.coverSurface;
      const w = canvas.width, h = canvas.height;
      this.drawCardFrame(ctx, w, h, t);

      ctx.textAlign = "center";
      ctx.fillStyle = t.accentHex;
      ctx.font = "600 22px Cinzel, Georgia, serif";
      ctx.fillText(tag.toUpperCase(), w / 2, 165);

      // Gold Star Emblem
      ctx.save();
      ctx.translate(w / 2, 320);
      ctx.strokeStyle = t.accentBrightHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 78 : 28;
        if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fillStyle = `${t.accentHex}28`;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = t.accentBrightHex;
      ctx.font = "400 94px 'Great Vibes', Georgia, cursive";
      ctx.fillText("Merry", w / 2, 520);
      ctx.fillText("Christmas", w / 2, 620);

      ctx.fillStyle = t.accentHex;
      ctx.font = "italic 34px 'Cormorant Garamond', Georgia, serif";
      ctx.fillText(prefix, w / 2, 745);

      ctx.fillStyle = "#ffffff";
      ctx.font = "600 44px Cinzel, Georgia, serif";
      const nameLines = wrapLines(ctx, toName, w - 140, 2);
      nameLines.forEach((ln, idx) => ctx.fillText(ln, w / 2, 815 + idx * 54));

      tex.needsUpdate = true;
    }

    // 2. Inside Left Page
    {
      const { ctx, canvas, tex } = this.insideLeftSurface;
      const w = canvas.width, h = canvas.height;
      this.drawCardFrame(ctx, w, h, t);

      ctx.save();
      ctx.translate(w / 2, 410);
      ctx.strokeStyle = t.accentHex;
      ctx.lineWidth = 4;
      ctx.fillStyle = `${t.accentHex}1c`;
      const tris = [
        [0, -210, 100, -70, -100, -70],
        [0, -120, 145, 45, -145, 45],
        [0, -20, 190, 175, -190, 175]
      ];
      tris.forEach(([x1, y1, x2, y2, x3, y3]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = t.accentBrightHex;
      ctx.beginPath();
      ctx.arc(0, -235, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.textAlign = "center";
      ctx.fillStyle = t.accentBrightHex;
      ctx.font = "400 66px 'Great Vibes', Georgia, cursive";
      ctx.fillText("Season's Magic", w / 2, 725);

      ctx.fillStyle = t.accentHex;
      ctx.font = "italic 30px 'Cormorant Garamond', Georgia, serif";
      ctx.fillText(`${prefix} ${toName}`, w / 2, 800);

      tex.needsUpdate = true;
    }

    // 3. Inside Right Page
    {
      const { ctx, canvas, tex } = this.insideRightSurface;
      const w = canvas.width, h = canvas.height;
      this.drawCardFrame(ctx, w, h, t);

      ctx.textAlign = "center";
      ctx.fillStyle = t.accentHex;
      ctx.font = "italic 30px 'Cormorant Garamond', Georgia, serif";
      ctx.fillText(prefix, w / 2, 165);

      ctx.fillStyle = "#ffffff";
      ctx.font = "600 40px Cinzel, Georgia, serif";
      const recLines = wrapLines(ctx, toName, w - 130, 2);
      recLines.forEach((ln, i) => ctx.fillText(ln, w / 2, 222 + i * 48));

      ctx.strokeStyle = `${t.accentHex}88`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(150, 310);
      ctx.lineTo(w - 150, 310);
      ctx.stroke();

      ctx.fillStyle = "#f7f2e8";
      ctx.font = "500 32px 'Cormorant Garamond', Georgia, sans-serif";
      const msgLines = wrapLines(ctx, msg, w - 135, 10);
      msgLines.forEach((ln, i) => ctx.fillText(ln, w / 2, 385 + i * 46));

      ctx.fillStyle = t.accentHex;
      ctx.font = "600 20px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("WITH WARMEST WISHES", w / 2, 880);

      ctx.fillStyle = t.accentBrightHex;
      ctx.font = "400 64px 'Great Vibes', Georgia, cursive";
      ctx.fillText(fromName, w / 2, 955);

      tex.needsUpdate = true;
    }
  }

  openCard() {
    if (this.isOpened || this.isOpening) return;
    this.isOpening = true;
    this.triggerBurst(new THREE.Vector3(0, 0.25, 0.6));
  }

  resetEnvelope() {
    this.isOpened = false;
    this.isOpening = false;
    this.openProgress = 0;
    this.envelopeGroup.visible = true;
    this.envelopeGroup.position.set(0, 0, 0);
    this.envelopeGroup.scale.setScalar(1);
    this.flapPivot.rotation.x = 0;
    this.cardGroup.visible = false;
    this.leftPivot.rotation.y = 0;
    this.targetRot = { x: 0.04, y: 0 };
  }

  showCardImmediate() {
    this.isOpened = true;
    this.isOpening = false;
    this.openProgress = 1;
    this.envelopeGroup.visible = false;
    this.cardGroup.visible = true;
    this.cardGroup.position.set(0, 0, 0);
    this.cardGroup.scale.setScalar(1);
    this.leftPivot.rotation.y = -Math.PI * 0.78;
    this.cardSpine.position.x = -0.35;
  }

  setInspectMode(enabled) {
    this.inspectMode = Boolean(enabled);
  }

  setStudioOpen(open) {
    this.studioOpen = Boolean(open);
  }

  bindEvents() {
    this.onResize = () => {
      if (this.disposed) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.position.z = this.getCameraDistance();
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };

    this.onPointerDown = (e) => {
      this.drag.active = true;
      this.drag.startX = e.clientX;
      this.drag.startY = e.clientY;
      this.drag.lastX = e.clientX;
      this.drag.lastY = e.clientY;
      this.drag.moved = 0;
    };

    this.onPointerMove = (e) => {
      this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;

      if (this.drag.active) {
        const dx = e.clientX - this.drag.lastX;
        const dy = e.clientY - this.drag.lastY;
        this.drag.moved += Math.hypot(dx, dy);
        this.drag.lastX = e.clientX;
        this.drag.lastY = e.clientY;
        this.targetRot.y += dx * 0.008;
        this.targetRot.x = THREE.MathUtils.clamp(this.targetRot.x + dy * 0.006, -0.55, 0.55);
      }
    };

    this.onPointerUp = (e) => {
      if (!this.drag.active) return;
      this.drag.active = false;

      if (this.drag.moved < 8) {
        this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);

        if (!this.isOpened && !this.isOpening) {
          const hits = this.raycaster.intersectObject(this.envelopeGroup, true);
          if (hits.length && typeof this.callbacks.onEnvelopeClick === "function") {
            this.callbacks.onEnvelopeClick();
            return;
          }
        } else {
          const hits = this.raycaster.intersectObjects([this.cardGroup, this.ornamentGroup], true);
          if (hits.length) {
            this.triggerBurst(hits[0].point);
          }
        }
      }
    };

    window.addEventListener("resize", this.onResize);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
  }

  animate = () => {
    if (this.disposed) return;
    requestAnimationFrame(this.animate);

    const delta = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();

    // Auto Performance Guard
    this.fpsFrames++;
    this.fpsAccum += delta;
    if (this.fpsFrames >= 60) {
      const avgDelta = this.fpsAccum / this.fpsFrames;
      if (avgDelta > 0.04 && !this.qualityDownshifted) {
        this.qualityDownshifted = true;
        this.snowPoints.geometry.setDrawRange(0, Math.floor(this.snowCount * 0.5));
      }
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // 3D Opening Sequence Animation
    if (this.isOpening) {
      this.openProgress = Math.min(1, this.openProgress + delta * 0.72);
      const p = this.openProgress;

      // Phase 1: Open Flap
      const flapT = Math.min(1, p / 0.42);
      this.flapPivot.rotation.x = -flapT * Math.PI * 0.88;

      // Phase 2: Envelope Drops, Card Rises
      if (p > 0.32) {
        const swapT = Math.min(1, (p - 0.32) / 0.38);
        this.envelopeGroup.position.y = -swapT * 3.2;
        this.envelopeGroup.scale.setScalar(Math.max(0.01, 1 - swapT));
        if (swapT >= 1) this.envelopeGroup.visible = false;

        this.cardGroup.visible = true;
        const ease = 1 - Math.pow(1 - swapT, 3);
        this.cardGroup.scale.setScalar(0.5 + 0.5 * ease);
        this.cardGroup.position.y = (1 - ease) * -1.4;
      }

      // Phase 3: Bi-Fold Card Unfolds Open
      if (p > 0.52) {
        const foldT = Math.min(1, (p - 0.52) / 0.48);
        const smooth = 1 - Math.pow(1 - foldT, 3);
        this.leftPivot.rotation.y = -smooth * Math.PI * 0.78;
        this.cardSpine.position.x = -smooth * 0.35;
      }

      if (p >= 1) {
        this.isOpening = false;
        this.isOpened = true;
        if (typeof this.callbacks.onOpenComplete === "function") {
          this.callbacks.onOpenComplete();
        }
      }
    }

    // Smooth Parallax + Drag Inertia
    const parallaxX = this.drag.active ? 0 : this.pointerNDC.y * 0.08;
    const parallaxY = this.drag.active ? 0 : this.pointerNDC.x * 0.14;
    this.currentRot.x += (this.targetRot.x - parallaxX - this.currentRot.x) * 0.07;
    this.currentRot.y += (this.targetRot.y + parallaxY - this.currentRot.y) * 0.07;

    this.heroGroup.rotation.x = this.currentRot.x;
    this.heroGroup.rotation.y = this.currentRot.y + Math.sin(elapsed * 0.45) * 0.05;

    // Position Hero Stage harmoniously with UI HUD
    const targetHeroY = this.isOpened && !this.inspectMode && window.innerWidth <= 960 ? 1.05 : this.isOpened && !this.inspectMode ? 0.68 : 0.28;
    const targetHeroX = this.studioOpen && window.innerWidth > 960 ? -0.95 : 0;
    this.heroGroup.position.y += (targetHeroY - this.heroGroup.position.y) * 0.08;
    this.heroGroup.position.x += (targetHeroX - this.heroGroup.position.x) * 0.08;

    // Subtle Floating & Tree Animations
    this.heroGroup.position.y += Math.sin(elapsed * 1.3) * 0.0025;
    this.treeStar.rotation.y = elapsed * 0.9;
    this.haloRing1.rotation.z = elapsed * 0.14;
    this.haloRing2.rotation.z = -elapsed * 0.11;

    // Snowfall Update
    const snowAttr = this.snowPoints.geometry.getAttribute("position");
    for (let i = 0; i < this.snowCount; i++) {
      const m = this.snowMeta[i];
      let x = snowAttr.getX(i) + Math.sin(elapsed * 0.8 + m.sway) * m.amp * delta;
      let y = snowAttr.getY(i) - m.speed * delta;
      if (y < -7) {
        y = 7;
        x = (Math.random() - 0.5) * 22;
      }
      snowAttr.setXY(i, x, y);
    }
    snowAttr.needsUpdate = true;

    // Bokeh Pulse
    const bokehAttr = this.bokehPoints.geometry.getAttribute("position");
    for (let i = 0; i < this.bokehCount; i++) {
      const m = this.bokehMeta[i];
      bokehAttr.setY(i, m.baseY + Math.sin(elapsed * m.speed + m.phase) * 0.45);
    }
    bokehAttr.needsUpdate = true;

    // Sparkle Burst Physics
    if (this.burstLife > 0) {
      this.burstLife = Math.max(0, this.burstLife - delta * 0.72);
      this.burstMat.opacity = this.burstLife;
      const bAttr = this.burstPoints.geometry.getAttribute("position");
      for (let i = 0; i < this.burstCount; i++) {
        const v = this.burstVel[i];
        v.y -= 2.4 * delta;
        v.multiplyScalar(0.985);
        bAttr.setXYZ(
          i,
          bAttr.getX(i) + v.x * delta,
          bAttr.getY(i) + v.y * delta,
          bAttr.getZ(i) + v.z * delta
        );
      }
      bAttr.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.dispose();
  }
}
