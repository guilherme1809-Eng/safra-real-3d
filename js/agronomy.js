// ============================================================================
// SAFRA REAL 3D (Travian Edition) - Núcleo Agronômico, Estações, Missões Infinitas e Eventos
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.Agronomy = (function () {
  // 4 Estações do Ano Agrícola Real (cada estação dura 7 dias simulados!)
  const SEASONS = [
    {
      id: 'verao',
      name: 'Safra Verão',
      icon: '☀️',
      days: 7,
      bonusCrops: ['soja', 'algodao'],
      bonusPct: 16,
      rainChance: 0.42,
      desc: 'Águas de Verão: +16% produtividade em Soja e Algodão, chuvas mais frequentes.'
    },
    {
      id: 'safrinha',
      name: 'Safrinha (Outono)',
      icon: '🍂',
      days: 7,
      bonusCrops: ['milho', 'feijao'],
      bonusPct: 16,
      rainChance: 0.28,
      desc: 'Janela de Safrinha: +16% produtividade em Milho Híbrido e Feijão Carioca.'
    },
    {
      id: 'inverno',
      name: 'Entressafra Inverno',
      icon: '❄️',
      days: 7,
      bonusCrops: ['trigo'],
      bonusPct: 22,
      rainChance: 0.16,
      pestMult: 0.55,
      desc: 'Clima ameno e seco: +22% produtividade em Trigo e -45% incidência de pragas.'
    },
    {
      id: 'primavera',
      name: 'Pré-Safra Primavera',
      icon: '🌸',
      days: 7,
      bonusCrops: ['braquiaria', 'feijao', 'soja'],
      bonusPct: 12,
      rainChance: 0.34,
      desc: 'Abertura das chuvas: +12% em Feijão, Soja e Braquiária (ideal p/ preparar palhada SPD).'
    }
  ];

  // Patentes / Níveis do Produtor Rural (XP real -> bônus permanentes!)
  const RANKS = [
    { level: 1, xp: 0,    title: 'Produtor Iniciante',     bonusPct: 0 },
    { level: 2, xp: 250,  title: 'Técnico Agrícola',       bonusPct: 3 },
    { level: 3, xp: 650,  title: 'Agrônomo de Campo',      bonusPct: 6 },
    { level: 4, xp: 1250, title: 'Gestor de Precisão',     bonusPct: 10 },
    { level: 5, xp: 2100, title: 'Mestre do Plantio Direto', bonusPct: 14 },
    { level: 6, xp: 3300, title: 'Barão do Agronegócio',   bonusPct: 18 },
    { level: 7, xp: 5000, title: 'Lenda da Safra Brasileira', bonusPct: 24 }
  ];

  function getRankForXp(xp) {
    let cur = RANKS[0];
    let next = RANKS[1] || null;
    for (let i = 0; i < RANKS.length; i++) {
      if (xp >= RANKS[i].xp) {
        cur = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    return { cur, next };
  }

  function getSeasonForDay(day) {
    const idx = Math.floor(((Math.max(1, day) - 1) / 7)) % SEASONS.length;
    const dayInSeason = ((Math.max(1, day) - 1) % 7) + 1;
    return { season: SEASONS[idx], dayInSeason, index: idx };
  }

  // 6 Culturas Reais (Embasamento EMBRAPA / Campo Brasileiro)
  const CROPS = {
    soja: {
      id: 'soja',
      name: 'Soja (Glycine max)',
      shortName: 'Soja',
      icon: '🌱',
      seedCostHa: 540,
      seedNeedPerHa: 60,
      fertNeedPerHa: 220,
      cycleDays: 9,
      baseYieldScHa: 72,
      marketBasePrice: 138,
      marketMin: 115,
      marketMax: 174,
      idealPh: [5.8, 6.6],
      idealMoisture: [35, 72],
      nDemand: 15,
      pDemand: 68,
      kDemand: 72,
      fixesNitrogen: 34,
      residueGenerated: 35,
      diseaseName: 'Ferrugem-Asiática',
      pestName: 'Percevejo-Marrom',
      colorYoung: 0x65b83b,
      colorMid: 0x3b8c26,
      colorFlower: 0x76b04b,
      colorMature: 0xd1af4f,
      maxHeight: 0.95,
      stages: [
        { code: 'VE', name: 'Emergência', pct: 0.12 },
        { code: 'V4', name: 'Vegetativo', pct: 0.35 },
        { code: 'R1', name: 'Floração', pct: 0.58 },
        { code: 'R5', name: 'Enchimento de Grãos', pct: 0.84 },
        { code: 'R8', name: 'Maturação Plena', pct: 1.0 }
      ],
      tip: 'Faz Fixação Biológica de Nitrogênio (FBN) via inoculante, enriquecendo o solo para o Milho seguinte. Exige pH >= 5,8 e Fósforo no sulco.'
    },
    milho: {
      id: 'milho',
      name: 'Milho Híbrido (Zea mays)',
      shortName: 'Milho',
      icon: '🌽',
      seedCostHa: 528,
      seedNeedPerHa: 22,
      fertNeedPerHa: 280,
      cycleDays: 11,
      baseYieldScHa: 155,
      marketBasePrice: 68,
      marketMin: 54,
      marketMax: 92,
      idealPh: [5.7, 6.5],
      idealMoisture: [40, 75],
      nDemand: 85,
      pDemand: 65,
      kDemand: 60,
      fixesNitrogen: 0,
      residueGenerated: 78,
      diseaseName: 'Cercosporiose',
      pestName: 'Lagarta-do-Cartucho',
      colorYoung: 0x6bc23a,
      colorMid: 0x2c7a22,
      colorFlower: 0x4f8e2e,
      colorMature: 0xdab44a,
      maxHeight: 2.05,
      stages: [
        { code: 'VE', name: 'Emergência', pct: 0.10 },
        { code: 'V4', name: '4 Folhas (Ideal p/ Ureia!)', pct: 0.30 },
        { code: 'V8', name: 'Definição de Espiga', pct: 0.54 },
        { code: 'VT', name: 'Pendoamento', pct: 0.78 },
        { code: 'R6', name: 'Maturação Fisiológica', pct: 1.0 }
      ],
      tip: 'Sensível à singulação (use modo Precisão!). Aplique Ureia em cobertura em V4. Deixa palhada densa para o próximo plantio direto.'
    },
    trigo: {
      id: 'trigo',
      name: 'Trigo Pão (Triticum aestivum)',
      shortName: 'Trigo',
      icon: '🌾',
      seedCostHa: 600,
      seedNeedPerHa: 120,
      fertNeedPerHa: 200,
      cycleDays: 8,
      baseYieldScHa: 66,
      marketBasePrice: 88,
      marketMin: 72,
      marketMax: 116,
      idealPh: [5.6, 6.5],
      idealMoisture: [32, 68],
      nDemand: 68,
      pDemand: 55,
      kDemand: 48,
      fixesNitrogen: 0,
      residueGenerated: 58,
      diseaseName: 'Giberela / Brusone',
      pestName: 'Pulgão-da-Espiga',
      colorYoung: 0x73bf48,
      colorMid: 0x4c9b32,
      colorFlower: 0x94ba4d,
      colorMature: 0xe3bf59,
      maxHeight: 1.05,
      stages: [
        { code: 'EM', name: 'Emergência', pct: 0.14 },
        { code: 'PE', name: 'Perfilhamento', pct: 0.38 },
        { code: 'EB', name: 'Emborrachamento', pct: 0.62 },
        { code: 'ES', name: 'Espigamento', pct: 0.84 },
        { code: 'MT', name: 'Maturação', pct: 1.0 }
      ],
      tip: 'Brilha no Inverno (+22%), quebra ciclo de pragas da soja e gera palhada uniforme.'
    },
    feijao: {
      id: 'feijao',
      name: 'Feijão Carioca (Phaseolus vulgaris)',
      shortName: 'Feijão',
      icon: '🫘',
      seedCostHa: 780,
      seedNeedPerHa: 55,
      fertNeedPerHa: 210,
      cycleDays: 6,
      baseYieldScHa: 45,
      marketBasePrice: 268,
      marketMin: 215,
      marketMax: 350,
      idealPh: [5.8, 6.7],
      idealMoisture: [38, 68],
      nDemand: 45,
      pDemand: 65,
      kDemand: 60,
      fixesNitrogen: 14,
      residueGenerated: 25,
      diseaseName: 'Antracnose / Mofo-Branco',
      pestName: 'Mosca-Branca',
      colorYoung: 0x62c742,
      colorMid: 0x3b8f28,
      colorFlower: 0x8cc758,
      colorMature: 0xc9a34c,
      maxHeight: 0.68,
      stages: [
        { code: 'V1', name: 'Emergência', pct: 0.14 },
        { code: 'V4', name: 'Trifolioladas', pct: 0.38 },
        { code: 'R6', name: 'Floração', pct: 0.62 },
        { code: 'R8', name: 'Vagens', pct: 0.85 },
        { code: 'R9', name: 'Maturação', pct: 1.0 }
      ],
      tip: 'Ciclo super curto (6 dias) e alto valor por saca! Ótimo para giro de caixa rápido.'
    },
    algodao: {
      id: 'algodao',
      name: 'Algodão Fibra Longa (Gossypium)',
      shortName: 'Algodão',
      icon: '☁️',
      seedCostHa: 920,
      seedNeedPerHa: 18,
      fertNeedPerHa: 340,
      cycleDays: 13,
      baseYieldScHa: 280,
      unitLabel: '@',
      marketBasePrice: 112,
      marketMin: 92,
      marketMax: 148,
      idealPh: [5.9, 6.6],
      idealMoisture: [36, 70],
      nDemand: 80,
      pDemand: 75,
      kDemand: 82,
      fixesNitrogen: 0,
      residueGenerated: 40,
      diseaseName: 'Ramulária',
      pestName: 'Bicudo-do-Algodoeiro',
      colorYoung: 0x4ca640,
      colorMid: 0x2c782d,
      colorFlower: 0xdbe69c,
      colorMature: 0xf1f5f9,
      maxHeight: 1.35,
      stages: [
        { code: 'V1', name: 'Emergência', pct: 0.12 },
        { code: 'B1', name: 'Botão Floral', pct: 0.36 },
        { code: 'F1', name: 'Floração', pct: 0.62 },
        { code: 'C1', name: 'Abertura de Capulhos', pct: 0.86 },
        { code: 'CL', name: 'Pluma Pronta', pct: 1.0 }
      ],
      tip: 'Cultura de altíssima margem por hectare! Pede pH ~6,2, NPK alto e atenção fitossanitária.'
    },
    braquiaria: {
      id: 'braquiaria',
      name: 'Braquiária + Milheto (Cobertura SPD)',
      shortName: 'Cobertura',
      icon: '🌿',
      seedCostHa: 240,
      seedNeedPerHa: 14,
      fertNeedPerHa: 0,
      cycleDays: 4,
      baseYieldScHa: 0,
      marketBasePrice: 0,
      marketMin: 0,
      marketMax: 0,
      idealPh: [4.8, 7.0],
      idealMoisture: [24, 82],
      nDemand: 10,
      pDemand: 15,
      kDemand: 15,
      fixesNitrogen: 14,
      residueGenerated: 85,
      isCoverCrop: true,
      diseaseName: 'Nenhuma',
      pestName: 'Nenhuma',
      colorYoung: 0x72cf4e,
      colorMid: 0x46a332,
      colorFlower: 0x62b03d,
      colorMature: 0xa2b84a,
      maxHeight: 0.92,
      stages: [
        { code: 'EM', name: 'Emergência', pct: 0.2 },
        { code: 'CR', name: 'Enraizamento (Descompactando)', pct: 0.65 },
        { code: 'DS', name: 'Pronto p/ Dessecar -> Palhada!', pct: 1.0 }
      ],
      tip: 'Adubação verde: raízes descompactam o solo e, ao dessecar, gera +82% de palhada SPD!'
    }
  };

  const PLANT_MODES = {
    precisao: {
      id: 'precisao',
      name: 'Precisão (5,5 km/h)',
      desc: 'Singulação máxima (98%), sem falhas nem sementes duplas.',
      qualityBase: 0.98,
      timeMult: 1.32
    },
    padrao: {
      id: 'padrao',
      name: 'Padrão (7,0 km/h)',
      desc: 'Equilíbrio entre agilidade e uniformidade do estande (91%).',
      qualityBase: 0.91,
      timeMult: 1.0
    },
    rapido: {
      id: 'rapido',
      name: 'Acelerado (9,5 km/h)',
      desc: 'Rápido para escapar da chuva, mas gera falhas no estande (77%).',
      qualityBase: 0.77,
      timeMult: 0.68
    }
  };

  const BUILDINGS = {
    sede: {
      id: 'sede',
      name: 'Escritório Agronômico (Sede)',
      icon: '🏠',
      maxLevel: 5,
      startLevel: 1,
      baseCost: 8500,
      costMult: 1.85,
      baseTimeSec: 11,
      pos: { x: 0, z: -2 },
      desc: 'Coordena toda a fazenda. Reduz -10%/nv o tempo de obras e plantio. Nv.3 libera 2 obras simultâneas!',
      effectText: (lv) => `-${(lv - 1) * 10}% tempo${lv >= 3 ? ' • 2 obras simultâneas' : ''}`
    },
    garagem: {
      id: 'garagem',
      name: 'Garagem & Oficina de Máquinas',
      icon: '🚜',
      maxLevel: 5,
      startLevel: 1,
      baseCost: 13500,
      costMult: 1.92,
      baseTimeSec: 13,
      pos: { x: -7.5, z: -4.5 },
      desc: 'Nv.2 libera 2º Trator simultâneo; Nv.3 Plantadeira Pneumática (+5% singulação); Nv.4 3º Trator; Nv.5 Frota RTK (+30% agilidade)!',
      effectText: (lv) => {
        const t = lv >= 4 ? 3 : (lv >= 2 ? 2 : 1);
        return `${t} Trator(es)${lv >= 3 ? ' • Vácuo +5%' : ''}${lv >= 5 ? ' • RTK +30%' : ''}`;
      }
    },
    silo: {
      id: 'silo',
      name: 'Silo Graneleiro Metálico',
      icon: '🏗️',
      maxLevel: 5,
      startLevel: 1,
      baseCost: 8800,
      costMult: 1.8,
      baseTimeSec: 11,
      pos: { x: 7.8, z: -4.5 },
      desc: 'Guarde sua safra para vender na alta da Bolsa ou cumprir Contratos premiados.',
      capacityByLevel: [0, 500, 1100, 2100, 3800, 7000],
      effectText: (lv) => `Capacidade: ${[0, 500, 1100, 2100, 3800, 7000][lv].toLocaleString('pt-BR')} sc`
    },
    deposito: {
      id: 'deposito',
      name: 'Depósito de Insumos & Sementes',
      icon: '📦',
      maxLevel: 5,
      startLevel: 1,
      baseCost: 7500,
      costMult: 1.75,
      baseTimeSec: 10,
      pos: { x: -7.2, z: 4.5 },
      desc: 'Compra de insumos no atacado: -5% de custo por nível em sementes, NPK, calcário e defensivos!',
      effectText: (lv) => `-${(lv - 1) * 5}% custo de insumos`
    },
    laboratorio: {
      id: 'laboratorio',
      name: 'Lab. de Solos & Estação Clima',
      icon: '🧪',
      maxLevel: 5,
      startLevel: 1,
      baseCost: 10500,
      costMult: 1.8,
      baseTimeSec: 13,
      pos: { x: 7.2, z: 4.5 },
      desc: 'Análise avançada de solo: +4%/nv de produtividade e menor incidência de pragas/doenças.',
      effectText: (lv) => `+${(lv - 1) * 4}% eficiência & sanidade`
    },
    cooperativa: {
      id: 'cooperativa',
      name: 'Posto da Cooperativa & Mercado',
      icon: '📈',
      maxLevel: 5,
      startLevel: 0,
      baseCost: 11500,
      costMult: 1.85,
      baseTimeSec: 13,
      pos: { x: 0, z: 7.2 },
      desc: 'Negociação coletiva: +5%/nv no preço de venda na Bolsa e melhores Contratos de Safra!',
      effectText: (lv) => lv === 0 ? 'Não construído' : `+${lv * 5}% preço na venda`
    }
  };

  const FIELD_LEVELS = [
    { level: 0, name: 'Área Não Adquirida', bonus: 0, desc: 'Compre o talhão para cultivar.' },
    { level: 1, name: 'Nv.1 — Lavoura Aberta', bonus: 1.0, upgradeCost: 9000, upgradeSec: 11, desc: 'Talhão básico pronto para preparo e semeadura.' },
    { level: 2, name: 'Nv.2 — Curvas de Nível & Drenagem', bonus: 1.12, upgradeCost: 18000, upgradeSec: 15, desc: '+12% produtividade e proteção contra encharcamento.' },
    { level: 3, name: 'Nv.3 — Plantio Direto Consolidado', bonus: 1.24, upgradeCost: 31000, upgradeSec: 18, desc: '+24% produtividade, retém +30% mais água e menos daninhas.' },
    { level: 4, name: 'Nv.4 — Taxa Variável & Sensores', bonus: 1.38, upgradeCost: 52000, upgradeSec: 24, desc: '+38% produtividade e -20% gasto de adubo e calcário.' },
    { level: 5, name: 'Nv.5 — Pivô Central Irrigado', bonus: 1.56, upgradeCost: 0, upgradeSec: 0, desc: '+56% produtividade! Pivô 3D irrigando: zero estresse hídrico na seca!' }
  ];

  const FIELD_DEFS = [
    { id: 0, code: 'T1', name: 'Talhão 1 — Sede Norte',     ha: 4.0, angleDeg: -90,  dist: 27, buyPrice: 0,     unlocked: true,  soil: { ph: 5.2, n: 46, p: 42, k: 54, compaction: 28, residue: 25, moisture: 55, weeds: 22 }, profile: 'Latossolo Vermelho levemente ácido (pH 5,2). Uma calagem rápida já eleva muito a safra!' },
    { id: 1, code: 'T2', name: 'Talhão 2 — Sol Nascente',   ha: 4.5, angleDeg: -45,  dist: 28, buyPrice: 0,     unlocked: true,  soil: { ph: 5.9, n: 55, p: 52, k: 58, compaction: 22, residue: 42, moisture: 58, weeds: 14 }, profile: 'Solo equilibrado (pH 5,9) com boa palhada. Ideal para começar plantando já!' },
    { id: 2, code: 'T3', name: 'Talhão 3 — Cerrado Leste',  ha: 5.0, angleDeg: 0,    dist: 27, buyPrice: 20000, unlocked: false, soil: { ph: 4.8, n: 32, p: 28, k: 40, compaction: 42, residue: 12, moisture: 45, weeds: 48 }, profile: 'Cerrado Ácido (pH 4,8) — Pede dessecação + Calcário Dolomítico.' },
    { id: 3, code: 'T4', name: 'Talhão 4 — Pasto Sul-Leste',ha: 5.5, angleDeg: 45,   dist: 28, buyPrice: 32000, unlocked: false, soil: { ph: 5.5, n: 44, p: 36, k: 48, compaction: 74, residue: 35, moisture: 48, weeds: 52 }, profile: 'Pastagem Compactada (74%) — Use Subsolador ou plante Braquiária!' },
    { id: 4, code: 'T5', name: 'Talhão 5 — Coxilha Sul',    ha: 6.0, angleDeg: 90,   dist: 27, buyPrice: 46000, unlocked: false, soil: { ph: 5.7, n: 48, p: 44, k: 52, compaction: 30, residue: 30, moisture: 50, weeds: 26 }, profile: 'Coxilha drenada — Ótima para Trigo, Milho e rotação.' },
    { id: 5, code: 'T6', name: 'Talhão 6 — Baixada Fértil', ha: 6.5, angleDeg: 135,  dist: 28, buyPrice: 62000, unlocked: false, soil: { ph: 6.1, n: 66, p: 60, k: 68, compaction: 20, residue: 55, moisture: 64, weeds: 24 }, profile: 'Terra Roxa Estruturada — Alta fertilidade ideal para Milho e Algodão!' },
    { id: 6, code: 'T7', name: 'Talhão 7 — Chapada Oeste',  ha: 7.0, angleDeg: 180,  dist: 27, buyPrice: 80000, unlocked: false, soil: { ph: 5.0, n: 38, p: 34, k: 46, compaction: 38, residue: 20, moisture: 42, weeds: 36 }, profile: 'Chapada extensa (7 ha) — Grande escala após calagem.' },
    { id: 7, code: 'T8', name: 'Talhão 8 — Vale Dourado',   ha: 8.5, angleDeg: -135, dist: 28, buyPrice: 110000,unlocked: false, soil: { ph: 6.2, n: 72, p: 68, k: 72, compaction: 18, residue: 62, moisture: 60, weeds: 18 }, profile: 'A joia da fazenda (8,5 ha) — Solo profundo de altíssimo teto produtivo!' }
  ];

  const SUPPLIES = {
    calcario:   { id: 'calcario',   name: 'Calcário Dolomítico', unit: 't',  price: 360, pack: 5,   category: 'solo', desc: 'Eleva pH do solo até ~6,2 e destrava Fósforo.' },
    adubo_npk:  { id: 'adubo_npk',  name: 'Adubo Base MAP/NPK',  unit: 'kg', price: 3.3, pack: 500, category: 'solo', desc: 'Aplicado no sulco pela plantadeira (P + K + N).' },
    ureia:      { id: 'ureia',      name: 'Ureia Agrícola (45% N)', unit: 'kg', price: 3.0, pack: 400, category: 'solo', desc: 'Nitrogênio em cobertura (essencial p/ Milho V4 e Trigo).' },
    herbicida:  { id: 'herbicida',  name: 'Herbicida Dessecante', unit: 'L', price: 46,  pack: 15,  category: 'defensivos', desc: 'Elimina daninhas e desseca Braquiária em palhada SPD.' },
    fungicida:  { id: 'fungicida',  name: 'Fungicida Sistêmico',  unit: 'L', price: 88,  pack: 10,  category: 'defensivos', desc: 'Controla Ferrugem-Asiática, Cercosporiose, Ramulária.' },
    inseticida: { id: 'inseticida', name: 'Inseticida Agrícola',  unit: 'L', price: 74,  pack: 10,  category: 'defensivos', desc: 'Controla Lagarta-do-Cartucho, Percevejo e Bicudo.' }
  };

  const FLEET_UPGRADES = {
    colheitadeira:    { id: 'colheitadeira',    name: 'Colheitadeira Axial Própria', icon: '🌾', price: 56000, desc: 'Zera taxa de 12% da terceirização e colhe 40% mais rápido!' },
    pulverizador_pro: { id: 'pulverizador_pro', name: 'Pulverizador Autopropelido 24m', icon: '💦', price: 26000, desc: 'Pulveriza 2x mais rápido e economiza 25% de defensivos!' },
    subsolador_pro:   { id: 'subsolador_pro',   name: 'Subsolador Pesado 7 Hastes', icon: '⚙️', price: 18000, desc: 'Descompacta talhões até 10% numa única passada rápida.' }
  };

  // ==========================================================================
  // Gerador Infinito de Missões Dinâmicas & Renováveis (adaptadas ao nível!)
  // ==========================================================================
  let missionSeq = 100;

  function generateDynamicMission(state, world, excludeKinds) {
    missionSeq += 1;
    const rankInfo = getRankForXp(state.xp || 0);
    const tier = rankInfo.cur.level; // 1..7
    const seasonInfo = getSeasonForDay(state.day || 1);
    const unlockedFields = world.fields.filter((f) => f.unlocked);
    const scale = 1 + (tier - 1) * 0.45;
    const exclude = excludeKinds || [];

    const templates = [];

    // 1. Plantar cultura recomendada da estação!
    const seasonCropId = seasonInfo.season.bonusCrops[Math.floor(Math.random() * seasonInfo.season.bonusCrops.length)];
    const sc = CROPS[seasonCropId];
    templates.push({
      kind: 'plant_crop',
      title: `Safra de ${sc.shortName} (${seasonInfo.season.name})`,
      desc: `Realize 1 plantio de ${sc.shortName} aproveitando a janela da estação.`,
      target: 1,
      cropId: seasonCropId,
      reward: Math.round(4800 * scale),
      xp: Math.round(85 * scale),
      icon: sc.icon
    });

    // 2. Plantio de Alta Precisão (singulação >= 95%)
    templates.push({
      kind: 'plant_precision',
      title: 'Plantabilidade Exemplar',
      desc: `Conclua ${tier >= 3 ? 2 : 1} plantio(s) em modo Precisão (5,5 km/h).`,
      target: tier >= 3 ? 2 : 1,
      reward: Math.round(5200 * scale),
      xp: Math.round(95 * scale),
      icon: '🎯'
    });

    // 3. Manejo de Solo (Calagem, Ureia, Subsolagem ou Pulverização)
    const acidField = unlockedFields.find((f) => f.soil.ph < 5.7);
    if (acidField) {
      templates.push({
        kind: 'lime_op',
        title: `Correção de Acidez (${acidField.def.code})`,
        desc: 'Aplique Calcário Dolomítico em 1 talhão para destravar Fósforo.',
        target: 1,
        reward: Math.round(4500 * scale),
        xp: Math.round(80 * scale),
        icon: '🪨'
      });
    } else {
      templates.push({
        kind: 'soil_care',
        title: 'Manejo Técnico de Campo',
        desc: `Execute ${tier >= 3 ? 2 : 1} operação(ões) de manejo (Calagem, Ureia, Subsolagem ou Pulverização).`,
        target: tier >= 3 ? 2 : 1,
        reward: Math.round(4600 * scale),
        xp: Math.round(85 * scale),
        icon: '🛠️'
      });
    }

    // 4. Colher volume de sacas
    const scTarget = Math.round((180 * scale) / 20) * 20;
    templates.push({
      kind: 'harvest_sc',
      title: `Meta de Colheita (${scTarget} sc/@)`,
      desc: `Colha ${scTarget} sacas/arrobas no total em seus talhões.`,
      target: scTarget,
      reward: Math.round(6800 * scale),
      xp: Math.round(115 * scale),
      icon: '🌾'
    });

    // 5. Faturar na Bolsa ou Contratos
    const revTarget = Math.round((14000 * scale) / 1000) * 1000;
    templates.push({
      kind: 'sell_revenue',
      title: `Meta Comercial (R$ ${revTarget.toLocaleString('pt-BR')})`,
      desc: `Fature R$ ${revTarget.toLocaleString('pt-BR')} vendendo grãos na Bolsa ou em Contratos.`,
      target: revTarget,
      reward: Math.round(5800 * scale),
      xp: Math.round(100 * scale),
      icon: '📈'
    });

    // 6. Rotação de Culturas real!
    templates.push({
      kind: 'rotation_plant',
      title: 'Rotação de Culturas Inteligente',
      desc: 'Plante uma cultura DIFERENTE da última colhida em qualquer talhão (+8% bônus real!).',
      target: 1,
      reward: Math.round(6400 * scale),
      xp: Math.round(110 * scale),
      icon: '🔄'
    });

    // 7. Evolução Travian (Prédio ou Talhão)
    const canUp = Object.keys(BUILDINGS).some((b) => (state.buildings[b] || 0) < BUILDINGS[b].maxLevel)
      || unlockedFields.some((f) => f.level < 5);
    if (canUp) {
      templates.push({
        kind: 'upgrade_any',
        title: 'Modernização da Fazenda',
        desc: 'Conclua 1 evolução de Prédio na Sede ou de Infraestrutura em um Talhão.',
        target: 1,
        reward: Math.round(7200 * scale),
        xp: Math.round(125 * scale),
        icon: '🏗️'
      });
    }

    // 8. Cumprir Contrato Premiado
    templates.push({
      kind: 'contract_done',
      title: 'Fornecedor de Confiança',
      desc: 'Entregue 1 Contrato Premiado na aba Silo, Bolsa & Contratos.',
      target: 1,
      reward: Math.round(7500 * scale),
      xp: Math.round(130 * scale),
      icon: '🤝'
    });

    const candidates = templates.filter((t) => !exclude.includes(t.kind));
    const pick = (candidates.length > 0 ? candidates : templates)[Math.floor(Math.random() * (candidates.length || templates.length))];
    return Object.assign({ id: `dyn_${Date.now()}_${missionSeq}`, progress: 0, claimed: false }, pick);
  }

  // ==========================================================================
  // Eventos Imersivos de Safra (Decisões Reais com o Consultor Agrônomo!)
  // ==========================================================================
  function rollFarmEvent(state, world) {
    const unlocked = world.fields.filter((f) => f.unlocked);
    const hasCrops = unlocked.some((f) => f.cropId && f.growth < 0.98);
    const pool = [
      {
        id: 'evt_porto',
        speaker: 'Dr. Carlos • Consultor de Mercado',
        icon: '🚢',
        title: 'Demanda Forte no Porto de Paranaguá!',
        text: 'Navios graneleiros anteciparam embarque e a cotação de Soja e Milho disparou hoje! Como deseja agir?',
        choices: [
          { id: 'boost_market', label: '📈 Aproveitar alta (+22% na Bolsa hoje)', style: 'accent' },
          { id: 'sign_bonus',   label: '🤝 Fechar adiantamento de frete (+R$ 4.200)', style: 'gold' }
        ]
      },
      {
        id: 'evt_coop_promo',
        speaker: 'Cooperativa Agrícola Local',
        icon: '🚛',
        title: 'Carga Promocional de Insumos na Estrada!',
        text: 'Um caminhão da cooperativa está passando pela região com sobra de Calcário e Adubo MAP/NPK a preço de custo.',
        choices: [
          { id: 'buy_combo', label: '🛒 Comprar Lote (600kg NPK + 5t Calcário por R$ 2.100)', style: 'accent' },
          { id: 'skip',      label: 'Deixar passar desta vez', style: 'neutral' }
        ]
      },
      {
        id: 'evt_embrapa',
        speaker: 'Pesquisadora Ana • Dia de Campo EMBRAPA',
        icon: '🔬',
        title: 'Convite para Dia de Campo na Sua Fazenda!',
        text: 'Técnicos querem visitar seus talhões para demonstrar práticas de Plantio Direto e calibragem de plantadeiras.',
        choices: [
          { id: 'host_day',  label: '🎓 Receber visita (+180 XP + análise grátis +pH/NPK leve)', style: 'accent' },
          { id: 'sponsor',   label: '💰 Cobrar taxa de demonstração (+R$ 5.500 +60 XP)', style: 'gold' }
        ]
      },
      {
        id: 'evt_neighbor',
        speaker: 'Seu Antônio • Fazenda Vizinha',
        icon: '🚜',
        title: 'Vizinho Precisa de Ajuda na Janela de Plantio',
        text: 'A plantadeira do vizinho quebrou antes da chuva! Ele oferece pagar bem por uma consultoria e peças sobressalentes.',
        choices: [
          { id: 'help_paid', label: '🤝 Ajudar o vizinho (+R$ 4.800 +100 XP)', style: 'accent' },
          { id: 'trade_ins', label: '🧪 Trocar por 10L de Fungicida + 10L de Inseticida', style: 'blue' }
        ]
      }
    ];

    if (hasCrops) {
      pool.push({
        id: 'evt_pest_alert',
        speaker: 'Alerta Fitossanitário Regional',
        icon: '🐛',
        title: 'Pressão de Pragas & Fungos na Região!',
        text: 'Monitoramento regional detectou focos de pragas voando com o vento. Uma pulverização preventiva barata protege todos os talhões agora.',
        choices: [
          { id: 'prevent_all', label: '🛡️ Proteção Preventiva Global (R$ 1.800 — zera risco hoje)', style: 'accent' },
          { id: 'risk_it',     label: '🎲 Arriscar sem aplicar (economizar caixa)', style: 'warn' }
        ]
      });
    }

    if (state.weather === 'sol') {
      pool.push({
        id: 'evt_veranico',
        speaker: 'Estação Meteorológica',
        icon: '🌡️',
        title: 'Veranico Quente Detectado!',
        text: 'A umidade relativa caiu e a evapotranspiração aumentou. Talhões com palhada SPD ou Pivô Nv.5 resistem melhor!',
        choices: [
          { id: 'irrigate_help', label: '💧 Ativar manejo de conservação (R$ 1.200 -> +16% umidade em todos)', style: 'blue' },
          { id: 'trust_spd',     label: '🌿 Confiar na palhada / Pivô (Grátis, +80 XP)', style: 'accent' }
        ]
      });
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ==========================================================================
  // Fórmulas Agronômicas Reais (com Estação do Ano + Patente do Produtor!)
  // ==========================================================================

  function phFactor(ph, idealRange) {
    const [minP, maxP] = idealRange;
    if (ph >= minP && ph <= maxP) return 1.0;
    if (ph < minP) return Math.max(0.42, 1.0 - (minP - ph) * 0.42);
    return Math.max(0.7, 1.0 - (ph - maxP) * 0.22);
  }

  function estimateYield(fieldState, cropId, plantQuality, labLevel, useFert, useInoculant, day, producerXp) {
    const crop = CROPS[cropId];
    if (!crop || crop.isCoverCrop) return { scPerHa: 0, totalSc: 0, factor: 1, breakdown: [] };

    const s = fieldState.soil;
    const lvDef = FIELD_LEVELS[fieldState.level] || FIELD_LEVELS[1];

    const phF = phFactor(s.ph, crop.idealPh);
    const effN = Math.min(100, s.n + (useFert ? 14 : 0) + (useInoculant && crop.fixesNitrogen > 0 ? 18 : 0));
    const effP = Math.min(100, (s.p + (useFert ? 34 : 0)) * (0.55 + 0.45 * phF));
    const effK = Math.min(100, s.k + (useFert ? 22 : 0));

    const nR = crop.nDemand > 0 ? Math.min(1.12, effN / crop.nDemand) : 1.0;
    const pR = Math.min(1.12, effP / crop.pDemand);
    const kR = Math.min(1.12, effK / crop.kDemand);
    const nutrF = Math.max(0.32, Math.min(nR, pR, kR) * 0.62 + ((nR + pR + kR) / 3) * 0.38);

    const compF = s.compaction <= 25 ? 1.0 : Math.max(0.5, 1.0 - ((s.compaction - 25) / 75) * 0.5);
    const standF = 0.38 + 0.62 * (plantQuality || 0.9);
    const spdF = s.residue >= 45 ? 1.09 : (s.residue >= 25 ? 1.03 : 0.98);
    const rotF = (fieldState.lastCropId && fieldState.lastCropId !== cropId) ? 1.08 : (fieldState.lastCropId === cropId ? 0.93 : 1.0);
    const healthF = Math.max(0.28, 1.0 - (s.weeds / 100) * 0.40 - (s.pests / 100) * 0.40 - (s.disease / 100) * 0.45);
    const waterF = fieldState.level >= 5 ? 1.03 : (0.5 + 0.5 * (fieldState.waterHealth !== undefined ? fieldState.waterHealth : 0.92));

    // Bônus de Estação do Ano!
    const { season } = getSeasonForDay(day || 1);
    const isSeasonFav = season.bonusCrops.includes(cropId);
    const seasonBonus = isSeasonFav ? (1 + season.bonusPct / 100) : 1.0;

    // Bônus de Infraestrutura, Laboratório e Patente do Produtor!
    const infraBonus = lvDef.bonus;
    const labBonus = 1.0 + Math.max(0, (labLevel || 1) - 1) * 0.04;
    const rankBonus = 1.0 + (getRankForXp(producerXp || 0).cur.bonusPct / 100);

    const factor = phF * nutrF * compF * standF * spdF * rotF * healthF * waterF * infraBonus * labBonus * seasonBonus * rankBonus;
    const scPerHa = crop.baseYieldScHa * factor;
    const totalSc = scPerHa * fieldState.def.ha;

    const breakdown = [];
    if (isSeasonFav) breakdown.push({ ok: true, text: `${season.icon} ${season.name} (+${season.bonusPct}%)` });
    if (phF < 0.88) breakdown.push({ ok: false, text: `Acidez (pH ${s.ph.toFixed(1)}) limita Fósforo` });
    else breakdown.push({ ok: true, text: `pH ideal (${s.ph.toFixed(1)})` });
    if (compF < 0.88) breakdown.push({ ok: false, text: `Compactação (${Math.round(s.compaction)}%)` });
    if (s.weeds > 30) breakdown.push({ ok: false, text: `Daninhas (${Math.round(s.weeds)}%)` });
    if (rotF > 1.0) breakdown.push({ ok: true, text: `Rotação de Culturas (+8%)` });
    else if (rotF < 1.0) breakdown.push({ ok: false, text: `Monocultura (-7%)` });
    if (spdF >= 1.08) breakdown.push({ ok: true, text: `Palhada SPD (+9%)` });
    if (fieldState.level >= 5) breakdown.push({ ok: true, text: `Pivô Irrigado!` });

    return { scPerHa, totalSc, factor, breakdown };
  }

  function getPhenologyStage(cropId, growth) {
    const crop = CROPS[cropId];
    if (!crop) return { code: '--', name: 'Livre' };
    for (let i = 0; i < crop.stages.length; i++) {
      if (growth <= crop.stages[i].pct || i === crop.stages.length - 1) return crop.stages[i];
    }
    return crop.stages[crop.stages.length - 1];
  }

  function getBuildingUpgradeCost(bId, curLevel) {
    const b = BUILDINGS[bId];
    if (!b || curLevel >= b.maxLevel) return 0;
    return Math.round(b.baseCost * Math.pow(b.costMult, curLevel));
  }

  function getBuildingUpgradeTime(bId, curLevel, sedeLevel) {
    const b = BUILDINGS[bId];
    const speedBonus = Math.max(0.5, 1.0 - (sedeLevel - 1) * 0.10);
    return Math.max(4, Math.round(b.baseTimeSec * Math.pow(1.42, curLevel) * speedBonus));
  }

  /**
   * Retorna diagnóstico + AÇÃO RECOMENDADA 1-CLIQUE inteligente para o talhão!
   */
  function diagnoseField(fieldState) {
    const s = fieldState.soil;
    if (fieldState.cropId && fieldState.growth >= 0.99) {
      const crop = CROPS[fieldState.cropId];
      return {
        level: 'ok',
        text: crop.isCoverCrop
          ? 'Cobertura pronta! Desseque para gerar +82% de palhada SPD.'
          : `${crop.shortName} maduro no ponto ideal de colheita!`,
        quickAction: crop.isCoverCrop
          ? { kind: 'spray', spray: 'herbicida', label: '🌿 Dessecar -> Virar Palhada SPD' }
          : { kind: 'harvest', label: `🌾 Colher ${crop.shortName} Agora!` }
      };
    }
    if (s.disease > 18) return { level: 'danger', text: `Foco de doença (${Math.round(s.disease)}%)! Trate antes que reduza a colheita.`, quickAction: { kind: 'spray', spray: 'fungicida', label: '🧪 Aplicar Fungicida Agora' } };
    if (s.pests > 18)   return { level: 'danger', text: `Ataque de pragas (${Math.round(s.pests)}%)! Controle imediatamente.`, quickAction: { kind: 'spray', spray: 'inseticida', label: '🐛 Aplicar Inseticida Agora' } };
    if (s.ph < 5.6 && !fieldState.cropId) return { level: 'warn', text: `Solo ácido (pH ${s.ph.toFixed(1)}) trava o Fósforo. Corrija antes de plantar!`, quickAction: { kind: 'lime', label: '🪨 Aplicar Calagem (+pH)' } };
    if (s.compaction > 52 && !fieldState.cropId) return { level: 'warn', text: `Solo compactado (${Math.round(s.compaction)}%) restringe raízes.`, quickAction: { kind: 'subsoil', label: '⚙️ Passar Subsolador' } };
    if (s.weeds > 32) return { level: 'warn', text: `Plantas daninhas (${Math.round(s.weeds)}%) competindo por água e luz.`, quickAction: { kind: 'spray', spray: 'herbicida', label: '🌿 Aplicar Herbicida' } };
    if (fieldState.cropId === 'milho' && fieldState.growth >= 0.2 && fieldState.growth <= 0.65 && s.n < 62) {
      return { level: 'warn', text: 'Milho em estádio V4-V8 precisa de Nitrogênio em cobertura!', quickAction: { kind: 'fert', label: '💧 Aplicar Ureia em Cobertura' } };
    }
    return { level: 'ok', text: 'Condições agronômicas excelentes! Solo equilibrado e saudável.', quickAction: null };
  }

  return {
    SEASONS,
    RANKS,
    CROPS,
    PLANT_MODES,
    BUILDINGS,
    FIELD_LEVELS,
    FIELD_DEFS,
    SUPPLIES,
    FLEET_UPGRADES,
    getRankForXp,
    getSeasonForDay,
    generateDynamicMission,
    rollFarmEvent,
    estimateYield,
    getPhenologyStage,
    getBuildingUpgradeCost,
    getBuildingUpgradeTime,
    diagnoseField
  };
})();
