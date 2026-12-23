/* ===== entities.js —— 地图、路径、敌人、法师、攻击效果 =====
 * 只保留横屏 3D 版：1280×800 宽地图（16:10）+ 三条固定进攻路线（竖屏单路已移除）。
 */
(function () {
  /* ---------- 画布与角色尺寸的唯一来源 ---------- */
  const GEO = { key: 'landscape', W: 1280, H: 800, mageY: 752, lanes: 3, hitR: 25,
    mobSize: 39, eliteSize: 47, bossSize: 78, pathW: 30, pathBends: 3,
    panelW: 560, fontScale: 1 };

  /* 设计基准：一发普通箭的伤害。怪血一律按"需要几发"来定，
   * 这样"答对必倒一只"是规则保证的，不是靠数值碰运气。 */
  const REF_DMG = 60;

  /* ---------- 每张路的长度与取样（怪物沿路走用） ---------- */
  function polyLen(pts) {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return s;
  }
  function pointAt(pts, d) {  // 沿折线走 d 像素后的坐标
    if (d <= 0) return { x: pts[0].x, y: pts[0].y };
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (acc + seg >= d) { const t = seg ? (d - acc) / seg : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
      acc += seg;
    }
    const last = pts[pts.length - 1];
    return { x: last.x, y: last.y };
  }

  /* ---------- 路径生成 ---------- */
  /* 固定三条路：坐标从横屏背景图里量出来的沙路中心线，怪物沿固定路线推进。 */
  const FIXED_LANES = [
    /* 左路：门洞(215,195) → 左下弯到最左(160,400) → 右下回收 → 汇合(643,768)
       坐标全部按 assets/bg-landscape.jpg 叠网格读出来的沙路中心线 */
    [[215,195],[208,235],[196,275],[180,315],[167,355],[160,395],[161,430],[168,462],[180,492],[198,520],
     [222,548],[254,576],[294,604],[342,632],[396,660],[452,688],[508,714],[558,738],[600,756],[630,766],[643,768]],
    /* 中路：门洞(610,195) → 略左弯到(575,480) → 右下收回 → 汇合 */
    [[610,195],[606,235],[601,275],[597,315],[592,355],[587,395],[581,435],[576,470],[575,505],
     [577,540],[582,575],[590,610],[600,645],[612,680],[624,712],[634,740],[641,758],[643,768]],
    /* 右路：门洞(985,195) → 右下弯到最右(1045,430) → 左下回收 → 汇合 */
    [[985,195],[993,235],[1004,275],[1014,315],[1024,355],[1034,395],[1042,430],[1044,462],[1040,492],
     [1030,520],[1014,548],[992,576],[964,604],[928,632],[886,660],[838,688],[786,714],[734,738],[690,756],
     [658,766],[643,768]],
  ];
  function lanePath(idx) {
    return FIXED_LANES[idx % FIXED_LANES.length].map(q => ({ x: q[0], y: q[1] }));
  }

  function generatePaths() {
    const n = GEO.lanes;
    const out = [];
    for (let i = 0; i < n; i++) out.push(lanePath(i));
    return out.map(pts => {
      const len = polyLen(pts);
      return { pts, len, end: pts[pts.length - 1] };
    });
  }

  const PATHS = generatePaths();
  const PATH = PATHS[0].pts;

  /* ---------- 装饰物（避开所有路） ---------- */
  function isNearAnyPath(x, y, minDist) {
    for (const p of PATHS) {
      const pts = p.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const p1 = pts[i], p2 = pts[i + 1];
        const dx = p2.x - p1.x, dy = p2.y - p1.y, len2 = dx * dx + dy * dy;
        if (len2 === 0) continue;
        let t = ((x - p1.x) * dx + (y - p1.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        if (Math.hypot(x - (p1.x + t * dx), y - (p1.y + t * dy)) < minDist) return true;
      }
    }
    return false;
  }

  function generateDecorations() {
    const decos = [];
    const types = [
      { name: 'bush', weight: 4, sizeRange: [16, 28] },
      { name: 'rock', weight: 2, sizeRange: [14, 24] },
      { name: 'flower', weight: 5, sizeRange: [8, 14] },
      { name: 'mushroom', weight: 2, sizeRange: [10, 16] },
    ];
    const MAP_W = GEO.W, MAP_H = GEO.H;
    const clear = GEO.pathW + 26;
    const totalWeight = types.reduce((s, t) => s + t.weight, 0);
    function pickType() {
      let r = Math.random() * totalWeight;
      for (const t of types) { r -= t.weight; if (r <= 0) return t; }
      return types[0];
    }
    /* 在某条路边上取一个点（垂直于路的方向偏出去），让草和灌木沿着路长。 */
    function pointBesidePath() {
      const p = PATHS[Math.floor(Math.random() * PATHS.length)];
      const d = Math.random() * p.len;
      const a = pointAt(p.pts, d), b = pointAt(p.pts, Math.min(p.len, d + 2));
      const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const off = clear + 6 + Math.random() * 40;
      return { x: a.x + (-ty / tl) * off * side, y: a.y + (tx / tl) * off * side };
    }
    const count = Math.round((50 + Math.random() * 30) * (MAP_W * MAP_H) / (640 * 960));
    let attempts = 0;
    while (decos.length < count && attempts < count * 10) {
      attempts++;
      let x, y;
      if (Math.random() < 0.55) {
        const q = pointBesidePath(); x = q.x; y = q.y;
        if (x < 30 || x > MAP_W - 30 || y < 30 || y > MAP_H - 100) continue;
      } else {
        x = 30 + Math.random() * (MAP_W - 60);
        y = 30 + Math.random() * (MAP_H - 100);
      }
      if (isNearAnyPath(x, y, clear)) continue;
      if (Math.hypot(x - MAP_W / 2, y - GEO.mageY) < 70) continue;
      /* 洞口在路的起点下面一点，别让装饰物压住它 */
      let onPortal = false;
      for (const p of PATHS) { if (Math.hypot(x - p.pts[0].x, y - (p.pts[0].y + 150)) < 74) { onPortal = true; break; } }
      if (onPortal) continue;
      let tooClose = false;
      for (const d of decos) { if (Math.hypot(x - d.x, y - d.y) < 30) { tooClose = true; break; } }
      if (tooClose) continue;
      const type = pickType();
      const baseSize = type.sizeRange[0] + Math.random() * (type.sizeRange[1] - type.sizeRange[0]);
      decos.push({ type: type.name, x, y, size: Math.round(baseSize * (1 + Math.random() * 2)), rotation: Math.random() * Math.PI * 2, colorShift: Math.random() * 0.3 - 0.15 });
    }
    decos.sort((a, b) => a.y - b.y);
    return decos;
  }

  const DECORATIONS = generateDecorations();

  /* ---------- 法师定义 ---------- */
  const MAGE_TYPES = [
    { name: '火焰法师', emoji: '🔥', sprite: 'fire_mage', x: GEO.W / 2, y: GEO.mageY, baseDmg: REF_DMG, baseRange: 260, baseFireRate: 0.6, baseHp: 150, color: '#ff4400' },
    { name: '冰霜女巫', emoji: '❄️', sprite: 'ice_witch', x: GEO.W / 2, y: GEO.mageY, baseDmg: REF_DMG, baseRange: 260, baseFireRate: 0.6, baseHp: 150, color: '#00aaff' },
    { name: '自然德鲁伊', emoji: '🌿', sprite: 'nature_druid', x: GEO.W / 2, y: GEO.mageY, baseDmg: REF_DMG, baseRange: 260, baseFireRate: 0.6, baseHp: 150, color: '#44aa44' },
    { name: '暗影术士', emoji: '🌑', sprite: 'shadow_warlock', x: GEO.W / 2, y: GEO.mageY, baseDmg: REF_DMG, baseRange: 260, baseFireRate: 0.6, baseHp: 150, color: '#aa44ff' },
  ];
  /* 法师由营地里选（存在 mathguard_meta.mage 里），默认火焰法师 */
  const MAGE = (function () {
    if (typeof Rooms === 'undefined') return MAGE_TYPES[0];
    const want = Rooms.meta().mage;
    return MAGE_TYPES.filter(m => m.sprite === want)[0] || MAGE_TYPES[0];
  })();

  /* ---------- 连击：伤害倍率 + 箭种升档 ---------- */
  const COMBO_BONUS = { dmgPerCombo: 0.06, rangePerCombo: 0.08, maxComboMult: 2.4 };
  /* 连击到几点换成哪一档箭（ATK_LEVELS 的下标） */
  const TIER_STEPS = [0, 8, 18, 32, 48];
  function tierFor(combo) {
    let t = 0;
    for (let i = 0; i < TIER_STEPS.length; i++) if (combo >= TIER_STEPS[i]) t = i;
    return t;
  }

  /* ---------- 敌人模板 ----------
   * hits = 需要几发才倒（按 REF_DMG 算），travel = 从门口走到法师要几秒
   */
  const ENEMY_TYPES = {
    rabbit:  { emoji: '🐇', sprite: 'rabbit',  name: '疾行兔',   hits: 1, travel: 20, score: 10, ability: 'dash' },
    turtle:  { emoji: '🐢', sprite: 'turtle',  name: '厚甲龟',   hits: 3, travel: 44, score: 15, ability: 'regen' },
    /* 12-06 他拍板：哥布林不带护盾了。以前只要孩子答得不太差，哥布林几乎只只带盾（淡蓝圈），
       第一发只破盾不伤血 → 头上永远"2 发"，跟"答对必倒一只"打架。现在一箭倒。 */
    goblin:  { emoji: '👹', sprite: 'goblin',  name: '哥布林',   hits: 1, travel: 30, score: 12 },
    ghost:   { emoji: '👻', sprite: 'ghost',   name: '数字幽灵', hits: 2, travel: 28, score: 18, ability: 'split' },
    slime:   { emoji: '🦠', sprite: 'slime',   name: '史莱姆',   hits: 1, travel: 26, score: 8,  ability: 'blink' },
    dragon:  { emoji: '🌋', sprite: 'boss_lavaslime', name: '熔岩魔王', hits: 0, travel: 64, score: 80,  ability: 'rage' },
    golem:   { emoji: '🗿', sprite: 'boss_golem',   name: '岩石守卫', hits: 0, travel: 78, score: 100, ability: 'armor' },
    phoenix: { emoji: '🔥', sprite: 'boss_phoenix', name: '不死凤凰', hits: 0, travel: 60, score: 70,  ability: 'revive' },
    ancient_dragon: { emoji: '🐲', sprite: 'boss_ancient', name: '远古神龙', hits: 0, travel: 86, score: 200, ability: 'ultimate' },
    /* ---- 12-19 Boss 池扩充（12 个，每幕从 ACTS.bossPool 随机抽 1 个）：hits 0 = 用格数，travel 决定脚程 ----
       armor：每发只掉 1 格（总格数减半 → 需要的答对数不变）；shield：开场挡掉第一发；summon：周期召小怪；
       dash：周期冲刺；rage：残血加速；revive：半血复活；ultimate：半血龙威加速。 */
    ogre_chief:     { emoji: '👹', sprite: 'boss_evil',  name: '食人魔酋长', hits: 0, travel: 70, score: 90,  ability: 'shield' },
    dire_wolf:      { emoji: '🐺', sprite: 'boss_evil',  name: '荒原狼王',   hits: 0, travel: 54, score: 80,  ability: 'dash' },
    stag_lord:      { emoji: '🦌', sprite: 'boss_evil',  name: '林间鹿王',   hits: 0, travel: 66, score: 80,  ability: 'rage' },
    frost_jotun:    { emoji: '🧊', sprite: 'boss_golem', name: '霜巨人',     hits: 0, travel: 82, score: 100, ability: 'armor' },
    spider_queen:   { emoji: '🕷️', sprite: 'boss_evil',  name: '蛛后',       hits: 0, travel: 68, score: 100, ability: 'summon',
      summon: { kind: 'rabbit', look: 'spider', n: 2, every: 8.5, cap: 4, text: '🕷️ 蛛后产卵！' } },
    stone_idol:     { emoji: '🗿', sprite: 'boss_golem', name: '山岭石像',   hits: 0, travel: 84, score: 90,  ability: 'armor' },
    buried_king:    { emoji: '👑', sprite: 'boss_evil',  name: '埋葬之王',   hits: 0, travel: 82, score: 120, ability: 'summon',
      summon: { kind: 'goblin', look: 'mummy', n: 2, every: 9, cap: 4, text: '👑 法老随从！' } },
    bone_giant:     { emoji: '💀', sprite: 'boss_evil',  name: '骸骨巨人',   hits: 0, travel: 90, score: 160, ability: 'shield' },
    /* ---- 12-19 幕中小王（L3b）：不打 Boss 房，在「精英战斗」或本幕最后一场战斗房里半场刷 1 只；
       不是 isBoss（不牵扯 Boss 结算/漏怪 50），血量走 miniBossHp（2~3 发），漏进城扣中档伤害 ----
       travel 介于精英怪与终局 Boss 之间 */
    mini_knight:    { emoji: '⚔️', sprite: 'boss_evil', name: '骷髅骑士', hits: 0, travel: 34, score: 55 },
    mini_gargoyle:  { emoji: '🦇', sprite: 'boss_evil', name: '石像鬼王', hits: 0, travel: 32, score: 55 },
    mini_brute:     { emoji: '👹', sprite: 'boss_evil', name: '巨魔',     hits: 0, travel: 30, score: 65 },
    mini_brood:     { emoji: '🕷️', sprite: 'boss_evil', name: '蛛母',     hits: 0, travel: 36, score: 65 },
    mini_necro:     { emoji: '☠️', sprite: 'boss_evil', name: '死灵法师', hits: 0, travel: 42, score: 80 },
  };

  /* ---------- 幕：一局的骨架 ----------
   * 每幕 5 分钟，幕末一个 Boss；三幕打完 = 守住 = 通关（一局约 15 分钟）。
   * 出怪间隔按孩子实测答题速度（约 9~11 题/分钟）定：每分钟来的怪比她能打完的略少，
   *   这样"答对一定有一只可打"，压力来自越走越快的第三幕，不是打不动的血厚怪。
   */
  const ACTS = [
    { time: 300, interval: 8.0, jitter: 0.3, cap: 4, elite: 0.00, boss: 'golem',
      bossPool: ['golem', 'ogre_chief', 'dire_wolf', 'stag_lord'],
      miniPool: ['mini_knight', 'mini_gargoyle'], name: '第一幕 · 城门外的动静' },
    { time: 300, interval: 7.2, jitter: 0.3, cap: 5, elite: 0.16, boss: 'phoenix',
      bossPool: ['phoenix', 'frost_jotun', 'spider_queen', 'stone_idol'],
      miniPool: ['mini_brute', 'mini_brood', 'mini_gargoyle'], name: '第二幕 · 火把亮起来了' },
    { time: 300, interval: 6.4, jitter: 0.28, cap: 6, elite: 0.28, boss: 'ancient_dragon',
      bossPool: ['ancient_dragon', 'dragon', 'buried_king', 'bone_giant'],
      miniPool: ['mini_necro', 'mini_brood', 'mini_brute'], name: '第三幕 · 远古神龙醒了' },
  ];
  const BOSS_AT = 230;   // 幕内第几秒放 Boss（走完剩下的路刚好压到尾）
  const POOLS = [
    ['goblin', 'slime'],                      // 第一幕
    ['goblin', 'slime', 'rabbit', 'ghost'],   // 第二幕
    ['goblin', 'slime', 'rabbit', 'ghost', 'turtle'],  // 第三幕
  ];
  /* 血量刻意按"一发基准"贴着：1 击怪始终一箭倒，越到后面靠"来得勤、走得快"加压，不靠血厚
     —— 答对必倒一只，这才是要的手感 */
  const HP_ACCEL = [1.0, 1.05, 1.10];         // 普通怪随幕加的一档血量
  /* 房间制把"越走越快"拉一档（原来 1.0/0.9/0.8，实测孩子照样一只不漏） */
  const TRAVEL_ACCEL = [1.0, 0.80, 0.62];     // 随幕走得快一点

  function mobHp(kind, act, elite) {
    const t = ENEMY_TYPES[kind];
    const hits = (t.hits || 1) + (elite ? 1 : 0);
    return Math.round(REF_DMG * hits * (HP_ACCEL[act - 1] || 1) * 0.95);
  }
  function mobSpeed(kind, act, pathLen) { return pathLen / Math.max(12, (ENEMY_TYPES[kind].travel || 30) * (TRAVEL_ACCEL[act - 1] || 1)); }
  /* 每局每幕的 Boss 由 main.js 预先抽好（bossPick），这里按实际出场的 Boss 类型算速度 */
  function bossSpeed(act, pathLen, kind) {
    const a = ACTS[Math.min(Math.max(1, act), ACTS.length) - 1];
    const t = ENEMY_TYPES[kind] || ENEMY_TYPES[(a.bossPool && a.bossPool[0]) || a.boss];
    return pathLen / Math.max(20, t.travel);
  }
  /* 幕中小王血量：2~3 发（约终局 Boss 的 1/3），随幕略增 */
  const MINI_HITS = [2, 3, 3];
  function miniBossHp(act) {
    return Math.round(REF_DMG * (MINI_HITS[Math.min(Math.max(1, act), 3) - 1] || 3) * (HP_ACCEL[Math.min(Math.max(1, act), 3) - 1] || 1) * 0.95);
  }
  /* Boss 用"格子"表示还要几发：普通 Boss 每中一发掉 2 格；armor 型 Boss 每发只掉 1 格（总格数减半，答对数不变） */
  function bossGrids(act) { return [8, 10, 14][act - 1] || 8; }
  function bossHp(act, kind) {
    const a = ACTS[Math.min(Math.max(1, act), ACTS.length) - 1];
    const t = ENEMY_TYPES[kind] || ENEMY_TYPES[(a.bossPool && a.bossPool[0]) || a.boss];
    const g = bossGrids(act);
    return Math.round(REF_DMG * (g / 2) * 1.05);
  }

  /* ---------- 技能保留概率（沿用原来的 perf 门槛） ---------- */
  const ABILITY_THRESHOLDS = { shield: 20, dash: 30, regen: 45, blink: 60, split: 50, rage: 65, armor: 70, revive: 75, slow: 80, poison: 82, dodge: 85, counter: 88, multi: 90, summon: 95, ultimate: 100 };
  function shouldKeepAbility(ability, perf) {
    if (!ability) return false;
    const threshold = ABILITY_THRESHOLDS[ability] || 50;
    return Math.random() < Math.max(0, Math.min(1, (perf - threshold) / 20));
  }

  /* ---------- L4 玩法随机（12-19）：每局群落特性 + 普通/精英怪随机技能 + Boss 词缀 ---------- */
  /* 每局从下面抽 1 个「群落特性」：给对应技能加权（权重×3 左右），让每局遇到的技能组合不同；none = 无偏重 */
  const RUN_MODS = [
    { key: 'none',  name: '平静群落', icon: '🌿', desc: '怪物技能不偏科', w: 24, bias: {} },
    { key: 'swift', name: '疾风群落', icon: '💨', desc: '冲刺 / 瞬移 更常见', w: 18, bias: { dash: 3, blink: 3 } },
    { key: 'split', name: '分裂群落', icon: '👥', desc: '分裂 / 护盾 更常见', w: 16, bias: { split: 3, shield: 1.5 } },
    { key: 'ward',  name: '护盾群落', icon: '🛡️', desc: '护盾 / 再生 更常见', w: 14, bias: { shield: 3, regen: 2 } },
    { key: 'wild',  name: '狂野群落', icon: '🔥', desc: '再生 / 复活 更常见', w: 14, bias: { regen: 3, revive: 2.5 } },
  ];
  function runModOf(key) {
    for (const m of RUN_MODS) if (m.key === key) return m;
    return RUN_MODS[0];
  }
  function rollRunMod() {
    let total = 0;
    for (const m of RUN_MODS) total += m.w;
    let r = Math.random() * total;
    for (const m of RUN_MODS) { r -= m.w; if (r <= 0) return m.key; }
    return RUN_MODS[0].key;
  }
  /* ---------- L5 天候（12-22）：每局再抽 1 条轻量"天候"，和群落特性/词缀互不冲突 ----------
     只做小偏向，不直接送大数值；一条天候只改一处规则，孩子看浮字就知道今天有什么不一样 */
  const WEATHERS = [
    { key: 'clear', name: '晴天', icon: '☀️', desc: '没有额外变化', w: 16 },
    { key: 'wind',  name: '山风', icon: '🌬️', desc: '答得快更容易拿快答金币（宽限 +35%）', w: 21, fastBonus: 1.35 },
    { key: 'mist',  name: '薄雾', icon: '🌫️', desc: '小怪放慢脚步（移速 −6%）', w: 21, enemySpeed: 0.94 },
    { key: 'star',  name: '星夜', icon: '✨', desc: '宝箱更容易掉（起掉/保底击杀数 ×0.75，掉率 ×1.5）', w: 21, chestThreshold: 0.75, chestChance: 1.5 },
    { key: 'snow',  name: '落雪', icon: '❄️', desc: '每答对一题多 +1 经验', w: 21, xpPerCorrect: 1 },
  ];
  function weatherOf(key) {
    for (const w of WEATHERS) if (w.key === key) return w;
    return WEATHERS[0];
  }
  function rollWeather() {
    let total = 0;
    for (const w of WEATHERS) total += w.w;
    let r = Math.random() * total;
    for (const w of WEATHERS) { r -= w.w; if (r <= 0) return w.key; }
    return WEATHERS[0].key;
  }
  /* 普通/精英怪随机技能池：按幕开放，精英池更大；只给「本来没带技能」的怪抽（兔子/乌龟/幽灵/史莱姆的天生技能照旧） */
  const MOB_SKILLS = [
    { normal: ['dash', 'blink', 'regen'], elite: ['dash', 'blink', 'regen', 'shield'], normalChance: 0.06, eliteChance: 0.55 },
    { normal: ['dash', 'blink', 'regen', 'shield', 'split'], elite: ['dash', 'blink', 'regen', 'shield', 'split', 'revive'], normalChance: 0.14, eliteChance: 0.80 },
    { normal: ['dash', 'blink', 'regen', 'shield', 'split'], elite: ['dash', 'blink', 'regen', 'shield', 'split', 'revive'], normalChance: 0.22, eliteChance: 0.95 },
  ];
  function rollMobSkill(act, elite, bias) {
    const cfg = MOB_SKILLS[Math.min(Math.max(1, act || 1), 3) - 1];
    const chance = elite ? cfg.eliteChance : cfg.normalChance;
    if (Math.random() >= chance) return null;
    const pool = elite ? cfg.elite : cfg.normal;
    let total = 0;
    for (const sk of pool) total += (bias && bias[sk]) || 1;
    let r = Math.random() * total;
    for (const sk of pool) { r -= (bias && bias[sk]) || 1; if (r <= 0) return sk; }
    return pool[pool.length - 1];
  }
  /* 每局每幕 Boss 抽 1 个词缀（每局 3 个；和 Boss 自身技能不重复语义）：
     厚甲 +2 格 / 疾行 +15% 移速 / 护盾 +1 层 / 再生 回格（有次数上限）/ 召唤 援军 / 狂怒 半血加速 / 不灭 25% 格数复活 */
  const BOSS_AFFIXES = {
    tough:   { name: '厚甲', icon: '🛡️', color: '#d4af37', desc: '多 2 格（多答对 1 发）' },
    swift:   { name: '疾行', icon: '💨', color: '#7ec8e3', desc: '移动速度 +15%' },
    ward:    { name: '护盾', icon: '🔰', color: '#9be7ff', desc: '开场多 1 层护盾' },
    regen:   { name: '再生', icon: '💚', color: '#58d68d', desc: '每 11 秒回复 1 格（最多 2 次）' },
    call:    { name: '召唤', icon: '🌀', color: '#c08cff', desc: '每 9 秒召唤 2 只援军' },
    fury:    { name: '狂怒', icon: '💢', color: '#ff6b3d', desc: '半血后加速 40%' },
    undying: { name: '不灭', icon: '♻️', color: '#ff8ad8', desc: '倒下后以 25% 格数复活' },
  };
  const BOSS_AFFIX_POOLS = [
    ['tough', 'swift', 'ward', 'call'],
    ['tough', 'swift', 'ward', 'regen', 'call', 'fury'],
    ['tough', 'swift', 'ward', 'regen', 'call', 'fury', 'undying'],
  ];
  function affixFits(key, bossKind) {
    const t = ENEMY_TYPES[bossKind] || {};
    if (key === 'call' && t.ability === 'summon') return false;
    if (key === 'fury' && (t.ability === 'rage' || t.ability === 'ultimate')) return false;
    if (key === 'undying' && t.ability === 'revive') return false;
    return true;
  }
  function affixRoll(act, bossKind, avoid) {
    const pool = (BOSS_AFFIX_POOLS[Math.min(Math.max(1, act || 1), 3) - 1] || BOSS_AFFIX_POOLS[0]).filter(k => affixFits(k, bossKind));
    const use = pool.length ? pool : ['tough'];
    const avoidList = Array.isArray(avoid) ? avoid : (avoid ? [avoid] : []);
    let choices = use.filter(k => avoidList.indexOf(k) < 0);
    if (!choices.length) choices = use;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  /* ---------- 攻击等级定义(5级，接连击后生效) ---------- */
  const ATK_LEVELS = [
    { name: '普通箭', emoji: '🏹', color: '#a0c4ff', dmg: 1.0, splash: 0, chain: 0, nova: false, desc: '单体' },
    { name: '火箭',   emoji: '🔥', color: '#ffd166', dmg: 1.3, splash: 0, chain: 0, nova: false, desc: '打得更疼' },
    { name: '冰爆箭', emoji: '❄️', color: '#7ec8e3', dmg: 1.3, splash: 70, chain: 0, nova: false, desc: '炸开一片' },
    { name: '雷链箭', emoji: '⚡', color: '#d9b8ff', dmg: 1.2, splash: 0, chain: 3, nova: false, desc: '连穿 3 只' },
    { name: '终极激光',emoji: '🌟', color: '#fff2b0', dmg: 1.5, splash: 0, chain: 0, nova: true, desc: '全屏一起打' },
  ];

  window.Ent = {
    GEO, REF_DMG, PATHS, PATH, DECORATIONS, MAGE, MAGE_TYPES, COMBO_BONUS, TIER_STEPS,
    ENEMY_TYPES, ACTS, POOLS, BOSS_AT, ATK_LEVELS, tierFor, polyLen, pointAt,
    mobHp, mobSpeed, bossHp, bossGrids, bossSpeed, miniBossHp, shouldKeepAbility,
    RUN_MODS, runModOf, rollRunMod, MOB_SKILLS, rollMobSkill, BOSS_AFFIXES, BOSS_AFFIX_POOLS, affixFits, affixRoll,
    WEATHERS, weatherOf, rollWeather,
  };
})();
