import './style.css';
import {
  CAR_SPECS,
  CarModelId,
  getCarSpec,
  PAINT_SWATCHES,
  PaintFinish,
  RIM_STYLES,
  RimStyle,
} from './game/config';
import { GameEngine, GameMode, HudSnapshot } from './game/engine';
import { mountOpenWorldUI } from './openWorldUI';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

const ICONS = {
  soundOn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  soundOff: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  camera: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  pause: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  touch: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="16" cy="11" r="1"/><circle cx="18" cy="13" r="1"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
};

const container = document.getElementById('game-canvas')!;
const uiRoot = document.getElementById('ui-root')!;
const nitroVignette = document.getElementById('nitro-vignette')!;

// Detect touch devices automatically, allow manual toggle from HUD
const prefersTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let showTouchControls = prefersTouch;

uiRoot.innerHTML = `
  <!-- HOME MENU -->
  <section id="screen-menu" class="screen-layer menu-screen">
    <div class="menu-top-bar">
      <div class="brand-mark"><span class="brand-bar"></span>NIGHT CIRCUIT</div>
      <div class="hud-icon-row interactive">
        <button id="menu-mute-btn" class="icon-btn" title="الصوت" aria-label="Toggle Sound">${ICONS.soundOn}</button>
      </div>
    </div>

    <div class="menu-hero interactive">
      <h1 class="menu-title">APEX<span>MIDNIGHT</span></h1>
      <p class="menu-subtitle">عالم مفتوح متعدد الدول + سباق الشوارع الليلي 3D</p>

      <div class="lap-selector">
        <span class="lap-label">عدد اللفات (للحلبة):</span>
        <button class="chip-btn" data-laps="2">2</button>
        <button class="chip-btn active" data-laps="3">3</button>
        <button class="chip-btn" data-laps="5">5</button>
      </div>

      <div class="menu-actions">
        <button id="btn-open-world" class="btn-primary">العالم المفتوح</button>
        <button id="btn-start-race" class="btn-secondary">سباق الحلبة الليلي</button>
        <button id="btn-open-garage" class="btn-secondary">المرآب والتعديل</button>
      </div>
    </div>

    <div class="controls-strip">
      <span><kbd class="kbd">W/A/S/D</kbd> أو <kbd class="kbd">↑↓←→</kbd> قيادة</span>
      <span><kbd class="kbd">SPACE</kbd> تفحيط (يشحن النيترو)</span>
      <span><kbd class="kbd">SHIFT</kbd> نيترو</span>
      <span><kbd class="kbd">C</kbd> الكاميرا</span>
      <span><kbd class="kbd">R</kbd> إعادة ضبط المسار</span>
    </div>
  </section>

  <!-- GARAGE CUSTOMIZER -->
  <section id="screen-garage" class="screen-layer garage-screen hidden">
    <aside class="garage-panel interactive">
      <div class="garage-header">
        <h2>المرآب والتخصيص</h2>
        <button id="btn-close-garage" class="icon-btn" aria-label="Back">${ICONS.close}</button>
      </div>

      <div>
        <div class="section-label">اختر السيارة</div>
        <div id="garage-car-tabs" class="car-tabs"></div>
      </div>

      <div>
        <div class="section-label">الأداء</div>
        <div id="garage-stats" class="stat-list"></div>
      </div>

      <div>
        <div class="section-label">لون الطلاء</div>
        <div id="garage-swatches" class="swatch-grid"></div>
      </div>

      <div>
        <div class="section-label">لمعان الهيكل</div>
        <div class="toggle-row">
          <button class="chip-btn" data-finish="gloss">لامع (Gloss)</button>
          <button class="chip-btn" data-finish="matte">مطفي (Matte)</button>
        </div>
      </div>

      <div>
        <div class="section-label">لون الجنوط</div>
        <div id="garage-rims" class="rim-row"></div>
      </div>

      <div class="garage-actions">
        <button id="btn-garage-race" class="btn-primary">انطلق للسباق</button>
        <button id="btn-garage-back" class="btn-secondary">القائمة</button>
      </div>
    </aside>
  </section>

  <!-- IN-RACE HUD -->
  <section id="screen-hud" class="screen-layer hud-screen hidden">
    <div class="hud-top">
      <div class="hud-stats">
        <div class="hud-pill">
          <span class="lbl">المركز</span>
          <span class="val"><span id="hud-pos">1</span><span class="sub">/<span id="hud-total">4</span></span></span>
        </div>
        <div class="hud-pill">
          <span class="lbl">اللفة</span>
          <span class="val"><span id="hud-lap">1</span><span class="sub">/<span id="hud-laps">3</span></span></span>
        </div>
        <div class="hud-pill">
          <span class="lbl">الزمن</span>
          <span id="hud-time" class="val" style="font-size:1.28rem;">00:00.00</span>
        </div>
      </div>

      <div class="hud-right-tools">
        <div class="hud-icon-row interactive">
          <button id="hud-touch-btn" class="icon-btn" title="أزرار اللمس" aria-label="Touch Controls">${ICONS.touch}</button>
          <button id="hud-mute-btn" class="icon-btn" title="الصوت" aria-label="Mute">${ICONS.soundOn}</button>
          <button id="hud-cam-btn" class="icon-btn" title="تغيير الكاميرا" aria-label="Camera">${ICONS.camera}</button>
          <button id="hud-pause-btn" class="icon-btn" title="إيقاف مؤقت" aria-label="Pause">${ICONS.pause}</button>
        </div>
        <div class="minimap-wrap">
          <canvas id="minimap-canvas" width="220" height="220"></canvas>
        </div>
      </div>
    </div>

    <div class="hud-center">
      <div id="hud-countdown" class="countdown-num hidden">3</div>
      <div id="hud-banner" class="lap-banner hidden"></div>
      <div id="hud-wrong-way" class="wrong-way hidden">اتجاه خاطئ!</div>
      <div id="hud-drift" class="drift-badge hidden">
        <span class="d-lbl">DRIFT</span>
        <span id="hud-drift-pts" class="d-pts">+0</span>
        <span id="hud-drift-combo" class="d-combo">x1</span>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="speed-cluster">
        <div class="speed-top">
          <div id="hud-gear" class="gear-badge">1</div>
          <div class="speed-readout">
            <span id="hud-speed" class="speed-num">0</span>
            <span class="speed-unit">KM/H</span>
          </div>
        </div>
        <div class="nitro-wrap">
          <div class="nitro-head">
            <span>NITRO</span>
            <span id="hud-nitro-pct">100%</span>
          </div>
          <div class="nitro-track">
            <div id="hud-nitro-bar" class="nitro-fill"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mobile Touch Controls -->
    <div id="touch-layer" class="touch-layer hidden">
      <div class="touch-group">
        <button id="tb-left" class="touch-btn" aria-label="Steer Left">◀</button>
        <button id="tb-right" class="touch-btn" aria-label="Steer Right">▶</button>
      </div>
      <div class="touch-col">
        <div class="touch-group">
          <button id="tb-drift" class="touch-btn drift" aria-label="Drift">DRIFT</button>
          <button id="tb-nitro" class="touch-btn nitro" aria-label="Nitro">NITRO</button>
        </div>
        <div class="touch-group">
          <button id="tb-brake" class="touch-btn brake" aria-label="Brake">فرامل</button>
          <button id="tb-gas" class="touch-btn gas" aria-label="Gas">بنزين</button>
        </div>
      </div>
    </div>
  </section>

  <!-- PAUSE MODAL -->
  <section id="screen-pause" class="screen-layer modal-backdrop hidden">
    <div class="modal-card interactive">
      <h2>إيقاف مؤقت</h2>
      <div class="modal-actions">
        <button id="btn-resume" class="btn-primary">متابعة</button>
        <button id="btn-pause-restart" class="btn-secondary">إعادة السباق</button>
        <button id="btn-pause-garage" class="btn-secondary">المرآب</button>
        <button id="btn-pause-menu" class="btn-secondary">القائمة الرئيسية</button>
      </div>
    </div>
  </section>

  <!-- FINISH MODAL -->
  <section id="screen-finish" class="screen-layer modal-backdrop hidden">
    <div class="modal-card interactive">
      <h2>نهاية السباق!</h2>
      <div id="finish-rank" class="modal-rank">#1</div>
      <div class="summary-grid">
        <div class="summary-box">
          <small>الزمن الكلي</small>
          <strong id="finish-time">00:00.00</strong>
        </div>
        <div class="summary-box">
          <small>أفضل لفة</small>
          <strong id="finish-best">--:--.--</strong>
        </div>
        <div class="summary-box">
          <small>نقاط التفحيط</small>
          <strong id="finish-drift">0</strong>
        </div>
      </div>
      <div id="finish-standings" class="standings-list"></div>
      <div class="modal-actions">
        <button id="btn-finish-restart" class="btn-primary">سباق جديد</button>
        <button id="btn-finish-garage" class="btn-secondary">المرآب</button>
      </div>
    </div>
  </section>
`;

