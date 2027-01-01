import { PAINT_SWATCHES } from './game/config';
import {
  CHARACTERS,
  COUNTRIES,
  CountryId,
  GraphicsQuality,
  MISSIONS,
  OPEN_WORLD_VEHICLES,
  TouchStyle,
  WeatherMode,
} from './game/worldData';
import { OpenWorldEngine, OpenWorldSnapshot } from './game/openWorldEngine';

export interface OpenWorldController {
  open: () => void;
  close: () => void;
  dispose: () => void;
}

export function mountOpenWorldUI(onReturnToMenu: () => void): OpenWorldController {
  let owCanvas = document.getElementById('ow-canvas');
  if (!owCanvas) {
    owCanvas = document.createElement('div');
    owCanvas.id = 'ow-canvas';
    document.body.insertBefore(owCanvas, document.getElementById('ui-root'));
  }

  const root = document.createElement('div');
  root.id = 'ow-ui-root';
  root.className = 'screen-layer ow-hud hidden';
  root.innerHTML = `
    <div id="ow-toast" class="ow-toast hidden"></div>

    <!-- TOP BAR -->
    <div class="ow-top">
      <div class="ow-left-cluster">
        <div class="ow-map-row">
          <div id="ow-minimap-wrap" class="ow-minimap-circle" title="خريطة العالم">
            <canvas id="ow-minimap-canvas" width="224" height="224"></canvas>
          </div>
          <div class="ow-tool-col interactive">
            <button id="ow-btn-map" class="ow-mini-btn" title="خريطة العالم">خريطة</button>
            <button id="ow-btn-missions" class="ow-mini-btn" title="المهام">المهام</button>
            <button id="ow-btn-shop" class="ow-mini-btn" title="المتجر">المركبات</button>
            <button id="ow-btn-cam" class="ow-mini-btn" title="تغيير الكاميرا">كاميرا</button>
          </div>
        </div>
        <div id="ow-location-pill" class="ow-chip-pill">أوريليا</div>
        <div id="ow-gps-pill" class="ow-chip-pill hidden"></div>
      </div>

      <div class="ow-right-cluster">
        <div class="ow-money-row interactive">
          <span id="ow-money" class="ow-money-badge">$2,800</span>
          <button id="ow-btn-settings" class="icon-btn" title="الإعدادات والحفظ" aria-label="Settings">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
          <button id="ow-btn-mute" class="icon-btn" title="الصوت" aria-label="Mute">🔊</button>
          <button id="ow-btn-exit" class="icon-btn" title="القائمة الرئيسية" aria-label="Main Menu">⌂</button>
        </div>

        <!-- Car Damage Wireframe Card (inspired by Photo 1!) -->
        <div class="ow-damage-card">
          <svg id="ow-damage-svg" width="54" height="58" viewBox="0 0 54 64" fill="none">
            <rect x="13" y="8" width="28" height="48" rx="9" stroke="#85e858" stroke-width="2.5" id="ow-dmg-body"/>
            <rect x="4" y="13" width="6" height="12" rx="2" fill="#85e858" id="ow-dmg-w1"/>
            <rect x="44" y="13" width="6" height="12" rx="2" fill="#85e858" id="ow-dmg-w2"/>
            <rect x="4" y="39" width="6" height="12" rx="2" fill="#85e858" id="ow-dmg-w3"/>
            <rect x="44" y="39" width="6" height="12" rx="2" fill="#85e858" id="ow-dmg-w4"/>
            <text x="27" y="36" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="Rajdhani, sans-serif" id="ow-dmg-pct">100</text>
          </svg>
          <button id="ow-btn-repair" class="ow-repair-btn">REPAIR</button>
        </div>

        <div class="ow-vitals-mini">
          <span id="ow-clock">11:30</span>
          <span>·</span>
          <span id="ow-weather-lbl">مشمس</span>
          <span>·</span>
          <span id="ow-energy-lbl">⚡92</span>
        </div>
      </div>
    </div>

    <!-- CENTER INTERACT PROMPT -->
    <div id="ow-prompt-wrap" class="ow-center-prompt hidden">
      <button id="ow-prompt-btn" class="ow-action-btn"></button>
    </div>

    <!-- INTERIOR ACTION BAR -->
    <div id="ow-interior-bar" class="ow-interior-bar hidden">
      <button id="ow-int-action" class="btn-primary"></button>
      <button id="ow-int-exit" class="btn-secondary">خروج للشارع</button>
    </div>

    <!-- BOTTOM CENTER SPEED STRIP (Photo 1!) -->
    <div class="ow-bottom">
      <div class="ow-speed-strip">
        <div>
          <div style="font-size:0.62rem;color:#c9c3b8;font-family:var(--font-num);font-weight:700;">NOS</div>
          <div class="ow-bar-mini"><div id="ow-nos-fill" style="width:100%"></div></div>
        </div>
        <div id="ow-speed" class="ow-speed-val">0</div>
        <div class="ow-gear-box">
          <button id="ow-gear-down" class="ow-mini-btn hidden">-</button>
          <span id="ow-gear">1</span>
          <button id="ow-gear-up" class="ow-mini-btn hidden">+</button>
          <button id="ow-btn-trans" class="ow-mini-btn" title="تغيير ناقل الحركة">A</button>
        </div>
        <div>
          <div style="font-size:0.62rem;color:#c9c3b8;font-family:var(--font-num);font-weight:700;">FUEL</div>
          <div class="ow-bar-mini fuel"><div id="ow-fuel-fill" style="width:100%"></div></div>
        </div>
      </div>
    </div>

    <!-- MOBILE TOUCH CONTROLS (Buttons OR Virtual Joystick!) -->
    <div id="ow-touch-layer" class="touch-layer hidden">
      <div id="ow-steer-buttons" class="touch-group">
        <button id="ow-tb-left" class="touch-btn" aria-label="Left">◀</button>
        <button id="ow-tb-right" class="touch-btn" aria-label="Right">▶</button>
      </div>
      <div id="ow-joystick-base" class="ow-joystick-base hidden">
        <div id="ow-joystick-knob" class="ow-joystick-knob"></div>
      </div>

      <div class="touch-col">
        <div class="touch-group">
          <button id="ow-tb-interact" class="touch-btn drift" aria-label="Interact">F</button>
          <button id="ow-tb-lights" class="touch-btn drift" aria-label="Lights">💡</button>
          <button id="ow-tb-siren" class="touch-btn drift hidden" aria-label="Siren">🚨</button>
          <button id="ow-tb-nitro" class="touch-btn nitro" aria-label="NOS">NOS</button>
        </div>
        <div class="touch-group">
          <button id="ow-tb-drift" class="touch-btn drift" aria-label="Handbrake">تفحيط</button>
          <button id="ow-tb-brake" class="touch-btn brake" aria-label="Brake">فرامل</button>
          <button id="ow-tb-gas" class="touch-btn gas" aria-label="Gas">بنزين</button>
        </div>
      </div>
    </div>

    <!-- DRAWER BACKDROP -->
    <div id="ow-drawer-backdrop" class="screen-layer modal-backdrop hidden">
      <div id="ow-drawer-content" class="ow-drawer interactive"></div>
    </div>
  `;
  document.getElementById('ui-root')!.appendChild(root);

  const minimapCanvas = document.getElementById('ow-minimap-canvas') as HTMLCanvasElement;
  const minimapCtx = minimapCanvas.getContext('2d')!;
  const drawerBackdrop = document.getElementById('ow-drawer-backdrop')!;
  const drawerContent = document.getElementById('ow-drawer-content')!;

  let activeDrawer: 'map' | 'missions' | 'shop' | 'settings' | null = null;
  let lastSnap: OpenWorldSnapshot | null = null;

  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  let touchVisible = isTouchDevice;

  const formatClock = (h: number) => {
    const hh = Math.floor(h) % 24;
    const mm = Math.floor((h - Math.floor(h)) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  const weatherLabel = (w: WeatherMode) =>
    w === 'clear' ? 'مشمس' : w === 'fog' ? 'ضباب' : w === 'rain' ? 'مطر' : 'عاصفة';

  const drawMinimap = (snap: OpenWorldSnapshot) => {
    const W = minimapCanvas.width;
    const H = minimapCanvas.height;
    minimapCtx.clearRect(0, 0, W, H);

    // Background tint
    minimapCtx.fillStyle = '#182026';
    minimapCtx.fillRect(0, 0, W, H);

    const scale = 0.36;
    const cx = W / 2;
    const cy = H / 2;
    const toX = (wx: number) => cx + (wx - snap.playerX) * scale;
    const toY = (wz: number) => cy + (wz - snap.playerZ) * scale;

    // Roads
    minimapCtx.strokeStyle = 'rgba(235, 232, 224, 0.72)';
    minimapCtx.lineWidth = 5;
    minimapCtx.lineCap = 'round';
    for (const r of snap.roads) {
      minimapCtx.strokeStyle = r.isDirt ? 'rgba(186, 150, 96, 0.75)' : 'rgba(236, 236, 230, 0.8)';
      minimapCtx.beginPath();
      minimapCtx.moveTo(toX(r.x1), toY(r.z1));
      minimapCtx.lineTo(toX(r.x2), toY(r.z2));
      minimapCtx.stroke();
    }

    // POIs
    for (const poi of snap.pois) {
      const px = toX(poi.x);
      const py = toY(poi.z);
      minimapCtx.fillStyle =
        poi.type === 'gas' ? '#ff7c33' :
        poi.type === 'workshop' ? '#4ea8de' :
        poi.type === 'border' ? '#f5b041' :
        poi.type === 'airport' ? '#5ef2c0' : '#d4c9b8';
      minimapCtx.beginPath();
      minimapCtx.arc(px, py, 3.8, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // GPS target line & dot
    if (snap.gpsTarget) {
      const gx = toX(snap.gpsTarget.x);
      const gy = toY(snap.gpsTarget.z);
      minimapCtx.strokeStyle = '#f5b041';
      minimapCtx.lineWidth = 2.5;
      minimapCtx.setLineDash([5, 5]);
      minimapCtx.beginPath();
      minimapCtx.moveTo(cx, cy);
      minimapCtx.lineTo(gx, gy);
      minimapCtx.stroke();
      minimapCtx.setLineDash([]);

      minimapCtx.fillStyle = '#ffd25a';
      minimapCtx.beginPath();
      minimapCtx.arc(gx, gy, 5.5, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // Player green directional dot (matching Photo 1!)
    minimapCtx.save();
    minimapCtx.translate(cx, cy);
    minimapCtx.rotate(-snap.playerHeading);
    minimapCtx.fillStyle = '#73f05c';
    minimapCtx.beginPath();
    minimapCtx.moveTo(0, 8);
    minimapCtx.lineTo(-5.5, -5.5);
    minimapCtx.lineTo(5.5, -5.5);
    minimapCtx.closePath();
    minimapCtx.fill();
    minimapCtx.restore();
  };

  const renderDrawer = () => {
    if (!activeDrawer || !lastSnap) {
      drawerBackdrop.classList.add('hidden');
      return;
    }
    drawerBackdrop.classList.remove('hidden');
    const s = lastSnap;

    if (activeDrawer === 'map') {
      const countryNodes = Object.values(COUNTRIES)
        .map((c) => {
          const isCur = c.id === s.country;
          const unlocked = s.save.unlockedCountries.includes(c.id);
          return `<button class="ow-map-node ${isCur ? 'current' : ''}" data-travel="${c.id}" style="left:${c.worldMapPos.x}%;top:${c.worldMapPos.y}%">
            ${c.nameAr} ${unlocked ? '✓' : `($${c.visaPrice})`}
          </button>`;
        })
        .join('');

      const poiCards = s.pois
        .map(
          (p) => `
          <div class="ow-card">
            <h3>${p.nameAr}</h3>
            <p>${p.descriptionAr ?? p.nameEn}</p>
            <div class="ow-card-row">
              <button class="ow-mini-btn" data-gps-x="${p.x}" data-gps-z="${p.z}" data-gps-lbl="${p.nameAr}">تحديد GPS</button>
              ${p.type === 'border' && p.targetCountry ? `<button class="ow-repair-btn" data-travel="${p.targetCountry}">عبور الحدود</button>` : ''}
            </div>
          </div>`
        )
        .join('');

      drawerContent.innerHTML = `
        <div class="ow-drawer-head">
          <h2>خريطة العالم والسفر الدولي</h2>
          <button class="icon-btn" id="ow-close-drawer">✕</button>
        </div>
        <div class="ow-world-map-box">${countryNodes}</div>
        <div class="ow-card-row">
          <span>المناطق المكتشفة: <strong>${s.save.discoveredPois.length}</strong></span>
          <button id="ow-save-fav" class="ow-mini-btn">★ حفظ موقعي الحالي بالمفضلة</button>
        </div>
        <h3>مواقع ومعالم ${s.countryNameAr}</h3>
        <div class="ow-grid-3">${poiCards}</div>
      `;

      drawerContent.querySelectorAll<HTMLButtonElement>('[data-travel]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.travel as CountryId;
          engine.travelToCountry(id, 'flight');
          activeDrawer = null;
          renderDrawer();
        };
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-gps-x]').forEach((b) => {
        b.onclick = () => {
          engine.setGpsWaypoint(Number(b.dataset.gpsX), Number(b.dataset.gpsZ), b.dataset.gpsLbl ?? 'وجهة');
          activeDrawer = null;
          renderDrawer();
        };
      });
      document.getElementById('ow-save-fav')!.onclick = () => engine.saveCurrentFavorite();
    } else if (activeDrawer === 'missions') {
      const cards = MISSIONS.map((m) => {
        const done = s.save.completedMissions.includes(m.id);
        const isAct = s.activeMission?.def.id === m.id;
        return `
        <div class="ow-card ${isAct ? 'active' : ''}">
          <div class="ow-card-row">
            <span style="font-size:0.7rem;color:var(--amber)">${m.categoryAr} · ${m.difficulty}</span>
            <strong style="color:#a9f28b;font-family:var(--font-num)">$${m.reward}</strong>
          </div>
          <h3>${m.titleAr} ${done ? '✓' : ''}</h3>
          <p>${m.storyAr}</p>
          <div class="ow-card-row">
            <small style="color:var(--muted)">${COUNTRIES[m.country].nameAr}</small>
            ${
              isAct
                ? `<button class="ow-mini-btn" id="ow-cancel-mission">إلغاء المهمة</button>`
                : `<button class="ow-repair-btn" data-mission="${m.id}">بدء المهمة</button>`
            }
          </div>
        </div>`;
      }).join('');

      drawerContent.innerHTML = `
        <div class="ow-drawer-head">
          <h2>المهام والوظائف (${s.save.completedMissions.length}/${MISSIONS.length})</h2>
          <button class="icon-btn" id="ow-close-drawer">✕</button>
        </div>
        <div class="ow-grid-2">${cards}</div>
      `;

      drawerContent.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach((b) => {
        b.onclick = () => {
          engine.startMission(b.dataset.mission!);
          activeDrawer = null;
          renderDrawer();
        };
      });
      document.getElementById('ow-cancel-mission')?.addEventListener('click', () => {
        engine.cancelMission();
        renderDrawer();
      });
    } else if (activeDrawer === 'shop') {
      const swatches = PAINT_SWATCHES.map(
        (sw) => `<button class="swatch" style="background:${sw.hex}" data-ow-color="${sw.hex}" title="${sw.nameAr}"></button>`
      ).join('');
      const cards = OPEN_WORLD_VEHICLES.map((v) => {
        const owned = s.save.ownedVehicles.includes(v.id);
        const active = s.activeVehicle === v.id;
        return `
        <div class="ow-card ${active ? 'active' : ''}">
          <div class="ow-card-row">
            <strong>${v.name}</strong>
            <span style="font-size:0.7rem;color:var(--amber)">${v.categoryAr}</span>
          </div>
          <h3>${v.nameAr}</h3>
          <p>سرعة ${v.stats.speed} · تسارع ${v.stats.accel} · تحمل ${v.stats.durability}</p>
          <div class="ow-card-row">
            <button class="${owned ? 'ow-mini-btn' : 'ow-repair-btn'}" data-veh="${v.id}">
              ${active ? 'المختارة ✓' : owned ? 'قيادة' : `شراء $${v.price}`}
            </button>
            ${owned && v.id !== 'kaze' ? `<button class="ow-mini-btn" data-sell="${v.id}">بيع $${v.sellPrice}</button>` : ''}
          </div>
        </div>`;
      }).join('');

      drawerContent.innerHTML = `
        <div class="ow-drawer-head">
          <h2>معرض المركبات والتخصيص ($${s.money.toLocaleString()})</h2>
          <button class="icon-btn" id="ow-close-drawer">✕</button>
        </div>
        <div>
          <div class="section-label">تغيير لون المركبة الحالية</div>
          <div class="swatch-grid">${swatches}</div>
        </div>
        <div class="ow-grid-3">${cards}</div>
      `;

      drawerContent.querySelectorAll<HTMLButtonElement>('[data-ow-color]').forEach((b) => {
        b.onclick = () => engine.setVehicleColor(b.dataset.owColor!);
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-veh]').forEach((b) => {
        b.onclick = () => {
          engine.buyOrSelectVehicle(b.dataset.veh as OpenWorldSnapshot['activeVehicle']);
          renderDrawer();
        };
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
        b.onclick = () => {
          engine.sellVehicle(b.dataset.sell as OpenWorldSnapshot['activeVehicle']);
          renderDrawer();
        };
      });
    } else if (activeDrawer === 'settings') {
      drawerContent.innerHTML = `
        <div class="ow-drawer-head">
          <h2>الإعدادات والشخصية والطقس والحفظ</h2>
          <button class="icon-btn" id="ow-close-drawer">✕</button>
        </div>
        <div class="ow-card">
          <h3>اختيار الشخصية</h3>
          <div class="ow-grid-3">
            ${CHARACTERS.map((ch) => `<button class="chip-btn ${s.characterId === ch.id ? 'active' : ''}" data-char="${ch.id}">${ch.nameAr}<br/><small>${ch.roleAr}</small></button>`).join('')}
          </div>
        </div>
        <div class="ow-grid-2">
          <div class="ow-card">
            <h3>الطقس</h3>
            <div class="ow-card-row">
              ${(['clear', 'fog', 'rain', 'storm'] as WeatherMode[]).map((w) => `<button class="chip-btn ${s.weather === w ? 'active' : ''}" data-weather="${w}">${weatherLabel(w)}</button>`).join('')}
            </div>
          </div>
          <div class="ow-card">
            <h3>وقت اليوم (${formatClock(s.timeOfDay)})</h3>
            <input id="ow-time-slider" type="range" min="0" max="23.9" step="0.2" value="${s.timeOfDay}" style="width:100%" />
          </div>
          <div class="ow-card">
            <h3>جودة الرسومات</h3>
            <div class="ow-card-row">
              ${(['low', 'medium', 'high'] as GraphicsQuality[]).map((g) => `<button class="chip-btn ${s.graphics === g ? 'active' : ''}" data-gfx="${g}">${g === 'low' ? 'منخفض' : g === 'medium' ? 'متوسط' : 'عالي'}</button>`).join('')}
            </div>
          </div>
          <div class="ow-card">
            <h3>التحكم باللمس للهاتف</h3>
            <div class="ow-card-row">
              ${(['buttons', 'joystick'] as TouchStyle[]).map((t) => `<button class="chip-btn ${s.touchStyle === t ? 'active' : ''}" data-tstyle="${t}">${t === 'buttons' ? 'أسهم' : 'عصا تحكم'}</button>`).join('')}
              <button id="ow-toggle-touch" class="chip-btn ${touchVisible ? 'active' : ''}">إظهار اللمس</button>
            </div>
          </div>
        </div>
        <div class="ow-card-row">
          <button id="ow-save-now" class="btn-primary">حفظ اللعبة</button>
          <button id="ow-load-now" class="btn-secondary">تحميل الحفظ</button>
          <button id="ow-back-menu" class="btn-secondary">القائمة الرئيسية</button>
        </div>
      `;

      drawerContent.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((b) => {
        b.onclick = () => { engine.setCharacter(b.dataset.char as OpenWorldSnapshot['characterId']); renderDrawer(); };
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((b) => {
        b.onclick = () => { engine.setWeather(b.dataset.weather as WeatherMode); renderDrawer(); };
      });
      document.getElementById('ow-time-slider')?.addEventListener('input', (e) => {
        engine.setTimeOfDay(Number((e.target as HTMLInputElement).value));
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((b) => {
        b.onclick = () => { engine.setGraphics(b.dataset.gfx as GraphicsQuality); renderDrawer(); };
      });
      drawerContent.querySelectorAll<HTMLButtonElement>('[data-tstyle]').forEach((b) => {
        b.onclick = () => { engine.setTouchStyle(b.dataset.tstyle as TouchStyle); renderDrawer(); };
      });
      document.getElementById('ow-toggle-touch')?.addEventListener('click', () => {
        touchVisible = !touchVisible;
        renderDrawer();
      });
      document.getElementById('ow-save-now')!.onclick = () => engine.saveGame(true);
      document.getElementById('ow-load-now')!.onclick = () => { engine.loadGame(); activeDrawer = null; renderDrawer(); };
      document.getElementById('ow-back-menu')!.onclick = () => {
        activeDrawer = null;
        renderDrawer();
        engine.stop();
        root.classList.add('hidden');
        onReturnToMenu();
      };
    }

    document.getElementById('ow-close-drawer')?.addEventListener('click', () => {
      activeDrawer = null;
      renderDrawer();
    });
  };

  const engine = new OpenWorldEngine(owCanvas, (snap) => {
    lastSnap = snap;
    document.getElementById('ow-location-pill')!.textContent = `${snap.countryNameAr} · ${snap.activeVehicleNameAr}`;
    document.getElementById('ow-money')!.textContent = `$${snap.money.toLocaleString()}`;
    document.getElementById('ow-clock')!.textContent = formatClock(snap.timeOfDay);
    document.getElementById('ow-weather-lbl')!.textContent = weatherLabel(snap.weather);
    document.getElementById('ow-energy-lbl')!.textContent = `⚡${snap.energy} · 🍔${snap.hunger}`;
    document.getElementById('ow-speed')!.textContent = String(snap.speedKmh);
    document.getElementById('ow-gear')!.textContent = snap.gear === -1 ? 'R' : snap.gear === 0 ? 'N' : String(snap.gear);
    document.getElementById('ow-btn-trans')!.textContent = snap.transmission === 'auto' ? 'A' : 'M';
    document.getElementById('ow-gear-down')!.classList.toggle('hidden', snap.transmission !== 'manual');
    document.getElementById('ow-gear-up')!.classList.toggle('hidden', snap.transmission !== 'manual');
    document.getElementById('ow-fuel-fill')!.style.width = `${snap.fuel}%`;
    document.getElementById('ow-nos-fill')!.style.width = `${Math.round(snap.nitro * 100)}%`;

    // Car damage color status (green -> amber -> red matching Photo 1!)
    const hp = snap.vehicleHealth;
    const dColor = hp > 65 ? '#85e858' : hp > 35 ? '#f2b838' : '#f04242';
    document.getElementById('ow-dmg-pct')!.textContent = String(hp);
    document.getElementById('ow-dmg-body')!.setAttribute('stroke', dColor);
    ['ow-dmg-w1', 'ow-dmg-w2', 'ow-dmg-w3', 'ow-dmg-w4'].forEach((id) =>
      document.getElementById(id)!.setAttribute('fill', dColor)
    );

    const gpsEl = document.getElementById('ow-gps-pill')!;
    if (snap.gpsTarget) {
      gpsEl.classList.remove('hidden');
      gpsEl.textContent = `GPS: ${snap.gpsTarget.distanceM}م · ${snap.gpsTarget.label}${snap.activeMission && snap.activeMission.timeLeft > 0 ? ` (${snap.activeMission.timeLeft}ث)` : ''}`;
    } else {
      gpsEl.classList.add('hidden');
    }

    const toastEl = document.getElementById('ow-toast')!;
    if (snap.toast) {
      toastEl.classList.remove('hidden');
      toastEl.textContent = snap.toast;
    } else {
      toastEl.classList.add('hidden');
    }

    const promptWrap = document.getElementById('ow-prompt-wrap')!;
    const intBar = document.getElementById('ow-interior-bar')!;
    if (snap.insideInterior) {
      promptWrap.classList.add('hidden');
      intBar.classList.remove('hidden');
      document.getElementById('ow-int-action')!.textContent =
        snap.insideInterior === 'workshop' ? 'إصلاح المركبة بالكامل' : snap.insideInterior === 'cafe' ? 'شراء وجبة ($45)' : 'النوم واستعادة الطاقة';
    } else {
      intBar.classList.add('hidden');
      if (snap.prompt) {
        promptWrap.classList.remove('hidden');
        document.getElementById('ow-prompt-btn')!.textContent = snap.prompt.textAr;
      } else {
        promptWrap.classList.add('hidden');
      }
    }

    // Touch controls visibility & style (Buttons vs Joystick!)
    const touchLayer = document.getElementById('ow-touch-layer')!;
    touchLayer.classList.toggle('hidden', !touchVisible || !!snap.insideInterior);
    document.getElementById('ow-steer-buttons')!.classList.toggle('hidden', snap.touchStyle !== 'buttons');
    document.getElementById('ow-joystick-base')!.classList.toggle('hidden', snap.touchStyle !== 'joystick');
    document.getElementById('ow-tb-siren')!.classList.toggle('hidden', !snap.hasSiren);

    drawMinimap(snap);
  });

  // Wire buttons
  document.getElementById('ow-minimap-wrap')!.onclick = () => { activeDrawer = 'map'; renderDrawer(); };
  document.getElementById('ow-btn-map')!.onclick = () => { activeDrawer = 'map'; renderDrawer(); };
  document.getElementById('ow-btn-missions')!.onclick = () => { activeDrawer = 'missions'; renderDrawer(); };
  document.getElementById('ow-btn-shop')!.onclick = () => { activeDrawer = 'shop'; renderDrawer(); };
  document.getElementById('ow-btn-settings')!.onclick = () => { activeDrawer = 'settings'; renderDrawer(); };
  document.getElementById('ow-btn-cam')!.onclick = () => engine.cycleCamera();
  document.getElementById('ow-btn-mute')!.onclick = () => engine.toggleMute();
  document.getElementById('ow-btn-repair')!.onclick = () => engine.quickRepair();
  document.getElementById('ow-btn-trans')!.onclick = () => engine.toggleTransmission();
  document.getElementById('ow-gear-down')!.onclick = () => engine.shiftGear(-1);
  document.getElementById('ow-gear-up')!.onclick = () => engine.shiftGear(1);
  document.getElementById('ow-prompt-btn')!.onclick = () => engine.triggerInteract();
  document.getElementById('ow-int-action')!.onclick = () => engine.triggerInteract();
  document.getElementById('ow-int-exit')!.onclick = () => engine.exitInterior();
  document.getElementById('ow-btn-exit')!.onclick = () => {
    engine.stop();
    root.classList.add('hidden');
    onReturnToMenu();
  };

  // Multi-touch bindings
  const tState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false, joySteer: 0 };
  const syncT = () =>
    engine.setTouchInput({
      steer: tState.joySteer !== 0 ? tState.joySteer : (tState.right ? 1 : 0) - (tState.left ? 1 : 0),
      throttle: tState.gas ? 1 : 0,
      brake: tState.brake ? 1 : 0,
      drift: tState.drift,
      nitro: tState.nitro,
    });

  const bindBtn = (id: string, key: 'left' | 'right' | 'gas' | 'brake' | 'drift' | 'nitro') => {
    const el = document.getElementById(id)!;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); tState[key] = true; el.classList.add('pressed'); syncT(); });
    const up = (e: Event) => { e.preventDefault(); tState[key] = false; el.classList.remove('pressed'); syncT(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  };
  bindBtn('ow-tb-left', 'left');
  bindBtn('ow-tb-right', 'right');
  bindBtn('ow-tb-gas', 'gas');
  bindBtn('ow-tb-brake', 'brake');
  bindBtn('ow-tb-drift', 'drift');
  bindBtn('ow-tb-nitro', 'nitro');
  document.getElementById('ow-tb-interact')!.onclick = () => engine.triggerInteract();
  document.getElementById('ow-tb-lights')!.onclick = () => engine.toggleHeadlights();
  document.getElementById('ow-tb-siren')!.onclick = () => engine.toggleSiren();

  // Virtual Joystick handler
  const joyBase = document.getElementById('ow-joystick-base')!;
  const joyKnob = document.getElementById('ow-joystick-knob')!;
  let joyActive = false;
  const moveJoy = (clientX: number) => {
    const r = joyBase.getBoundingClientRect();
    const dx = Math.max(-36, Math.min(36, clientX - (r.left + r.width / 2)));
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), -50%)`;
    tState.joySteer = dx / 36;
    syncT();
  };
  joyBase.addEventListener('pointerdown', (e) => { e.preventDefault(); joyActive = true; moveJoy(e.clientX); });
  window.addEventListener('pointermove', (e) => { if (joyActive) moveJoy(e.clientX); });
  window.addEventListener('pointerup', () => {
    if (!joyActive) return;
    joyActive = false;
    joyKnob.style.transform = 'translate(-50%, -50%)';
    tState.joySteer = 0;
    syncT();
  });

  return {
    open: () => {
      root.classList.remove('hidden');
      engine.start();
    },
    close: () => {
      activeDrawer = null;
      renderDrawer();
      root.classList.add('hidden');
      engine.stop();
    },
    dispose: () => {
      engine.dispose();
    },
  };
}
