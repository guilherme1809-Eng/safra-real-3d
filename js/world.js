// ============================================================================
// SAFRA REAL 3D (Travian Edition) - Diorama 3D Radial: Sede Evolutiva + 8 Talhões
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.World = (function () {
  const { CROPS, BUILDINGS, FIELD_DEFS, estimateYield } = window.SafraSim.Agronomy;

  function makeGrassTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4e7c36';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#5b8a40' : '#436d2d';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(30, 30);
    return tex;
  }

  function createFieldState(def) {
    const rad = (def.angleDeg * Math.PI) / 180;
    const cx = Math.cos(rad) * def.dist;
    const cz = Math.sin(rad) * def.dist;
    return {
      def,
      cx,
      cz,
      width: 14.5,
      depth: 12.5,
      unlocked: def.unlocked,
      level: def.unlocked ? 1 : 0,
      soil: Object.assign({ pests: 0, disease: 0, limedVisual: 0, tilled: false }, def.soil),
      cropId: null,
      lastCropId: null,
      growth: 0,
      plantQuality: 0.92,
      waterHealth: 0.96,
      usedFert: true,
      usedInoculant: true,
      activeOp: null,          // { type, cropId, progress: 0..1, ... }
      dirtyVisual: true
    };
  }

  function createWorld(scene) {
    const root = new THREE.Group();
    scene.add(root);

    // Iluminação quente estilo estratégia 3D moderna
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x4f6435, 0.78);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5db, 1.15);
    sun.position.set(45, 70, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    const d = 64;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 190;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    // Terreno amplo
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshLambertMaterial({ map: makeGrassTex() })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    root.add(ground);

    // Platô central da Sede (Aldeia estilo Travian!)
    const hubDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(13.2, 14.2, 0.28, 36),
      new THREE.MeshLambertMaterial({ color: 0x9b8c78 })
    );
    hubDisk.position.y = 0.08;
    hubDisk.receiveShadow = true;
    root.add(hubDisk);

    const hubBorder = new THREE.Mesh(
      new THREE.RingGeometry(13.1, 13.7, 48),
      new THREE.MeshBasicMaterial({ color: 0xd6c7b0, side: THREE.DoubleSide })
    );
    hubBorder.rotation.x = -Math.PI / 2;
    hubBorder.position.y = 0.23;
    root.add(hubBorder);

    // Anel viário conectando os 8 talhões radiais
    const ringRoad = new THREE.Mesh(
      new THREE.RingGeometry(18.5, 20.3, 48),
      new THREE.MeshLambertMaterial({ color: 0x8c6c4e, side: THREE.DoubleSide })
    );
    ringRoad.rotation.x = -Math.PI / 2;
    ringRoad.position.y = 0.03;
    ringRoad.receiveShadow = true;
    root.add(ringRoad);

    // Estradas radiais da Sede até cada Talhão
    const spokeMat = new THREE.MeshLambertMaterial({ color: 0x8c6c4e });
    FIELD_DEFS.forEach((def) => {
      const rad = (def.angleDeg * Math.PI) / 180;
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(2.0, def.dist - 12), spokeMat);
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = -rad + Math.PI / 2;
      spoke.position.set(Math.cos(rad) * (def.dist * 0.52), 0.035, Math.sin(rad) * (def.dist * 0.52));
      spoke.receiveShadow = true;
      root.add(spoke);
    });

    // Construções Evolutivas da Sede
    const buildingVisuals = {};
    Object.values(BUILDINGS).forEach((bdef) => {
      const bv = buildUpgradeableBuilding(root, bdef);
      buildingVisuals[bdef.id] = bv;
    });

    // 8 Talhões Radiais
    const fields = FIELD_DEFS.map((def) => {
      const fState = createFieldState(def);
      fState.visual = buildFieldVisual(root, fState);
      return fState;
    });

    // Moldura árvores brasileiras ao redor do perímetro
    buildPerimeterTrees(root);
    const clouds = buildClouds(scene);
    const birds = buildBirds(scene);
    const rain = buildRain(scene);

    return {
      root,
      sun,
      hemi,
      clouds,
      birds,
      rain,
      fields,
      buildingVisuals,
      updateBuildingVisual,
      updateFieldVisual,
      updateAtmosphere: (timeOfDay, weather, seasonId, dt) => updateAtmosphere(scene, sun, hemi, clouds, birds, rain, timeOfDay, weather, seasonId, dt)
    };
  }

  function buildUpgradeableBuilding(parent, bdef) {
    const group = new THREE.Group();
    group.position.set(bdef.pos.x, 0.22, bdef.pos.z);

    // Base clicável invisível maior para facilitar clique do jogador!
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(2.9, 2.9, 4.2, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = 2.0;
    hitbox.userData = { kind: 'building', id: bdef.id };
    group.add(hitbox);

    // Plataforma base do prédio
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.7, 0.16, 16),
      new THREE.MeshLambertMaterial({ color: 0x6b7280 })
    );
    pad.position.y = 0.08;
    group.add(pad);

    // Grupo do modelo real (escala e mostra/esconde conforme nível!)
    const model = new THREE.Group();
    group.add(model);

    // Terreno em construção (quando nível === 0)
    const lotMarker = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.1, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    lotMarker.rotation.x = -Math.PI / 2;
    lotMarker.position.y = 0.2;
    group.add(lotMarker);

    const wallMat = new THREE.MeshLambertMaterial({ color: 0xf1ece1 });
    const greenRoof = new THREE.MeshLambertMaterial({ color: 0x1f7a3e });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, metalness: 0.45, roughness: 0.42 });
    const blueMat = new THREE.MeshLambertMaterial({ color: 0x2563eb });
    const redRoof = new THREE.MeshLambertMaterial({ color: 0xb4432a });

    if (bdef.id === 'sede') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 2.8), wallMat);
      body.position.y = 1.05; body.castShadow = true; model.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.35, 4), redRoof);
      roof.rotation.y = Math.PI / 4; roof.position.y = 2.75; roof.castShadow = true; model.add(roof);
      // Torre / bandeira que cresce nos níveis altos
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), metalMat);
      tower.position.set(1.2, 2.4, 0.8); model.add(tower);
    } else if (bdef.id === 'garagem') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.1, 3.0), new THREE.MeshLambertMaterial({ color: 0xdbe3ea }));
      body.position.y = 1.05; body.castShadow = true; model.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.35, 3.3), greenRoof);
      roof.position.y = 2.25; roof.castShadow = true; model.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 0.14), new THREE.MeshLambertMaterial({ color: 0x273036 }));
      door.position.set(0, 0.8, 1.5); model.add(door);
    } else if (bdef.id === 'silo') {
      const cyl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 3.8, 16), metalMat);
      cyl1.position.set(-0.6, 1.9, 0); cyl1.castShadow = true; model.add(cyl1);
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.1, 16), new THREE.MeshLambertMaterial({ color: 0x64748b }));
      cone1.position.set(-0.6, 4.35, 0); model.add(cone1);
      const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3.1, 16), metalMat);
      cyl2.position.set(1.2, 1.55, 0.4); cyl2.castShadow = true; model.add(cyl2);
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.9, 16), new THREE.MeshLambertMaterial({ color: 0x64748b }));
      cone2.position.set(1.2, 3.55, 0.4); model.add(cone2);
    } else if (bdef.id === 'deposito') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 2.6), new THREE.MeshLambertMaterial({ color: 0xe6e0d4 }));
      body.position.y = 0.95; body.castShadow = true; model.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.1, 4), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
      roof.rotation.y = Math.PI / 4; roof.position.y = 2.4; model.add(roof);
    } else if (bdef.id === 'laboratorio') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 2.6), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      body.position.y = 1.0; body.castShadow = true; model.add(body);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), blueMat);
      dome.position.y = 2.0; model.add(dome);
    } else if (bdef.id === 'cooperativa') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 2.5), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
      body.position.y = 1.05; body.castShadow = true; model.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.38, 2.8), new THREE.MeshLambertMaterial({ color: 0x15803d }));
      roof.position.y = 2.25; model.add(roof);
    }

    parent.add(group);
    return { group, model, lotMarker, hitbox, bdef };
  }

  function updateBuildingVisual(bv, level) {
    if (level <= 0) {
      bv.model.visible = false;
      bv.lotMarker.visible = true;
    } else {
      bv.model.visible = true;
      bv.lotMarker.visible = false;
      const sc = 0.85 + level * 0.10; // Cresce visualmente do Nv.1 ao Nv.5!
      bv.model.scale.set(sc, sc, sc);
    }
  }

  function buildFieldVisual(parent, fState) {
    const group = new THREE.Group();
    group.position.set(fState.cx, 0.06, fState.cz);

    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 140;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(fState.width, fState.depth),
      new THREE.MeshLambertMaterial({ map: texture })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    mesh.userData = { kind: 'field', id: fState.def.id };
    group.add(mesh);

    // Moldura de borda / seleção
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(fState.width + 0.45, 0.16, fState.depth + 0.45));
    const borderMat = new THREE.LineBasicMaterial({ color: 0x4ade80 });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    border.position.y = 0.08;
    group.add(border);

    // InstancedMesh das plantas 3D (12 linhas x 10 colunas = 120 tufos por talhão!)
    const cols = 12, rows = 10;
    const maxInst = cols * rows;
    const plantGeo = new THREE.ConeGeometry(0.36, 1.0, 5);
    plantGeo.translate(0, 0.5, 0);
    const plantMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cropInstanced = new THREE.InstancedMesh(plantGeo, plantMat, maxInst);
    cropInstanced.receiveShadow = true;
    // Garante compilação de USE_INSTANCING_COLOR antes do 1º frame!
    const initCol = new THREE.Color(0x55aa33);
    for (let i = 0; i < maxInst; i++) cropInstanced.setColorAt(i, initCol);
    if (cropInstanced.instanceColor) cropInstanced.instanceColor.needsUpdate = true;
    group.add(cropInstanced);

    // Pivô Central 3D (visível apenas no Nv.5!)
    const pivotGroup = new THREE.Group();
    pivotGroup.visible = false;
    const centerTower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.32, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.5, roughness: 0.4 })
    );
    centerTower.position.y = 1.1;
    pivotGroup.add(centerTower);
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(fState.width * 0.47, 0.12, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 })
    );
    arm.position.set(fState.width * 0.235, 1.95, 0);
    pivotGroup.add(arm);
    const wheelTower = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.9, 0.55),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    wheelTower.position.set(fState.width * 0.44, 0.95, 0);
    pivotGroup.add(wheelTower);
    group.add(pivotGroup);

    parent.add(group);
    return { group, canvas, ctx, texture, mesh, border, cropInstanced, cols, rows, pivotGroup };
  }

  const dummy = new THREE.Object3D();
  const cMain = new THREE.Color();
  const cTmp = new THREE.Color();

  function updateFieldVisual(fState, overlayMode, isSelected, labLevel, day, xp) {
    const v = fState.visual;
    const s = fState.soil;
    const ctx = v.ctx;
    const W = v.canvas.width, H = v.canvas.height;

    // Cor da moldura
    if (isSelected) v.border.material.color.setHex(0x38bdf8);
    else if (!fState.unlocked) v.border.material.color.setHex(0xf59e0b);
    else if (fState.cropId && fState.growth >= 0.99) v.border.material.color.setHex(0xfacc15);
    else if (s.disease > 20 || s.pests > 20) v.border.material.color.setHex(0xef4444);
    else v.border.material.color.setHex(0x4ade80);

    // Pivô central Nv.5
    v.pivotGroup.visible = fState.level >= 5;

    // 1. Pintura do solo / Mapa de precisão
    let bgStyle = '#754b30';
    if (overlayMode === 'ph') {
      const t = Math.max(0, Math.min(1, (s.ph - 4.6) / 1.8));
      bgStyle = `rgb(${Math.round(230 * (1 - t) + 34 * t)},${Math.round(62 * (1 - t) + 197 * t)},${Math.round(52 * (1 - t) + 94 * t)})`;
    } else if (overlayMode === 'moisture') {
      const t = Math.max(0, Math.min(1, s.moisture / 100));
      bgStyle = `rgb(${Math.round(188 * (1 - t) + 28 * t)},${Math.round(135 * (1 - t) + 122 * t)},${Math.round(65 * (1 - t) + 235 * t)})`;
    } else if (overlayMode === 'residue') {
      const t = Math.max(0, Math.min(1, s.residue / 100));
      bgStyle = `rgb(${Math.round(115 * (1 - t) + 215 * t)},${Math.round(78 * (1 - t) + 178 * t)},${Math.round(52 * (1 - t) + 84 * t)})`;
    } else if (overlayMode === 'ndvi') {
      if (!fState.cropId) bgStyle = '#57534e';
      else {
        const est = estimateYield(fState, fState.cropId, fState.plantQuality, labLevel || 1, fState.usedFert, fState.usedInoculant, day || 1, xp || 0);
        const t = Math.max(0, Math.min(1, (est.factor - 0.35) / 1.0));
        bgStyle = `rgb(${Math.round(228 * (1 - t) + 24 * t)},${Math.round(60 * (1 - t) + 210 * t)},${Math.round(45 * (1 - t) + 70 * t)})`;
      }
    } else {
      const dark = 1.0 - (s.moisture / 100) * 0.38;
      let R = 132 * dark, G = 82 * dark, B = 50 * dark;
      if (s.tilled) { R *= 0.85; G *= 0.85; B *= 0.85; }
      if (s.residue > 15) {
        const rt = Math.min(0.62, (s.residue - 15) / 120);
        R = R * (1 - rt) + 198 * rt; G = G * (1 - rt) + 168 * rt; B = B * (1 - rt) + 98 * rt;
      }
      if (s.limedVisual > 0.05) {
        const lt = Math.min(0.7, s.limedVisual * 0.68);
        R = R * (1 - lt) + 240 * lt; G = G * (1 - lt) + 238 * lt; B = B * (1 - lt) + 228 * lt;
      }
      if (!fState.unlocked) {
        R = R * 0.72 + 86 * 0.28; G = G * 0.72 + 106 * 0.28; B = B * 0.72 + 60 * 0.28;
      }
      bgStyle = `rgb(${Math.round(R)},${Math.round(G)},${Math.round(B)})`;
    }

    ctx.fillStyle = bgStyle;
    ctx.fillRect(0, 0, W, H);

    // Sulcos de plantio ou progresso ao vivo da operação do trator!
    if (overlayMode === 'normal') {
      const opProg = fState.activeOp ? fState.activeOp.progress : 0;
      if (fState.activeOp && fState.activeOp.type === 'lime') {
        ctx.fillStyle = 'rgba(245, 245, 240, 0.55)';
        ctx.fillRect(0, 0, W * opProg, H);
      } else if (fState.activeOp && fState.activeOp.type === 'plant') {
        ctx.fillStyle = 'rgba(34, 18, 8, 0.35)';
        const colsDone = Math.floor(12 * opProg);
        for (let i = 0; i < colsDone; i++) {
          ctx.fillRect((i + 0.45) * (W / 12), 4, 2.5, H - 8);
        }
      } else if (fState.cropId || s.tilled) {
        ctx.fillStyle = 'rgba(32, 18, 10, 0.25)';
        for (let i = 0; i < 12; i++) {
          ctx.fillRect((i + 0.45) * (W / 12), 4, 2, H - 8);
        }
      }
    }
    v.texture.needsUpdate = true;

    // 2. Plantas 3D Instanciadas
    const crop = fState.cropId ? CROPS[fState.cropId] : null;
    const harvestProg = (fState.activeOp && fState.activeOp.type === 'harvest') ? fState.activeOp.progress : 0;
    const plantProg = (fState.activeOp && fState.activeOp.type === 'plant') ? fState.activeOp.progress : 1;

    let idx = 0;
    for (let c = 0; c < v.cols; c++) {
      const colFrac = (c + 0.5) / v.cols;
      for (let r = 0; r < v.rows; r++) {
        const px = -fState.width * 0.44 + (c / (v.cols - 1)) * (fState.width * 0.88);
        const pz = -fState.depth * 0.43 + (r / (v.rows - 1)) * (fState.depth * 0.86);

        // Esconde fileiras já colhidas pela colheitadeira!
        const harvestedThis = harvestProg > 0 && colFrac < harvestProg;
        // Mostra brotinhos se estiver plantando ou crescendo
        const showPlant = crop && !harvestedThis && fState.growth > 0.02 && colFrac <= plantProg;

        if (showPlant) {
          const g = fState.growth;
          // Se singulação foi baixa (plantio acelerado!), mostra falhas reais no estande!
          const hash = ((c * 29 + r * 17) % 100) / 100;
          const gapChance = Math.max(0, 0.96 - fState.plantQuality) * 1.4;
          if (hash < gapChance) {
            dummy.position.set(0, -10, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
          } else {
            const h = Math.max(0.18, crop.maxHeight * (0.16 + 0.84 * Math.pow(g, 0.85)));
            const rad = 0.48 + 0.65 * Math.min(1, g * 1.2);
            dummy.position.set(px, 0.03, pz);
            dummy.scale.set(rad, h, rad);
            dummy.rotation.set(0, (c + r) * 0.9, 0);

            if (g < 0.35) cMain.setHex(crop.colorYoung).lerp(cTmp.setHex(crop.colorMid), g / 0.35);
            else if (g < 0.75) cMain.setHex(crop.colorMid).lerp(cTmp.setHex(crop.colorFlower), (g - 0.35) / 0.40);
            else cMain.setHex(crop.colorFlower).lerp(cTmp.setHex(crop.colorMature), (g - 0.75) / 0.25);

            if (s.disease > 24 || s.pests > 24) cMain.lerp(cTmp.setHex(0x8c6d38), 0.35);
            v.cropInstanced.setColorAt(idx, cMain);
          }
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
        }
        dummy.updateMatrix();
        v.cropInstanced.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    v.cropInstanced.instanceMatrix.needsUpdate = true;
    if (v.cropInstanced.instanceColor) v.cropInstanced.instanceColor.needsUpdate = true;
    fState.dirtyVisual = false;
  }

  function buildPerimeterTrees(parent) {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4c35 });
    const crowns = [
      new THREE.MeshLambertMaterial({ color: 0x2c6b31 }),
      new THREE.MeshLambertMaterial({ color: 0x3d8138 }),
      new THREE.MeshLambertMaterial({ color: 0xeab308 }), // Ipê amarelo
      new THREE.MeshLambertMaterial({ color: 0xa855f7 })  // Ipê roxo
    ];
    for (let i = 0; i < 62; i++) {
      const a = (i / 62) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const rad = 44 + Math.random() * 20;
      const g = new THREE.Group();
      const s = 0.85 + Math.random() * 0.7;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.32 * s, 2.4 * s, 6), trunkMat);
      trunk.position.y = 1.2 * s; trunk.castShadow = true; g.add(trunk);
      const mIdx = i % 9 === 0 ? 2 : (i % 15 === 0 ? 3 : i % 2);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 * s, 0), crowns[mIdx]);
      crown.position.y = 3.2 * s; crown.castShadow = true; g.add(crown);
      g.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      parent.add(g);
    }
  }

  function buildClouds(scene) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.84 });
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(2.8 + Math.random() * 2, 8, 8), mat);
        p.position.set((j - 1.5) * 2.5, Math.random(), (Math.random() - 0.5) * 1.6);
        p.scale.set(1.2, 0.58, 0.9);
        c.add(p);
      }
      c.position.set((Math.random() - 0.5) * 160, 34 + Math.random() * 10, (Math.random() - 0.5) * 160);
      g.add(c);
    }
    scene.add(g);
    return g;
  }

  function buildBirds(scene) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const bird = new THREE.Group();
      const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), mat);
      leftWing.position.x = -0.22;
      const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), mat);
      rightWing.position.x = 0.22;
      bird.add(leftWing, rightWing);
      bird.userData = {
        leftWing, rightWing,
        angle: (i / 8) * Math.PI * 2,
        radius: 18 + (i % 4) * 7,
        height: 15 + (i % 3) * 3.5,
        speed: 0.22 + (i % 3) * 0.06,
        phase: i * 1.4
      };
      group.add(bird);
    }
    scene.add(group);
    return group;
  }

  function buildRain(scene) {
    const cnt = 1100;
    const pos = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 110;
      pos[i * 3 + 1] = Math.random() * 32;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbde0fe, size: 0.3, transparent: true, opacity: 0.65 }));
    pts.visible = false;
    scene.add(pts);
    return pts;
  }

  function updateAtmosphere(scene, sun, hemi, clouds, birds, rain, timeOfDay, weather, seasonId, dt) {
    const angle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sy = Math.sin(angle) * 70;
    const sx = Math.cos(angle) * 70;
    sun.position.set(sx, Math.max(12, sy), 30);

    // Tonalidade sazonal real do céu e da luz!
    const seasonSkyHex = {
      verao: 0x6ec3f7,
      safrinha: 0x90bcd6,
      inverno: 0xa2c7e0,
      primavera: 0x7bd3f6
    };
    const seasonSunHex = {
      verao: 0xfff5d4,
      safrinha: 0xffe6bd,
      inverno: 0xeef6ff,
      primavera: 0xfff9e6
    };
    sun.color.setHex(seasonSunHex[seasonId] || 0xfff5d4);

    const dayF = Math.max(0.22, Math.min(1, (sy + 18) / 48));
    const isRain = weather === 'chuva';
    const isCloudy = weather === 'nublado' || isRain;

    const baseSky = seasonSkyHex[seasonId] || 0x7cc4f5;
    const sky = isRain ? new THREE.Color(0x5b6c7d) : (isCloudy ? new THREE.Color(0x88a8c4) : new THREE.Color(baseSky));
    const dusk = new THREE.Color(0xd99262);
    const outSky = dusk.clone().lerp(sky, Math.min(1, dayF * 1.25));
    scene.background = outSky;
    if (scene.fog) scene.fog.color.copy(outSky);

    const wDim = isRain ? 0.56 : (isCloudy ? 0.8 : 1.0);
    sun.intensity = (0.35 + dayF * 0.9) * wDim;
    hemi.intensity = (0.42 + dayF * 0.45);

    clouds.children.forEach((c, i) => {
      c.position.x += dt * (1.0 + (i % 3) * 0.4);
      if (c.position.x > 95) c.position.x = -95;
    });

    // Anima pássaros sobre a fazenda (escondem durante chuva)
    const nowSec = performance.now() * 0.001;
    birds.visible = !isRain;
    if (birds.visible) {
      birds.children.forEach((b) => {
        const u = b.userData;
        u.angle += dt * u.speed;
        const bx = Math.cos(u.angle) * u.radius;
        const bz = Math.sin(u.angle) * u.radius;
        b.position.set(bx, u.height + Math.sin(nowSec * 1.6 + u.phase) * 0.8, bz);
        b.rotation.y = -u.angle;
        const flap = Math.sin(nowSec * 9.5 + u.phase) * 0.55;
        u.leftWing.rotation.z = flap;
        u.rightWing.rotation.z = -flap;
      });
    }

    rain.visible = isRain;
    if (isRain) {
      const arr = rain.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 34;
        if (arr[i + 1] < 0) arr[i + 1] = 32;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
  }

  return { createWorld };
})();