// Cache DOM references
const elMenu = document.getElementById('screen-menu')!;
const elGarage = document.getElementById('screen-garage')!;
const elHud = document.getElementById('screen-hud')!;
const elPause = document.getElementById('screen-pause')!;
const elFinish = document.getElementById('screen-finish')!;
const elTouchLayer = document.getElementById('touch-layer')!;

const elPos = document.getElementById('hud-pos')!;
const elTotal = document.getElementById('hud-total')!;
const elLap = document.getElementById('hud-lap')!;
const elLaps = document.getElementById('hud-laps')!;
const elTime = document.getElementById('hud-time')!;
const elSpeed = document.getElementById('hud-speed')!;
const elGear = document.getElementById('hud-gear')!;
const elNitroBar = document.getElementById('hud-nitro-bar')!;
const elNitroPct = document.getElementById('hud-nitro-pct')!;
const elCountdown = document.getElementById('hud-countdown')!;
const elBanner = document.getElementById('hud-banner')!;
const elWrongWay = document.getElementById('hud-wrong-way')!;
const elDrift = document.getElementById('hud-drift')!;
const elDriftPts = document.getElementById('hud-drift-pts')!;
const elDriftCombo = document.getElementById('hud-drift-combo')!;

const elMuteMenu = document.getElementById('menu-mute-btn')!;
const elMuteHud = document.getElementById('hud-mute-btn')!;
const elTouchToggle = document.getElementById('hud-touch-btn')!;

