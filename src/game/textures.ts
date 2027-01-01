import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Deterministic pseudo-random helper so procedural textures look consistent & sharp
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RoadTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createRoadTextures(): RoadTextures {
  const W = 512;
  const H = 512;
  const rand = mulberry32(4219);

  // Diffuse asphalt
  const [cMap, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#1c1d21';
  ctx.fillRect(0, 0, W, H);

  // Subtle tire wear lanes
  const laneGrad = ctx.createLinearGradient(0, 0, W, 0);
  laneGrad.addColorStop(0.0, 'rgba(10,10,12,0.55)');
  laneGrad.addColorStop(0.08, 'rgba(28,29,33,0)');
  laneGrad.addColorStop(0.28, 'rgba(14,15,18,0.45)');
  laneGrad.addColorStop(0.5, 'rgba(32,33,38,0.12)');
  laneGrad.addColorStop(0.72, 'rgba(14,15,18,0.45)');
  laneGrad.addColorStop(0.92, 'rgba(28,29,33,0)');
  laneGrad.addColorStop(1.0, 'rgba(10,10,12,0.55)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, W, H);

  // Fine asphalt grain
  for (let i = 0; i < 24000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = 18 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, rand() < 0.7 ? 1 : 2, rand() < 0.7 ? 1 : 2);
  }

  // Subtle wet patches
  const [cRough, rCtx] = makeCanvas(W, H);
  rCtx.fillStyle = '#c8c8c8'; // mostly matte-damp asphalt
  rCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 36; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const rx = 24 + rand() * 75;
    const ry = 35 + rand() * 110;
    const g = rCtx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    // Darker roughness = shinier wet reflection catching warm amber lamps
    const alpha = 0.25 + rand() * 0.45;
    g.addColorStop(0, `rgba(28,28,28,${alpha})`);
    g.addColorStop(0.65, `rgba(60,60,60,${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(180,180,180,0)');
    rCtx.save();
    rCtx.translate(x, y);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    // Slightly darken diffuse over wet patch too
    const dg = ctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    dg.addColorStop(0, 'rgba(8,8,10,0.38)');
    dg.addColorStop(1, 'rgba(8,8,10,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Painted solid edge lines (warm ivory-white)
  ctx.fillStyle = 'rgba(232, 224, 206, 0.85)';
  ctx.fillRect(24, 0, 10, H);
  ctx.fillRect(W - 34, 0, 10, H);

  // Subtle amber inner rumble stripe accents
  ctx.fillStyle = 'rgba(218, 165, 72, 0.42)';
  ctx.fillRect(38, 0, 3, H);
  ctx.fillRect(W - 41, 0, 3, H);

  // Center double-dashed warm amber lane markers
  ctx.fillStyle = 'rgba(238, 186, 92, 0.78)';
  for (let y = 0; y < H; y += 128) {
    ctx.fillRect(W / 2 - 4, y + 18, 8, 64);
  }

  // Subtle side-lane dashes (3-lane wide boulevard feel)
  ctx.fillStyle = 'rgba(220, 214, 200, 0.34)';
  for (let y = 0; y < H; y += 128) {
    ctx.fillRect(W * 0.28 - 2, y + 12, 4, 48);
    ctx.fillRect(W * 0.72 - 2, y + 12, 4, 48);
  }

  // Bump map
  const [cBump, bCtx] = makeCanvas(W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);
  for (let i = 0; i < 20000; i++) {
    const v = 96 + Math.floor(rand() * 64);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(cMap, true),
    roughnessMap: setup(cRough, false),
    bumpMap: setup(cBump, false),
  };
}

export function createCurbTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#d4cdc0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#a82328';
  ctx.fillRect(0, 128, 128, 128);

  // Scuffs & grime
  const rand = mulberry32(903);
  for (let i = 0; i < 800; i++) {
    const a = rand() * 0.16;
    ctx.fillStyle = `rgba(18,16,14,${a})`;
    ctx.fillRect(rand() * 128, rand() * 256, 4 + rand() * 10, 2 + rand() * 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createStartLineTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const rh = 128 / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(235,230,220,0.92)' : 'rgba(20,20,24,0.88)';
      ctx.fillRect(x * cw, y * rh, cw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createLightPoolTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  g.addColorStop(0.0, 'rgba(255, 198, 118, 0.52)');
  g.addColorStop(0.32, 'rgba(255, 174, 86, 0.25)');
  g.addColorStop(0.68, 'rgba(230, 140, 62, 0.08)');
  g.addColorStop(1.0, 'rgba(230, 140, 62, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(colorInner: string, colorOuter: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, colorInner);
  g.addColorStop(0.25, colorOuter);
  g.addColorStop(0.6, colorOuter.replace(/[\d.]+\)$/, '0.18)'));
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmokeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(220, 212, 200, 0.72)');
  g.addColorStop(0.45, 'rgba(180, 170, 158, 0.36)');
  g.addColorStop(0.8, 'rgba(120, 114, 108, 0.1)');
  g.addColorStop(1.0, 'rgba(80, 76, 72, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChevronTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#e89d38';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = '#f5b041';
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(136, 18);
  ctx.lineTo(192, 64);
  ctx.lineTo(136, 110);
  ctx.lineTo(64, 110);
  ctx.lineTo(120, 64);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGantryBannerTexture(text: string, subText: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 192);
  ctx.fillStyle = '#141317';
  ctx.fillRect(0, 0, 1024, 192);

  // Subtle amber horizontal light bars
  ctx.fillStyle = '#e5a23e';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 180, 1024, 12);

  // Diagonal racing stripes on edges
  ctx.fillStyle = '#b82a2f';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(30 + i * 28, 180);
    ctx.lineTo(62 + i * 28, 12);
    ctx.lineTo(80 + i * 28, 12);
    ctx.lineTo(48 + i * 28, 180);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(994 - i * 28, 180);
    ctx.lineTo(962 - i * 28, 12);
    ctx.lineTo(944 - i * 28, 12);
    ctx.lineTo(976 - i * 28, 180);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8f2e6';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText(text, 512, 108);

  ctx.fillStyle = '#f2b14c';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(subText, 512, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createBuildingFacadeTexture(variant: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  const rand = mulberry32(1301 + variant * 97);

  // Warm concrete / dark steel architectural base tones (NO purple!)
  const bases = ['#1d1c20', '#24201c', '#181b1f', '#26211d', '#1c1f22'];
  ctx.fillStyle = bases[variant % bases.length];
  ctx.fillRect(0, 0, 256, 512);

  // Vertical mullions / architectural ribs
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  const cols = variant % 2 === 0 ? 8 : 6;
  const colW = 256 / cols;
  for (let c = 0; c < cols; c++) {
    ctx.fillRect(c * colW, 0, 4, 512);
  }

  // Floors & warm glowing windows
  const rows = variant % 3 === 0 ? 22 : 16;
  const rowH = (512 - 72) / rows;
  const warmPalette = [
    '#ffd694',
    '#ffbc6b',
    '#ffe7bf',
    '#e3a55b',
    '#9db4c4', // occasional cool office floor for realistic contrast
    '#f59c4d',
  ];

  for (let r = 0; r < rows; r++) {
    const y = 12 + r * rowH;
    // Ledge shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + rowH - 4, 256, 3);

    const floorLitChance = 0.16 + rand() * 0.42;
    for (let c = 0; c < cols; c++) {
      const x = c * colW + 8;
      const ww = colW - 14;
      const wh = rowH - 9;
      if (rand() < floorLitChance) {
        ctx.fillStyle = warmPalette[Math.floor(rand() * warmPalette.length)];
        ctx.globalAlpha = 0.45 + rand() * 0.48;
        ctx.fillRect(x, y, ww, wh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#0e1014';
        ctx.fillRect(x, y, ww, wh);
      }
    }
  }

  // Ground floor warm-lit storefront / lobby with mullions & depth
  const lobbyY = 512 - 58;
  ctx.fillStyle = '#121010';
  ctx.fillRect(0, lobbyY - 6, 256, 64);
  const storeColors = ['#d69c56', '#c28342', '#d9ba86', '#9e3e34'];
  const sColor = storeColors[variant % storeColors.length];
  for (const sx of [10, 138]) {
    const sg = ctx.createLinearGradient(0, lobbyY + 8, 0, lobbyY + 48);
    sg.addColorStop(0, '#2a2018');
    sg.addColorStop(0.55, sColor);
    sg.addColorStop(1, '#3b2919');
    ctx.fillStyle = sg;
    ctx.globalAlpha = 0.68;
    ctx.fillRect(sx, lobbyY + 8, 108, 40);
    ctx.globalAlpha = 1;
    // Vertical glass mullions
    ctx.fillStyle = '#141214';
    ctx.fillRect(sx + 34, lobbyY + 8, 4, 40);
    ctx.fillRect(sx + 72, lobbyY + 8, 4, 40);
    ctx.fillRect(sx, lobbyY + 26, 108, 3);
  }

  // Storefront awning glow bar
  ctx.fillStyle = sColor;
  ctx.fillRect(4, lobbyY - 2, 248, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an equirectangular procedural reflection map of a warm night city skyline
 * so metallic car paint, tinted glass, and wet asphalt catch realistic golden horizons.
 */
export function createNightEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#070a14'); // deep night zenith
  g.addColorStop(0.32, '#131724');
  g.addColorStop(0.47, '#3b281c'); // warm sodium urban haze horizon
  g.addColorStop(0.52, '#6e4522'); // bright golden city bounce band
  g.addColorStop(0.62, '#1e1915');
  g.addColorStop(1.0, '#0c0b0d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Bright softbox reflection strips mimicking overhead streetlamps passing over car hood
  const rand = mulberry32(77);
  for (let i = 0; i < 28; i++) {
    const x = rand() * 512;
    const y = 78 + rand() * 56;
    const r = 6 + rand() * 18;
    const lg = ctx.createRadialGradient(x, y, 1, x, y, r);
    const col = rand() < 0.78 ? '255, 198, 110' : '225, 236, 255';
    lg.addColorStop(0, `rgba(${col}, 0.95)`);
    lg.addColorStop(0.5, `rgba(${col}, 0.25)`);
    lg.addColorStop(1, `rgba(${col}, 0)`);
    ctx.fillStyle = lg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Sharp overhead moonlight highlight
  const mg = ctx.createRadialGradient(380, 42, 2, 380, 42, 30);
  mg.addColorStop(0, 'rgba(255,244,225,0.9)');
  mg.addColorStop(1, 'rgba(255,244,225,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(340, 10, 80, 70);

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Custom shader sky dome: midnight slate zenith fading into warm amber urban horizon haze,
 * subtle twinkling stars, and soft distant moon glow.
 */
export function createNightSkyDome(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(780, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#090d18') },
      uMid: { value: new THREE.Color('#191b24') },
      uHorizon: { value: new THREE.Color('#5a3922') },
      uGround: { value: new THREE.Color('#131114') },
      uMoonDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uMoonDir;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 d = normalize(vWorldPos);
        float h = d.y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.22, h);
          float t2 = smoothstep(0.18, 0.85, h);
          col = mix(uHorizon, uMid, t1);
          col = mix(col, uZenith, t2);
        } else {
          col = mix(uHorizon * 0.55, uGround, smoothstep(0.0, -0.18, h));
        }

        // Subtle warm moon halo
        float moonDot = max(dot(d, uMoonDir), 0.0);
        col += vec3(0.95, 0.82, 0.65) * pow(moonDot, 12.0) * 0.16;
        col += vec3(1.0, 0.94, 0.84) * smoothstep(0.9985, 0.9994, moonDot) * 0.95;

        // Subtle stars high in the sky
        if (h > 0.12) {
          vec2 cell = floor(d.xz / max(d.y, 0.08) * 140.0);
          float n = hash(cell);
          if (n > 0.992) {
            float brightness = smoothstep(0.12, 0.45, h) * (0.4 + 0.6 * fract(n * 31.7));
            col += vec3(0.92, 0.90, 0.86) * brightness * 0.55;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

let cachedCarbonTex: THREE.CanvasTexture | null = null;
export function createCarbonTexture(): THREE.CanvasTexture {
  if (cachedCarbonTex) return cachedCarbonTex;
  const [canvas, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, 64, 64);

  // Diagonal 2x2 twill carbon weave
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const parity = ((x / 8) + (y / 8)) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + 8, y + 8);
      if (parity) {
        g.addColorStop(0, '#2c2f36');
        g.addColorStop(0.5, '#191b20');
        g.addColorStop(1, '#0d0e11');
      } else {
        g.addColorStop(0, '#181a1f');
        g.addColorStop(0.5, '#343840');
        g.addColorStop(1, '#121316');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCarbonTex = tex;
  return tex;
}

let cachedGrilleTex: THREE.CanvasTexture | null = null;
export function createGrilleMeshTexture(): THREE.CanvasTexture {
  if (cachedGrilleTex) return cachedGrilleTex;
  const [canvas, ctx] = makeCanvas(128, 64);
  ctx.fillStyle = '#08080a';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#2b2d33';
  ctx.lineWidth = 2;
  const dx = 12;
  const dy = 10;
  for (let y = -10; y < 80; y += dy) {
    for (let x = -12; x < 140; x += dx) {
      const ox = (Math.floor(y / dy) % 2) * (dx / 2);
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + dx / 2, y + dy / 2);
      ctx.lineTo(x + ox, y + dy);
      ctx.lineTo(x + ox - dx / 2, y + dy / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGrilleTex = tex;
  return tex;
}

export function createPlateTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 72);
  ctx.fillStyle = '#ece6da';
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 66);

  // Amber side badge stripe
  ctx.fillStyle = '#d98a29';
  ctx.fillRect(6, 6, 26, 60);
  ctx.fillStyle = '#141210';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('APX', 19, 41);

  // Plate text
  ctx.fillStyle = '#141418';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 142, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

