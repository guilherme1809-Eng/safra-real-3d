// ============================================================================
// SAFRA REAL 3D (Travian Edition 2.0) - Motor Imersivo: Estações, Missões Infinitas e Eventos
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.Game = (function () {
  const Agro = window.SafraSim.Agronomy;
  const Audio = window.SafraSim.Audio;
  const WorldMod = window.SafraSim.World;
  const Machines = window.SafraSim.Machines;

  const SAVE_KEY = 'safra_real_travian_v2';

  let state = null;
  let scene, camera, renderer, world, particles;
  let activeMachineMeshes = {};
  let parkedTractors = [];

  // Câmera orbital estratégica
  let camTarget = new THREE.Vector3(0, 0, 2);
  let camGoalTarget = new THREE.Vector3(0, 0, 2);
  let camYaw = 0.0;
  let camPitch = 0.72;
  let camDist = 52;
  let camGoalDist = 52;
  let isDragging = false;
  let dragMoved = false;
  let lastMouse = { x: 0, y: 0 };

  let lastTime = performance.now();
  let uiAccum = 0;
  let saveAccum = 0;

  // Marcos Permanentes de Carreira (além das Missões Renováveis Infinitas!)
  const MILESTONES = [
    { id: 'ms_plant1', title: 'Primeiro Plantio', desc: 'Plante seu primeiro talhão.', reward: 5000, xp: 80, check: (s) => s.stats.totalPlantings >= 1 },
    { id: 'ms_lime1',  title: 'Solo Corrigido', desc: 'Eleve o pH do Talhão 1 acima de 5,8 com Calcário.', reward: 5500, xp: 90, check: (s, w) => w.fields[0].soil.ph >= 5.8 },
    { id: 'ms_gar2',   title: 'Frota em Dobro', desc: 'Evolua a Garagem ao Nv.2 (2 tratores simultâneos).', reward: 9000, xp: 130, check: (s) => s.buildings.garagem >= 2 },
    { id: 'ms_harv1',  title: 'Primeira Colheita', desc: 'Conclua sua primeira colheita no Silo.', reward: 10000, xp: 140, check: (s) => s.stats.totalHarvests >= 1 },
    { id: 'ms_exp',    title: 'Novas Fronteiras', desc: 'Adquira 4 ou mais talhões na fazenda.', reward: 18000, xp: 200, check: (s, w) => w.fields.filter(f => f.unlocked).length >= 4 },
    { id: 'ms_pivo',   title: 'Rei do Pivô Central', desc: 'Evolua qualquer talhão ao Nv.5 (Pivô Irrigado 3D!).', reward: 32000, xp: 350, check: (s, w) => w.fields.some(f => f.level >= 5) }
  ];

  function createInitialState() {
    const marketPrices = {};
    const marketTrend = {};
    const silo = {};
    Object.values(Agro.CROPS).forEach((c) => {
      if (!c.isCoverCrop) {
        marketPrices[c.id] = c.marketBasePrice;
        marketTrend[c.id] = 0;
        silo[c.id] = 0;
      }
    });

    const buildings = {};
    Object.values(Agro.BUILDINGS).forEach((b) => { buildings[b.id] = b.startLevel; });

    return {
      money: 28000,
      loan: 0,
      xp: 0,
      day: 1,
      timeOfDay: 8.5,
      timeScale: 1,
      weather: 'sol',
      forecast: ['sol', 'nublado', 'chuva'],
      marketPrices,
      marketTrend,
      silo,
      inventory: {
        calcario: 10,
        adubo_npk: 1600,
        ureia: 600,
        herbicida: 20,
        fungicida: 12,
        inseticida: 12
      },
      buildings,
      fleetUpgrades: [],
      buildQueue: [],
      fieldOps: [],
      selected: { kind: 'field', id: 1 },
      inspectorTab: 'plant', // 'plant' | 'soil' | 'upgrade'
      plantForm: {
        cropId: 'soja',
        modeId: 'precisao',
        useFert: true,
        useInoc: true
      },
      mapOverlay: 'normal',
      contracts: generateContracts(1),
      activeMissions: [],       // 3 missões renováveis infinitas!
      completedMissions: [],    // Marcos permanentes
      missionsCompletedCount: 0,
      activeEvent: null,        // Evento narrativo de safra atual
      nextEventDay: 2,
      harvestHistory: [],       // Diário de safra (últimas 12 colheitas)
      stats: {
        totalPlantings: 0,
        totalHarvests: 0,
        totalHarvestedSc: 0,
        totalRevenue: 0
      }
    };
  }

  function generateContracts(day) {
    const pool = ['soja', 'milho', 'trigo', 'feijao', 'algodao'];
    const list = [];
    for (let i = 0; i < 3; i++) {
      const cid = pool[(day + i * 2) % pool.length];
      const crop = Agro.CROPS[cid];
      const qty = Math.round((crop.baseYieldScHa * (2.5 + i * 1.35)) / 10) * 10;
      const bonusPct = 15 + i * 6;
      const unitPrice = Math.round(crop.marketBasePrice * (1 + bonusPct / 100));
      list.push({ id: `c_${day}_${i}`, cropId: cid, qty, unitPrice, bonusPct, totalPay: qty * unitPrice });
    }
    return list;
  }

  function toast(msg, type) {
    if (window.SafraSim.UI && window.SafraSim.UI.toast) window.SafraSim.UI.toast(msg, type || 'info');
  }

  function emitPopup(x, y, z, text, color) {
    if (window.SafraSim.UI && window.SafraSim.UI.spawnFloatText && camera) {
      window.SafraSim.UI.spawnFloatText(camera, x, y, z, text, color || '#4ade80');
    }
  }

  function addXp(amount, popupPos) {
    if (!amount) return;
    const prevRank = Agro.getRankForXp(state.xp).cur.level;
    state.xp += amount;
    const newRankInfo = Agro.getRankForXp(state.xp);
    if (newRankInfo.cur.level > prevRank) {
      const levelBonus = newRankInfo.cur.level * 4000;
      state.money += levelBonus;
      Audio.playCash();
      toast(`⭐ NOVA PATENTE: ${newRankInfo.cur.title} (+${newRankInfo.cur.bonusPct}% prod. permanente & +R$ ${levelBonus.toLocaleString('pt-BR')})!`, 'success');
      emitPopup(0, 4.5, 0, `⭐ ${newRankInfo.cur.title}!`, '#fde047');
    } else if (popupPos) {
      emitPopup(popupPos.x, popupPos.y + 1.2, popupPos.z, `+${amount} XP`, '#7dd3fc');
    }
  }

  function ensureActiveMissions() {
    if (!Array.isArray(state.activeMissions)) state.activeMissions = [];
    while (state.activeMissions.length < 3) {
      const usedKinds = state.activeMissions.map((m) => m.kind);
      state.activeMissions.push(Agro.generateDynamicMission(state, world, usedKinds));
    }
  }

  function progressDynamicMissions(eventKind, amount, meta) {
    let anyReady = false;
    state.activeMissions.forEach((m) => {
      if (m.progress >= m.target) return;
      let match = false;
      if (m.kind === eventKind) {
        if (m.kind === 'plant_crop') match = meta && meta.cropId === m.cropId;
        else match = true;
      } else if (m.kind === 'soil_care' && ['lime_op', 'soil_care'].includes(eventKind)) {
        match = true;
      }
      if (match) {
        const before = m.progress;
        m.progress = Math.min(m.target, m.progress + amount);
        if (before < m.target && m.progress >= m.target) anyReady = true;
      }
    });
    if (anyReady) {
      Audio.playDone();
      toast('🎁 Missão pronta para resgatar no painel esquerdo!', 'success');
    }
  }

  function claimMission(missionId) {
    const idx = state.activeMissions.findIndex((m) => m.id === missionId);
    if (idx < 0) return;
    const m = state.activeMissions[idx];
    if (m.progress < m.target) return;

    state.money += m.reward;
    state.missionsCompletedCount = (state.missionsCompletedCount || 0) + 1;
    Audio.playCash();
    emitPopup(0, 3.8, 0, `+R$ ${m.reward.toLocaleString('pt-BR')} 💰`, '#4ade80');
    addXp(m.xp, { x: 0, y: 3.2, z: 0 });
    toast(`✅ Recompensa resgatada: +R$ ${m.reward.toLocaleString('pt-BR')} e +${m.xp} XP! Nova missão gerada.`, 'success');

    // Renova imediatamente por uma nova missão fresca!
    state.activeMissions.splice(idx, 1);
    ensureActiveMissions();
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function rerollMission(missionId) {
    const idx = state.activeMissions.findIndex((m) => m.id === missionId);
    if (idx < 0) return;
    const oldKind = state.activeMissions[idx].kind;
    const usedKinds = state.activeMissions.map((m) => m.kind).concat([oldKind]);
    state.activeMissions[idx] = Agro.generateDynamicMission(state, world, usedKinds);
    Audio.playClick();
    toast('🔄 Missão renovada com novo objetivo!', 'info');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  // ==========================================================================
  // Resolução de Eventos Imersivos de Safra
  // ==========================================================================

  function resolveFarmEvent(choiceId) {
    const ev = state.activeEvent;
    if (!ev) return;

    if (ev.id === 'evt_porto') {
      if (choiceId === 'boost_market') {
        ['soja', 'milho'].forEach((c) => {
          state.marketPrices[c] = Math.round(state.marketPrices[c] * 1.22);
          state.marketTrend[c] = 1;
        });
        toast('🚢 Bolsa disparou! Soja e Milho +22% hoje — ótima hora para vender do Silo!', 'success');
        Audio.playCash();
      } else {
        state.money += 4200;
        addXp(40);
        toast('🤝 Adiantamento de frete recebido: +R$ 4.200!', 'success');
        Audio.playCash();
      }
    } else if (ev.id === 'evt_coop_promo') {
      if (choiceId === 'buy_combo') {
        if (state.money < 2100) { toast('Caixa insuficiente (R$ 2.100).', 'warn'); return; }
        state.money -= 2100;
        state.inventory.adubo_npk += 600;
        state.inventory.calcario += 5;
        addXp(50);
        toast('🚛 Combo entregue no Depósito: +600kg NPK e +5t Calcário!', 'success');
        Audio.playCash();
      } else {
        toast('Oferta recusada. O caminhão seguiu viagem.', 'info');
      }
    } else if (ev.id === 'evt_embrapa') {
      if (choiceId === 'host_day') {
        world.fields.forEach((f) => {
          if (f.unlocked) {
            f.soil.ph = Math.min(6.4, f.soil.ph + 0.15);
            f.soil.p = Math.min(100, f.soil.p + 8);
            f.dirtyVisual = true;
          }
        });
        addXp(180, { x: 0, y: 3, z: 0 });
        toast('🎓 Dia de Campo EMBRAPA foi um sucesso! +180 XP e ajuste fino nos talhões!', 'success');
      } else {
        state.money += 5500;
        addXp(60);
        toast('💰 Demonstração realizada: +R$ 5.500 e +60 XP!', 'success');
        Audio.playCash();
      }
    } else if (ev.id === 'evt_neighbor') {
      if (choiceId === 'help_paid') {
        state.money += 4800;
        addXp(100);
        toast('🤝 Seu Antônio agradeceu! +R$ 4.800 e +100 XP.', 'success');
        Audio.playCash();
      } else {
        state.inventory.fungicida += 10;
        state.inventory.inseticida += 10;
        addXp(70);
        toast('🧪 Recebeu +10L Fungicida e +10L Inseticida no depósito!', 'success');
        Audio.playDone();
      }
    } else if (ev.id === 'evt_pest_alert') {
      if (choiceId === 'prevent_all') {
        if (state.money < 1800) { toast('Saldo insuficiente (R$ 1.800).', 'warn'); return; }
        state.money -= 1800;
        world.fields.forEach((f) => { if (f.unlocked) { f.soil.pests = 0; f.soil.disease = 0; f.dirtyVisual = true; } });
        addXp(90);
        toast('🛡️ Todos os talhões protegidos preventivamente!', 'success');
        Audio.playDone();
      } else {
        let hit = false;
        world.fields.forEach((f) => {
          if (f.unlocked && f.cropId && !Agro.CROPS[f.cropId].isCoverCrop && Math.random() < 0.55) {
            f.soil.pests = Math.min(70, f.soil.pests + 26);
            f.dirtyVisual = true;
            hit = true;
          }
        });
        toast(hit ? '🐛 Algumas pragas atingiram suas lavouras! Confira os talhões.' : '🍀 Sorte grande! O vento desviou as pragas da sua fazenda.', hit ? 'warn' : 'success');
      }
    } else if (ev.id === 'evt_veranico') {
      if (choiceId === 'irrigate_help') {
        if (state.money < 1200) { toast('Saldo insuficiente (R$ 1.200).', 'warn'); return; }
        state.money -= 1200;
        world.fields.forEach((f) => { if (f.unlocked) { f.soil.moisture = Math.min(80, f.soil.moisture + 16); f.dirtyVisual = true; } });
        toast('💧 Umidade reforçada (+16%) em todos os seus talhões!', 'success');
        Audio.playDone();
      } else {
        addXp(80);
        toast('🌿 Confiança no Sistema Plantio Direto! +80 XP.', 'info');
      }
    }

    state.activeEvent = null;
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  // ==========================================================================
  // Helpers de Capacidade
  // ==========================================================================

  function getMaxTractors() {
    const lv = state.buildings.garagem || 1;
    return lv >= 4 ? 3 : (lv >= 2 ? 2 : 1);
  }
  function getMaxBuildSlots() { return (state.buildings.sede || 1) >= 3 ? 2 : 1; }
  function getSiloCapacity() { return Agro.BUILDINGS.silo.capacityByLevel[state.buildings.silo || 1] || 500; }
  function getSiloUsed() { return Object.values(state.silo).reduce((a, b) => a + b, 0); }
  function getSupplyDiscount() { return 1.0 - Math.max(0, (state.buildings.deposito || 1) - 1) * 0.05; }
  function getOpSpeedMultiplier() {
    const sedeMult = Math.max(0.55, 1.0 - ((state.buildings.sede || 1) - 1) * 0.10);
    const rtkMult = (state.buildings.garagem || 1) >= 5 ? 0.72 : 1.0;
    return sedeMult * rtkMult;
  }

  // ==========================================================================
  // Inicialização Three.js
  // ==========================================================================

  function init() {
    state = createInitialState();

    const container = document.getElementById('canvas-container');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc4f5);
    scene.fog = new THREE.FogExp2(0x7cc4f5, 0.0046);

    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 260);
    // Em telas verticais (celular), afasta um pouco a câmera inicial para caber toda a fazenda!
    if (window.innerWidth < 760) {
      camDist = 72;
      camGoalDist = 72;
      camPitch = 0.82;
    }
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    world = WorldMod.createWorld(scene);
    particles = Machines.createParticleSystem(scene);
    parkedTractors = Machines.createParkedTractors(scene);

    loadGame(true);
    ensureActiveMissions();
    syncAllVisuals();
    bindInput(renderer.domElement);
    window.addEventListener('resize', onResize);

    if (window.SafraSim.UI) window.SafraSim.UI.init(api);
    toast('Bem-vindo ao SAFRA REAL 3D! Estações, missões renováveis e eventos de safra ativos.', 'success');
    requestAnimationFrame(loop);
  }

  function syncAllVisuals() {
    Object.keys(world.buildingVisuals).forEach((bId) => {
      world.updateBuildingVisual(world.buildingVisuals[bId], state.buildings[bId] || 0);
    });
    world.fields.forEach((f) => {
      const isSel = state.selected && state.selected.kind === 'field' && state.selected.id === f.def.id;
      world.updateFieldVisual(f, state.mapOverlay, isSel, state.buildings.laboratorio || 1, state.day, state.xp);
    });
    state.fieldOps.forEach((op) => spawnMachineForOp(op));
    syncParkedTractors();
  }

  function syncParkedTractors() {
    const free = Math.max(0, getMaxTractors() - state.fieldOps.length);
    parkedTractors.forEach((m, idx) => { m.visible = idx < free; });
  }

  function spawnMachineForOp(op) {
    if (activeMachineMeshes[op.fieldId]) return;
    const unit = Machines.createWorkUnit(op.type);
    scene.add(unit.mesh);
    activeMachineMeshes[op.fieldId] = unit;
    syncParkedTractors();
  }

  function despawnMachineForOp(fieldId) {
    const u = activeMachineMeshes[fieldId];
    if (u) { scene.remove(u.mesh); delete activeMachineMeshes[fieldId]; }
    syncParkedTractors();
  }

  function bindInput(dom) {
    dom.addEventListener('mousedown', (e) => {
      Audio.init();
      isDragging = true;
      dragMoved = false;
      lastMouse = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true;
      camYaw -= dx * 0.0065;
      camPitch = Math.max(0.28, Math.min(1.26, camPitch + dy * 0.005));
      lastMouse = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', (e) => {
      if (isDragging && !dragMoved && e.target === dom) pickObjectAtPoint(e.clientX, e.clientY);
      isDragging = false;
    });
    dom.addEventListener('wheel', (e) => {
      camGoalDist = Math.max(18, Math.min(92, camGoalDist + e.deltaY * 0.032));
    }, { passive: true });

    // Gestos Touch nativos para Celular (1 dedo girar, 2 dedos pinça zoom, toque seleciona!)
    let touchMode = 'none';
    let lastTouch = { x: 0, y: 0 };
    let touchMoved = false;
    let pinchStartDist = 0;

    dom.addEventListener('touchstart', (e) => {
      Audio.init();
      if (e.touches.length === 1) {
        touchMode = 'drag';
        touchMoved = false;
        lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else if (e.touches.length === 2) {
        touchMode = 'pinch';
        touchMoved = true;
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: false });

    dom.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (touchMode === 'drag' && e.touches.length === 1) {
        const dx = e.touches[0].clientX - lastTouch.x;
        const dy = e.touches[0].clientY - lastTouch.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) touchMoved = true;
        camYaw -= dx * 0.0075;
        camPitch = Math.max(0.32, Math.min(1.28, camPitch + dy * 0.006));
        lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else if (touchMode === 'pinch' && e.touches.length === 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const delta = pinchStartDist - dist;
        camGoalDist = Math.max(20, Math.min(95, camGoalDist + delta * 0.14));
        pinchStartDist = dist;
      }
    }, { passive: false });

    dom.addEventListener('touchend', (e) => {
      if (touchMode === 'drag' && !touchMoved && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        pickObjectAtPoint(t.clientX, t.clientY);
      }
      if (e.touches.length === 0) touchMode = 'none';
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (e.key === '1') setTimeScale(1);
      else if (e.key === '2') setTimeScale(3);
      else if (e.key === '3') setTimeScale(10);
      else if (e.key === '4') skipOneDay();
    });
  }

  function pickObjectAtPoint(clientX, clientY) {
    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    ray.setFromCamera(mouse, camera);
    const pickables = [
      ...world.fields.map((f) => f.visual.mesh),
      ...Object.values(world.buildingVisuals).map((bv) => bv.hitbox)
    ];
    const hits = ray.intersectObjects(pickables, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud && ud.kind === 'field') selectTarget('field', ud.id, false, true);
      else if (ud && ud.kind === 'building') selectTarget('building', ud.id, false, true);
    }
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ==========================================================================
  // Seleção, Abas e Câmera
  // ==========================================================================

  function selectTarget(kind, id, focusCam, openMobileDrawer) {
    Audio.playClick();
    state.selected = { kind, id };
    world.fields.forEach((f) => { f.dirtyVisual = true; });
    if (focusCam) {
      if (kind === 'field') {
        const f = world.fields[id];
        if (f) { camGoalTarget.set(f.cx, 0, f.cz); camGoalDist = window.innerWidth < 760 ? 34 : 28; }
      } else if (kind === 'building') {
        const b = Agro.BUILDINGS[id];
        if (b) { camGoalTarget.set(b.pos.x, 0, b.pos.z); camGoalDist = window.innerWidth < 760 ? 30 : 24; }
      }
    }
    if (window.SafraSim.UI) {
      window.SafraSim.UI.updateHUD(true);
      if (openMobileDrawer && window.SafraSim.UI.openMobileSheet) {
        window.SafraSim.UI.openMobileSheet('right');
      }
    }
  }

  function setInspectorTab(tab) {
    Audio.playClick();
    state.inspectorTab = tab;
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function setCameraPreset(preset) {
    Audio.playClick();
    const isMob = window.innerWidth < 760;
    if (preset === 'farm') { camGoalTarget.set(0, 0, 2); camGoalDist = isMob ? 72 : 56; camPitch = isMob ? 0.82 : 0.72; }
    else if (preset === 'hub') { camGoalTarget.set(0, 0, 0); camGoalDist = isMob ? 34 : 25; camPitch = 0.65; }
  }

  // ==========================================================================
  // Operações 1-Clique de Plantio, Manejo e Colheita
  // ==========================================================================

  function canDispatchToField(fieldId) {
    const f = world.fields[fieldId];
    if (!f || !f.unlocked) { toast('Compre este talhão primeiro!', 'warn'); return false; }
    if (f.activeOp) { toast(`${f.def.code} já está em operação!`, 'warn'); return false; }
    if (state.fieldOps.length >= getMaxTractors()) {
      toast(`Todos os ${getMaxTractors()} tratores estão ocupados! Evolua a Garagem para mais tratores.`, 'warn');
      return false;
    }
    return true;
  }

  function consumeOrAutoBuySupply(key, amount) {
    const have = state.inventory[key] || 0;
    if (have >= amount) { state.inventory[key] = have - amount; return { ok: true, extraCost: 0 }; }
    const missing = amount - have;
    const extraCost = Math.ceil(missing * Agro.SUPPLIES[key].price * getSupplyDiscount());
    if (state.money < extraCost) return { ok: false, neededMoney: extraCost };
    state.inventory[key] = 0;
    state.money -= extraCost;
    return { ok: true, extraCost };
  }

  function dispatchPlanting(fieldId, cropId, modeId, useFert, useInoc) {
    if (!canDispatchToField(fieldId)) return;
    const f = world.fields[fieldId];
    if (f.cropId) { toast('Este talhão já possui lavoura!', 'warn'); return; }

    const crop = Agro.CROPS[cropId];
    const mode = Agro.PLANT_MODES[modeId] || Agro.PLANT_MODES.padrao;
    const disc = getSupplyDiscount();
    const ha = f.def.ha;

    const seedCost = Math.round(crop.seedCostHa * ha * disc);
    const inocCost = (useInoc && !crop.isCoverCrop) ? Math.round(95 * ha) : 0;
    const fertSave = f.level >= 4 ? 0.8 : 1.0;
    const fertKg = (useFert && crop.fertNeedPerHa > 0) ? Math.round(crop.fertNeedPerHa * ha * fertSave) : 0;

    const haveFert = state.inventory.adubo_npk || 0;
    const missingFert = Math.max(0, fertKg - haveFert);
    const fertBuyCost = Math.ceil(missingFert * Agro.SUPPLIES.adubo_npk.price * disc);
    const totalCashNeeded = seedCost + inocCost + fertBuyCost;

    if (state.money < totalCashNeeded) {
      toast(`Saldo insuficiente! Necessário R$ ${totalCashNeeded.toLocaleString('pt-BR')}.`, 'danger');
      return;
    }

    state.money -= totalCashNeeded;
    state.inventory.adubo_npk = Math.max(0, haveFert - fertKg);

    const vacBonus = (state.buildings.garagem || 1) >= 3 ? 0.05 : 0;
    let moistPenalty = 0;
    if (f.soil.moisture < 24 && f.level < 5) moistPenalty = 0.14;
    else if (f.soil.moisture > 84 && f.level < 2) moistPenalty = 0.12;
    const quality = Math.max(0.55, Math.min(1.0, mode.qualityBase + vacBonus - moistPenalty));

    const totalSec = Math.max(5, Math.round((7 + ha * 1.35) * mode.timeMult * getOpSpeedMultiplier()));
    const op = {
      fieldId, type: 'plant', label: `Plantando ${crop.shortName}`,
      cropId, modeId, useFert: fertKg > 0, useInoc: !!useInoc,
      plantQuality: quality, elapsed: 0, totalSec
    };
    f.activeOp = { type: 'plant', progress: 0 };
    state.fieldOps.push(op);
    spawnMachineForOp(op);
    Audio.playDispatch();
    toast(`🚜 Trator enviado para plantar ${crop.shortName} no ${f.def.code}!`, 'success');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function dispatchSoilOp(fieldId, opKind, sprayType) {
    if (!canDispatchToField(fieldId)) return;
    const f = world.fields[fieldId];
    const ha = f.def.ha;
    const saveFactor = f.level >= 4 ? 0.8 : 1.0;

    let label = '';
    let totalSec = Math.max(5, Math.round((5.5 + ha * 1.0) * getOpSpeedMultiplier()));

    if (opKind === 'lime') {
      const tons = Math.max(1, Math.ceil(ha * 0.65 * saveFactor));
      const res = consumeOrAutoBuySupply('calcario', tons);
      if (!res.ok) { toast(`Saldo insuficiente para ${tons}t de Calcário (R$ ${res.neededMoney}).`, 'danger'); return; }
      label = 'Calagem (Calcário)';
    } else if (opKind === 'subsoil') {
      if (f.cropId && f.growth > 0.1) { toast('Não é possível passar Subsolador sobre lavoura!', 'warn'); return; }
      const fee = Math.round(180 * ha);
      if (state.money < fee) { toast(`Saldo insuficiente (R$ ${fee}).`, 'danger'); return; }
      state.money -= fee;
      if (state.fleetUpgrades.includes('subsolador_pro')) totalSec = Math.max(4, Math.round(totalSec * 0.65));
      label = 'Subsolagem';
    } else if (opKind === 'fert') {
      const kg = Math.round(140 * ha * saveFactor);
      const res = consumeOrAutoBuySupply('ureia', kg);
      if (!res.ok) { toast(`Saldo insuficiente para ${kg} kg de Ureia (R$ ${res.neededMoney}).`, 'danger'); return; }
      label = 'Ureia em Cobertura';
    } else if (opKind === 'spray') {
      const st = sprayType || 'herbicida';
      const sprPro = state.fleetUpgrades.includes('pulverizador_pro');
      const liters = Math.max(2, Math.ceil(ha * 1.2 * (sprPro ? 0.75 : 1.0)));
      const res = consumeOrAutoBuySupply(st, liters);
      if (!res.ok) { toast(`Saldo insuficiente para ${liters}L de ${Agro.SUPPLIES[st].name}.`, 'danger'); return; }
      if (sprPro) totalSec = Math.max(4, Math.round(totalSec * 0.55));
      const names = { herbicida: 'Herbicida', fungicida: 'Fungicida', inseticida: 'Inseticida' };
      label = `Pulverizando ${names[st] || ''}`;
    }

    const op = { fieldId, type: opKind, sprayType: sprayType || null, label, elapsed: 0, totalSec };
    f.activeOp = { type: opKind, progress: 0 };
    state.fieldOps.push(op);
    spawnMachineForOp(op);
    Audio.playDispatch();
    toast(`🚜 ${f.def.code}: ${label} em andamento!`, 'info');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function dispatchHarvest(fieldId) {
    if (!canDispatchToField(fieldId)) return;
    const f = world.fields[fieldId];
    if (!f.cropId || f.growth < 0.99) { toast('A lavoura ainda não está madura!', 'warn'); return; }
    const crop = Agro.CROPS[f.cropId];
    if (crop.isCoverCrop) { dispatchSoilOp(fieldId, 'spray', 'herbicida'); return; }

    const ownHarv = state.fleetUpgrades.includes('colheitadeira');
    const totalSec = Math.max(5, Math.round((6.5 + f.def.ha * 1.1) * (ownHarv ? 0.6 : 1.0) * getOpSpeedMultiplier()));

    const op = { fieldId, type: 'harvest', label: `Colhendo ${crop.shortName}`, cropId: f.cropId, elapsed: 0, totalSec };
    f.activeOp = { type: 'harvest', progress: 0 };
    state.fieldOps.push(op);
    spawnMachineForOp(op);
    Audio.playDispatch();
    toast(`🌾 Colheitadeira enviada para ${f.def.code}!`, 'success');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function harvestAllReady() {
    let dispatched = 0;
    world.fields.forEach((f) => {
      if (f.unlocked && !f.activeOp && f.cropId && f.growth >= 0.99 && state.fieldOps.length < getMaxTractors()) {
        dispatchHarvest(f.def.id);
        dispatched++;
      }
    });
    if (dispatched === 0) toast('Nenhum talhão pronto ou todos os tratores estão ocupados.', 'info');
  }

  function completeFieldOp(op) {
    const f = world.fields[op.fieldId];
    despawnMachineForOp(op.fieldId);
    f.activeOp = null;

    if (op.type === 'plant') {
      const wasRotation = f.lastCropId && f.lastCropId !== op.cropId;
      f.cropId = op.cropId;
      f.growth = 0.06;
      f.plantQuality = op.plantQuality;
      f.usedFert = op.useFert;
      f.usedInoculant = op.useInoc;
      f.waterHealth = f.level >= 5 ? 1.0 : (f.soil.moisture < 24 ? 0.72 : 0.96);
      if (op.useFert) {
        f.soil.p = Math.min(100, f.soil.p + 32);
        f.soil.k = Math.min(100, f.soil.k + 20);
        f.soil.n = Math.min(100, f.soil.n + 14);
      }
      state.stats.totalPlantings += 1;
      emitPopup(f.cx, 2.2, f.cz, `🌱 ${Agro.CROPS[op.cropId].shortName} (${Math.round(op.plantQuality * 100)}%)`, '#4ade80');
      addXp(35, { x: f.cx, y: 2.2, z: f.cz });
      progressDynamicMissions('plant_crop', 1, { cropId: op.cropId });
      if (op.modeId === 'precisao') progressDynamicMissions('plant_precision', 1);
      if (wasRotation) progressDynamicMissions('rotation_plant', 1);
    } else if (op.type === 'lime') {
      f.soil.ph = Math.min(6.45, f.soil.ph + 0.85);
      f.soil.limedVisual = 0.95;
      emitPopup(f.cx, 2.2, f.cz, `🪨 pH ${f.soil.ph.toFixed(2)} ✨`, '#f8fafc');
      addXp(28, { x: f.cx, y: 2.2, z: f.cz });
      progressDynamicMissions('lime_op', 1);
    } else if (op.type === 'subsoil') {
      const target = state.fleetUpgrades.includes('subsolador_pro') ? 10 : 16;
      f.soil.compaction = Math.min(f.soil.compaction, target);
      f.soil.tilled = true;
      f.soil.residue = Math.max(0, f.soil.residue * 0.55);
      f.soil.weeds = Math.max(0, f.soil.weeds * 0.25);
      emitPopup(f.cx, 2.2, f.cz, `⚙️ Solo Solto (${Math.round(f.soil.compaction)}%)`, '#fde047');
      addXp(30);
      progressDynamicMissions('soil_care', 1);
    } else if (op.type === 'fert') {
      f.soil.n = Math.min(100, f.soil.n + 46);
      emitPopup(f.cx, 2.2, f.cz, `💧 +46 Nitrogênio!`, '#7dd3fc');
      addXp(25);
      progressDynamicMissions('soil_care', 1);
    } else if (op.type === 'spray') {
      if (op.sprayType === 'herbicida') {
        if (f.cropId === 'braquiaria' && f.growth >= 0.7) {
          f.cropId = null; f.growth = 0;
          f.soil.residue = Math.min(100, f.soil.residue + 82);
          f.soil.compaction = Math.max(10, f.soil.compaction - 24);
          f.soil.n = Math.min(100, f.soil.n + 14);
          f.soil.weeds = 0;
          emitPopup(f.cx, 2.2, f.cz, `🌿 +82% Palhada SPD!`, '#fde047');
        } else {
          f.soil.weeds = 0;
          emitPopup(f.cx, 2.2, f.cz, `🌿 Daninhas Zeradas!`, '#86efac');
        }
      } else if (op.sprayType === 'fungicida') {
        f.soil.disease = 0;
        emitPopup(f.cx, 2.2, f.cz, `🧪 Lavoura Protegida!`, '#7dd3fc');
      } else if (op.sprayType === 'inseticida') {
        f.soil.pests = 0;
        emitPopup(f.cx, 2.2, f.cz, `🐛 Pragas Controladas!`, '#7dd3fc');
      }
      addXp(25);
      progressDynamicMissions('soil_care', 1);
    } else if (op.type === 'harvest') {
      const crop = Agro.CROPS[f.cropId];
      const est = Agro.estimateYield(f, f.cropId, f.plantQuality, state.buildings.laboratorio || 1, f.usedFert, f.usedInoculant, state.day, state.xp);
      const ownHarv = state.fleetUpgrades.includes('colheitadeira');
      const netSc = ownHarv ? est.totalSc : est.totalSc * 0.88;

      const freeCap = Math.max(0, getSiloCapacity() - getSiloUsed());
      const toSilo = Math.min(netSc, freeCap);
      const overflow = Math.max(0, netSc - toSilo);

      state.silo[f.cropId] = (state.silo[f.cropId] || 0) + toSilo;
      if (overflow > 0.5) {
        const quickPay = Math.round(overflow * (state.marketPrices[f.cropId] || crop.marketBasePrice) * 0.9);
        state.money += quickPay;
        state.stats.totalRevenue += quickPay;
      }

      f.lastCropId = f.cropId;
      f.soil.residue = Math.min(100, f.soil.residue * 0.4 + crop.residueGenerated);
      f.soil.n = Math.max(10, Math.min(100, f.soil.n - crop.nDemand * 0.34 + (crop.fixesNitrogen || 0)));
      f.soil.p = Math.max(10, f.soil.p - crop.pDemand * 0.28);
      f.soil.k = Math.max(10, f.soil.k - crop.kDemand * 0.28);
      f.soil.compaction = Math.min(92, f.soil.compaction + (f.soil.moisture > 78 ? 10 : 3));
      f.soil.pests = 0; f.soil.disease = 0; f.soil.tilled = false;
      f.cropId = null; f.growth = 0;

      state.stats.totalHarvests += 1;
      state.stats.totalHarvestedSc += netSc;

      const unit = crop.unitLabel || 'sc';
      state.harvestHistory.unshift({
        day: state.day,
        fieldCode: f.def.code,
        cropName: crop.shortName,
        icon: crop.icon,
        total: Number(netSc.toFixed(1)),
        perHa: Number(est.scPerHa.toFixed(1)),
        unit
      });
      if (state.harvestHistory.length > 12) state.harvestHistory.pop();

      emitPopup(f.cx, 2.4, f.cz, `🌾 +${netSc.toFixed(0)} ${unit} ${crop.shortName}!`, '#fde047');
      addXp(Math.round(45 + netSc * 0.12), { x: f.cx, y: 2.2, z: f.cz });
      progressDynamicMissions('harvest_sc', Math.round(netSc));
      toast(`🌾 ${f.def.code} colhido: +${netSc.toFixed(1)} ${unit} de ${crop.shortName} (${est.scPerHa.toFixed(1)} ${unit}/ha)!`, 'success');
      Audio.playCash();
    }

    if (op.type !== 'harvest') Audio.playDone();
    f.dirtyVisual = true;
    checkMilestones();
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  // ==========================================================================
  // Construções, Compras, Vendas, Contratos e Banco
  // ==========================================================================

  function startBuildingUpgrade(bId) {
    const b = Agro.BUILDINGS[bId];
    const cur = state.buildings[bId] || 0;
    if (!b || cur >= b.maxLevel) return;
    if (state.buildQueue.some((q) => q.kind === 'building' && q.id === bId)) { toast('Prédio já está em obra!', 'warn'); return; }
    if (state.buildQueue.length >= getMaxBuildSlots()) { toast(`Fila de obras cheia (máx. ${getMaxBuildSlots()}).`, 'warn'); return; }
    const cost = Agro.getBuildingUpgradeCost(bId, cur);
    if (state.money < cost) { toast(`Saldo insuficiente (R$ ${cost.toLocaleString('pt-BR')}).`, 'danger'); return; }
    state.money -= cost;
    const totalSec = Agro.getBuildingUpgradeTime(bId, cur, state.buildings.sede || 1);
    state.buildQueue.push({ kind: 'building', id: bId, label: `${b.name} → Nv.${cur + 1}`, targetLevel: cur + 1, elapsed: 0, totalSec });
    Audio.playDispatch();
    toast(`🏗️ Obra iniciada: ${b.name} → Nv.${cur + 1}!`, 'info');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function buyField(fieldId) {
    const f = world.fields[fieldId];
    if (!f || f.unlocked) return;
    if (state.money < f.def.buyPrice) { toast(`Saldo insuficiente (R$ ${f.def.buyPrice.toLocaleString('pt-BR')}).`, 'danger'); return; }
    state.money -= f.def.buyPrice;
    f.unlocked = true;
    f.level = 1;
    f.dirtyVisual = true;
    Audio.playCash();
    emitPopup(f.cx, 2.5, f.cz, `🎉 ${f.def.code} Adquirido!`, '#fde047');
    addXp(110, { x: f.cx, y: 2.2, z: f.cz });
    toast(`🎉 Novo talhão adquirido: ${f.def.name} (${f.def.ha} ha)!`, 'success');
    checkMilestones();
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function startFieldUpgrade(fieldId) {
    const f = world.fields[fieldId];
    if (!f || !f.unlocked || f.level >= 5) return;
    if (state.buildQueue.some((q) => q.kind === 'field' && q.id === fieldId)) { toast('Talhão já em evolução!', 'warn'); return; }
    if (state.buildQueue.length >= getMaxBuildSlots()) { toast(`Fila de obras cheia (máx. ${getMaxBuildSlots()}).`, 'warn'); return; }
    const lvDef = Agro.FIELD_LEVELS[f.level];
    if (state.money < lvDef.upgradeCost) { toast(`Saldo insuficiente (R$ ${lvDef.upgradeCost.toLocaleString('pt-BR')}).`, 'danger'); return; }
    state.money -= lvDef.upgradeCost;
    const totalSec = Math.max(5, Math.round(lvDef.upgradeSec * getOpSpeedMultiplier()));
    state.buildQueue.push({ kind: 'field', id: fieldId, label: `${f.def.code} → Nv.${f.level + 1}`, targetLevel: f.level + 1, elapsed: 0, totalSec });
    Audio.playDispatch();
    toast(`⬆️ Evolução iniciada no ${f.def.code} → Nv.${f.level + 1}!`, 'info');
    if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
  }

  function buySupply(sId) {
    const s = Agro.SUPPLIES[sId];
    if (!s) return;
    const cost = Math.round(s.price * s.pack * getSupplyDiscount());
    if (state.money < cost) { toast(`Saldo insuficiente (R$ ${cost.toLocaleString('pt-BR')}).`, 'danger'); return; }
    state.money -= cost;
    state.inventory[sId] = (state.inventory[sId] || 0) + s.pack;
    Audio.playCash();
    toast(`🛒 +${s.pack} ${s.unit} de ${s.name}!`, 'success');
  }

  function buyFleetUpgrade(uId) {
    const u = Agro.FLEET_UPGRADES[uId];
    if (!u || state.fleetUpgrades.includes(uId)) return;
    if (state.money < u.price) { toast(`Saldo insuficiente!`, 'danger'); return; }
    state.money -= u.price;
    state.fleetUpgrades.push(uId);
    addXp(120);
    Audio.playCash();
    toast(`🚜 Adquirido: ${u.name}!`, 'success');
  }

  function sellGrain(cropId, pct) {
    const avail = state.silo[cropId] || 0;
    if (avail < 0.2) return;
    const qty = avail * (pct || 1);
    const coopBonus = 1 + (state.buildings.cooperativa || 0) * 0.05;
    const unitPrice = (state.marketPrices[cropId] || Agro.CROPS[cropId].marketBasePrice) * coopBonus;
    const rev = Math.round(qty * unitPrice);
    state.silo[cropId] = Math.max(0, avail - qty);
    state.money += rev;
    state.stats.totalRevenue += rev;
    Audio.playCash();
    emitPopup(7.8, 4.0, -4.5, `+R$ ${rev.toLocaleString('pt-BR')} 💰`, '#4ade80');
    progressDynamicMissions('sell_revenue', rev);
    toast(`💰 Vendido ${qty.toFixed(1)} de ${Agro.CROPS[cropId].shortName} por R$ ${rev.toLocaleString('pt-BR')}!`, 'success');
    checkMilestones();
  }

  function fulfillContract(contractId) {
    const idx = state.contracts.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    const c = state.contracts[idx];
    if ((state.silo[c.cropId] || 0) < c.qty) { toast('Estoque insuficiente no Silo.', 'warn'); return; }
    state.silo[c.cropId] -= c.qty;
    state.money += c.totalPay;
    state.stats.totalRevenue += c.totalPay;
    state.contracts.splice(idx, 1);
    Audio.playCash();
    emitPopup(0, 4.2, 7.2, `🤝 +R$ ${c.totalPay.toLocaleString('pt-BR')}`, '#fde047');
    addXp(95);
    progressDynamicMissions('sell_revenue', c.totalPay);
    progressDynamicMissions('contract_done', 1);
    toast(`🤝 Contrato concluído! +R$ ${c.totalPay.toLocaleString('pt-BR')} (+${c.bonusPct}% prêmio)!`, 'success');
    checkMilestones();
  }

  function takeLoan(amt) {
    if (state.loan + amt > 180000) { toast('Limite de Crédito Safra atingido.', 'warn'); return; }
    state.loan += amt; state.money += amt;
    Audio.playCash();
    toast(`Crédito Safra: +R$ ${amt.toLocaleString('pt-BR')}`, 'info');
  }

  function repayLoan(amt) {
    const pay = Math.min(amt, state.loan, state.money);
    if (pay <= 0) return;
    state.loan -= pay; state.money -= pay;
    Audio.playCash();
    toast(`Financiamento amortizado em R$ ${Math.round(pay).toLocaleString('pt-BR')}!`, 'success');
  }

  function checkMilestones() {
    MILESTONES.forEach((m) => {
      if (!state.completedMissions.includes(m.id) && m.check(state, world)) {
        state.completedMissions.push(m.id);
        state.money += m.reward;
        addXp(m.xp);
        Audio.playCash();
        toast(`🏆 MARCO DE CARREIRA: ${m.title} (+R$ ${m.reward.toLocaleString('pt-BR')} & +${m.xp} XP)`, 'success');
      }
    });
  }

  // ==========================================================================
  // Avanço Diário: Estações, Clima, Eventos Imersivos & Fenologia
  // ==========================================================================

  function advanceOneDay() {
    const prevSeason = Agro.getSeasonForDay(state.day).season.id;
    state.day += 1;
    const { season } = Agro.getSeasonForDay(state.day);

    if (season.id !== prevSeason) {
      toast(`${season.icon} NOVA ESTAÇÃO: ${season.name}! ${season.desc}`, 'success');
      emitPopup(0, 5.2, 0, `${season.icon} ${season.name}!`, '#fde047');
    }

    // Clima guiado pela estação real!
    state.weather = state.forecast.shift() || 'sol';
    const r = Math.random();
    const rainC = season.rainChance || 0.3;
    state.forecast.push(r < rainC ? 'chuva' : (r < rainC + 0.3 ? 'nublado' : 'sol'));

    if (state.loan > 0) state.loan += Math.round(state.loan * 0.004);
    if (state.contracts.length < 3) state.contracts = generateContracts(state.day);

    // Flutuação Bolsa
    Object.keys(state.marketPrices).forEach((cid) => {
      const c = Agro.CROPS[cid];
      const delta = (Math.random() - 0.48) * (c.marketMax - c.marketMin) * 0.18;
      const next = Math.max(c.marketMin, Math.min(c.marketMax, Math.round(state.marketPrices[cid] + delta)));
      state.marketTrend[cid] = next > state.marketPrices[cid] ? 1 : (next < state.marketPrices[cid] ? -1 : 0);
      state.marketPrices[cid] = next;
    });

    const labReduce = Math.max(0.45, 1.0 - ((state.buildings.laboratorio || 1) - 1) * 0.12);
    const seasonPestMult = season.pestMult || 1.0;
    let readyAlert = null;
    let healthAlert = null;

    world.fields.forEach((f) => {
      const s = f.soil;
      const rainGain = state.weather === 'chuva' ? 24 : 0;
      const evapBase = state.weather === 'sol' ? 7.5 : (state.weather === 'nublado' ? 3.5 : 0);
      const spdShield = 1.0 - Math.min(0.45, (s.residue / 100) * 0.45) - (f.level >= 3 ? 0.15 : 0);

      if (f.level >= 5) s.moisture = 62;
      else s.moisture = Math.max(14, Math.min(94, s.moisture + rainGain - evapBase * Math.max(0.25, spdShield)));

      if (s.limedVisual > 0) s.limedVisual = Math.max(0, s.limedVisual - (state.weather === 'chuva' ? 0.55 : 0.2));

      if (f.unlocked) {
        const wRate = (1.0 - (s.residue / 100) * 0.62) * (f.level >= 3 ? 0.7 : 1.0);
        s.weeds = Math.min(90, s.weeds + Math.random() * 2.2 * wRate);
      }

      if (f.cropId && f.growth < 1.0) {
        const crop = Agro.CROPS[f.cropId];
        let rate = 1.0 / crop.cycleDays;
        if (s.moisture < 24 && f.level < 5) { rate *= 0.52; f.waterHealth = Math.max(0.35, f.waterHealth - 0.08); }
        else if (s.moisture > 84 && f.level < 2) { rate *= 0.74; f.waterHealth = Math.max(0.45, f.waterHealth - 0.05); }
        else f.waterHealth = Math.min(1.0, f.waterHealth + 0.02);

        const prev = f.growth;
        f.growth = Math.min(1.0, f.growth + rate);
        if (prev < 0.99 && f.growth >= 0.99) {
          readyAlert = `${f.def.code}: ${crop.shortName} pronto para ${crop.isCoverCrop ? 'Dessecar' : 'Colher'}!`;
        }
        if (crop.isCoverCrop && s.compaction > 12) s.compaction = Math.max(12, s.compaction - 2.4);

        if (!crop.isCoverCrop && f.growth > 0.22 && f.growth < 0.85) {
          if (Math.random() < (state.weather === 'chuva' ? 0.13 : 0.035) * labReduce * seasonPestMult) {
            s.disease = Math.min(80, s.disease + 24);
            healthAlert = `⚠️ ${f.def.code}: Foco de ${crop.diseaseName}!`;
          }
          if (Math.random() < 0.055 * labReduce * seasonPestMult) {
            s.pests = Math.min(80, s.pests + 24);
            healthAlert = `⚠️ ${f.def.code}: Ataque de ${crop.pestName}!`;
          }
        }
      }
      f.dirtyVisual = true;
    });

    // Dispara Evento Narrativo Imersivo de Safra periodicamente (a cada 3 dias)!
    if (!state.activeEvent && state.day >= (state.nextEventDay || 2)) {
      state.activeEvent = Agro.rollFarmEvent(state, world);
      state.nextEventDay = state.day + 3;
      Audio.playDone();
    }

    if (readyAlert) toast(readyAlert, 'success');
    else if (healthAlert) toast(healthAlert, 'warn');
  }

  function setTimeScale(sc) { state.timeScale = sc; toast(`Velocidade: ${sc}x`, 'info'); }
  function skipOneDay() { Audio.playClick(); state.timeOfDay = 8.0; advanceOneDay(); if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true); }
  function setMapOverlay(mode) { state.mapOverlay = mode; world.fields.forEach((f) => { f.dirtyVisual = true; }); if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true); }

  // ==========================================================================
  // Loop Principal
  // ==========================================================================

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const simDt = dt * state.timeScale;
    state.timeOfDay += (24 / 26) * simDt;
    if (state.timeOfDay >= 24) {
      state.timeOfDay -= 24;
      advanceOneDay();
    }

    // Fila de Operações nos Talhões + Máquinas 3D
    for (let i = state.fieldOps.length - 1; i >= 0; i--) {
      const op = state.fieldOps[i];
      op.elapsed += dt * Math.min(4, state.timeScale);
      const prog = Math.min(1, op.elapsed / op.totalSec);
      const f = world.fields[op.fieldId];
      if (f.activeOp) f.activeOp.progress = prog;
      f.dirtyVisual = true;

      const unit = activeMachineMeshes[op.fieldId];
      if (unit) {
        const pose = Machines.computeFieldPathPose(f, prog);
        unit.mesh.position.set(pose.x, 0.08, pose.z);
        unit.mesh.rotation.y = pose.rotY;
        unit.spinParts.forEach((sp) => { sp.rotation.x += dt * 7; });
        if (pose.working && Math.random() < 0.45) particles.emit(pose.x, 0.5, pose.z, unit.particleColor);
      }

      if (prog >= 1) {
        state.fieldOps.splice(i, 1);
        completeFieldOp(op);
      }
    }

    // Fila de Construções / Evoluções
    for (let i = state.buildQueue.length - 1; i >= 0; i--) {
      const q = state.buildQueue[i];
      q.elapsed += dt * Math.min(4, state.timeScale);
      if (q.elapsed >= q.totalSec) {
        state.buildQueue.splice(i, 1);
        if (q.kind === 'building') {
          state.buildings[q.id] = q.targetLevel;
          world.updateBuildingVisual(world.buildingVisuals[q.id], q.targetLevel);
          syncParkedTractors();
          const bp = Agro.BUILDINGS[q.id].pos;
          emitPopup(bp.x, 3.8, bp.z, `🏗️ Nv.${q.targetLevel}!`, '#fde047');
          toast(`🏗️ ${Agro.BUILDINGS[q.id].name} chegou ao Nível ${q.targetLevel}!`, 'success');
        } else if (q.kind === 'field') {
          const f = world.fields[q.id];
          f.level = q.targetLevel;
          f.dirtyVisual = true;
          emitPopup(f.cx, 2.6, f.cz, `🌟 ${f.def.code} Nv.${f.level}!`, '#fde047');
          toast(`🌟 ${f.def.code} evoluiu para ${Agro.FIELD_LEVELS[f.level].name}!`, 'success');
        }
        addXp(75);
        progressDynamicMissions('upgrade_any', 1);
        Audio.playDone();
        checkMilestones();
        if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(true);
      }
    }

    // Pivôs Nv.5 + balanço suave do vento nas culturas 3D!
    const windSway = Math.sin(now * 0.0018) * 0.018;
    world.fields.forEach((f, idx) => {
      if (f.level >= 5 && f.visual.pivotGroup) f.visual.pivotGroup.rotation.y += dt * 0.28;
      if (f.cropId && f.visual.cropInstanced) {
        f.visual.cropInstanced.rotation.z = windSway * (idx % 2 === 0 ? 1 : -1);
      }
      if (f.dirtyVisual) {
        const isSel = state.selected && state.selected.kind === 'field' && state.selected.id === f.def.id;
        world.updateFieldVisual(f, state.mapOverlay, isSel, state.buildings.laboratorio || 1, state.day, state.xp);
      }
    });

    const curSeasonId = Agro.getSeasonForDay(state.day).season.id;
    world.updateAtmosphere(state.timeOfDay, state.weather, curSeasonId, dt);
    Audio.updateRain(state.weather === 'chuva' ? 1 : 0);
    particles.update(dt);

    // Câmera Orbital Suave
    camTarget.lerp(camGoalTarget, Math.min(1, dt * 6));
    camDist += (camGoalDist - camDist) * Math.min(1, dt * 6);
    camera.position.set(
      camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      Math.sin(camPitch) * camDist,
      camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist
    );
    camera.lookAt(camTarget);

    renderer.render(scene, camera);
    if (window.SafraSim.UI && window.SafraSim.UI.updateFloatingLabels) {
      window.SafraSim.UI.updateFloatingLabels(camera);
    }

    uiAccum += dt;
    if (uiAccum >= 0.16) {
      uiAccum = 0;
      if (window.SafraSim.UI) window.SafraSim.UI.updateHUD(false);
    }

    saveAccum += dt;
    if (saveAccum >= 10) {
      saveAccum = 0;
      saveGame(true);
    }
  }

  // ==========================================================================
  // Save / Load (retrocompatível)
  // ==========================================================================

  function saveGame(silent) {
    try {
      const payload = {
        state,
        fields: world.fields.map((f) => ({
          unlocked: f.unlocked, level: f.level, soil: f.soil,
          cropId: f.cropId, lastCropId: f.lastCropId, growth: f.growth,
          plantQuality: f.plantQuality, waterHealth: f.waterHealth,
          usedFert: f.usedFert, usedInoculant: f.usedInoculant, activeOp: f.activeOp
        }))
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      if (!silent) toast('Fazenda salva!', 'success');
    } catch (e) {}
  }

  function loadGame(silent) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !data.state || !data.fields) return false;
      const fresh = createInitialState();
      state = Object.assign(fresh, data.state);
      state.inventory = Object.assign(fresh.inventory, data.state.inventory || {});
      state.silo = Object.assign(fresh.silo, data.state.silo || {});
      state.buildings = Object.assign(fresh.buildings, data.state.buildings || {});
      state.plantForm = Object.assign(fresh.plantForm, data.state.plantForm || {});
      if (!Array.isArray(state.harvestHistory)) state.harvestHistory = [];
      if (!Array.isArray(state.activeMissions)) state.activeMissions = [];
      data.fields.forEach((fd, i) => {
        if (world.fields[i]) Object.assign(world.fields[i], fd, { dirtyVisual: true });
      });
      if (!silent) toast('Fazenda carregada!', 'info');
      return true;
    } catch (e) { return false; }
  }

  function resetGame() {
    localStorage.removeItem(SAVE_KEY);
    window.location.reload();
  }

  const api = {
    getState: () => state,
    getWorld: () => world,
    getMilestones: () => MILESTONES,
    getMaxTractors,
    getMaxBuildSlots,
    getSiloCapacity,
    getSiloUsed,
    getSupplyDiscount,
    getOpSpeedMultiplier,
    selectTarget,
    setInspectorTab,
    setCameraPreset,
    dispatchPlanting,
    dispatchSoilOp,
    dispatchHarvest,
    harvestAllReady,
    claimMission,
    rerollMission,
    resolveFarmEvent,
    startBuildingUpgrade,
    buyField,
    startFieldUpgrade,
    buySupply,
    buyFleetUpgrade,
    sellGrain,
    fulfillContract,
    takeLoan,
    repayLoan,
    setTimeScale,
    skipOneDay,
    setMapOverlay,
    saveGame,
    resetGame
  };

  return { init, api };
})();