const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
const minimapCtx = minimapCanvas.getContext('2d')!;

let lastMode: GameMode | null = null;

function drawMinimap(snap: HudSnapshot, data: ReturnType<GameEngine['getTrackMinimapData']>): void {
  const W = minimapCanvas.width;
  const H = minimapCanvas.height;
  minimapCtx.clearRect(0, 0, W, H);

  const pad = 20;
  const { minX, maxX, minZ, maxZ } = data.bounds;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
  const offX = (W - spanX * scale) * 0.5;
  const offY = (H - spanZ * scale) * 0.5;

  const toX = (x: number) => offX + (x - minX) * scale;
  const toY = (z: number) => offY + (z - minZ) * scale;

  // Circuit outline
  minimapCtx.beginPath();
  data.points.forEach((p, i) => {
    if (i === 0) minimapCtx.moveTo(toX(p.x), toY(p.z));
    else minimapCtx.lineTo(toX(p.x), toY(p.z));
  });
  minimapCtx.closePath();
  minimapCtx.strokeStyle = 'rgba(245, 232, 210, 0.34)';
  minimapCtx.lineWidth = 10;
  minimapCtx.lineJoin = 'round';
  minimapCtx.stroke();

  minimapCtx.strokeStyle = 'rgba(240, 164, 59, 0.45)';
  minimapCtx.lineWidth = 2.5;
  minimapCtx.stroke();

  // Start line tick
  const sp = data.points[0];
  minimapCtx.fillStyle = '#f8f2e6';
  minimapCtx.beginPath();
  minimapCtx.arc(toX(sp.x), toY(sp.z), 4.5, 0, Math.PI * 2);
  minimapCtx.fill();

  // Cars (AI first, player on top)
  const ordered = [...snap.minimapCars].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer));
  for (const c of ordered) {
    const cx = toX(c.x);
    const cy = toY(c.z);
    minimapCtx.beginPath();
    minimapCtx.arc(cx, cy, c.isPlayer ? 7.5 : 5, 0, Math.PI * 2);
    minimapCtx.fillStyle = c.isPlayer ? '#f6be58' : '#e5e0d8';
    minimapCtx.fill();
    minimapCtx.lineWidth = 2;
    minimapCtx.strokeStyle = '#121114';
    minimapCtx.stroke();
  }
}

function updateTouchVisibility(mode: GameMode): void {
  const show = showTouchControls && (mode === 'racing' || mode === 'countdown');
  elTouchLayer.classList.toggle('hidden', !show);
  elHud.classList.toggle('has-touch', show);
  elTouchToggle.classList.toggle('active', showTouchControls);
}

