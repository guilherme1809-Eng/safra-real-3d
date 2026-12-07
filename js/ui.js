// ============================================================================
// SAFRA REAL 3D (Travian Edition 2.0) - UX/UI Polida, Abas, Missões Infinitas & Eventos
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.UI = (function () {
  const Agro = window.SafraSim.Agronomy;
  const Audio = window.SafraSim.Audio;

  let game = null;
  let currentModal = null;
  let activeMobileSheet = null; // 'left' | 'right' | null
  let floatingNodes = {};
  let lastInspectorSig = '';
  let lastMissionsSig = '';
  let lastEventId = '';
  const projVec = new THREE.Vector3();

  const $ = (id) => document.getElementById(id);
  const fmtMoney = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const fmtSec = (s) => {
    const sec = Math.max(0, Math.ceil(s));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  };
  const weatherIcon = (w) => w === 'chuva' ? '🌧️' : (w === 'nublado' ? '⛅' : '☀️');

  function init(api) {
    game = api;

    $('btn-cam-farm').addEventListener('click', () => game.setCameraPreset('farm'));
    $('btn-cam-hub').addEventListener('click', () => game.setCameraPreset('hub'));
    $('btn-harvest-all').addEventListener('click', () => { Audio.init(); game.harvestAllReady(); });

    document.querySelectorAll('[data-speed]').forEach((b) => {
      b.addEventListener('click', () => { Audio.init(); game.setTimeScale(Number(b.dataset.speed)); updateHUD(true); });
    });
    $('btn-skip-day').addEventListener('click', () => { Audio.init(); game.skipOneDay(); });

    $('btn-mute').addEventListener('click', () => {
      Audio.init();
      $('btn-mute').textContent = Audio.toggleMute() ? '🔇' : '🔊';
    });
    $('btn-save').addEventListener('click', () => game.saveGame(false));
    $('btn-reset').addEventListener('click', () => {
      if (confirm('Reiniciar a fazenda do zero?')) game.resetGame();
    });

    document.querySelectorAll('.ov-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.ov-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        game.setMapOverlay(b.dataset.ov);
      });
    });

    document.querySelectorAll('.dock-btn[data-modal]').forEach((b) => {
      b.addEventListener('click', () => { Audio.init(); closeMobileSheets(); openModal(b.dataset.modal); });
    });
    $('modal-close').addEventListener('click', closeModal);
    $('modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('modal-backdrop')) closeModal();
    });

    // Controles Mobile (Bottom Sheets deslizáveis)
    $('btn-mob-left').addEventListener('click', () => {
      Audio.init();
      toggleMobileSheet('left');
    });
    $('btn-mob-right').addEventListener('click', () => {
      Audio.init();
      toggleMobileSheet('right');
    });
    document.querySelectorAll('[data-close-sheets]').forEach((b) => {
      b.addEventListener('click', closeMobileSheets);
    });
    $('btn-mob-cam-farm').addEventListener('click', () => { game.setCameraPreset('farm'); closeMobileSheets(); });
    $('btn-mob-cam-hub').addEventListener('click', () => { game.setCameraPreset('hub'); closeMobileSheets(); });
    $('btn-mob-save').addEventListener('click', () => game.saveGame(false));
    $('btn-mob-reset').addEventListener('click', () => {
      if (confirm('Reiniciar a fazenda do zero?')) game.resetGame();
    });

    buildFloatingLabels();
    updateHUD(true);
  }

  function isMobileView() {
    return window.innerWidth <= 960;
  }

  function openMobileSheet(side) {
    if (!isMobileView()) return;
    activeMobileSheet = side;
    $('left-panel').classList.toggle('sheet-open', side === 'left');
    $('inspector-panel').classList.toggle('sheet-open', side === 'right');
    $('btn-mob-left').classList.toggle('sheet-active', side === 'left');
    $('btn-mob-right').classList.toggle('sheet-active', side === 'right');
  }

  function closeMobileSheets() {
    activeMobileSheet = null;
    $('left-panel').classList.remove('sheet-open');
    $('inspector-panel').classList.remove('sheet-open');
    $('btn-mob-left').classList.remove('sheet-active');
    $('btn-mob-right').classList.remove('sheet-active');
  }

  function toggleMobileSheet(side) {
    if (activeMobileSheet === side) closeMobileSheets();
    else openMobileSheet(side);
  }

  function buildFloatingLabels() {
    const container = $('floating-labels');
    container.innerHTML = '';
    floatingNodes = {};

    game.getWorld().fields.forEach((f) => {
      const el = document.createElement('div');
      el.className = 'fl-tag';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        Audio.init();
        game.selectTarget('field', f.def.id, false, true);
      });
      container.appendChild(el);
      floatingNodes['field_' + f.def.id] = { el, kind: 'field', id: f.def.id };
    });

    Object.values(Agro.BUILDINGS).forEach((b) => {
      const el = document.createElement('div');
      el.className = 'fl-tag bldg';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        Audio.init();
        game.selectTarget('building', b.id, false, true);
      });
      container.appendChild(el);
      floatingNodes['bldg_' + b.id] = { el, kind: 'building', id: b.id };
    });
  }

  /**
   * Pop-up 3D animado que sobe sobre talhões/prédios (+sc, +R$, +XP!)
   */
  function spawnFloatText(camera, wx, wy, wz, text, color) {
    const layer = $('float-popups');
    if (!layer || !camera) return;
    projVec.set(wx, wy, wz).project(camera);
    if (projVec.z > 1) return;
    const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'float-pop';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.color = color || '#4ade80';
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1900);
  }

  function updateFloatingLabels(camera) {
    if (!game) return;
    const s = game.getState();
    const w = game.getWorld();
    const W = window.innerWidth, H = window.innerHeight;

    w.fields.forEach((f) => {
      const node = floatingNodes['field_' + f.def.id];
      if (!node) return;
      projVec.set(f.cx, 1.9, f.cz).project(camera);
      if (projVec.z > 1) { node.el.style.display = 'none'; return; }
      node.el.style.display = 'block';
      node.el.style.left = ((projVec.x * 0.5 + 0.5) * W) + 'px';
      node.el.style.top = ((-projVec.y * 0.5 + 0.5) * H) + 'px';

      const isSel = s.selected && s.selected.kind === 'field' && s.selected.id === f.def.id;
      let cls = 'fl-tag', txt = '';
      if (!f.unlocked) {
        cls += ' locked';
        txt = `${f.def.code} 🔒 ${fmtMoney(f.def.buyPrice)}`;
      } else if (f.activeOp) {
        txt = `${f.def.code} 🚜 ${Math.round(f.activeOp.progress * 100)}%`;
      } else if (f.cropId) {
        const crop = Agro.CROPS[f.cropId];
        if (f.growth >= 0.99) {
          cls += ' ready';
          txt = `${f.def.code} ${crop.isCoverCrop ? '🌿 DESSECAR!' : '🌾 COLHER!'}`;
        } else {
          const stg = Agro.getPhenologyStage(f.cropId, f.growth);
          if (f.soil.disease > 18 || f.soil.pests > 18) cls += ' alert';
          txt = `${f.def.code}•Nv${f.level} ${crop.icon} ${stg.code} ${Math.round(f.growth * 100)}%`;
        }
      } else {
        if (f.soil.ph < 5.5) cls += ' alert';
        txt = `${f.def.code}•Nv${f.level} ${f.soil.ph < 5.5 ? '⚠️ pH ' + f.soil.ph.toFixed(1) : '🌱 Plantar'}`;
      }
      if (isSel) cls += ' selected';
      if (node.el.className !== cls) node.el.className = cls;
      if (node.el.textContent !== txt) node.el.textContent = txt;
    });

    Object.values(Agro.BUILDINGS).forEach((b) => {
      const node = floatingNodes['bldg_' + b.id];
      if (!node) return;
      projVec.set(b.pos.x, 3.6, b.pos.z).project(camera);
      if (projVec.z > 1) { node.el.style.display = 'none'; return; }
      node.el.style.display = 'block';
      node.el.style.left = ((projVec.x * 0.5 + 0.5) * W) + 'px';
      node.el.style.top = ((-projVec.y * 0.5 + 0.5) * H) + 'px';

      const lv = s.buildings[b.id] || 0;
      const isSel = s.selected && s.selected.kind === 'building' && s.selected.id === b.id;
      const cls = 'fl-tag bldg' + (isSel ? ' selected' : '');
      const txt = `${b.icon} ${lv > 0 ? 'Nv.' + lv : 'Construir'}`;
      if (node.el.className !== cls) node.el.className = cls;
      if (node.el.textContent !== txt) node.el.textContent = txt;
    });
  }

  function toast(msg, type) {
    const c = $('toast-container');
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3500);
  }

  function updateHUD(force) {
    if (!game) return;
    const s = game.getState();
    const w = game.getWorld();

    // 1. Barra Superior (Patente + XP + Estação + Recursos)
    const rk = Agro.getRankForXp(s.xp || 0);
    $('hud-rank').textContent = `⭐ Nv.${rk.cur.level} ${rk.cur.title}${rk.cur.bonusPct > 0 ? ' (+' + rk.cur.bonusPct + '%)' : ''}`;
    const xpPct = rk.next ? Math.min(100, ((s.xp - rk.cur.xp) / (rk.next.xp - rk.cur.xp)) * 100) : 100;
    $('hud-xp-fill').style.width = xpPct + '%';

    $('hud-money').textContent = fmtMoney(s.money);
    const maxT = game.getMaxTractors();
    $('hud-tractors').textContent = `${Math.max(0, maxT - s.fieldOps.length)}/${maxT} Livres`;
    $('hud-silo').textContent = `${Math.round(game.getSiloUsed())} / ${game.getSiloCapacity()} sc`;

    const si = Agro.getSeasonForDay(s.day);
    $('hud-season-sub').textContent = `ESTAÇÃO • DIA ${si.dayInSeason}/${si.season.days}`;
    $('hud-season').textContent = `${si.season.icon} ${si.season.name}`;
    $('hud-season-pill').title = si.season.desc;
    $('hud-weather').textContent = `Dia ${s.day} • ${weatherIcon(s.weather)} → ${s.forecast.map(weatherIcon).join('')}`;

    // Botão rápido "Colher Prontos" aparece quando houver talhões maduros!
    const readyCnt = w.fields.filter((f) => f.unlocked && !f.activeOp && f.cropId && f.growth >= 0.99).length;
    const hBtn = $('btn-harvest-all');
    if (readyCnt > 0) {
      hBtn.style.display = 'inline-block';
      hBtn.textContent = `🌾 Colher (${readyCnt})`;
    } else {
      hBtn.style.display = 'none';
    }

    document.querySelectorAll('[data-speed]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.speed) === s.timeScale);
    });

    // 2. Missões Renováveis no HUD Esquerdo!
    renderHudMissions(s, force);

    // 3. Filas Ativas
    const totalQ = s.fieldOps.length + s.buildQueue.length;
    $('queue-count-badge').textContent = `${totalQ}`;
    const qEl = $('queues-list');
    if (totalQ === 0) {
      qEl.innerHTML = `<div class="empty-hint">Tratores estacionados no pátio!</div>`;
    } else {
      let qHtml = '';
      s.fieldOps.forEach((op) => {
        const f = w.fields[op.fieldId];
        const pct = Math.min(100, (op.elapsed / op.totalSec) * 100);
        qHtml += `
          <div class="q-item">
            <div class="q-top"><span>🚜 ${f.def.code} • ${op.label}</span><span>${fmtSec(op.totalSec - op.elapsed)}</span></div>
            <div class="bar"><div class="fill" style="width:${pct}%"></div></div>
          </div>
        `;
      });
      s.buildQueue.forEach((bq) => {
        const pct = Math.min(100, (bq.elapsed / bq.totalSec) * 100);
        qHtml += `
          <div class="q-item build">
            <div class="q-top"><span>🏗️ ${bq.label}</span><span>${fmtSec(bq.totalSec - bq.elapsed)}</span></div>
            <div class="bar"><div class="fill gold" style="width:${pct}%"></div></div>
          </div>
        `;
      });
      qEl.innerHTML = qHtml;
    }

    // 4. Lista rápida de Talhões
    $('fields-quick-list').innerHTML = w.fields.map((f) => {
      const active = s.selected && s.selected.kind === 'field' && s.selected.id === f.def.id;
      let stHtml = '';
      if (!f.unlocked) stHtml = `<span class="badge gold">🔒 ${fmtMoney(f.def.buyPrice)}</span>`;
      else if (f.activeOp) stHtml = `<span class="badge">${Math.round(f.activeOp.progress * 100)}%</span>`;
      else if (f.cropId) {
        const c = Agro.CROPS[f.cropId];
        stHtml = f.growth >= 0.99
          ? `<span class="badge gold">${c.isCoverCrop ? 'Dessecar' : 'Colher!'}</span>`
          : `<span class="badge green">${c.icon} ${Math.round(f.growth * 100)}%</span>`;
      } else {
        stHtml = `<span class="badge">Livre</span>`;
      }
      return `
        <div class="fq-row ${active ? 'active' : ''}" data-fq="${f.def.id}">
          <div><b>${f.def.code}</b>${f.unlocked ? `•Nv${f.level}` : ''} <span class="fq-sub">(${f.def.ha}ha)</span></div>
          ${stHtml}
        </div>
      `;
    }).join('');
    $('fields-quick-list').querySelectorAll('[data-fq]').forEach((row) => {
      row.addEventListener('click', () => game.selectTarget('field', Number(row.dataset.fq), true, true));
    });

    // 5. Card de Evento Narrativo Imersivo
    renderEventCard(s);

    // 6. Inspector Direito (com abas limpas!)
    renderInspector(force);
  }

  function renderHudMissions(s, force) {
    $('missions-done-badge').textContent = `${s.missionsCompletedCount || 0} feitas`;
    const hasClaimable = s.activeMissions.some((m) => m.progress >= m.target);
    const mobLeftBtn = $('btn-mob-left');
    if (mobLeftBtn) {
      mobLeftBtn.style.borderColor = hasClaimable ? '#eab308' : '';
      mobLeftBtn.style.boxShadow = hasClaimable ? '0 0 12px rgba(234,179,8,0.65)' : '';
    }
    const sig = JSON.stringify(s.activeMissions.map((m) => [m.id, m.progress, m.target]));
    if (!force && sig === lastMissionsSig) return;
    lastMissionsSig = sig;

    const list = $('hud-missions-list');
    list.innerHTML = s.activeMissions.map((m) => {
      const ready = m.progress >= m.target;
      const pct = Math.min(100, (m.progress / m.target) * 100);
      return `
        <div class="mh-card ${ready ? 'ready' : ''}">
          <div class="mh-top">
            <span>${m.icon || '🎯'} ${m.title}</span>
            ${!ready ? `<button class="btn-reroll" data-reroll="${m.id}" title="Trocar por outra missão">🔄</button>` : ''}
          </div>
          <div class="mh-desc">${m.desc}</div>
          <div class="bar"><div class="fill ${ready ? 'gold' : 'blue'}" style="width:${pct}%"></div></div>
          <div class="mh-foot">
            <span style="font-size:10px;color:#9eb7a9;">${m.progress}/${m.target} • +${m.xp} XP</span>
            ${ready
              ? `<button class="btn-claim" data-claim="${m.id}">🎁 Resgatar ${fmtMoney(m.reward)}</button>`
              : `<span style="font-size:10.5px;color:#4ade80;font-weight:700;">${fmtMoney(m.reward)}</span>`
            }
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('[data-claim]').forEach((b) => b.addEventListener('click', () => game.claimMission(b.dataset.claim)));
    list.querySelectorAll('[data-reroll]').forEach((b) => b.addEventListener('click', () => game.rerollMission(b.dataset.reroll)));
  }

  function renderEventCard(s) {
    const card = $('event-card');
    const ev = s.activeEvent;
    if (!ev) {
      if (lastEventId !== '') { card.style.display = 'none'; lastEventId = ''; }
      return;
    }
    if (lastEventId === ev.id) return;
    lastEventId = ev.id;
    card.style.display = 'block';
    card.innerHTML = `
      <div class="ev-head">
        <div class="ev-icon">${ev.icon}</div>
        <div>
          <div class="ev-speaker">${ev.speaker}</div>
          <div class="ev-title">${ev.title}</div>
        </div>
      </div>
      <div class="ev-text">${ev.text}</div>
      <div class="ev-actions">
        ${ev.choices.map((ch) => `<button class="ev-btn ${ch.style || ''}" data-ev-ch="${ch.id}">${ch.label}</button>`).join('')}
      </div>
    `;
    card.querySelectorAll('[data-ev-ch]').forEach((b) => {
      b.addEventListener('click', () => game.resolveFarmEvent(b.dataset.evCh));
    });
  }

  function renderInspector(force) {
    const s = game.getState();
    const w = game.getWorld();
    const sel = s.selected || { kind: 'field', id: 0 };

    if (sel.kind === 'building') {
      const b = Agro.BUILDINGS[sel.id];
      const lv = s.buildings[b.id] || 0;
      const inQ = s.buildQueue.some((q) => q.kind === 'building' && q.id === b.id);
      const sig = `b_${b.id}_${lv}_${inQ}_${Math.floor(s.money / 500)}`;
      if (!force && sig === lastInspectorSig) return;
      lastInspectorSig = sig;

      const cost = Agro.getBuildingUpgradeCost(b.id, lv);
      const timeSec = Agro.getBuildingUpgradeTime(b.id, lv, s.buildings.sede || 1);
      const maxed = lv >= b.maxLevel;

      $('inspector-content').innerHTML = `
        <div class="insp-title">
          <h3>${b.icon} ${b.name}</h3>
          <span class="badge gold">Nv. ${lv}/${b.maxLevel}</span>
        </div>
        <div class="box-section">
          <p style="margin:0 0 8px;font-size:12px;color:#b8ccc0;line-height:1.45;">${b.desc}</p>
          <div class="preview-box">
            <div><b>Atual:</b> ${b.effectText(lv)}</div>
            ${!maxed ? `<div style="margin-top:4px;color:#86efac;"><b>Próximo (Nv.${lv + 1}):</b> ${b.effectText(lv + 1)}</div>` : ''}
          </div>
          ${maxed
            ? `<button class="btn-big" disabled>Nível Máximo!</button>`
            : `<button class="btn-big gold" id="btn-up-bldg" ${inQ ? 'disabled' : ''}>
                ${inQ ? '🏗️ Obra em Andamento...' : `🏗️ ${lv === 0 ? 'Construir' : 'Evoluir Nv.' + (lv + 1)} (${fmtMoney(cost)} • ${timeSec}s)`}
              </button>`
          }
        </div>
        <button class="btn-act" id="btn-open-hub-all" style="width:100%;text-align:center;">Ver Todos os Prédios da Sede</button>
      `;
      if ($('btn-up-bldg')) $('btn-up-bldg').addEventListener('click', () => game.startBuildingUpgrade(b.id));
      $('btn-open-hub-all').addEventListener('click', () => openModal('hub'));
      return;
    }

    const f = w.fields[sel.id] || w.fields[0];
    const pf = s.plantForm;
    const tab = s.inspectorTab || 'plant';
    const inUp = s.buildQueue.some((q) => q.kind === 'field' && q.id === f.def.id);
    const sig = `f_${f.def.id}_${tab}_${f.unlocked}_${f.level}_${f.cropId}_${Math.round(f.growth * 100)}_${!!f.activeOp}_${inUp}_${pf.cropId}_${pf.modeId}_${pf.useFert}_${pf.useInoc}_${Math.round(f.soil.ph * 10)}_${Math.round(f.soil.n)}_${Math.round(f.soil.compaction)}_${Math.round(f.soil.weeds)}_${Math.round(f.soil.disease)}_${Math.round(f.soil.pests)}_${s.day}`;
    if (!force && sig === lastInspectorSig) return;
    lastInspectorSig = sig;

    if (!f.unlocked) {
      $('inspector-content').innerHTML = `
        <div class="insp-title">
          <h3>🔒 ${f.def.name}</h3>
          <span class="badge gold">${f.def.ha} ha</span>
        </div>
        <div class="box-section">
          <p style="margin:0 0 10px;font-size:12px;color:#b8ccc0;line-height:1.45;">${f.def.profile}</p>
          <div class="soil-mini-grid">
            <div class="sm-cell"><span>pH Inicial</span><b>${f.soil.ph.toFixed(1)}</b></div>
            <div class="sm-cell"><span>Compactação</span><b>${Math.round(f.soil.compaction)}%</b></div>
            <div class="sm-cell"><span>Palhada</span><b>${Math.round(f.soil.residue)}%</b></div>
          </div>
          <button class="btn-big gold" id="btn-buy-field-now">Comprar Talhão (${fmtMoney(f.def.buyPrice)})</button>
        </div>
      `;
      $('btn-buy-field-now').addEventListener('click', () => game.buyField(f.def.id));
      return;
    }

    const diag = Agro.diagnoseField(f);
    const lvDef = Agro.FIELD_LEVELS[f.level];
    const nextLv = Agro.FIELD_LEVELS[f.level + 1];
    const { season } = Agro.getSeasonForDay(s.day);

    // Conteúdo da aba ativa (Plantar | Manejo | Evoluir)
    let tabBodyHtml = '';

    if (tab === 'plant') {
      if (f.activeOp) {
        tabBodyHtml = `
          <div class="box-section">
            <div class="box-title">🚜 Operação em Andamento</div>
            <div style="font-size:12px;margin-bottom:6px;">Trator trabalhando nas fileiras do talhão...</div>
            <div class="bar"><div class="fill" style="width:${Math.round(f.activeOp.progress * 100)}%"></div></div>
          </div>
        `;
      } else if (!f.cropId) {
        const crop = Agro.CROPS[pf.cropId];
        const mode = Agro.PLANT_MODES[pf.modeId];
        const vacBonus = (s.buildings.garagem || 1) >= 3 ? 0.05 : 0;
        const qual = Math.min(1.0, mode.qualityBase + vacBonus);
        const est = Agro.estimateYield(f, pf.cropId, qual, s.buildings.laboratorio || 1, pf.useFert, pf.useInoc, s.day, s.xp);
        const disc = game.getSupplyDiscount();
        const fertSave = f.level >= 4 ? 0.8 : 1.0;
        const fertKg = (pf.useFert && crop.fertNeedPerHa > 0) ? Math.round(crop.fertNeedPerHa * f.def.ha * fertSave) : 0;
        const missFert = Math.max(0, fertKg - (s.inventory.adubo_npk || 0));
        const cashCost = Math.round(crop.seedCostHa * f.def.ha * disc)
          + ((pf.useInoc && !crop.isCoverCrop) ? Math.round(95 * f.def.ha) : 0)
          + Math.ceil(missFert * Agro.SUPPLIES.adubo_npk.price * disc);
        const estRev = Math.round(est.totalSc * (s.marketPrices[pf.cropId] || 0) * (1 + (s.buildings.cooperativa || 0) * 0.05));
        const timeSec = Math.max(5, Math.round((7 + f.def.ha * 1.35) * mode.timeMult * game.getOpSpeedMultiplier()));
        const unit = crop.unitLabel || 'sc';

        tabBodyHtml = `
          <div class="box-section">
            <div class="box-title">
              <span>🌱 Escolha a Cultura</span>
              <span style="color:#fde047;font-size:10px;">★ = Bônus ${season.name}</span>
            </div>
            <div class="crop-picker">
              ${Object.values(Agro.CROPS).map((c) => {
                const isFav = season.bonusCrops.includes(c.id);
                return `
                  <button class="crop-btn ${pf.cropId === c.id ? 'active' : ''}" data-pick-crop="${c.id}">
                    ${isFav ? `<span class="season-star">★+${season.bonusPct}%</span>` : ''}
                    <span class="ico">${c.icon}</span>${c.shortName}
                  </button>
                `;
              }).join('')}
            </div>

            <div style="font-size:10.5px;color:#9eb7a9;margin-bottom:4px;">Velocidade da Plantadeira (Singulação):</div>
            <div class="mode-picker">
              ${Object.values(Agro.PLANT_MODES).map((m) => `
                <button class="mode-btn ${pf.modeId === m.id ? 'active' : ''}" data-pick-mode="${m.id}" title="${m.desc}">
                  ${m.id === 'precisao' ? '🎯 Precisão' : (m.id === 'padrao' ? '⚖️ Padrão' : '⚡ Rápido')}<br/>
                  <small>${Math.round(Math.min(1, m.qualityBase + vacBonus) * 100)}%</small>
                </button>
              `).join('')}
            </div>

            <div class="check-row">
              ${crop.fertNeedPerHa > 0 ? `<label><input type="checkbox" id="chk-pf-fert" ${pf.useFert ? 'checked' : ''}/> Adubo NPK (${fertKg}kg)</label>` : ''}
              ${!crop.isCoverCrop ? `<label><input type="checkbox" id="chk-pf-inoc" ${pf.useInoc ? 'checked' : ''}/> Inoculante/TS</label>` : ''}
            </div>

            <div class="preview-box">
              ${crop.isCoverCrop
                ? `<div><b>Adubação Verde SPD:</b> Descompacta raízes e vira +82% palhada ao dessecar!</div>`
                : `<div><b>Previsão:</b> ${est.totalSc.toFixed(0)} ${unit} (${est.scPerHa.toFixed(1)} ${unit}/ha) ≈ <b style="color:#4ade80;">${fmtMoney(estRev)}</b></div>`
              }
              <div style="font-size:10px;color:#9eb7a9;margin-top:2px;">Ciclo: ${crop.cycleDays} dias • ${crop.tip}</div>
              <div class="preview-tags">
                ${est.breakdown.slice(0, 4).map((b) => `<span class="ptag ${b.ok ? '' : 'bad'}">${b.ok ? '✓' : '!'} ${b.text}</span>`).join('')}
              </div>
            </div>

            <button class="btn-big" id="btn-dispatch-plant">
              🚜 Plantar ${crop.shortName} (${fmtMoney(cashCost)} • ${timeSec}s)
            </button>
          </div>
        `;
      } else {
        const crop = Agro.CROPS[f.cropId];
        const stg = Agro.getPhenologyStage(f.cropId, f.growth);
        const est = Agro.estimateYield(f, f.cropId, f.plantQuality, s.buildings.laboratorio || 1, f.usedFert, f.usedInoculant, s.day, s.xp);
        const ready = f.growth >= 0.99;
        const unit = crop.unitLabel || 'sc';

        tabBodyHtml = `
          <div class="box-section">
            <div class="box-title">
              <span>${crop.icon} ${crop.name}</span>
              <span class="badge ${ready ? 'gold' : 'green'}">${stg.code}</span>
            </div>
            <div style="font-size:11.5px;margin-bottom:5px;">Estádio: <b>${stg.name}</b> (${Math.round(f.growth * 100)}%)</div>
            <div class="bar" style="margin-bottom:9px;"><div class="fill ${ready ? 'gold' : ''}" style="width:${Math.round(f.growth * 100)}%"></div></div>
            <div class="preview-box">
              <div><b>Singulação do Plantio:</b> ${Math.round(f.plantQuality * 100)}%</div>
              ${crop.isCoverCrop
                ? `<div><b>Função:</b> Descompactando o solo! Ao chegar em 100%, desseque para gerar +82% de palhada SPD.</div>`
                : `<div><b>Colheita Estimada:</b> <b style="color:#4ade80;">${est.totalSc.toFixed(1)} ${unit}</b> (${est.scPerHa.toFixed(1)} ${unit}/ha)</div>`
              }
            </div>
            ${ready
              ? `<button class="btn-big gold" id="btn-dispatch-harvest">${crop.isCoverCrop ? '🌿 Dessecar -> Palhada SPD' : '🌾 Colher Agora!'}</button>`
              : `<div style="font-size:11px;color:#9eb7a9;text-align:center;">Use <b>10x</b> ou <b>+1 Dia</b> no topo para avançar o ciclo!</div>`
            }
          </div>
        `;
      }
    } else if (tab === 'soil') {
      tabBodyHtml = `
        <div class="soil-mini-grid">
          <div class="sm-cell"><span>pH Solo</span><b style="color:${f.soil.ph < 5.6 ? '#f87171' : '#4ade80'}">${f.soil.ph.toFixed(2)}</b></div>
          <div class="sm-cell"><span>N / P / K</span><b>${Math.round(f.soil.n)}/${Math.round(f.soil.p)}/${Math.round(f.soil.k)}</b></div>
          <div class="sm-cell"><span>Umidade</span><b style="color:#7dd3fc">${Math.round(f.soil.moisture)}%</b></div>
          <div class="sm-cell"><span>Compact.</span><b style="color:${f.soil.compaction > 50 ? '#f87171' : '#e2e8f0'}">${Math.round(f.soil.compaction)}%</b></div>
          <div class="sm-cell"><span>Palhada</span><b style="color:#fde047">${Math.round(f.soil.residue)}%</b></div>
          <div class="sm-cell"><span>Dan/Prg/Doç</span><b>${Math.round(f.soil.weeds)}/${Math.round(f.soil.pests)}/${Math.round(f.soil.disease)}</b></div>
        </div>
        <div class="box-section">
          <div class="box-title">🛠️ Ações Agronômicas (1 Clique)</div>
          <div class="soil-actions-grid">
            <button class="btn-act ${f.soil.ph < 5.6 ? 'urgent' : ''}" data-soil-op="lime">🪨 Calagem (+pH)</button>
            <button class="btn-act ${f.soil.compaction > 52 ? 'urgent' : ''}" data-soil-op="subsoil">⚙️ Subsolador</button>
            <button class="btn-act ${(f.cropId === 'milho' && f.soil.n < 62) ? 'urgent' : ''}" data-soil-op="fert">💧 Ureia Cobert.</button>
            <button class="btn-act ${f.soil.weeds > 32 ? 'urgent' : ''}" data-soil-op="spray" data-sp="herbicida">🌿 Herbicida</button>
            <button class="btn-act ${f.soil.disease > 18 ? 'urgent' : ''}" data-soil-op="spray" data-sp="fungicida">🧪 Fungicida</button>
            <button class="btn-act ${f.soil.pests > 18 ? 'urgent' : ''}" data-soil-op="spray" data-sp="inseticida">🐛 Inseticida</button>
          </div>
        </div>
      `;
    } else {
      tabBodyHtml = `
        <div class="box-section">
          <div class="box-title">
            <span>⬆️ Evolução Travian do Talhão</span>
            <span>+${Math.round((lvDef.bonus - 1) * 100)}% prod.</span>
          </div>
          <div class="preview-box">
            <div><b>Atual:</b> ${lvDef.name}</div>
            <div style="color:#9eb7a9;margin-top:3px;">${lvDef.desc}</div>
            ${nextLv
              ? `<div style="margin-top:8px;color:#86efac;"><b>Próximo (Nv.${f.level + 1}):</b> ${nextLv.name}<br/><small>${nextLv.desc}</small></div>`
              : `<div style="margin-top:8px;color:#fde047;">🌟 Nível Máximo! Pivô Central Irrigado girando em 3D!</div>`
            }
          </div>
          ${nextLv
            ? `<button class="btn-big blue" id="btn-up-field" ${inUp ? 'disabled' : ''}>
                ${inUp ? '🏗️ Evolução em Andamento...' : `⬆️ Evoluir para Nv.${f.level + 1} (${fmtMoney(lvDef.upgradeCost)})`}
              </button>`
            : ''
          }
        </div>
      `;
    }

    $('inspector-content').innerHTML = `
      <div class="insp-title">
        <h3>${f.def.code} — ${f.def.name.split('—')[1] || f.def.name}</h3>
        <span class="badge blue">Nv.${f.level} • ${f.def.ha} ha</span>
      </div>

      <div class="smart-banner ${diag.level}">
        <div><b>Consultor:</b> ${diag.text}</div>
        ${(diag.quickAction && !f.activeOp)
          ? `<button class="smart-btn" id="btn-smart-act">✨ ${diag.quickAction.label}</button>`
          : ''
        }
      </div>

      <div class="insp-tabs">
        <button class="itab-btn ${tab === 'plant' ? 'active' : ''}" data-itab="plant">🌱 Plantio</button>
        <button class="itab-btn ${tab === 'soil' ? 'active' : ''}" data-itab="soil">🛠️ Manejo</button>
        <button class="itab-btn ${tab === 'upgrade' ? 'active' : ''}" data-itab="upgrade">⬆️ Nv.${f.level}</button>
      </div>

      ${tabBodyHtml}
    `;

    // Listeners das Abas e Ação Inteligente 1-Clique
    document.querySelectorAll('[data-itab]').forEach((b) => {
      b.addEventListener('click', () => game.setInspectorTab(b.dataset.itab));
    });
    if ($('btn-smart-act') && diag.quickAction) {
      $('btn-smart-act').addEventListener('click', () => {
        const qa = diag.quickAction;
        if (qa.kind === 'harvest') game.dispatchHarvest(f.def.id);
        else game.dispatchSoilOp(f.def.id, qa.kind, qa.spray);
      });
    }
    document.querySelectorAll('[data-pick-crop]').forEach((b) => {
      b.addEventListener('click', () => { s.plantForm.cropId = b.dataset.pickCrop; renderInspector(true); });
    });
    document.querySelectorAll('[data-pick-mode]').forEach((b) => {
      b.addEventListener('click', () => { s.plantForm.modeId = b.dataset.pickMode; renderInspector(true); });
    });
    if ($('chk-pf-fert')) $('chk-pf-fert').addEventListener('change', (e) => { s.plantForm.useFert = e.target.checked; renderInspector(true); });
    if ($('chk-pf-inoc')) $('chk-pf-inoc').addEventListener('change', (e) => { s.plantForm.useInoc = e.target.checked; renderInspector(true); });
    if ($('btn-dispatch-plant')) $('btn-dispatch-plant').addEventListener('click', () => {
      game.dispatchPlanting(f.def.id, s.plantForm.cropId, s.plantForm.modeId, s.plantForm.useFert, s.plantForm.useInoc);
    });
    if ($('btn-dispatch-harvest')) $('btn-dispatch-harvest').addEventListener('click', () => game.dispatchHarvest(f.def.id));
    if ($('btn-up-field')) $('btn-up-field').addEventListener('click', () => game.startFieldUpgrade(f.def.id));
    document.querySelectorAll('[data-soil-op]').forEach((b) => {
      b.addEventListener('click', () => game.dispatchSoilOp(f.def.id, b.dataset.soilOp, b.dataset.sp));
    });
  }

  // ==========================================================================
  // Modais Completos
  // ==========================================================================

  function openModal(tab) {
    currentModal = tab;
    $('modal-backdrop').style.display = 'flex';
    renderModal();
  }
  function closeModal() {
    currentModal = null;
    $('modal-backdrop').style.display = 'none';
  }

  function renderModal() {
    if (!currentModal) return;
    const s = game.getState();
    const body = $('modal-body');

    if (currentModal === 'hub') {
      $('modal-title').textContent = '🏠 Sede da Fazenda — Construções & Evoluções';
      body.innerHTML = `
        <div class="card-grid">
          ${Object.values(Agro.BUILDINGS).map((b) => {
            const lv = s.buildings[b.id] || 0;
            const maxed = lv >= b.maxLevel;
            const inQ = s.buildQueue.some((q) => q.kind === 'building' && q.id === b.id);
            const cost = Agro.getBuildingUpgradeCost(b.id, lv);
            const tSec = Agro.getBuildingUpgradeTime(b.id, lv, s.buildings.sede || 1);
            return `
              <div class="shop-card">
                <div>
                  <h4>${b.icon} ${b.name} <span class="badge gold">Nv.${lv}/${b.maxLevel}</span></h4>
                  <p>${b.desc}</p>
                  <p style="color:#86efac;"><b>Atual:</b> ${b.effectText(lv)}</p>
                </div>
                <div class="card-footer">
                  <div class="price-tag">${maxed ? 'Máximo' : `${fmtMoney(cost)} • ${tSec}s`}</div>
                  ${maxed ? `<button class="btn-small" disabled>Nv. Máx</button>`
                    : `<button class="btn-small gold" data-up-b="${b.id}" ${inQ ? 'disabled' : ''}>${inQ ? 'Em obra...' : (lv === 0 ? 'Construir' : 'Evoluir')}</button>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      body.querySelectorAll('[data-up-b]').forEach((b) => b.addEventListener('click', () => { game.startBuildingUpgrade(b.dataset.upB); renderModal(); }));
    } else if (currentModal === 'supplies') {
      $('modal-title').textContent = `🛒 Loja de Insumos (Desconto Depósito: ${Math.round((1 - game.getSupplyDiscount()) * 100)}%)`;
      body.innerHTML = `
        <div class="card-grid">
          ${Object.values(Agro.SUPPLIES).map((it) => {
            const packCost = Math.round(it.price * it.pack * game.getSupplyDiscount());
            return `
              <div class="shop-card">
                <div>
                  <h4>${it.name}</h4>
                  <p>${it.desc}</p>
                  <p style="color:#7dd3fc;"><b>Em estoque:</b> ${Math.round(s.inventory[it.id] || 0)} ${it.unit}</p>
                </div>
                <div class="card-footer">
                  <div class="price-tag">${fmtMoney(packCost)} <small>(+${it.pack} ${it.unit})</small></div>
                  <button class="btn-small accent" data-buy-s="${it.id}">Comprar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      body.querySelectorAll('[data-buy-s]').forEach((b) => b.addEventListener('click', () => { game.buySupply(b.dataset.buyS); renderModal(); updateHUD(true); }));
    } else if (currentModal === 'fleet') {
      $('modal-title').textContent = '🚜 Frota de Máquinas & Implementos Especiais';
      body.innerHTML = `
        <div class="bank-box" style="margin-bottom:14px;">
          <div>
            <b>Garagem Nv.${s.buildings.garagem}:</b> ${Agro.BUILDINGS.garagem.effectText(s.buildings.garagem)}
            <div style="font-size:12px;color:#9eb7a9;margin-top:3px;">Evolua a Garagem para operar até 3 tratores simultaneamente + Plantadeira a Vácuo + RTK!</div>
          </div>
          <button class="btn-small gold" id="btn-go-garage">Ir p/ Sede</button>
        </div>
        <div class="card-grid">
          ${Object.values(Agro.FLEET_UPGRADES).map((u) => {
            const owned = s.fleetUpgrades.includes(u.id);
            return `
              <div class="shop-card">
                <div><h4>${u.icon} ${u.name}</h4><p>${u.desc}</p></div>
                <div class="card-footer">
                  <div class="price-tag">${owned ? 'Adquirido ✅' : fmtMoney(u.price)}</div>
                  <button class="btn-small accent" data-buy-fl="${u.id}" ${owned ? 'disabled' : ''}>${owned ? 'Na Frota' : 'Comprar'}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      $('btn-go-garage').addEventListener('click', () => openModal('hub'));
      body.querySelectorAll('[data-buy-fl]').forEach((b) => b.addEventListener('click', () => { game.buyFleetUpgrade(b.dataset.buyFl); renderModal(); updateHUD(true); }));
    } else if (currentModal === 'market') {
      $('modal-title').textContent = `📈 Silo (${Math.round(game.getSiloUsed())}/${game.getSiloCapacity()} sc), Bolsa & Contratos`;
      const coopPct = (s.buildings.cooperativa || 0) * 5;
      const crops = Object.values(Agro.CROPS).filter((c) => !c.isCoverCrop);
      body.innerHTML = `
        <div class="section-title">Bolsa de Commodities ${coopPct > 0 ? `(Cooperativa +${coopPct}%)` : ''}</div>
        <div class="card-grid">
          ${crops.map((c) => {
            const qty = s.silo[c.id] || 0;
            const unit = c.unitLabel || 'sc';
            const price = Math.round((s.marketPrices[c.id] || c.marketBasePrice) * (1 + coopPct / 100));
            const tr = s.marketTrend[c.id] || 0;
            const trHtml = tr > 0 ? '<span style="color:#4ade80;">▲ Alta</span>' : (tr < 0 ? '<span style="color:#f87171;">▼ Baixa</span>' : '● Estável');
            return `
              <div class="shop-card">
                <div>
                  <h4>${c.icon} ${c.name}</h4>
                  <p>Cotação: <b>${fmtMoney(price)}/${unit}</b> ${trHtml}</p>
                  <p><b>No Silo:</b> ${qty.toFixed(1)} ${unit} (${fmtMoney(qty * price)})</p>
                </div>
                <div class="card-footer">
                  <button class="btn-small" data-sell-c="${c.id}" data-pct="0.5" ${qty < 0.2 ? 'disabled' : ''}>Vender 50%</button>
                  <button class="btn-small accent" data-sell-c="${c.id}" data-pct="1" ${qty < 0.2 ? 'disabled' : ''}>Vender Tudo</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="section-title">Contratos Premiados</div>
        <div class="card-grid">
          ${s.contracts.map((ct) => {
            const c = Agro.CROPS[ct.cropId];
            const have = s.silo[ct.cropId] || 0;
            return `
              <div class="shop-card">
                <div>
                  <h4>🤝 ${ct.qty} ${c.unitLabel || 'sc'} de ${c.shortName}</h4>
                  <p><b style="color:#fde047;">+${ct.bonusPct}% acima da Bolsa</b> • Você tem: ${have.toFixed(0)}/${ct.qty}</p>
                </div>
                <div class="card-footer">
                  <div class="price-tag">${fmtMoney(ct.totalPay)}</div>
                  <button class="btn-small gold" data-ct="${ct.id}" ${have >= ct.qty ? '' : 'disabled'}>Entregar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="section-title">Crédito Safra</div>
        <div class="bank-box">
          <div><b>Dívida: ${fmtMoney(s.loan)}</b> (Limite R$ 180.000 • 0,4%/dia)</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn-small gold" id="b-l20">+R$ 20k</button>
            <button class="btn-small gold" id="b-l50">+R$ 50k</button>
            <button class="btn-small accent" id="b-p20">Pagar 20k</button>
            <button class="btn-small blue" id="b-pall">Quitar</button>
          </div>
        </div>
      `;
      body.querySelectorAll('[data-sell-c]').forEach((b) => b.addEventListener('click', () => { game.sellGrain(b.dataset.sellC, Number(b.dataset.pct)); renderModal(); updateHUD(true); }));
      body.querySelectorAll('[data-ct]').forEach((b) => b.addEventListener('click', () => { game.fulfillContract(b.dataset.ct); renderModal(); updateHUD(true); }));
      $('b-l20').addEventListener('click', () => { game.takeLoan(20000); renderModal(); updateHUD(true); });
      $('b-l50').addEventListener('click', () => { game.takeLoan(50000); renderModal(); updateHUD(true); });
      $('b-p20').addEventListener('click', () => { game.repayLoan(20000); renderModal(); updateHUD(true); });
      $('b-pall').addEventListener('click', () => { game.repayLoan(s.loan); renderModal(); updateHUD(true); });
    } else if (currentModal === 'guide') {
      const rk = Agro.getRankForXp(s.xp || 0);
      $('modal-title').textContent = `🏆 Carreira (${rk.cur.title}), Estações & Diário de Safra`;
      const diaryHtml = (s.harvestHistory && s.harvestHistory.length > 0)
        ? s.harvestHistory.map((h) => `
            <div class="diary-row">
              <span><b>Dia ${h.day}</b> • ${h.fieldCode} • ${h.icon} ${h.cropName}</span>
              <span><b style="color:#4ade80;">${h.total} ${h.unit}</b> (${h.perHa} ${h.unit}/ha)</span>
            </div>
          `).join('')
        : `<div class="empty-hint">Nenhuma colheita registrada ainda — faça sua primeira safra!</div>`;

      body.innerHTML = `
        <div class="bank-box" style="margin-bottom:12px;">
          <div>
            <b>⭐ Patente Atual: Nv.${rk.cur.level} ${rk.cur.title}</b> (${s.xp} XP${rk.next ? ' / ' + rk.next.xp + ' XP' : ' — Máximo!'})
            <div style="font-size:12px;color:#9eb7a9;margin-top:3px;">Bônus Permanente de Produtividade: <b style="color:#4ade80;">+${rk.cur.bonusPct}%</b> • Missões Renováveis Concluídas: <b>${s.missionsCompletedCount || 0}</b></div>
          </div>
        </div>

        <div class="section-title">Calendário das 4 Estações (Cada uma dura 7 dias)</div>
        <div class="card-grid" style="margin-bottom:12px;">
          ${Agro.SEASONS.map((se) => `
            <div class="shop-card">
              <div><h4>${se.icon} ${se.name}</h4><p>${se.desc}</p></div>
            </div>
          `).join('')}
        </div>

        <div class="section-title">Marcos Permanentes de Carreira</div>
        ${game.getMilestones().map((m) => {
          const done = s.completedMissions.includes(m.id);
          return `
            <div class="mission-row ${done ? 'done' : ''}">
              <div><b>${done ? '✅ ' : '🏅 '}${m.title}</b><div style="font-size:11.5px;color:#9eb7a9;">${m.desc}</div></div>
              <div class="price-tag">${done ? 'Concluído' : `+${fmtMoney(m.reward)} • +${m.xp}XP`}</div>
            </div>
          `;
        }).join('')}

        <div class="section-title">Diário de Colheitas Recentes</div>
        ${diaryHtml}
      `;
    }
  }

  return { init, updateHUD, updateFloatingLabels, spawnFloatText, openMobileSheet, closeMobileSheets, openModal, closeModal, toast };
})();
