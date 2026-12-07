// ============================================================================
// SAFRA REAL 3D (Travian Edition) - Frota 3D Autônoma (Tratores, Implementos e Colheitadeira)
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.Machines = (function () {
  function makeWheel(r, w, rimHex) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, w, 14),
      new THREE.MeshLambertMaterial({ color: 0x1d2024 })
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    g.add(tire);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.03, 10),
      new THREE.MeshLambertMaterial({ color: rimHex || 0xfacc15 })
    );
    rim.rotation.z = Math.PI / 2;
    g.add(rim);
    return g;
  }

  /**
   * Constrói conjunto Trator + Implemento conforme o tipo de operação
   */
  function createWorkUnit(opType) {
    const root = new THREE.Group();
    const spinParts = [];

    if (opType === 'harvest') {
      // COLHEITADEIRA AXIAL 3D
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd99b16, roughness: 0.42, metalness: 0.25 });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x262a2e });
      const glassMat = new THREE.MeshLambertMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.65 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 3.2), bodyMat);
      body.position.set(0, 1.45, -0.3); body.castShadow = true; root.add(body);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.95, 1.1), glassMat);
      cab.position.set(0, 1.9, 1.45); root.add(cab);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.4, 0.9), darkMat);
      deck.position.set(0, 0.55, 2.25); deck.castShadow = true; root.add(deck);

      // Molinete giratório
      const reel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 3.3, 8),
        new THREE.MeshLambertMaterial({ color: 0xfacc15, wireframe: true })
      );
      reel.rotation.z = Math.PI / 2;
      reel.position.set(0, 0.85, 2.45);
      root.add(reel);
      spinParts.push(reel);

      [[-0.95, 0.65, 0.7], [0.95, 0.65, 0.7], [-0.8, 0.45, -1.4], [0.8, 0.45, -1.4]].forEach(([x, y, z]) => {
        const wh = makeWheel(y, 0.35, 0x222222);
        wh.position.set(x, y, z);
        root.add(wh);
        spinParts.push(wh);
      });

      root.scale.setScalar(0.85);
      return { mesh: root, spinParts, particleColor: 0xdeb853 };
    }

    // TRATOR 3D + IMPLEMENTO ACOPLADO
    const colorMap = {
      plant: 0x238636,
      lime: 0xd97706,
      fert: 0x0284c7,
      spray: 0x2563eb,
      subsoil: 0xb91c1c
    };
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorMap[opType] || 0x238636, roughness: 0.45, metalness: 0.2 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x262a2e });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x99d6ff, transparent: true, opacity: 0.6 });

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 1.55), bodyMat);
    hood.position.set(0, 1.2, 0.7); hood.castShadow = true; root.add(hood);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 1.1), glassMat);
    cab.position.set(0, 1.65, -0.55); root.add(cab);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.25), bodyMat);
    roof.position.set(0, 2.15, -0.55); root.add(roof);

    // Antena GPS amarela
    const gps = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 10), new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    gps.position.set(0, 2.28, -0.2); root.add(gps);

    [[-0.72, 0.44, 0.95], [0.72, 0.44, 0.95], [-0.82, 0.68, -0.65], [0.82, 0.68, -0.65]].forEach(([x, y, z]) => {
      const wh = makeWheel(y, 0.34, 0xfacc15);
      wh.position.set(x, y, z);
      root.add(wh);
      spinParts.push(wh);
    });

    // Implemento traseiro específico!
    let pColor = 0x8c5a38;
    if (opType === 'plant') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 0.45), new THREE.MeshLambertMaterial({ color: 0xc9382b }));
      bar.position.set(0, 0.72, -1.95); bar.castShadow = true; root.add(bar);
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.45), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
      box.position.set(0, 1.05, -1.95); root.add(box);
      pColor = 0x8c5a38;
    } else if (opType === 'lime' || opType === 'fert') {
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.4, 0.9, 4), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
      hopper.rotation.y = Math.PI / 4; hopper.position.set(0, 1.05, -1.95); root.add(hopper);
      pColor = opType === 'lime' ? 0xf8fafc : 0xe0f2fe;
    } else if (opType === 'spray') {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.1, 12), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      tank.rotation.z = Math.PI / 2; tank.position.set(0, 1.0, -1.85); root.add(tank);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x38bdf8 }));
      boom.position.set(0, 0.95, -2.25); root.add(boom);
      pColor = 0xbae6fd;
    } else if (opType === 'subsoil') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.35), new THREE.MeshLambertMaterial({ color: 0x991b1b }));
      beam.position.set(0, 0.72, -1.95); root.add(beam);
      for (let i = -2; i <= 2; i++) {
        const shank = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.16), darkMat);
        shank.position.set(i * 0.52, 0.38, -2.0); root.add(shank);
      }
      pColor = 0x6b4428;
    }

    root.scale.setScalar(0.82);
    return { mesh: root, spinParts, particleColor: pColor };
  }

  /**
   * Partículas leves 3D
   */
  function createParticleSystem(scene) {
    const max = 200;
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    const vel = [];
    const life = new Float32Array(max);
    for (let i = 0; i < max; i++) { pos[i * 3 + 1] = -40; vel.push(new THREE.Vector3()); }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, opacity: 0.75 }));
    scene.add(pts);

    let cur = 0;
    const tmp = new THREE.Color();
    function emit(x, y, z, hex) {
      const i = cur;
      cur = (cur + 1) % max;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i].set((Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6);
      tmp.setHex(hex);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      life[i] = 0.75;
    }

    function update(dt) {
      let dirty = false;
      for (let i = 0; i < max; i++) {
        if (life[i] > 0) {
          life[i] -= dt;
          if (life[i] <= 0) pos[i * 3 + 1] = -40;
          else {
            pos[i * 3] += vel[i].x * dt;
            pos[i * 3 + 1] += vel[i].y * dt;
            pos[i * 3 + 2] += vel[i].z * dt;
            vel[i].y -= 1.4 * dt;
          }
          dirty = true;
        }
      }
      if (dirty) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
    }

    return { emit, update };
  }

  /**
   * Calcula posição (x, z, rotY) de uma máquina trabalhando em zigue-zague dentro de um talhão
   * conforme o progresso p (0..1)!
   */
  function computeFieldPathPose(field, p) {
    // 0.00..0.12 = sai da garagem (-7.5, -4.5) até entrada do talhão
    // 0.12..0.90 = percorre 6 passadas ida-e-volta cobrindo o talhão!
    // 0.90..1.00 = retorna à garagem
    const garageX = -7.5, garageZ = -4.5;
    const minX = field.cx - field.width * 0.42;
    const maxX = field.cx + field.width * 0.42;
    const minZ = field.cz - field.depth * 0.40;
    const maxZ = field.cz + field.depth * 0.40;

    if (p < 0.12) {
      const t = p / 0.12;
      const x = garageX + (minX - garageX) * t;
      const z = garageZ + (minZ - garageZ) * t;
      return { x, z, rotY: Math.atan2(minX - garageX, minZ - garageZ), working: false };
    }
    if (p > 0.90) {
      const t = (p - 0.90) / 0.10;
      const x = maxX + (garageX - maxX) * t;
      const z = maxZ + (garageZ - maxZ) * t;
      return { x, z, rotY: Math.atan2(garageX - maxX, garageZ - maxZ), working: false };
    }

    // Zigue-zague real pelo talhão (6 faixas)
    const wp = (p - 0.12) / 0.78;
    const lanes = 6;
    const laneFloat = wp * lanes;
    const laneIdx = Math.min(lanes - 1, Math.floor(laneFloat));
    const laneT = laneFloat - laneIdx;

    const x = minX + ((laneIdx + 0.5) / lanes) * (maxX - minX);
    const goingDown = laneIdx % 2 === 0;
    const z = goingDown ? (minZ + (maxZ - minZ) * laneT) : (maxZ - (maxZ - minZ) * laneT);
    const rotY = goingDown ? 0 : Math.PI;
    return { x, z, rotY, working: true };
  }

  /**
   * Cria até 3 tratores estacionados visíveis em frente à Garagem
   * (aparecem quando ociosos e desaparecem quando saem em missão!)
   */
  function createParkedTractors(scene) {
    const spots = [
      { x: -10.2, z: -2.0, rotY: 0.4 },
      { x: -11.4, z: -4.2, rotY: 0.6 },
      { x: -10.8, z: -6.8, rotY: 0.9 }
    ];
    return spots.map((sp) => {
      const unit = createWorkUnit('plant');
      unit.mesh.position.set(sp.x, 0.22, sp.z);
      unit.mesh.rotation.y = sp.rotY;
      unit.mesh.visible = false;
      scene.add(unit.mesh);
      return unit.mesh;
    });
  }

  return { createWorkUnit, createParticleSystem, computeFieldPathPose, createParkedTractors };
})();