const engine = new GameEngine(container, (snap) => {
  if (snap.mode !== lastMode) {
    lastMode = snap.mode;
    elMenu.classList.toggle('hidden', snap.mode !== 'menu');
    elGarage.classList.toggle('hidden', snap.mode !== 'garage');
    elHud.classList.toggle('hidden', snap.mode !== 'racing' && snap.mode !== 'countdown');
    elPause.classList.toggle('hidden', snap.mode !== 'paused');
    elFinish.classList.toggle('hidden', snap.mode !== 'finished');
    updateTouchVisibility(snap.mode);

    if (snap.mode === 'finished') {
      document.getElementById('finish-rank')!.textContent = `#${snap.position}`;
      document.getElementById('finish-time')!.textContent = formatTime(snap.raceTime);
      document.getElementById('finish-best')!.textContent = formatTime(snap.bestLapTime);
      document.getElementById('finish-drift')!.textContent = snap.totalDriftScore.toLocaleString();
      const list = document.getElementById('finish-standings')!;
      list.innerHTML = snap.standings
        .map(
          (s) => `
          <div class="standing-row ${s.isPlayer ? 'player' : ''}">
            <span>#${s.position} ${s.isPlayer ? 'أنت (YOU)' : s.name}</span>
            <span>${formatTime(s.finishTime)}</span>
          </div>`
        )
        .join('');
    }
  }

  // Mute icon sync
  const muteIcon = snap.muted ? ICONS.soundOff : ICONS.soundOn;
  elMuteMenu.innerHTML = muteIcon;
  elMuteHud.innerHTML = muteIcon;

  // Nitro screen edge glow
  nitroVignette.classList.toggle('active', snap.mode === 'racing' && snap.nitroActive);

  if (snap.mode === 'racing' || snap.mode === 'countdown') {
    elPos.textContent = String(snap.position);
    elTotal.textContent = String(snap.totalRacers);
    elLap.textContent = String(snap.lap);
    elLaps.textContent = String(snap.totalLaps);
    elTime.textContent = formatTime(snap.raceTime);
    elSpeed.textContent = String(snap.speedKmh);
    elGear.textContent = snap.gear === 0 ? 'R' : String(snap.gear);

    const nPct = Math.round(snap.nitro * 100);
    elNitroPct.textContent = `${nPct}%`;
    elNitroBar.style.width = `${nPct}%`;
    elNitroBar.classList.toggle('burning', snap.nitroActive);

    if (snap.mode === 'countdown' && snap.countdownValue > 0) {
      elCountdown.classList.remove('hidden');
      elCountdown.textContent = String(snap.countdownValue);
    } else {
      elCountdown.classList.add('hidden');
    }

    if (snap.lapBannerText) {
      elBanner.classList.remove('hidden');
      elBanner.textContent = snap.lapBannerText;
    } else {
      elBanner.classList.add('hidden');
    }

    elWrongWay.classList.toggle('hidden', !snap.wrongWay);

    if (snap.drifting && snap.currentDriftPoints >= 20) {
      elDrift.classList.remove('hidden');
      elDriftPts.textContent = `+${snap.currentDriftPoints}`;
      elDriftCombo.textContent = `x${snap.driftCombo.toFixed(snap.driftCombo % 1 === 0 ? 0 : 1)}`;
    } else {
      elDrift.classList.add('hidden');
    }

    drawMinimap(snap, engine.getTrackMinimapData());
  }
});

// Build Garage dynamic UI
function renderGarageUI(): void {
  const custom = engine.getCustomization();
  const spec = getCarSpec(custom.modelId);

  const carTabs = document.getElementById('garage-car-tabs')!;
  carTabs.innerHTML = CAR_SPECS.map(
    (c) => `
    <button class="car-tab ${c.id === custom.modelId ? 'active' : ''}" data-model="${c.id}">
      <strong>${c.name}</strong>
      <small>${c.classLabel}</small>
    </button>`
  ).join('');
  carTabs.querySelectorAll<HTMLButtonElement>('[data-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.model as CarModelId;
      engine.setCarModel(id);
      renderGarageUI();
    });
  });

  const statsEl = document.getElementById('garage-stats')!;
  const statEntries = [
    { label: 'السرعة', val: spec.stats.speed },
    { label: 'التسارع', val: spec.stats.accel },
    { label: 'التفحيط', val: spec.stats.drift },
    { label: 'النيترو', val: spec.stats.nitro },
  ];
  statsEl.innerHTML = statEntries
    .map(
      (s) => `
      <div class="stat-row">
        <span>${s.label}</span>
        <div class="stat-track"><div class="stat-fill" style="width:${s.val}%"></div></div>
        <span class="stat-val">${s.val}</span>
      </div>`
    )
    .join('');

  const swatchesEl = document.getElementById('garage-swatches')!;
  swatchesEl.innerHTML = PAINT_SWATCHES.map(
    (sw) => `
    <button class="swatch ${sw.hex.toLowerCase() === custom.color.toLowerCase() ? 'active' : ''}"
      style="background:${sw.hex}" title="${sw.nameAr}" data-color="${sw.hex}" aria-label="${sw.nameAr}"></button>`
  ).join('');
  swatchesEl.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.setCarColor(btn.dataset.color!);
      renderGarageUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.finish === custom.finish);
  });

  const rimsEl = document.getElementById('garage-rims')!;
  rimsEl.innerHTML = RIM_STYLES.map(
    (r) => `
    <button class="chip-btn ${r.id === custom.rimStyle ? 'active' : ''}" style="font-family:var(--font-ar);font-size:0.78rem;padding:6px 4px" data-rim="${r.id}">
      ${r.nameAr}
    </button>`
  ).join('');
  rimsEl.querySelectorAll<HTMLButtonElement>('[data-rim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.setRimStyle(btn.dataset.rim as RimStyle);
      renderGarageUI();
    });
  });
}

// Wire Menu buttons
document.querySelectorAll<HTMLButtonElement>('[data-laps]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const laps = Number(btn.dataset.laps);
    engine.setTotalLaps(laps);
    document.querySelectorAll<HTMLButtonElement>('[data-laps]').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
  });
});

document.getElementById('btn-start-race')!.addEventListener('click', () => engine.startRace());
document.getElementById('btn-open-garage')!.addEventListener('click', () => {
  renderGarageUI();
  engine.openGarage();
});
document.getElementById('menu-mute-btn')!.addEventListener('click', () => engine.toggleMute());

// Wire Garage buttons
document.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.setCarFinish(btn.dataset.finish as PaintFinish);
    renderGarageUI();
  });
});
document.getElementById('btn-close-garage')!.addEventListener('click', () => engine.returnToMenu());
document.getElementById('btn-garage-back')!.addEventListener('click', () => engine.returnToMenu());
document.getElementById('btn-garage-race')!.addEventListener('click', () => engine.startRace());

// Wire HUD buttons
elMuteHud.addEventListener('click', () => engine.toggleMute());
document.getElementById('hud-cam-btn')!.addEventListener('click', () => engine.cycleCamera());
document.getElementById('hud-pause-btn')!.addEventListener('click', () => engine.togglePause());
elTouchToggle.addEventListener('click', () => {
  showTouchControls = !showTouchControls;
  updateTouchVisibility(lastMode ?? 'racing');
});

// Wire Pause / Finish modals
document.getElementById('btn-resume')!.addEventListener('click', () => engine.togglePause());
document.getElementById('btn-pause-restart')!.addEventListener('click', () => engine.startRace());
document.getElementById('btn-pause-garage')!.addEventListener('click', () => {
  renderGarageUI();
  engine.openGarage();
});
document.getElementById('btn-pause-menu')!.addEventListener('click', () => engine.returnToMenu());
document.getElementById('btn-finish-restart')!.addEventListener('click', () => engine.startRace());
document.getElementById('btn-finish-garage')!.addEventListener('click', () => {
  renderGarageUI();
  engine.openGarage();
});

// Multi-touch ergonomic controls binding
const touchState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
const syncTouch = () => {
  const steer = (touchState.right ? 1 : 0) - (touchState.left ? 1 : 0);
  engine.setTouchInput({
    steer,
    throttle: touchState.gas ? 1 : 0,
    brake: touchState.brake ? 1 : 0,
    drift: touchState.drift,
    nitro: touchState.nitro,
  });
};

function bindTouchBtn(id: string, key: keyof typeof touchState): void {
  const btn = document.getElementById(id)!;
  const down = (e: Event) => {
    e.preventDefault();
    touchState[key] = true;
    btn.classList.add('pressed');
    syncTouch();
  };
  const up = (e: Event) => {
    e.preventDefault();
    touchState[key] = false;
    btn.classList.remove('pressed');
    syncTouch();
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
}

bindTouchBtn('tb-left', 'left');
bindTouchBtn('tb-right', 'right');
bindTouchBtn('tb-gas', 'gas');
bindTouchBtn('tb-brake', 'brake');
bindTouchBtn('tb-drift', 'drift');
bindTouchBtn('tb-nitro', 'nitro');

renderGarageUI();

const openWorld = mountOpenWorldUI(() => {
  container.style.display = 'block';
  elMenu.classList.remove('hidden');
  engine.returnToMenu();
});

document.getElementById('btn-open-world')!.addEventListener('click', () => {
  elMenu.classList.add('hidden');
  elGarage.classList.add('hidden');
  elHud.classList.add('hidden');
  container.style.display = 'none';
  openWorld.open();
});

window.addEventListener('beforeunload', () => {
  openWorld.dispose();
  engine.dispose();
});
