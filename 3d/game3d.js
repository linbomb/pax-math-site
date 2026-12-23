/* 3d/game3d.js —— 数学守卫战 3D 战斗适配器（唯一版本的战场画面）
 * 复用 cinderwatch (MIT) 的程序化材质/几何/后处理管线（3d/cw-*.js），把真实战斗状态
 * （main.js 的 enemies / bullets / mage / chestOnMap）映射到 3D 场景与结算特效。
 * 只负责“怎么画”，答题/数值/房间制等玩法逻辑仍然完全由原 js/*.js 负责。
 * 由 main.js 启动时调用 window.Game3D.init/update。
 */
var G = { phase: 'play' };
function scheduleShadows() {}

(function () {
  'use strict';
  /* 3D 素材来源：
     - 雾冠镇程序化素材库（3d/mistcrown-kit.js，全局 window.MistKit）：建筑、人物、植被、凤凰/神龙 Boss；
     - cinderwatch 原版怪物库（3d/cw-monsters.js，全局 window.CWMons，MIT）：27 种怪物的模型/装备/步态。
     cw-gfx 继续负责地表/路面/粒子/后期。 */
  const MK = window.MistKit;
  const CWM = window.CWMons;

  /* ---------- 棋盘坐标：与 entities.js 的 1280×800 地图对齐（40px = 1 单位） ---------- */
  const PX = 40, OX = 640, OZ = 400;
  const W = (typeof Ent !== 'undefined' && Ent && Ent.GEO && Ent.GEO.W) || 1280;
  const H = (typeof Ent !== 'undefined' && Ent && Ent.GEO && Ent.GEO.H) || 800;
  const wx = px => (px - OX) / PX;
  const wz = py => (py - OZ) / PX;
  const BOARD_W = 1280 / PX, BOARD_D = 800 / PX, HALF_W = BOARD_W / 2, HALF_D = BOARD_D / 2;
  /* 地表铺满范围（世界坐标）：只铺 32×20 棋盘时，镜头一正对，屏幕上下就会露出大片深色底。
     草地、岩石断崖向外多铺一大圈（仍以 0.8 为网格步长），取景按实际可玩区域贴近后，
     默认正对视角可见地面只有 x[-14.7,12.8] z[-9.1,13.3]，四边都还多铺了十几单位草地；连 ?roty=45 的斜视角（可见范围沿世界轴约 ±29）也盖得住，不再是
     “棋盘浮在深色背景上”。 */
  const GROUND = { x0: -30.4, x1: 28.0, z0: -27.2, z1: 32.0 };
  /* 装饰（树/灌木/石头）只铺在镜头实际能看到的那一圈里，外侧多余草地不浪费实例 */
  const DECOR = { x0: -17.2, x1: 15.2, z0: -11.6, z1: 15.6 };

  /* 三条路的像素折线：直接取 entities.js 的 Ent.PATHS（横屏 = FIXED_LANES），
     保证 3D 画面里怪物的实际走位与 entities.js 路径完全一致；Ent 缺失时退回固定坐标。 */
  const LANES_PX = (typeof Ent !== 'undefined' && Ent && Ent.PATHS && Ent.PATHS.length)
    ? Ent.PATHS.map(p => p.pts.map(q => [q.x, q.y]))
    : [
        [[215,195],[208,235],[196,275],[180,315],[167,355],[160,395],[161,430],[168,462],[180,492],[198,520],
         [222,548],[254,576],[294,604],[342,632],[396,660],[452,688],[508,714],[558,738],[600,756],[630,766],[643,768]],
        [[610,195],[606,235],[601,275],[597,315],[592,355],[587,395],[581,435],[576,470],[575,505],
         [577,540],[582,575],[590,610],[600,645],[612,680],[624,712],[634,740],[641,758],[643,768]],
        [[985,195],[993,235],[1004,275],[1014,315],[1024,355],[1034,395],[1042,430],[1044,462],[1040,492],
         [1030,520],[1014,548],[992,576],[964,604],[928,632],[886,660],[838,688],[786,714],[734,738],[690,756],
         [658,766],[643,768]],
      ];
  const LANES_W = LANES_PX.map(pts => pts.map(p => ({ x: wx(p[0]), z: wz(p[1]) })));
  const CASTLE = { x: wx(643), z: wz(768) };
  const LANE_COLORS = [C(0x7a3cff), C(0xff8a3c), C(0x2fb6ff)];

  /* ---------- 配色（比 cinderwatch 更亮，适合学生） ---------- */
  const P = {
    grassA: C(0x5a6f37), grassB: C(0x76874a), grassDry: C(0x8c7f55), moss: C(0x44592e),
    path: C(0xc9a56a), pathD: C(0x9a7b47), pathL: C(0xe0c08a),
    stone: COL.stone, stoneD: COL.stoneD, stoneL: COL.stoneL,
    wood: COL.wood, woodD: COL.woodD, woodL: COL.woodL,
    roof: C(0x9a3b2e), roofD: C(0x6d2a22), roofB: C(0x2f5d8a),
    gold: COL.gold, ember: COL.ember, crystal: COL.crystal,
    purple: C(0x8a5cff), cyan: C(0x54c8ff), green: C(0x59b04a), greenD: C(0x2f6a2c),
    bone: COL.bone, dark: C(0x1b1a22), eye: C(0x1a150e),
  };

  /* ---------- 小工具 ---------- */
  const rng = makeRng(20261218);
  function distToSeg(px, pz, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    let t = l2 ? ((px - a.x) * dx + (pz - a.z) * dz) / l2 : 0;
    t = clamp(t, 0, 1);
    const qx = a.x + dx * t, qz = a.z + dz * t;
    return Math.hypot(px - qx, pz - qz);
  }
  function distToLanes(x, z) {
    let m = 1e9;
    for (const lane of LANES_W) for (let i = 1; i < lane.length; i++) m = Math.min(m, distToSeg(x, z, lane[i - 1], lane[i]));
    return m;
  }
  function pointAtPx(pts, d) {
    if (d <= 0) return { x: pts[0][0], y: pts[0][1] };
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + seg >= d) { const t = seg ? (d - acc) / seg : 0; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }; }
      acc += seg;
    }
    const l = pts[pts.length - 1]; return { x: l[0], y: l[1] };
  }
  function laneLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
  const LANES_LEN = LANES_PX.map(laneLen);

  /* ---------- 材质 ---------- */
  const MAT = {};
  function initMaterials() {
    const tex = makeDetailTextures();
    SH.uTexA.value = tex.albedo; SH.uTexH.value = tex.height;
    MAT.world = litMaterial('world');
    MAT.world.side = THREE.DoubleSide;
    MAT.inst = litMaterial('inst');
  }

  /* ---------- 场景构件 ---------- */
  const S = { scene: null };

  /* ---------- 灯光池 ----------
     以前每个传送门/塔/城堡/法师/宝箱/Boss/雷劫/金龙各自 new 一个 PointLight：
     一是全场 11~12 个点光逐像素算很有压力，二是 Boss 出场时点光数量变化会让 three 把
     所有材质重新编译一遍（卡顿 200ms）。改成固定 4 个真实 PointLight，其余灯都是虚拟
     灯（Object3D，只记颜色/强度/位置，挂在原来的父节点下），每帧挑最重要的 4 盏同步给
     真实灯池。灯数固定，程序不用重编译，片元着色器里点光循环也从 11 降到 4。 */
  const VLIGHTS = [];
  const LIGHT_SLOTS = 4;
  function makeVLight(color, intensity, distance, decay, prio) {
    const l = new THREE.Object3D();
    l.isVLight = true;
    l.color = color && color.isColor ? color.clone() : new THREE.Color(color == null ? 0xffffff : color);
    l.intensity = intensity || 0;
    l.distance = distance || 0;
    l.decay = decay == null ? 2 : decay;
    l.userData.prio = prio || 10;
    l.userData.base = intensity || 0;
    l.dispose = function () { l.__dead = true; l.intensity = 0; };
    VLIGHTS.push(l);
    return l;
  }

  function meshOf(soup, cast = true, recv = true) {
    const m = new THREE.Mesh(soup.build(), MAT.world);
    m.castShadow = cast; m.receiveShadow = recv;
    return m;
  }

  function ledgeTri(S_, a, b, c, ca, cb, cc, layer, rough, o) {
    S_.tri([a[0], a[1], a[2], ca], [b[0], b[1], b[2], cb], [c[0], c[1], c[2], cc], ca, layer, rough, o);
  }

  /* 地面：草地铺满 GROUND 范围（远大于 32×20 棋盘）+ 四周边界岩石断崖 */
  function buildTerrain() {
    const soup = new Soup();
    /* 0.8 → 0.4：顶点色过渡细一倍，草地/雪地不再出现大块三角形或菱形色块 */
    const step = 0.4;
    const x0 = GROUND.x0, z0 = GROUND.z0, x1 = GROUND.x1, z1 = GROUND.z1;
    const NX = Math.round((x1 - x0) / step), NZ = Math.round((z1 - z0) / step);
    function gcol(x, z) {
      const n = fbm(x * 0.13 + 3.1, z * 0.13 + 7.7, 21, 3);
      const n2 = fbm(x * 0.55 + 1, z * 0.55 + 5, 37, 2);
      let c = mixC(P.grassA, P.grassB, smooth(0.35, 0.72, n));
      if (n2 > 0.63) c = mixC(c, P.grassDry, clamp((n2 - 0.63) * 2.4, 0, 0.8));
      if (n < 0.32) c = mixC(c, P.moss, clamp((0.36 - n) * 2.5, 0, 0.7));
      return mulC(c, 0.88 + 0.26 * n2);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const ax = x0 + i * step, az = z0 + j * step, bx = ax + step, bz = az + step;
      const ca = gcol(ax, az), cb = gcol(bx, az), cc = gcol(bx, bz), cd = gcol(ax, bz);
      const o = { uvs: 0.22, jit: 0.02 };
      /* 顶点色必须和顶点位置一一对应（a=ca、d=cd、c=cc、b=cb）。原来两块三角都把 (ax,bz) 涂成 cb，
         整条对角线颜色断层，加上逐格 fbm 阈值，草地/冬雪上会看出一片片三角形色块。 */
      ledgeTri(soup, [ax, 0, az], [ax, 0, bz], [bx, 0, bz], ca, cd, cc, L_DIRT, 0.95, o);
      ledgeTri(soup, [ax, 0, az], [bx, 0, bz], [bx, 0, az], ca, cc, cb, L_DIRT, 0.95, o);
    }
    /* 断崖四周：顶边接地面，底边向下 1.8 */
    const bt = -1.8;
    function wallQuad(a1, a2, b1, b2, cTop, cBot) {
      // a1-a2 上沿；b1-b2 下沿（同 x/z，y = bt）
      const o = { uvs: 0.3, jit: 0.05 };
      ledgeTri(soup, a1, a2, b2, cTop, cTop, cBot, L_ROCK, 0.95, o);
      ledgeTri(soup, a1, b2, b1, cTop, cBot, cBot, L_ROCK, 0.95, o);
    }
    const CW = C(0x4b4a4a), CB = C(0x2a2a2e), CW2 = C(0x5a5652);
    for (let i = 0; i < NX; i++) {
      const ax = x0 + i * step, bx = ax + step;
      const t1 = mixC(CW, CW2, rng()), t2 = mixC(CW, CW2, rng());
      // 前 (+z) 与 后 (-z)
      wallQuad([ax, 0, z1], [bx, 0, z1], [ax, bt, z1], [bx, bt, z1], t1, CB);
      wallQuad([bx, 0, z0], [ax, 0, z0], [bx, bt, z0], [ax, bt, z0], t2, CB);
    }
    for (let j = 0; j < NZ; j++) {
      const az = z0 + j * step, bz = az + step;
      const t1 = mixC(CW, CW2, rng()), t2 = mixC(CW, CW2, rng());
      // 右 (+x) 与 左 (-x)
      wallQuad([x1, 0, bz], [x1, 0, az], [x1, bt, bz], [x1, bt, az], t1, CB);
      wallQuad([x0, 0, az], [x0, 0, bz], [x0, bt, az], [x0, bt, bz], t2, CB);
    }
    return meshOf(soup, false, true);
  }

  /* 三条沙路（先深色描边再亮色路面） */
  function addRibbon(soup, pts, width, y, color, layer, rough) {
    const hw = width / 2;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz, nz = dx;
      const a1 = [a.x + nx * hw, y, a.z + nz * hw], a2 = [a.x - nx * hw, y, a.z - nz * hw];
      const b1 = [b.x + nx * hw, y, b.z + nz * hw], b2 = [b.x - nx * hw, y, b.z - nz * hw];
      const o = { uvs: 0.28, jit: 0.03 };
      const ca = mulC(color, 0.92 + rng() * 0.16), cb = mulC(color, 0.92 + rng() * 0.16);
      ledgeTri(soup, a1, b1, b2, ca, cb, cb, layer, rough, o);
      ledgeTri(soup, a1, b2, a2, ca, cb, ca, layer, rough, o);
    }
  }
  function buildLanes() {
    const soup = new Soup();
    for (const lane of LANES_W) addRibbon(soup, lane, 1.12, 0.018, P.pathD, L_COBBLE, 0.98);
    for (const lane of LANES_W) addRibbon(soup, lane, 0.86, 0.03, P.path, L_COBBLE, 0.92);
    // 路中间的高光条
    for (const lane of LANES_W) addRibbon(soup, lane, 0.36, 0.042, P.pathL, L_COBBLE, 0.86);
    return meshOf(soup, false, true);
  }

  /* 传送门（3 条路入口各一座）：雾冠镇「失落的星门」遗迹缩放后当门框，再叠一层本路颜色的光门 */
  const portalFx = [];
  function buildPortal(color, seed) {
    const g = new THREE.Group();
    const ruin = MK.building({ type: 'ruin', seed: seed || 5, id: 'gate' + (seed || 0), name: '星门' });
    const s = 0.46;
    ruin.scale.setScalar(s);
    ruin.position.y = 0.72 * s;
    ruin.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(ruin);
    const col = new THREE.Color().setRGB(Math.min(1, color[0] * 1.2), Math.min(1, color[1] * 1.2), Math.min(1, color[2] * 1.2));
    /* 光门：不透明感的实色旋涡盘 + 地面色环，叠在遗迹拱门正面，三条路颜色一眼可分 */
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    disc.position.set(0, 0.93, 0.38);
    g.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.06, 0.24);
    g.add(ring);
    const light = makeVLight(col, 2.8, 6, 2, 45);
    light.position.set(0, 1.05, 0.5);
    g.add(light);
    portalFx.push({ disc, ring, light, phase: (seed || 0) * 1.7, pulse: 0 });
    return g;
  }

  /* 城堡（底部中央）：雾冠镇的「星冠堡」keep（10×8，三层），缩放后立在地图下边缘。
     12-19：怪物从上方来，法师在中间拦截（核心主角），城堡再往下沉、底部超出画面被裁切。 */
  const KEEP = { s: 0.34, x: CASTLE.x, z: CASTLE.z + 4.4 };
  function buildCastle() {
    const outer = new THREE.Group(); outer.name = '星冠堡';
    const keep = MK.building({ type: 'keep', seed: 7, id: 'star-keep', level: 3, w: 10, d: 8, name: '星冠堡' });
    keep.scale.setScalar(KEEP.s);
    keep.position.set(KEEP.x, 1.42 * KEEP.s, KEEP.z);
    keep.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    outer.add(keep);
    const h = mergeSharedKit(outer);
    if (h) { outer.add(h); outer.remove(keep); }
    const beacon = makeVLight(0xffb45a, 7, 16, 2, 25);
    beacon.position.set(KEEP.x, 5.4, KEEP.z + 1.0);
    R.scene.add(beacon);
    S.beacon = beacon;
    return outer;
  }

  /* 瞭望塔 / 礼拜堂：雾冠镇的 tower、chapel，替换原来的水晶球法师塔 */
  function buildTower(type, level, seed, s, lightColor, lightY) {
    const g = new THREE.Group();
    const b = MK.building({ type: type || 'tower', seed: seed || 1, id: 't' + (seed || 1), level: level || 1, name: type || 'tower' });
    b.scale.setScalar(s);
    b.position.y = 0.70 * s;
    b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(b);
    const light = makeVLight(lightColor || 0x57c8ff, 3.0, 7, 2, 20);
    light.position.set(0, lightY || 2.6, 0.35);
    light.userData.base = 3.0;
    g.add(light);
    g.userData.light = light;
    return g;
  }

  /* ---------- 怪物映射（模型都朝 +z；棋盘 32×20，40px = 1 单位） ----------
     普通怪 / 精英：cinderwatch 原版怪物库（cw-monsters.js）。
       每局开局给 5 种游戏怪各抽一个「族群外观」（S.looks，见 pickLooks），局内一致、每局不同；
       精英每次从当幕的精英池随机（1 幕：恐狼/骷髅骑士/石像鬼；2 幕加巨魔/蛛母；3 幕加死灵法师）。
       召唤物用 e.look 指定外观（蛛后→蜘蛛、埋葬之王→木乃伊）。
     Boss：12 个，每幕从固定的 4 个里随机抽 1 个（见 entities.js 的 ACTS.bossPool）：
       岩石守卫/食人魔酋长/霜巨人/蛛后/岩浆巨像/埋葬之王/骸骨巨人 → cinderwatch 模型（cw）
       荒原狼王/林间鹿王/山岭石像/不死凤凰/远古神龙 → 雾冠镇异兽（mk）
     CW_H = 归一化高度（世界单位）；CW_FOOT = 横向最大外廓上限；CW_ELITE_MUL = 精英放大倍率。 */
  const MON_MAP = {
    goblin: { halo: C(0x6fc45a), part: C(0x6fc45a) },
    slime: { halo: C(0x59c47a), part: C(0x8fe07a) },
    ghost: { halo: C(0x9fd8ff), part: C(0xcfe4ff), float: 0.18 },
    rabbit: { halo: C(0xe8e2d4), part: C(0xfff4e0) },
    turtle: { halo: C(0x9fd07a), part: C(0xc9b06a) },
  };
  const BOSS_MAP = {
    golem:          { cw: 'golem',    h: 2.1,  halo: C(0x9fe8ff), part: C(0xa9b6cc), ring: 1.3 },
    ogre_chief:     { cw: 'ogre',     h: 2.1,  halo: C(0xffc46b), part: C(0xe0b080), ring: 1.35 },
    dire_wolf:      { mk: 'wolf',  color: 0x8b93a8, size: 0.9, scale: 0.95, halo: C(0xbfd4ff), part: C(0xd0dcf0), ring: 1.3 },
    stag_lord:      { mk: 'stag',  color: 0xc9a25a, size: 0.95, scale: 0.95, halo: C(0xffd27a), part: C(0xffe0a0), ring: 1.3 },
    phoenix:        { mk: 'bird',  color: 0xd0562a, size: 0.95, scale: 0.82, halo: C(0xff9a3c), part: C(0xffb04a), ring: 1.35 },
    frost_jotun:    { cw: 'jotun',    h: 2.55, halo: C(0x8fd8ff), part: C(0xbfe8ff), ring: 1.4 },
    spider_queen:   { cw: 'queen',    h: 2.1,  halo: C(0xc08cff), part: C(0xb98cff), ring: 1.45 },
    stone_idol:     { mk: 'golem', color: 0x8a97a8, size: 1.05, scale: 0.9, halo: C(0xa9c8e0), part: C(0xbcd0e0), ring: 1.35 },
    ancient_dragon: { mk: 'dragon', color: 0x5a3fa0, size: 0.6, scale: 0.64, halo: C(0xc08cff), part: C(0xb98cff), ring: 1.45 },
    dragon:         { cw: 'colossus', h: 2.45, halo: C(0xff6a3c), part: C(0xff9a50), ring: 1.45 },
    buried_king:    { cw: 'king',     h: 2.5,  halo: C(0xffcf6a), part: C(0xffe0a0), ring: 1.4 },
    bone_giant:     { cw: 'giant',    h: 2.9,  halo: C(0xdfe8f0), part: C(0xf0f4e8), ring: 1.6 },
    default:        { mk: 'dragon', color: 0x4a3464, size: 0.56, scale: 0.62, halo: C(0xb07cff), part: C(0xc08cff), ring: 1.35 },
  };
  /* 幕中小王（L3b）：5 个精细 cw 模型，比精英大一圈、比终局 Boss 小；双层光环 + 小点光，专属 BOSS_MAP 之外的 MINI_MAP */
  const MINI_MAP = {
    mini_knight:   { cw: 'knight',   h: 1.86, ring: 0.62, halo: C(0xffd27a), part: C(0xffe0a0), float: 0 },
    mini_gargoyle: { cw: 'gargoyle', h: 1.5,  ring: 0.62, halo: C(0xbfd4ff), part: C(0xd0dcf0), float: 0.26 },
    mini_brute:    { cw: 'brute',    h: 2.0,  ring: 0.68, halo: C(0xff9a6a), part: C(0xffb08a), float: 0 },
    mini_brood:    { cw: 'brood',    h: 1.56, ring: 0.64, halo: C(0xc08cff), part: C(0xb98cff), float: 0 },
    mini_necro:    { cw: 'necro',    h: 1.92, ring: 0.64, halo: C(0x9fe07a), part: C(0xb8f090), float: 0 },
  };
  /* L4 Boss 词缀：外圈光环颜色（与 entities.js 的 BOSS_AFFIXES 一一对应） */
  const AFFIX_COLORS = { tough: 0xd4af37, swift: 0x7ec8e3, ward: 0x9be7ff, regen: 0x58d68d, call: 0xc08cff, fury: 0xff6b3d, undying: 0xff8ad8 };
  /* 每局族群外观池（普通怪） */
  const CW_LOOKS = {
    rabbit: ['rat', 'spider', 'scarab', 'bat'],
    turtle: ['toad', 'gargoyle', 'slime'],
    goblin: ['skel', 'ghoul', 'mummy', 'bomber', 'drummer'],
    ghost: ['wraith', 'wisp'],
    slime: ['slime', 'slimelet'],
  };
  /* 精英外观池（按幕解锁；都是大体型/细节多的 cw 怪） */
  const CW_ELITE_BY_ACT = [
    ['wolf', 'knight', 'gargoyle'],
    ['wolf', 'knight', 'gargoyle', 'brute', 'brood'],
    ['wolf', 'knight', 'gargoyle', 'brute', 'brood', 'necro'],
  ];
  const CW_FLOAT = { bat: 0.42, gargoyle: 0.3, wisp: 0.36 };
  const CW_H = {
    rat: 0.58, spider: 0.62, scarab: 0.44, toad: 0.64, skel: 1.08, ghoul: 1.02, mummy: 1.06, bomber: 1.04, drummer: 1.15,
    wraith: 1.15, wisp: 0.58, slime: 0.72, slimelet: 0.5, wolf: 1.0, brute: 1.25, jotun: 1.45, knight: 1.1, ogre: 1.36,
    necro: 1.15, king: 1.52, brood: 1.02, queen: 1.42, golem: 2.1, colossus: 2.45,
    bat: 0.55, gargoyle: 0.92, giant: 2.9,
  };
  /* 有些怪天生很扁很宽/很长（史莱姆、蜘蛛、蟾蜍、巨鼠、蛛后…），只按高度归一化会把它们拉成
     比路面（宽 1.12）还宽的大饼；CW_FOOT 是横向最大外廓上限（宽/长取大者，世界单位），
     超出时按外廓缩小。未列出的怪只按高度。 */
  const CW_FOOT = {
    rat: 0.95, slime: 0.78, slimelet: 0.46, spider: 0.8, scarab: 0.46, wolf: 1.3, toad: 0.85,
    wisp: 0.45, wraith: 0.95, brute: 1.15, golem: 1.75, brood: 0.95, queen: 1.5, ogre: 1.5,
    jotun: 1.55, colossus: 2.05, bat: 0.8, gargoyle: 1.0, giant: 2.0, king: 1.6,
  };
  const CW_ELITE_MUL = 1.12;
  let cwSeq = 0;
  /* 生成一个 cinderwatch 怪物：按包围盒把模型归一到目标高度，脚底贴地；过宽的再按 CW_FOOT 收缩。
     返回的 height 仍交给 spawnEnemyView 当 scale（holder 缩放）。 */
  function buildCwModel(kind, height, footMul) {
    const actor = CWM.create(kind);
    const b = CWM.bounds(actor);
    const h = Math.max(0.05, b.size[1]);
    let s = height / h;
    const foot = CW_FOOT[kind];
    if (foot) {
      const span = Math.max(b.size[0], b.size[2]);
      const lim = foot * (footMul || 1);   /* 小王比普通/精英放宽横向外廓，才立得起来 */
      if (span * s > lim) s = lim / Math.max(0.05, span);
    }
    actor.group.scale.setScalar(s / height);
    actor.group.position.y = -b.min[1] * (s / height);
    const holder = new THREE.Group();
    holder.name = 'cw_' + kind;
    holder.add(actor.group);
    return { holder, actor, height };
  }
  /* 每局抽普通怪外观：同一种游戏怪在本局里固定一个族群外观，下一局换 */
  function pickLooks(seed) {
    const r = makeRng(((seed >>> 0) ^ 0x51ed270b) >>> 0);
    const out = {};
    for (const k in CW_LOOKS) out[k] = r.pick(CW_LOOKS[k]);
    return out;
  }

  /* ---------- 世界装饰（每局随机：季节、村庄布局、NPC、森林、岩石、林间动物） ---------- */
  /* 候选宅基地：全部经 lane/keep/portal/tower 距离校验、彼此间隔 ≥2.2，每局洗牌取用 */
  const VILLAGE_SPOTS = [
    [-7.8, 1.4], [4.6, 1.3], [4.5, -1.8], [-4.8, -3.4], [5.2, -3.5], [3.3, -0.3],
    [-14, -8], [-14, -5], [-14, -2], [-14, 2], [-14, 5], [-14, 8], [-13, 10], [-12, -7], [-12, 6], [-11, 8],
    [-10, -8], [-10, 10], [-8, -7], [-8, -4], [-8, -1], [-8, 8], [-7, 10], [-6, -8], [-6, 3], [-5, -6],
    [-4, 10], [-3, -8], [-3, -5], [0, -8], [1, -2], [1, 1], [2, -7], [2, -4], [2, 5], [3, 3], [4, -8], [4, 10],
    [5, -6], [6, 3], [6, 9], [7, -8], [7, -2], [8, 8], [9, 10], [10, -8], [10, 7], [11, -6], [11, 5], [11, 9],
    [12, -4], [12, -1], [12, 3],
  ];
  const NPC_ROLES = {
    smith: ['铁匠'], tavern: ['酿酒', '诗人'], mill: ['磨坊主'], farm: ['农夫', '牧人'],
    market: ['商人'], house: ['药师', '织工', '抄写员', '木匠', '石匠', '矿工', '渔夫', '修士', '巡夜', '守卫', '驯兽', '农夫'],
  };
  const NPC_NAMES = ['阿岩', '小禾', '老温', '阿岚', '米拉', '罗恩', '贝拉', '老陶', '阿竹', '诺拉', '石头', '阿麦', '小鹿', '老乔', '艾文', '小满', '阿舟', '木木', '露西', '老巴', '阿杏', '铁蛋', '小穗', '阿河'];
  const SEASON_LIST = [
    { key: 'summer', idx: 1, name: '夏', w: 0.34, pal: { a: 0x5a6f37, b: 0x76874a, dry: 0x8c7f55, moss: 0x44592e }, sun: 1.0, hemi: 1.0, snow: 0 },
    { key: 'autumn', idx: 2, name: '秋', w: 0.28, pal: { a: 0x77743a, b: 0x978847, dry: 0xb08a4a, moss: 0x5c5a2c }, sun: 1.0, hemi: 0.98, snow: 0 },
    { key: 'spring', idx: 0, name: '春', w: 0.22, pal: { a: 0x5d7c3d, b: 0x8aa155, dry: 0x9c9a63, moss: 0x46632f }, sun: 1.0, hemi: 1.02, snow: 0 },
    { key: 'winter', idx: 3, name: '冬', w: 0.16, pal: { a: 0x8b948c, b: 0xb4bdb7, dry: 0xc4c8c4, moss: 0x6d7c72 }, sun: 0.92, hemi: 1.04, snow: 0.92 },
  ];
  function hash32(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed, salt) { return makeRng((((seed >>> 0) ^ hash32(salt)) >>> 0) || 1); }
  function disposeGroup(g) {
    if (!g) return;
    if (g.parent) g.parent.remove(g);
    g.traverse(o => {
      if (o.isMesh) {
        if (o.isInstancedMesh && o.dispose) o.dispose();
        if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      } else if (o.isLight && o.dispose) { try { o.dispose(); } catch (e) {} }
      else if (o.isVLight && o.dispose) { try { o.dispose(); } catch (e) {} }
    });
  }

  /* ---------- 角色材质去重：素材库每个人物/异兽每块部件都会 new 一个参数完全相同的材质，
     场上 10 个 NPC 就是 70 份材质（uniform 每帧重复上传、切材质）。统一换成同一种共享材质。 */
  let CHAR_MAT = null;
  function unifyKitMats(root) {
    if (!root) return;
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!m || !m.isMeshStandardMaterial || !m.map || m.__veg) return;
      if (m.userData && (m.userData.shared || m.userData.cwChar)) return;   /* 建筑共享材质、怪物材质不动 */
      if (!CHAR_MAT) { CHAR_MAT = m; CHAR_MAT.userData.char = true; CHAR_MAT.userData.shared = true; }
      else if (m !== CHAR_MAT) { o.material = CHAR_MAT; try { m.dispose(); } catch (e) {} }
    });
  }

  /* ---------- 静态建筑合批：把素材库共用材质的建筑网格（房屋/塔/城门/城堡）烘成一个或两个 Mesh。
     root 下的子节点（自身或祖先）必须是静态的（不旋转/不位移）；旋转的风车叶片等传 skip 集合排除。
     烘好后源 Mesh 从原父节点摘除并释放几何体，返回的 holder 需由调用方挂回场景。 */
  function mergeSharedKit(root, skip) {
    if (!root) return null;
    root.updateMatrixWorld(true);
    const skipSet = skip || new Set(S.sails || []);
    const buckets = new Map();
    const victims = [];
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || skipSet.has(o)) return;
      const m = o.material;
      if (!m || !m.userData || !m.userData.shared || m.__veg || m.userData.char || m.userData.cwChar) return;
      if (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial) return;
      let arr = buckets.get(m);
      if (!arr) { arr = []; buckets.set(m, arr); }
      arr.push(o); victims.push(o);
    });
    if (!victims.length) return null;
    const holder = new THREE.Group();
    holder.name = 'staticKit';
    for (const [mat, list] of buckets) {
      const pos = [], nor = [], col = [], uv = [];
      let hasNor = true, hasCol = true, hasUv = true;
      for (const mesh of list) {
        let g = mesh.geometry;
        if (!g || !g.attributes || !g.attributes.position) continue;
        if (g.index) g = g.toNonIndexed();
        const P = g.attributes.position, N = g.attributes.normal, Cc = g.attributes.color, U = g.attributes.uv;
        if (!N) hasNor = false;
        if (!Cc) hasCol = false;
        if (!U) hasUv = false;
        const e = mesh.matrixWorld.elements;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
          pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
          if (N) {
            const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
            let ax = e[0] * nx + e[4] * ny + e[8] * nz, ay = e[1] * nx + e[5] * ny + e[9] * nz, az = e[2] * nx + e[6] * ny + e[10] * nz;
            const l = Math.hypot(ax, ay, az) || 1;
            nor.push(ax / l, ay / l, az / l);
          }
          if (Cc) col.push(Cc.getX(i), Cc.getY(i), Cc.getZ(i));
          if (U) uv.push(U.getX(i), U.getY(i));
        }
      }
      if (!pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      if (mat.isMeshStandardMaterial && hasNor) geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      if (hasCol) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
      if (hasUv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      if (mat.isMeshStandardMaterial && !hasNor) geo.computeVertexNormals();
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const out = new THREE.Mesh(geo, mat);
      out.castShadow = out.receiveShadow = !!mat.isMeshStandardMaterial;
      holder.add(out);
    }
    for (const mesh of victims) {
      if (mesh.parent) mesh.parent.remove(mesh);
      if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    }
    return holder;
  }
  function makeOk(taken) {
    return (x, z, r) => {
      if (x < DECOR.x0 + 0.8 || x > DECOR.x1 - 0.8 || z < DECOR.z0 + 0.8 || z > DECOR.z1 - 0.8) return false;
      if (distToLanes(x, z) < 1.45 + r) return false;
      if (Math.hypot(x - KEEP.x, z - KEEP.z) < 3.2 + r) return false;
      for (const p of S.portals) if (Math.hypot(x - p.x, z - p.z) < 1.5 + r) return false;
      for (const t of S.towers) if (Math.hypot(x - t.x, z - t.z) < 1.1 + r) return false;
      for (const t of taken) if (Math.hypot(x - t.x, z - t.z) < t.r + r + 0.45) return false;
      return true;
    };
  }

  /* 村庄：按每局种子洗牌候选点、抽建筑组合/朝向/外观种子/等级；按幕升级；低城防时 1~2 间小屋变残骸；配 NPC */
  function buildVillage(seed, act, dmg) {
    const group = new THREE.Group();
    const r = seeded(seed, 'village');
    const taken = [];
    const ok = makeOk(taken);
    /* 建筑清单：每局必出铁匠铺 / 酒馆 / 磨坊 / 集市 / 农场，再按种子加 1 农场、4~6 民居、偶尔一座旧废墟 */
    const list = ['mill', 'smith', 'tavern', 'market', 'farm'];
    if (r() < 0.7) list.push('farm');
    const houseN = 4 + Math.floor(r() * 3);
    for (let i = 0; i < houseN; i++) list.push('house');
    if (r() < 0.45) list.push('ruin');
    const spots = VILLAGE_SPOTS.slice();
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
    const usedSpots = new Set();
    const baseLv = clamp(act || 1, 1, 3);
    const dmgR = seeded(seed, 'damage');
    const hurtTarget = dmg ? 1 + Math.floor(dmgR() * 2) : 0;
    let hurt = 0;
    const placed = [];
    for (let bi = 0; bi < list.length; bi++) {
      const type = list[bi];
      const isMill = type === 'mill', isRuin = type === 'ruin';
      const rad = isMill ? 0.95 : (isRuin ? 0.8 : 0.62);
      let spot = null, si = -1;
      for (let k = 0; k < spots.length; k++) {
        if (usedSpots.has(k)) continue;
        const p = spots[k];
        const jx = p[0] + (r() - 0.5) * 0.24, jz = p[1] + (r() - 0.5) * 0.24;
        if (ok(jx, jz, rad)) { spot = [jx, jz]; si = k; break; }
      }
      if (!spot) continue;
      usedSpots.add(si);
      let hp = 100;
      if (hurt < hurtTarget && bi >= 3 && (type === 'house' || type === 'farm' || type === 'tavern')) { hp = 8; hurt++; }
      const level = isRuin ? 1 : clamp(baseLv + (r() < 0.28 && baseLv < 3 ? 1 : 0) - (r() < 0.12 && baseLv > 1 ? 1 : 0), 1, 3);
      const b = MK.building({
        type, seed: 100 + Math.floor(r() * 90000), id: 'v' + bi, level, name: type, hp,
        w: isMill ? 2.8 : undefined, d: isMill ? 2.7 : undefined,
      });
      const s = isMill ? 0.42 : (isRuin ? 0.36 : 0.4);
      b.scale.setScalar(s);
      b.position.set(spot[0], 0.70 * s, spot[1]);
      /* 风车叶片必须正对镜头（+z）；其他建筑随机轻微偏转 */
      b.rotation.y = isMill ? 0 : (r() - 0.5) * 0.9;
      b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      group.add(b);
      if (b.userData.sails) S.sails.push(b.userData.sails);
      taken.push({ x: spot[0], z: spot[1], r: rad });
      placed.push({ type, x: spot[0], z: spot[1], r: rad, hp, lvl: level });
    }
    /* NPC：按建筑配职业站在屋前/摊边；每局随机谁在家、年龄、名字 */
    S.npcs = [];
    let npcN = 0;
    const addNpc = (role, x, z, rot, hero) => {
      const age = 22 + Math.floor(r() * 46);
      /* rig: true → 拆成 sway/头/躯干/双臂/双腿部件，便于做走路摆臂、张望、挥手等活人动作 */
      const model = MK.person({ id: 'npc' + npcN, name: NPC_NAMES[Math.floor(r() * NPC_NAMES.length)] + (npcN + 1), role, hero: !!hero, age, rig: true });
      /* 小人影子里只让躯干投影（7 块部件全投影要 70 次额外 draw call，小胳膊小腿的阴影看不出来） */
      const nrig = model.userData.rig;
      model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      if (nrig && nrig.torso && nrig.torso.children[0]) nrig.torso.children[0].castShadow = true;
      model.position.set(x, 0.02, z);
      model.rotation.y = rot;
      model.scale.setScalar(0.44);
      group.add(model);
      S.npcs.push({
        model, phase: r() * 6.28, role,
        homeX: x, homeZ: z, homeRot: rot, x, z, yaw: rot, idleYaw: rot,
        state: 'idle', timer: 0.9 + r() * 4.6, target: 0, ri: 0, route: null,
        move: 0, walkT: r() * 6.28, speed: 0.32 + r() * 0.18, seed: r() * 10, stops: 0,
      });
      npcN++;
    };
    for (const b of placed) {
      if (b.hp <= 20 || b.type === 'ruin') continue;
      const pool = NPC_ROLES[b.type];
      if (!pool) continue;
      if (b.type === 'house' && r() < 0.32) continue;
      const role = pool[Math.floor(r() * pool.length)];
      const side = r() < 0.5 ? -1 : 1;
      addNpc(role, b.x + side * (b.r * 0.55 + 0.1), b.z + b.r * 0.62 + 0.26, -side * 0.35 + (r() - 0.5) * 0.3, role === '守卫' || role === '巡夜');
    }
    /* 守门卫兵（每座传送门前侧随机在岗）+ 礼拜堂修士 */
    S.portals.forEach((p, i) => {
      if (r() < 0.25) return;
      addNpc(i === 1 ? '巡夜' : '守卫', p.x + (i === 2 ? -1.12 : 1.12), p.z + 0.72, -0.35, i === 1);
    });
    if (S.towers[2]) {
      const c = S.towers[2];
      addNpc('修士', c.x + 0.95, c.z + 0.62, -0.28, false);
    }
    /* 给 NPC 规划 1~2 个屋前落脚点（只在小范围扇形里溜达）：避开建筑/传送门/箭塔/别人家门口 */
    const wr = seeded(seed, 'npcwalk');
    const npcWalkOk = (x, z) => {
      if (x < DECOR.x0 + 1.2 || x > DECOR.x1 - 1.2 || z < DECOR.z0 + 1.2 || z > DECOR.z1 - 1.2) return false;
      if (Math.hypot(x - KEEP.x, z - KEEP.z) < 3.1) return false;
      for (const t of taken) if (Math.hypot(x - t.x, z - t.z) < t.r * 0.9 + 0.22) return false;
      for (const p of S.portals) if (Math.hypot(x - p.x, z - p.z) < 1.15) return false;
      for (const tw of S.towers) if (Math.hypot(x - tw.x, z - tw.z) < 1.02) return false;
      for (const o of S.npcs) if (Math.hypot(x - o.homeX, z - o.homeZ) < 0.55) return false;
      return true;
    };
    for (const n of S.npcs) {
      n.route = [{ x: n.homeX, z: n.homeZ, yaw: n.homeRot }];
      const want = wr() < 0.4 ? 2 : 1;
      for (let tries = 0; tries < 30 && n.route.length - 1 < want; tries++) {
        const ang = wr() * Math.PI - Math.PI / 2;              /* 以面朝方向为轴的前方半圈 */
        const dist = 0.5 + wr() * 0.95;
        const fx = Math.sin(n.homeRot), fz = Math.cos(n.homeRot);     /* 前 */
        const rx = Math.cos(n.homeRot), rz = -Math.sin(n.homeRot);    /* 右 */
        const lat = Math.sin(ang) * dist, fwd = Math.max(-0.12, Math.cos(ang)) * dist * 0.72;
        const x = n.homeX + rx * lat + fx * fwd;
        const z = n.homeZ + rz * lat + fz * fwd;
        if (!npcWalkOk(x, z)) continue;
        if (n.route.some(p => Math.hypot(x - p.x, z - p.z) < 0.52)) continue;
        n.route.push({ x, z, yaw: n.homeRot });
      }
    }
    S.villageTaken = taken;
    S.buildings = placed;
    /* NPC 共用一份材质；建筑网格按共享材质烘成 1~2 个 Mesh（从 ~30 个 draw call 降到 2 个，阴影也一并合） */
    unifyKitMats(group);
    const kitHolder = mergeSharedKit(group);
    if (kitHolder) group.add(kitHolder);
    return group;
  }

  /* 森林：按每局种子偏重某几种树、随机数量/大小/树形种子；四季换色；零散岩石；林间鹿/狼 */
  function buildForest(seed, season) {
    const group = new THREE.Group();
    const r = seeded(seed, 'forest');
    const taken = (S.villageTaken || []).slice();
    const ok = makeOk(taken);
    const bias = { pine: 0.35 + r() * 1.35, oak: 0.35 + r() * 1.35, birch: 0.25 + r() * 1.35, apple: 0.45 + r() * 0.75, bush: 0.7 + r() * 0.5 };
    /* 季节树种偏重：冬以松为主（落叶树冬天色板偏褐，少放一些），秋多橡/桦/苹果 */
    if (season && season.key === 'winter') { bias.pine *= 2.6; bias.oak *= 0.4; bias.birch *= 0.28; bias.apple *= 0.28; bias.bush *= 0.5; }
    else if (season && season.key === 'autumn') { bias.oak *= 1.35; bias.birch *= 1.4; bias.apple *= 1.25; bias.pine *= 0.8; }
    const kinds = ['pine', 'oak', 'birch', 'apple', 'bush'];
    const wsum = kinds.reduce((a, k) => a + bias[k], 0);
    const variants = { pine: 3, oak: 3, birch: 2, apple: 1, bush: 1 };
    const slots = [];
    for (const k of kinds) for (let v = 0; v < variants[k]; v++) slots.push({ kind: k, v, items: [], seed: 31 + Math.floor(r() * 90000) });
    const total = () => slots.reduce((a, sl) => a + sl.items.length, 0);
    const target = 92 + Math.floor(r() * 28);
    const rnd = (a, b) => a + r() * (b - a);
    for (let i = 0; i < 4200 && total() < target; i++) {
      const x = rnd(DECOR.x0 + 0.5, DECOR.x1 - 0.5), z = rnd(DECOR.z0 + 0.5, DECOR.z1 - 0.5);
      let pick = r() * wsum, kind = kinds[0];
      for (const k of kinds) { pick -= bias[k]; if (pick <= 0) { kind = k; break; } }
      const isBush = kind === 'bush';
      const rad = isBush ? 0.42 : (kind === 'apple' ? 0.5 : 0.55);
      const size = isBush ? 0.6 + r() * 0.45 : (kind === 'apple' ? 1.25 + r() * 0.6 : 1.4 + r() * 1.0);
      if (!ok(x, z, rad)) continue;
      const list = slots.filter(sl => sl.kind === kind);
      const slot = list[Math.floor(r() * list.length)];
      slot.items.push({ x, z, s: size, ry: r() * Math.PI * 2, sx: 0.86 + r() * 0.28 });
      taken.push({ x, z, r: rad * 0.75 });
    }
    const dummy = new THREE.Object3D();
    for (const sl of slots) {
      if (!sl.items.length) continue;
      const f = MK.foliage(sl.kind, sl.seed, { season: season.idx });
      const im = new THREE.InstancedMesh(f.geometry, f.material, sl.items.length);
      im.castShadow = true; im.receiveShadow = true;
      im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: f.material.map, alphaTest: 0.35 });
      sl.items.forEach((it, idx) => {
        dummy.position.set(it.x, 0, it.z);
        dummy.rotation.set(0, it.ry, 0);
        dummy.scale.set(it.s * it.sx, it.s, it.s * it.sx);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
    /* 零散石块 */
    const rs = new Soup();
    for (let i = 0; i < 90; i++) {
      const x = rnd(DECOR.x0 + 0.7, DECOR.x1 - 0.7), z = rnd(DECOR.z0 + 0.7, DECOR.z1 - 0.7);
      const rad = 0.13 + r() * 0.17;
      if (!ok(x, z, rad + 0.05)) continue;
      rs.rock(rad, x, rad * 0.5, z, r() > 0.5 ? C(0x8b8d94) : C(0x74767e), { sq: 0.75 });
      taken.push({ x, z, r: rad });
    }
    group.add(meshOf(rs, true, true));
    /* 林间动物（雾冠镇异兽 stag / wolf 素材）：在空地慢慢绕圈，纯装饰不参战 */
    S.animals = [];
    const addAnimal = (kind, count, opts, scale, boost) => {
      for (let i = 0; i < count; i++) {
        let cx = 0, cz = 0, found = false;
        for (let t = 0; t < 80 && !found; t++) {
          const x = rnd(DECOR.x0 + 2.6, DECOR.x1 - 2.6), z = rnd(DECOR.z0 + 2.6, DECOR.z1 - 2.6);
          if (ok(x, z, 0.8)) { cx = x; cz = z; found = true; }
        }
        if (!found) continue;
        const m = MK.creature(kind, Object.assign({ seed: 'amb_' + kind + '_' + i, name: kind + i }, opts || {}));
        m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        const wrap = new THREE.Group(); wrap.add(m);
        wrap.position.set(cx, 0.02, cz);
        group.add(wrap);
        S.animals.push({ wrap, model: m, scale, cx, cz, rad: 0.4 + r() * 0.35, spd: (0.22 + r() * 0.18) * boost, phase: r() * 6.28 });
        taken.push({ x: cx, z: cz, r: 0.6 });
      }
    };
    if (r() < 0.95) addAnimal('stag', 1 + Math.floor(r() * 2), { color: 0xb98a5a, size: 0.9 }, 0.5, 1);
    if (r() < 0.6) addAnimal('wolf', 1, { color: 0x8b93a8, size: 0.85 }, 0.46, 1.45);
    unifyKitMats(group);
    return group;
  }

  /* 昼夜：按幕推进（一幕白天 → 二幕黄昏 → 三幕入夜），和季节色板叠加；夜景用雾冠镇 setNight 让建筑灯火亮起来 */
  const TOD_BY_ACT = [
    { key: 'day',   name: '白天', sun: 1.00, hemi: 1.00, sunCol: 0xfff0d2, hemiSky: 0xa8c0ee, hemiGnd: 0x3a3326, fillCol: 0x6e88c9, fill: 0.50, night: 0,    exp: 0,    lam: 1.0 },
    { key: 'dusk',  name: '黄昏', sun: 0.82, hemi: 0.88, sunCol: 0xffb27a, hemiSky: 0xd9a6c4, hemiGnd: 0x3a2c30, fillCol: 0x8068b0, fill: 0.55, night: 0.45, exp: 0.03, lam: 1.25 },
    { key: 'night', name: '入夜', sun: 0.62, hemi: 0.74, sunCol: 0xa9b8ff, hemiSky: 0x6678b8, hemiGnd: 0x242a3a, fillCol: 0x5c6aa8, fill: 0.62, night: 1,    exp: 0.09, lam: 1.55 },
  ];
  /* 传送门三色：每局从雾冠镇 spellColors 里抽一组配色（三路色相区分开，剩下的色给塔灯） */
  const PORTAL_PALETTES = [
    ['星火术', '霜环术', '雷鸣术'],
    ['藤蔓术', '星火术', '霜环术'],
    ['驭潮术', '藤蔓术', '雷鸣术'],
    ['萤灯术', '霜环术', '星火术'],
    ['回春术', '星火术', '驭潮术'],
  ];
  const PORTAL_FALLBACK = [0xff7330, 0x82ecff, 0xc794ff];
  const TOWER_LIGHT_NAMES = ['风语术', '驭潮术', '霜环术', '雷鸣术', '萤灯术'];
  function spellHex(name, fallback) {
    const sc = (MK && MK.spellColors) || {};
    const v = sc[name];
    return typeof v === 'number' ? v : fallback;
  }
  function pickPortalColors(seed) {
    const r = seeded(seed, 'portal');
    const set = PORTAL_PALETTES[Math.floor(r() * PORTAL_PALETTES.length)];
    return set.map((n, i) => spellHex(n, PORTAL_FALLBACK[i]));
  }
  /* 季节色板 + 当前幕的昼夜光照一起生效（换季 / 换幕 / 初始化时调用） */
  function applyLighting() {
    const season = S.season || SEASON_LIST[0];
    const tod = TOD_BY_ACT[clamp(S.act || 1, 1, 3) - 1];
    const pal = season.pal;
    P.grassA = C(pal.a); P.grassB = C(pal.b); P.grassDry = C(pal.dry); P.moss = C(pal.moss);
    if (MK.setSnow) MK.setSnow(season.snow || 0);
    if (MK.setNight) MK.setNight(tod.night || 0);
    if (S.sun) { S.sun.intensity = 1.75 * (season.sun || 1) * tod.sun; S.sun.color.setHex(tod.sunCol); }
    if (S.hemi) { S.hemi.intensity = 1.35 * (season.hemi || 1) * tod.hemi; S.hemi.color.setHex(tod.hemiSky); S.hemi.groundColor.setHex(tod.hemiGnd); }
    if (S.fill) { S.fill.intensity = tod.fill; S.fill.color.setHex(tod.fillCol); }
    S.tod = tod;
    S.expBoost = tod.exp || 0;
    for (const l of (S.towerLights || [])) l.intensity = (l.userData.base || 3.0) * (tod.lam || 1);
  }
  /* 传送门按每局配色重搭（遗迹门框固定，光门/色环换色） */
  function rebuildPortals(seed) {
    for (const g of (S.portalGroups || [])) disposeGroup(g);
    S.portalGroups = [];
    portalFx.length = 0;
    S.portals = [];
    S.portalColors = pickPortalColors(seed);
    const cont = new THREE.Group(); cont.name = 'portals';
    LANES_W.forEach((lane, i) => {
      const p = LANES_PX[i][0];
      const px = wx(p[0]), pz = wz(p[1]);
      /* A：门整体往地图内侧（-z）退 1.2，让路径起点 pz 落在门框正前方，
         小怪在门前出生/迈出，不再从门框石基里穿出来（原来门在 pz+0.35，出生点在门后）。 */
      const portalZ = pz - 0.55;
      const g = buildPortal(C(S.portalColors[i]), 5 + i * 3);
      g.position.set(px, 0, portalZ);
      cont.add(g);
      S.portals.push({ x: px, z: portalZ });
    });
    cont.updateMatrixWorld(true);
    const kitHolder = mergeSharedKit(cont);
    if (kitHolder) cont.add(kitHolder);
    R.scene.add(cont);
    S.portalGroups.push(cont);
  }

  /* 每局重搭：季节 + 昼夜 + 地表 + 传送门配色 + 村庄 + 森林 */
  function rebuildAll(seed, act, dmg) {
    S.runSeed = seed >>> 0;
    S.act = clamp(act || 1, 1, 3);
    S.looks = pickLooks(S.runSeed);
    const sr = seeded(S.runSeed, 'season');
    const roll = sr();
    let acc = 0, season = SEASON_LIST[0];
    for (const sp of SEASON_LIST) { acc += sp.w; if (roll <= acc) { season = sp; break; } }
    S.season = season;
    applyLighting();
    if (S.terrain) disposeGroup(S.terrain);
    S.terrain = buildTerrain();
    R.scene.add(S.terrain);
    rebuildPortals(S.runSeed);
    rebuildVillage(S.runSeed, S.act, dmg);
    if (S.forest) disposeGroup(S.forest);
    S.forest = buildForest(S.runSeed, season);
    R.scene.add(S.forest);
  }
  /* 只重搭村庄（换幕升级 / 低城防残骸）：布局仍由同一 seed 决定，所以位置不变，森林不用动 */
  function rebuildVillage(seed, act, dmg) {
    if (S.village) disposeGroup(S.village);
    S.sails.length = 0;
    S.npcs = [];
    S.village = buildVillage(seed, act, dmg);
    R.scene.add(S.village);
  }

  /* ---------- 灯光 ---------- */
  function initLights() {
    const scene = R.scene;
    const hemi = new THREE.HemisphereLight(0xa8c0ee, 0x3a3326, 1.35);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d2, 1.75);
    sun.position.set(-14, 26, 16);
    sun.castShadow = true;
    /* 阴影贴图 3072 → 2048：阴影 pass 的填充开销降一半，阴影投到三维场景里差别很小 */
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 100;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
    scene.add(sun); scene.add(sun.target);
    /* 去掉了原来那盏反向补光 DirectionalLight：半球光已经提供天/地两色环境光，
       少一盏方向光每个片元少算一遍光照（总灯数：半球 + 太阳 + 4 个点光池 = 6） */
    S.hemi = hemi; S.sun = sun; S.fill = null;
    /* 固定 4 盏真实点光（位置/颜色/强度由 updateLights 每帧从虚拟灯里挑最重要的同步） */
    S.lightPool = [];
    for (let i = 0; i < LIGHT_SLOTS; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, 10, 2);
      pl.castShadow = false;
      scene.add(pl); S.lightPool.push(pl);
    }
  }
  /* 每帧把虚拟灯按优先级（雷劫/奇遇 > Boss > 法师 > 宝箱 > 传送门 > 金龙 > 城堡/塔灯）填进 4 个真实灯槽；
     同时把同样的位置/颜色写进雾光 shader 的 4 个光源 */
  const _lpoolTmp = new THREE.Vector3();
  function updateLights() {
    const pool = S.lightPool;
    if (!pool) return;
    const act = [];
    for (const l of VLIGHTS) {
      if (l.__dead || !(l.intensity > 0.01)) continue;
      let vis = true, p = l.parent;
      while (p) { if (p.visible === false) { vis = false; break; } p = p.parent; }
      if (vis) act.push(l);
    }
    act.sort((a, b) => (b.userData.prio || 0) - (a.userData.prio || 0));
    for (let i = 0; i < pool.length; i++) {
      const pl = pool[i], src = act[i];
      if (src) {
        src.getWorldPosition(_lpoolTmp);
        pl.position.copy(_lpoolTmp);
        pl.color.copy(src.color); pl.intensity = src.intensity; pl.distance = src.distance; pl.decay = src.decay;
        R.lightPos[i].copy(_lpoolTmp);
        const k = Math.min(1, src.intensity * 0.12);
        R.lightCol[i].set(src.color.r * k, src.color.g * k, src.color.b * k);
      } else {
        pl.intensity = 0;
        R.lightPos[i].set(0, -999, 0); R.lightCol[i].set(0, 0, 0);
      }
    }
  }

  /* 瞭望塔 ×2 + 礼拜堂：随幕升级（1→2→3 级），换幕时重搭 */
  const TOWER_DEFS = [
    { type: 'tower', seed: 21, x: -5.8, z: -0.4, s: 0.36, lc: 0x57c8ff, ly: 2.7 },
    { type: 'tower', seed: 22, x: 6.2, z: -0.4, s: 0.36, lc: 0x57c8ff, ly: 3.1 },
    { type: 'chapel', seed: 23, x: 0.6, z: 3.5, s: 0.33, lc: 0xffd27a, ly: 2.5 },
  ];
  function rebuildTowers(act) {
    for (const g of (S.towerGroups || [])) disposeGroup(g);
    S.towerGroups = []; S.towers = []; S.towerLights = [];
    const lv = clamp(act || 1, 1, 3);
    /* 两座塔的灯光从 spellColors 里随机取两色（礼拜堂固定暖金），和传送门配色一起让每局夜景不同 */
    const tr = seeded(S.runSeed || 20261218, 'towerlights');
    const pool = TOWER_LIGHT_NAMES.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(tr() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    let k = 0;
    const cont = new THREE.Group(); cont.name = 'towers';
    for (const d of TOWER_DEFS) {
      const isChapel = d.type === 'chapel';
      const lc = isChapel ? d.lc : spellHex(pool[k % pool.length], d.lc);
      if (!isChapel) k++;
      const g = buildTower(d.type, lv, d.seed, d.s, lc, d.ly);
      g.position.set(d.x, 0, d.z);
      cont.add(g);
      S.towers.push({ x: d.x, z: d.z });
      if (g.userData.light) S.towerLights.push(g.userData.light);
    }
    cont.updateMatrixWorld(true);
    const kitHolder = mergeSharedKit(cont);
    if (kitHolder) cont.add(kitHolder);
    R.scene.add(cont);
    S.towerGroups.push(cont);
    if (S.tod) applyLighting();
  }

  /* ---------- 相机（沿用 cinderwatch 的像素对齐投影，但视角正对横屏地图） ----------
     原来直接沿用 cinderwatch 的 yaw=45°（斜 45° 的等距视角），1280×800 的横屏
     棋盘会被转成菱形：三条路变成斜向、传送门跑到左上/右上角、城堡挤到左边。
     守卫者是横屏三路（左/中/右传送门 → 下方中央城堡），所以默认 yaw=0 正对地图，
     只用俯角保留立体感；想看斜视角可加 ?roty=45，调俯角用 ?rotelev=40。
     取景不再按 32×20 整块棋盘 + 留白，而是按实际可玩内容（三路 + 传送门 + 城堡）
     收紧到 fitW=27.5 / fitH=14.2 并把目标点挪到内容中心：50° 俯角下棋盘纵深本来就会被
     压缩到 0.77 倍，原来 fitH=21 让上下空出三成深色底——现在地图铺满整个画面。 */
  function _numArg(name, def) {
    const m = typeof location !== 'undefined' && location.search.match(new RegExp('[?&]' + name + '=(-?[\\d.]+)'));
    const v = m ? parseFloat(m[1]) : NaN;
    return isFinite(v) ? v : def;
  }
  const CAM = {
    yaw: _numArg('roty', 0) * Math.PI / 180,
    elev: _numArg('rotelev', 50) * Math.PI / 180,
    dist: 95, tx: -0.95, ty: 0.4, tz: 3.2, zoom: 1,
  };
  /* 12-19 奇遇房特写：进入奇遇时把正交相机 zoom 放大、镜头对准布景，关闭后平滑回到战场机位。
     EV.active 由 rooms.js 通过 Game3D.enterEventScene/exitEventScene 驱动；EV.k 为 0→1 的插值权重，
     applyCamera 用它把战场机位与奇遇机位线性混合。布景只有一个通用款（轻量版 B），按 ev id 换配色。 */
  const EV = { active: false, k: 0, scene: null, id: null, prop: null };
  const EV_CAM = { zoom: 2.85, tx: 3.0, ty: 1.0, tz: 0.6, elev: 28 * Math.PI / 180, yaw: 0 };
  /* 布景候选空地：避开 VILLAGE_SPOTS 建筑点与三条路，进房时按当前村庄建筑动态挑最空的一处 */
  const EV_STAGE_SPOTS = [
    { x: 6.0, z: 11.0 }, { x: 9.0, z: 4.0 }, { x: 13.0, z: 0.0 },
    { x: -9.0, z: 11.0 }, { x: -13.0, z: 4.0 }, { x: 0.0, z: 12.0 }, { x: 8.0, z: 12.0 },
  ];
  const EV_STAGE = { x: 6.0, z: 11.0 };
  const _cr = new THREE.Vector3(), _cu = new THREE.Vector3(), _cd = new THREE.Vector3(), _ct = new THREE.Vector3();
  function applyCamera() {
    const ez = EV.active ? EV.k : 0;
    const yaw = CAM.yaw + (EV_CAM.yaw - CAM.yaw) * ez;
    const elev = CAM.elev + (EV_CAM.elev - CAM.elev) * ez;
    const zoom = CAM.zoom + (EV_CAM.zoom - CAM.zoom) * ez;
    const cam = R.cam, e = elev, sy = Math.sin(yaw), cy = Math.cos(yaw);
    _cd.set(Math.cos(e) * sy, Math.sin(e), Math.cos(e) * cy);
    _cr.set(cy, 0, -sy);
    _cu.set(-Math.sin(e) * sy, Math.cos(e), -Math.sin(e) * cy);
    const aspect = R.dw / R.dh;
    // 按可玩内容（x∈[-12.6,10.7]、三路+传送门+城堡）收紧取景；16:10 下 vh=17.19 →
    // 内容左右各留 7.7%、上下各留约 13.5% 的地图（给顶部幕条/底部 HUD 让位），
    // 多出来的草地/树林由 GROUND 的加宽地表接上，不再是深色底
    const fitW = (Math.abs(yaw) < 0.2 ? 27.5 : 38), fitH = (Math.abs(yaw) < 0.2 ? 14.2 : 28);
    const vh = Math.max(fitH, fitW / aspect) / zoom;
    R.px = vh / R.ih;
    R.viewW = vh * aspect; R.viewH = vh;
    R.dofScale = vh / 27;
    _ct.set(CAM.tx + (EV_CAM.tx - CAM.tx) * ez, CAM.ty + (EV_CAM.ty - CAM.ty) * ez, CAM.tz + (EV_CAM.tz - CAM.tz) * ez);
    if (M.shake > 0.3) { _ct.x += (rng() - 0.5) * M.shake * 0.02; _ct.z += (rng() - 0.5) * M.shake * 0.02; }
    /* Boss 落地那一下的短促镜头顿挫（进场专用，不污染玩法层的 shake） */
    if (M.introShake > 0.001) { _ct.x += (rng() - 0.5) * M.introShake * 0.16; _ct.z += (rng() - 0.5) * M.introShake * 0.16; }
    const u = _ct.dot(_cr), v = _ct.dot(_cu), us = Math.round(u / R.px) * R.px, vs = Math.round(v / R.px) * R.px;
    R.sub.set((u - us) / R.px, (v - vs) / R.px);
    R.ditherOfs.set(((Math.round(us / R.px) % 8) + 8) % 8, ((Math.round(vs / R.px) % 8) + 8) % 8);
    _ct.addScaledVector(_cr, us - u).addScaledVector(_cu, vs - v);
    cam.left = -vh * aspect / 2; cam.right = vh * aspect / 2; cam.top = vh / 2; cam.bottom = -vh / 2;
    cam.near = 1; cam.far = 230;
    cam.position.copy(_ct).addScaledVector(_cd, CAM.dist);
    cam.up.set(0, 1, 0); cam.lookAt(_ct);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    R.focusZ = CAM.dist;
    R.dofD = 26;
  }


  /* ====================== 游戏适配层（Phase 1：接真实战斗状态） ====================== */
  /* ---------- 高清档位与性能自适应 ----------
     超采样（R.quality > 1 时内部分辨率高于输出，最后 4 点盒式降采样）+ 场景 4× MSAA；
     拖不动就逐级降档（先降超采样，再关 MSAA），帧率富余再升回去。?ss=1.5 可固定超采样倍数（不自动调）。 */
  const HD = { tiers: [], idx: 0, fixed: false, acc: 0, n: 0, low: 0, high: 0, warm: 0 };
  function applyHdTier() {
    const t = HD.tiers[Math.max(0, Math.min(HD.tiers.length - 1, HD.idx))];
    R.quality = t.ss; R.msaa = t.msaa;
    HD.acc = 0; HD.n = 0; HD.warm = (typeof performance !== 'undefined' ? performance.now() : 0);   /* 重建 RT/编译着色器会卡一下，给 1.4 秒热身再统计 */
    if (inited) resizeRenderer();
  }
  /* 识别低端核显/软件渲染：开局直接跳过 1.0×+4×MSAA 档（msaa 在 HD 6000 这类老核显上很贵） */
  function detectLowGpu() {
    try {
      const gl = R.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const s = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
      if (/llvmpipe|softpipe|swiftshader|software/i.test(s)) return 'soft';
      if (/Intel.*(HD|UHD) Graphics\s*(3|4|5|6)\d{2}/i.test(s)) return 'low';
      if (/Mali-[GT]|Adreno.*[1-5]\d\d|PowerVR/i.test(s)) return 'low';
    } catch (e) {}
    return '';
  }
  const M = { time: 0, shake: 0, introShake: 0, state: null, error: null, frames: 0 };
  const GEO_CACHE = {};
  function cached(key, make) { return GEO_CACHE[key] || (GEO_CACHE[key] = make()); }
  function addShadow(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
  function colorOf(arr, mul) { const k = mul || 1; return new THREE.Color(arr[0] * k, arr[1] * k, arr[2] * k); }
  function rgbCss(css, fallback) {
    try { const c = new THREE.Color(css || fallback || '#ffd166'); return [c.r, c.g, c.b]; }
    catch (e) { return [1, 0.82, 0.4]; }
  }


  /* ---------- 粒子（实例化小方块） ---------- */
  const PART_N = 128;
  let partMesh = null, partCursor = 0;
  const parts = [];
  const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pv = new THREE.Vector3(), _ps = new THREE.Vector3(), _pc = new THREE.Color();
  function initParticles() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    partMesh = new THREE.InstancedMesh(geo, mat, PART_N);
    partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    partMesh.frustumCulled = false;
    _pc.setRGB(1, 1, 1);
    for (let i = 0; i < PART_N; i++) {
      parts.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, grav: 2.6, idx: i });
      partMesh.setColorAt(i, _pc);
      _pm.makeScale(0, 0, 0); partMesh.setMatrixAt(i, _pm);
    }
    R.scene.add(partMesh);
  }
  function emitParticle(x, y, z, vx, vy, vz, size, rgb, life, grav) {
    if (!partMesh) return;
    const p = parts[partCursor];
    partCursor = (partCursor + 1) % PART_N;
    p.life = p.max = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.grav = grav == null ? 2.6 : grav;
    _pc.setRGB(rgb[0], rgb[1], rgb[2]);
    partMesh.setColorAt(p.idx, _pc);
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  }
  function burstAt(x, y, z, n, rgb, speed) {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = speed * (0.45 + rng() * 0.7);
      emitParticle(x + (rng() - 0.5) * 0.2, y + rng() * 0.35, z + (rng() - 0.5) * 0.2,
        Math.cos(a) * sp * 0.55, (0.45 + rng() * 0.9) * sp, Math.sin(a) * sp * 0.55,
        0.1 + rng() * 0.1, rgb, 0.35 + rng() * 0.35);
    }
  }
  function updateParticles(dt) {
    if (!partMesh) return;
    for (let i = 0; i < PART_N; i++) {
      const p = parts[i];
      if (p.life > 0) {
        p.life -= dt; p.vy -= p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.04) { p.y = 0.04; p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; }
        const k = Math.max(0, p.life / p.max);
        _pm.compose(_pv.set(p.x, p.y, p.z), _pq, _ps.setScalar(Math.max(0.0001, p.size * k)));
      } else {
        _pm.makeScale(0, 0, 0);
      }
      partMesh.setMatrixAt(i, _pm);
    }
    partMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------- 冲击波圆环 ---------- */
  const rings = [];
  function initRings() {
    const geo = new THREE.RingGeometry(0.55, 0.72, 28);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; R.scene.add(m);
      rings.push({ mesh: m, life: 0, max: 1, scale: 1 });
    }
  }
  function spawnRingAt(x, y, z, rgb, scale) {
    let best = rings[0];
    for (const r of rings) if (r.life <= 0) { best = r; break; }
    best.life = best.max = 0.45; best.scale = scale || 2.4; best.mesh.visible = true;
    best.mesh.position.set(x, y, z);
    best.mesh.material.color.setRGB(rgb[0], rgb[1], rgb[2]);
  }
  function updateRings(dt) {
    for (const r of rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.4 + r.scale * easeOut(k));
      r.mesh.material.opacity = 0.7 * (1 - k);
    }
  }

  /* ---------- 怪物同步（雾冠镇异兽：每次生成 build 一个模型，行走用模型自带的 userData.animate） ---------- */
  const mons = new Map();
  function spawnEnemyView(e) {
    const isBoss = !!e.isBoss, isMini = !!e.miniBoss;
    let model = null, cw = null, holder = null, scale, haloArr, partArr, floatY = 0, bob = 0.05, bossRing = isBoss ? 1.35 : 0.9;
    let bodyH = 2.4;   /* 模型世界高度（进场动画按身高算埋土深度/落点） */
    if (isBoss || isMini) {
      const info = (isBoss ? BOSS_MAP[e.type] : MINI_MAP[e.type]) || (isBoss ? BOSS_MAP.default : MINI_MAP.mini_knight);
      bossRing = info.ring || (isBoss ? 1.35 : 0.9);
      if (info.cw) {
        /* cinderwatch 首领级模型（石人/食人魔/霜巨人/蛛后/岩浆巨像/埋葬之王/骸骨巨人）或幕中小王（骑士/石像鬼/巨魔/蛛母/死灵） */
        const built = buildCwModel(info.cw, info.h, isBoss ? 1 : 1.22);
        cw = built.actor; holder = built.holder; scale = built.height;
        haloArr = info.halo; partArr = info.part; bob = 0.07; floatY = info.float || 0;
        bodyH = info.h || 2.2;
      } else {
        /* 雾冠镇异兽（凤凰/神龙/狼/鹿/石像） */
        model = MK.creature(info.mk, { seed: 'boss_' + (e.type || 'default'), name: e.type || 'boss', color: info.color, size: info.size });
        scale = info.scale; haloArr = info.halo; partArr = info.part; bob = 0.08;
        try {
          model.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(model);
          bodyH = Math.max(0.6, bb.getSize(new THREE.Vector3()).y);
        } catch (_) { bodyH = 2; }
      }
    } else {
      const info = MON_MAP[e.type] || MON_MAP.goblin;
      const elite = !!e.elite;
      const act = (M.state && M.state.act) || 1;
      let kind;
      if (e.look) kind = e.look;   /* 召唤物：固定外观（蛛后→蜘蛛、埋葬之王→木乃伊） */
      else if (elite) { const pool = CW_ELITE_BY_ACT[Math.min(3, Math.max(1, act)) - 1]; kind = pool[Math.floor(Math.random() * pool.length)]; }
      else kind = (S.looks && S.looks[e.type]) || (CW_LOOKS[e.type] && CW_LOOKS[e.type][0]) || 'skel';
      cwSeq++;
      const jit = 0.93 + Math.random() * 0.14;   /* 同种个体大小微差 */
      const built = buildCwModel(kind, (CW_H[kind] || 1.0) * (elite ? CW_ELITE_MUL : 1) * jit);
      cw = built.actor; holder = built.holder; scale = built.height;
      haloArr = elite ? C(0xff6a4a) : info.halo; partArr = elite ? C(0xff8a6a) : info.part;
      floatY = CW_FLOAT[kind] || info.float || 0;
      bob = (CW_FLOAT[kind] || info.float) ? 0.1 : 0.04;
    }
    if (model) {
      model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      unifyKitMats(model);
    }
    const group = holder || new THREE.Group();
    if (model && !holder) group.add(model);
    const ringR = (isBoss || isMini) ? bossRing : (e.elite ? 0.62 : 0.5);
    const halo = new THREE.Mesh(cached('ringGeo_' + ringR, () => new THREE.RingGeometry(ringR * 0.7, ringR, 22)), new THREE.MeshBasicMaterial({
      color: colorOf(haloArr), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.035;
    group.add(halo);
    /* L4：Boss 带词缀时，脚下多一圈同色外环（颜色见 AFFIX_COLORS） */
    let affixRing = null;
    if (isBoss && e.affix && AFFIX_COLORS[e.affix] != null) {
      const ar = ringR * 1.13;
      affixRing = new THREE.Mesh(cached('ringGeo_' + ar, () => new THREE.RingGeometry(ar * 0.93, ar, 26)), new THREE.MeshBasicMaterial({
        color: colorOf(C(AFFIX_COLORS[e.affix])), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }));
      affixRing.rotation.x = -Math.PI / 2; affixRing.position.y = 0.05;
      group.add(affixRing);
    }
    let light = null;
    if (isBoss || isMini) {
      light = makeVLight(colorOf(haloArr), isBoss ? 3.2 : 1.8, isBoss ? 9.5 : 6.5, 2, isBoss ? 80 : 76);
      light.position.set(0, isBoss ? 1.9 : 1.15, 0.4);
      group.add(light);
    }
    R.scene.add(group);
    /* Boss 进场：飞行/跳跃时模型在天上，脚下单独留一个投影圈，落点才看得清 */
    let introShadow = null;
    if ((isBoss || isMini) && (e.introDur || 0) > 0) {
      introShadow = new THREE.Mesh(
        cached('introShadowGeo', () => new THREE.CircleGeometry(1, 24)),
        new THREE.MeshBasicMaterial({ color: 0x0b1208, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
      );
      introShadow.rotation.x = -Math.PI / 2;
      introShadow.position.y = 0.045;
      introShadow.visible = false;
      R.scene.add(introShadow);
    }
    /* B：普通小怪入场——从传送门里蹦出来（放大 + 弧线），Boss/小王走自己的 intro 不叠加 */
    let enterDur = 0, entryPortal = -1;
    if (!isBoss && !isMini && !(e.introDur > 0)) {
      enterDur = 0.3;
      const ex = wx(e.x), ez = wz(e.y);
      let bd = 1e9;
      S.portals.forEach((p, i) => { const d = Math.hypot(ex - p.x, ez - p.z); if (d < bd) { bd = d; entryPortal = i; } });
      if (entryPortal >= 0 && portalFx[entryPortal]) portalFx[entryPortal].pulse = 1;
    }
    return { group, model, cw, halo, affixRing, light, isBoss, isMini, elite: !!e.elite, scale, bodyH, bob, floatY, part: partArr,
      phase: rng() * 6.28, x: 0, z: 0, rot: null, pop: 0, flash: 0, hp: e.hp,
      introDur: e.introDur || 0, introT: e.introT || 0, introStyle: e.introStyle || (isBoss ? 'leap' : 'drop'), introLanded: !(e.introDur > 0), introShadow,
      fxSeen: {}, landCol: null, landRing: 0, landBurst: 0, landShake: null, noLandFx: false, swoopBeat: -1, bank: 0, bankV: 0,
      enter: 0, enterDur, entryPortal, enterRingDone: false };
  }
  function removeEnemyView(m) {
    R.scene.remove(m.group);
    if (m.halo) m.halo.material.dispose();
    if (m.affixRing) m.affixRing.material.dispose();
    if (m.light) m.light.dispose && m.light.dispose();
    if (m.introShadow) { R.scene.remove(m.introShadow); m.introShadow.material.dispose(); }
    if (m.cw && CWM) CWM.dispose(m.cw);
    if (m.model && MK) MK.dispose(m.model);
  }
  function syncEnemies(state, dt, t) {
    const seen = new Set();
    for (const e of state.enemies) {
      if (!e || !e.alive) continue;
      seen.add(e);
      let m = mons.get(e);
      if (!m) { m = spawnEnemyView(e); mons.set(e, m); m.x = wx(e.x); m.z = wz(e.y); m.rot = null; }
      if (m.hp != null && e.hp < m.hp - 0.5) {
        m.flash = 1;
        burstAt(m.x, 0.75, m.z, 4, m.part, 1.5);
      }
      m.hp = e.hp;
      m.flash = Math.max(0, m.flash - dt * 5.5);
      const px = wx(e.x), pz = wz(e.y);
      const dx = px - m.x, dz = pz - m.z;
      let turnRate = 0;
      if (dx * dx + dz * dz > 1e-8) {
        const target = Math.atan2(dx, dz);
        const oldRot = m.rot;
        m.rot = oldRot == null ? target : angDamp(m.rot, target, 12, dt);
        /* 转向角速度：给「转向侧倾」二次运动用 */
        if (oldRot != null) { let d = m.rot - oldRot; if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; turnRate = d / Math.max(dt, 1e-3); }
      }
      /* 二次运动：转弯时身体向弯内侧倾，弹簧跟随，直行后自然回正（比硬切朝向多一点重量感） */
      const bank = spring1(m, 'bank', 'bankV', Math.max(-0.22, Math.min(0.22, -turnRate * 0.045)), 130, 15, dt);
      m.x = px; m.z = pz;
      m.pop = Math.min(1, m.pop + dt * 5.5);
      /* ---------- Boss 进场：按模型/身份定制的出场动作（见 main.js 的 BOSS_INTRO / MINI_INTRO） ----------
         orbit 神龙盘旋俯冲 / swoop 凤凰滑翔悬停 / slam 熔岩巨像天降砸地 / emerge 石人破土 / charge 食人魔狂奔急刹
         pounce 狼王贴地连扑 / grace 鹿王高跃 / stomp 霜巨人三步重踏 / thread 蛛后垂丝 / rise 埋葬之王破土升起
         assemble 骸骨巨人碎骨聚拢 / glide 石像鬼俯冲 / mist 死灵黑雾浮现；leap / drop 为兜底旧动作。
         玩法层的 introT 在进场期间不推进怪的行走，这里只做视觉位置，落地后无缝接回原路径。 */
      const ik = m.introDur > 0 ? Math.min(1, (e.introT || 0) / m.introDur) : 1;
      const inIntro = ik < 1;
      let ix = 0, iz = 0, iy = 0, iscale = 1, irot = null, iroll = 0, ipitch = 0;
      if (inIntro) {
        const st = m.introStyle || (m.isBoss ? 'leap' : 'drop');
        const worldH = m.cw ? m.scale : (m.bodyH || 2) * m.scale;   /* 模型落地时的世界身高 */
        const once = (key, fn) => { if (!m.fxSeen[key]) { m.fxSeen[key] = 1; fn(); } };
        switch (st) {
          case 'orbit': {                 /* 远古神龙：高空盘旋近两圈 → 俯冲回落点 */
            m.landCol = C(0xb98cff); m.landRing = 6.2; m.landShake = 1.05; m.landBurst = 32;
            const oe = 0.74;
            if (ik < oe) {
              const q = ik / oe, e = easeOut(q);
              const a = -Math.PI / 2 + e * Math.PI * 3.5;
              const rad = 2.7 - 0.5 * q;
              ix = Math.cos(a) * rad; iz = 1.35 + Math.sin(a) * rad;
              iy = 4.45 - 0.6 * q + Math.sin(q * Math.PI * 2) * 0.16;
              irot = -a; iroll = 0.3;                    // 沿切线飞 + 侧倾
              iscale = 1 + 0.05 * Math.sin(q * Math.PI);
              if (rng() < 0.55) emitParticle(px + ix, iy + 0.4, pz + iz, (rng() - 0.5) * 0.5, 0.3 + rng() * 0.5, (rng() - 0.5) * 0.5, 0.08, m.part, 0.5, 0.2);
            } else {
              const q = (ik - oe) / (1 - oe), eq = easeOut(q);
              iz = 3.0 * (1 - eq);
              iy = 3.9 * (1 - eq * eq);
              irot = 0; ipitch = 0.5 * Math.sin(q * Math.PI);   // 低头俯冲再拉平
              iscale = 1 + 0.14 * Math.sin(q * Math.PI);
              if (rng() < 0.6) emitParticle(px + ix, iy + 0.5, pz + iz + 0.3, (rng() - 0.5) * 0.4, 0.4, 0.6 + rng(), 0.09, m.part, 0.45, 0.2);
            }
            break;
          }
          case 'swoop': {                 /* 不死凤凰：侧上方滑翔 → 悬停振翅 → 收翅落地 */
            m.landCol = C(0xff9a3c); m.landRing = 5.2; m.landShake = 0.7; m.landBurst = 26;
            if (ik < 0.58) {
              const q = ik / 0.58, e = easeOut(q);
              const a = -Math.PI * 0.85 + e * Math.PI * 2.1;
              const rad = 2.2 - 1.1 * q;
              ix = Math.cos(a) * rad; iz = 1.0 + Math.sin(a) * rad;
              iy = 5.0 - 2.4 * e;
              irot = -a; iroll = 0.38;
              if (rng() < 0.8) emitParticle(px + ix, iy + 0.3, pz + iz, (rng() - 0.5) * 0.5, -0.4 - rng() * 0.5, (rng() - 0.5) * 0.5, 0.09, C(0xffb04a), 0.45, 0.3);
            } else if (ik < 0.82) {
              const q = (ik - 0.58) / 0.24, e = easeOut(q);
              ix = 1.0 * (1 - e); iz = 1.0 * (1 - e) + 0.0;
              iy = 2.6 + Math.sin(q * Math.PI) * 0.24;
              irot = 0.6 * (1 - e); iroll = 0.25 * (1 - e);
              iscale = 1 + 0.07 * Math.sin(q * Math.PI * 2);   // 振翅起伏
              const beat = Math.floor(q * 4);
              if (beat !== m.swoopBeat) { m.swoopBeat = beat; burstAt(px + ix, iy + 0.2, pz + iz, 3, C(0xffb04a), 1.1); }
            } else {
              const q = (ik - 0.82) / 0.18, eq = q * q;
              iz = 1.0 * (1 - q);
              iy = 2.6 * (1 - eq);
              ipitch = 0.28 * q;
              iscale = 1 + 0.09 * Math.sin(q * Math.PI);
            }
            break;
          }
          case 'slam': {                  /* 熔岩魔王（岩浆巨像）：天降火球砸地，落地压扁回弹 + 火星四溅 */
            m.noLandFx = true;
            const land = 0.56;
            if (ik < land) {
              const q = ik / land;
              ix = 1.0 * (1 - q); iz = 1.5 * (1 - q);   // 从门前上方砸下，下落时就看得见
              iy = 7.2 * (1 - q * q);                  // 加速下坠
              ipitch = -0.45 + 0.35 * q; iroll = 0.16;
              iscale = 1.12;
              if (rng() < 0.85) emitParticle(px + ix + (rng() - 0.5) * 0.5, iy + 0.6, pz + iz + (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.4, 0.8 + rng(), (rng() - 0.5) * 0.4, 0.12, C(0xff9a50), 0.5, -0.3);
            } else {
              const q = (ik - land) / (1 - land);
              once('slamHit', () => {
                spawnRingAt(px, 0.12, pz, C(0xff8a3c), 7.0);
                spawnRingAt(px, 0.2, pz, C(0xffd27a), 3.6);
                burstAt(px, 0.35, pz, 34, C(0xff9a50), 3.6);
                M.introShake = Math.max(M.introShake, 1.25);
              });
              /* 砸地后先蹲下（0.78 倍）再弹回站立 */
              iscale = 1 - 0.24 * (1 - easeOut(Math.min(1, q * 2))) + 0.05 * Math.sin(q * Math.PI * 2) * q;
              iy = 0.05 * Math.sin(q * Math.PI);
              if (rng() < 0.55) emitParticle(px + (rng() - 0.5) * 1.8, 0.12, pz + (rng() - 0.5) * 1.8, (rng() - 0.5) * 0.5, 0.7 + rng() * 0.7, (rng() - 0.5) * 0.5, 0.12, C(0xffb060), 0.55, 0.5);
            }
            break;
          }
          case 'emerge': {                /* 岩石守卫 / 山岭石像：破土而出，碎石飞溅、尘土四起 */
            m.landCol = C(0xd0b888); m.landRing = 4.8; m.landShake = 0.85; m.landBurst = 26;
            const q = easeOut(ik);
            const bury = Math.max(1.8, worldH * 0.95);
            iy = -bury * (1 - q) - 0.02;
            ix = Math.sin(t * 46) * 0.06 * (1 - ik);     // 破土时的震颤
            iz = Math.cos(t * 39) * 0.05 * (1 - ik);
            iscale = 1 + 0.04 * Math.sin(ik * Math.PI * 2);
            if (rng() < 0.75) {
              const a = rng() * Math.PI * 2, rr = 0.3 + rng() * 0.55;
              emitParticle(px + Math.cos(a) * rr, 0.08, pz + Math.sin(a) * rr, Math.cos(a) * (0.7 + rng()), 1.1 + rng() * 1.2, Math.sin(a) * (0.7 + rng()), 0.1 + rng() * 0.06, C(0xa8926c), 0.6, 2.8);
            }
            if (ik > 0.55 && rng() < 0.35) emitParticle(px + (rng() - 0.5) * 1.3, 0.1, pz + (rng() - 0.5) * 1.3, (rng() - 0.5) * 0.8, 0.6 + rng(), (rng() - 0.5) * 0.8, 0.16, C(0xcdb894), 0.7, 0.6);
            break;
          }
          case 'charge': {                /* 食人魔酋长：从侧后狂奔进来，到门口急刹 */
            m.landCol = C(0xffc46b); m.landRing = 5.0; m.landShake = 0.9; m.landBurst = 24;
            const brake = 0.82;
            if (ik < brake) {
              const q = ik / brake, e = q * q * (3 - 2 * q);        // 越跑越快
              ix = -4.8 * (1 - e); iz = -1.0 * (1 - e);
              iy = Math.abs(Math.sin(q * Math.PI * 5)) * 0.15;
              irot = Math.atan2(4.8, 1.0);
              ipitch = 0.16; iscale = 1 + 0.03 * Math.sin(q * Math.PI * 10);
              if (rng() < 0.55) emitParticle(px + ix, 0.08, pz + iz, -1.4 - rng(), 0.4 + rng() * 0.5, (rng() - 0.5) * 0.4, 0.12, C(0xb8a688), 0.45, 0.6);
            } else {
              const q = (ik - brake) / (1 - brake), e = easeOut(q);
              ix = -0.9 * (1 - e); iz = -0.15 * (1 - e);
              irot = Math.atan2(4.8, 1.0) * (1 - e);
              ipitch = -0.12 * Math.sin(q * Math.PI);
              iscale = 1 + 0.04 * Math.sin(q * Math.PI);
              once('chargeBrake', () => {
                spawnRingAt(px, 0.12, pz, C(0xe0b080), 4.4);
                burstAt(px, 0.25, pz, 16, C(0xc2ad8a), 2.2);
                M.introShake = Math.max(M.introShake, 0.8);
              });
            }
            break;
          }
          case 'pounce': {                /* 荒原狼王：贴地两连扑，落地即起第二扑 */
            m.landCol = C(0xbfd4ff); m.landRing = 4.4; m.landShake = 0.65; m.landBurst = 22;
            const q = ik;
            const ep = q < 0.88 ? easeOut(q / 0.88) : 1;
            ix = -4.2 * (1 - ep); iz = -1.2 * (1 - ep);
            const hop = Math.abs(Math.sin(q * Math.PI * 2));      // 两扑：q=1 时正好落地
            iy = hop * 1.35 * (1 - 0.35 * q);
            irot = Math.atan2(4.2, 1.2) * (1 - smooth(0.88, 1, q));
            ipitch = 0.1 + 0.26 * Math.cos(q * Math.PI * 2);
            iscale = 1 + 0.05 * Math.sin(q * Math.PI * 2);
            if (rng() < 0.4) emitParticle(px + ix, 0.08, pz + iz, -1.1 - rng(), 0.4 + rng() * 0.4, (rng() - 0.5) * 0.3, 0.1, C(0xc9d2e0), 0.4, 0.5);
            break;
          }
          case 'grace': {                 /* 林间鹿王：从上方轻跃入场，金粉飘落 */
            m.landCol = C(0xffd27a); m.landRing = 4.2; m.landShake = 0.3; m.landBurst = 18;
            const q = ik, e = easeOut(q);
            ix = -3.2 * (1 - e); iz = -2.2 * (1 - e);
            iy = 5.8 * (1 - e) + 1.0 * Math.sin(q * Math.PI);
            ipitch = -0.22 + 0.36 * q; irot = 0.3 * (1 - q);
            iscale = 1 + 0.05 * Math.sin(q * Math.PI);
            if (rng() < 0.6) emitParticle(px + ix + (rng() - 0.5) * 0.8, iy + 0.6 + rng() * 0.6, pz + iz + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.3, -0.4 - rng() * 0.3, (rng() - 0.5) * 0.3, 0.07, C(0xffe0a0), 0.6, 0.1);
            break;
          }
          case 'stomp': {                 /* 霜巨人：大步行进，三步各震一圈冰环，冰屑飞溅 */
            m.landCol = C(0xaee4ff); m.landRing = 4.6; m.landShake = 0.95; m.landBurst = 28;
            const q = ik, e = q * q * (3 - 2 * q);
            ix = -4.0 * (1 - e); iz = -0.9 * (1 - e);
            iy = Math.abs(Math.sin(q * Math.PI * 3)) * 0.32 * (1 - 0.3 * q);
            irot = Math.atan2(4.0, 0.9) * (1 - smooth(0.82, 1, q));
            iroll = Math.sin(q * Math.PI * 3) * 0.05;
            if (q > 0.28) once('stomp1', () => { spawnRingAt(px + ix, 0.1, pz + iz, C(0xaee4ff), 1.9); burstAt(px + ix, 0.15, pz + iz, 8, C(0xcdeeff), 1.6); M.introShake = Math.max(M.introShake, 0.42); });
            if (q > 0.58) once('stomp2', () => { spawnRingAt(px + ix, 0.1, pz + iz, C(0xaee4ff), 2.1); burstAt(px + ix, 0.15, pz + iz, 8, C(0xcdeeff), 1.8); M.introShake = Math.max(M.introShake, 0.5); });
            if (q > 0.86) once('stomp3', () => { spawnRingAt(px + ix, 0.1, pz + iz, C(0xaee4ff), 2.5); burstAt(px + ix, 0.15, pz + iz, 12, C(0xcdeeff), 2.2); M.introShake = Math.max(M.introShake, 0.65); });
            if (rng() < 0.35) emitParticle(px + ix + (rng() - 0.5) * 1.0, 0.15, pz + iz + (rng() - 0.5) * 1.0, (rng() - 0.5) * 0.8, 0.5 + rng() * 0.6, (rng() - 0.5) * 0.8, 0.09, C(0xcdeeff), 0.5, 0.5);
            break;
          }
          case 'thread': {                /* 蛛后：吊着蛛丝左右轻晃垂降，最后一段撒手急坠 */
            m.landCol = C(0xc08cff); m.landRing = 5.0; m.landShake = 0.8; m.landBurst = 28;
            const slow = 0.66;
            if (ik < slow) {
              const q = ik / slow;
              iy = 4.8 * (1 - 0.62 * q);                 // 从门前上方垂降，画面里全程可见
              iz = 2.4 * (1 - q);
              ix = Math.sin(q * Math.PI * 3) * 0.3 * (1 - 0.4 * q);
              irot = Math.sin(q * Math.PI * 3) * 0.18;
              iscale = 0.94 + 0.06 * q;
              if (rng() < 0.6) emitParticle(px + ix, iy + 0.5, pz + iz, (rng() - 0.5) * 0.3, -1.4 - rng(), (rng() - 0.5) * 0.3, 0.06, C(0xd8c0ff), 0.45, 0.4);
            } else {
              const q = (ik - slow) / (1 - slow), eq = q * q;
              iy = 1.82 * (1 - eq);
              iz = 0;
              iscale = 1 + 0.1 * q;
            }
            break;
          }
          case 'rise': {                  /* 埋葬之王：从沙土里缓缓升起，沙尘与金光飞散 */
            m.landCol = C(0xffcf6a); m.landRing = 5.2; m.landShake = 0.85; m.landBurst = 28;
            const q = easeOut(ik);
            const bury = Math.max(1.8, worldH * 0.95);
            iy = -bury * (1 - q) - 0.02;
            iscale = 1 + 0.05 * Math.sin(ik * Math.PI * 2);
            if (rng() < 0.8) {
              const a = rng() * Math.PI * 2, rr = 0.3 + rng() * 0.6;
              emitParticle(px + Math.cos(a) * rr, 0.08 + ik * 0.6, pz + Math.sin(a) * rr, Math.cos(a) * (0.6 + rng()), 0.8 + rng() * 1.0, Math.sin(a) * (0.6 + rng()), 0.1 + rng() * 0.06, rng() < 0.35 ? C(0xffd88a) : C(0xd9b877), 0.65, 1.2);
            }
            break;
          }
          case 'assemble': {              /* 骸骨巨人：碎骨从四周聚拢、旋身成形，最后重重踏地 */
            m.landCol = C(0xe8e4d0); m.landRing = 5.6; m.landShake = 1.0; m.landBurst = 32;
            const q = ik, e = easeOut(q);
            iscale = 0.2 + 0.8 * Math.min(1.04, easeOutBack(q));   // 聚拢时回弹一下
            iy = -worldH * 0.42 * (1 - e) + 0.26 * Math.sin(q * Math.PI) * (q < 0.8 ? 1 : 0);
            irot = (1 - e) * Math.PI * 3;                          // 旋身聚骨
            ix = Math.sin(t * 52) * 0.04 * (1 - q);
            if (q < 0.86 && rng() < 0.9) {
              const a = rng() * Math.PI * 2, rr = 1.1 + rng() * 1.2, sy = 0.4 + rng() * 1.8;
              /* 碎骨从四周飞向中心（给朝内的速度） */
              emitParticle(px + Math.cos(a) * rr, sy, pz + Math.sin(a) * rr, -Math.cos(a) * rr * 1.9, -sy * 0.5, -Math.sin(a) * rr * 1.9, 0.1, C(0xe8e4d0), 0.4, 0.15);
            } else if (q >= 0.86 && q < 0.99 && rng() < 0.6) {
              emitParticle(px + (rng() - 0.5) * 1.4, 0.1, pz + (rng() - 0.5) * 1.4, (rng() - 0.5) * 0.8, 0.5 + rng() * 0.7, (rng() - 0.5) * 0.8, 0.13, C(0xd8d4bc), 0.6, 0.8);
            }
            break;
          }
          case 'glide': {                 /* 石像鬼王：侧上方俯冲滑翔入场 */
            m.landCol = C(0xbfd4ff); m.landRing = 4.2; m.landShake = 0.5; m.landBurst = 20;
            const q = ik, e = easeOut(q);
            ix = -3.6 * (1 - e); iz = -0.6 * (1 - e);
            iy = 4.6 * (1 - e) + Math.sin(q * Math.PI) * 0.3;
            irot = 1.2 * (1 - q); iroll = 0.42 * (1 - q);
            ipitch = 0.18 * Math.sin(q * Math.PI);
            iscale = 1 + 0.06 * Math.sin(q * Math.PI);
            break;
          }
          case 'mist': {                  /* 死灵法师：黑雾中缓缓浮现 */
            m.landCol = C(0x9fe07a); m.landRing = 4.2; m.landShake = 0.4; m.landBurst = 20;
            const q = easeOut(ik);
            iy = -Math.max(1.6, worldH * 0.85) * (1 - q);
            iscale = 0.86 + 0.14 * q + 0.04 * Math.sin(ik * Math.PI);
            if (rng() < 0.7) {
              const a = rng() * Math.PI * 2, rr = 0.2 + rng() * 0.7;
              emitParticle(px + Math.cos(a) * rr, 0.1 + ik * 0.8, pz + Math.sin(a) * rr, (rng() - 0.5) * 0.4, 0.5 + rng() * 0.7, (rng() - 0.5) * 0.4, 0.13, C(0x9fe07a), 0.7, -0.2);
            }
            break;
          }
          case 'leap': {
            const q = easeOut(ik);
            ix = -2.4 * (1 - q); iz = -3.2 * (1 - q);
            iy = 6.2 * (1 - q) + Math.sin(ik * Math.PI) * 1.0;
            iscale = 1 + 0.2 * Math.sin(ik * Math.PI);
            irot = 0.5;
            break;
          }
          default: {                       /* drop：空降 */
            const q = ik * ik;
            iy = 4.8 * (1 - q);
            iscale = 1 + 0.16 * (1 - ik);
            irot = (1 - ik) * Math.PI * 2;
            break;
          }
        }
      } else if (!m.introLanded) {
        m.introLanded = true;
        if (!m.noLandFx) {
          burstAt(px, 0.3, pz, m.landBurst || (m.isBoss ? 26 : 14), m.part, m.isBoss ? 3.2 : 2.3);
          spawnRingAt(px, 0.12, pz, m.landCol || (m.isBoss ? C(0xffc46b) : C(0xffb060)), m.landRing || (m.isBoss ? 5.4 : 3.4));
          M.introShake = Math.max(M.introShake, m.landShake != null ? m.landShake : (m.isBoss ? 0.95 : 0.45));
        }
        m.rot = null;
      }
      if (m.introShadow) {
        m.introShadow.visible = inIntro;
        if (inIntro) {
          m.introShadow.position.set(px + ix, 0.045, pz + iz);
          const h = Math.max(0, iy);
          m.introShadow.scale.setScalar((m.isBoss ? 1.7 : 1.05) * (1 + h * 0.1) * (iy < 0 ? 0.65 : 1));
          m.introShadow.material.opacity = (iy < 0 ? 0.16 : 0.26) / (1 + h * 0.25);
        }
      }
      const bob = inIntro ? 0 : Math.abs(Math.sin(t * (4 + m.bob * 30) + m.phase)) * m.bob;
      /* B：小怪入场过渡（0.3s）：从门槛往后半步的位置蹦出来，同时放大到正常体型，门环闪一下 */
      let ex2 = 0, ey2 = 0, entryScale = 0, inEntry = false;
      if (m.enterDur > 0 && !inIntro) {
        if (m.enter < 1) {
          m.enter = Math.min(1, m.enter + dt / m.enterDur);
          inEntry = m.enter < 1;
        }
        const ek = m.enter;
        if (inEntry) {
          const eq = easeOut(ek);
          ex2 = -0.16 * (1 - eq);
          ey2 = 0.34 * Math.sin(ek * Math.PI);
          entryScale = 0.14 + 0.86 * eq;
          if (!m.enterRingDone) {
            m.enterRingDone = true;
            spawnRingAt(px, 0.1, pz, m.elite ? C(0xffb060) : m.part, m.elite ? 2.8 : 1.8);
          }
        }
      }
      const popScale = inIntro ? 1 : (inEntry ? entryScale : (0.55 + 0.45 * easeOut(m.pop)));
      const sc = m.scale * popScale * (inIntro ? iscale : 1) * (1 + 0.12 * m.flash);
      m.group.position.set(m.x + ix + ex2, 0.03 + m.floatY + bob + iy + ey2, m.z + iz);
      /* 朝向用阻尼跟随 + 转向侧倾（bank）叠一层，看起来像有惯性而不是瞬间扭头 */
      if (inIntro && irot != null) m.group.rotation.y = irot;
      else if (m.rot != null) {
        let d = m.rot - m.group.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        m.group.rotation.y += d * Math.min(1, dt * 22);
      }
      m.group.rotation.x = inIntro ? ipitch : 0;
      m.group.rotation.z = inIntro ? iroll : (m.rot != null ? bank : 0);
      m.group.scale.setScalar(sc);
      /* 进场期间走待机姿势（不原地踏步），落地后再切回行走动画 */
      if (m.cw) CWM.animate(m.cw, t, !inIntro);
      else if (m.model) MK.animate(m.model, t, !inIntro);
      m.halo.material.opacity = (inIntro ? 0.15 : 0.34) + 0.14 * Math.sin(t * 3 + m.phase) + 0.4 * m.flash;
      if (m.affixRing) { m.affixRing.material.opacity = 0.34 + 0.16 * Math.sin(t * 3.6 + m.phase) + 0.4 * m.flash; m.affixRing.scale.setScalar(1 + 0.035 * Math.sin(t * 3.6 + m.phase)); }
      if (m.light) m.light.intensity = (m.isBoss ? 2.2 : 1.4) + 0.7 * Math.sin(t * 4.2 + m.phase) + (m.isBoss ? 1.6 : 1.0) * m.flash;
    }
    for (const [e, m] of mons) {
      if (seen.has(e)) continue;
      burstAt(m.x, m.isBoss ? 1.1 : m.isMini ? 0.95 : 0.7, m.z, m.isBoss ? 20 : m.isMini ? 14 : 8, m.part, m.isBoss ? 3.0 : m.isMini ? 2.6 : 2.0);
      spawnRingAt(m.x, 0.12, m.z, m.elite || m.isBoss || m.isMini ? C(0xffb060) : m.part, m.isBoss ? 5.0 : m.isMini ? 3.6 : 2.2);
      removeEnemyView(m);
      mons.delete(e);
    }
  }

  /* ---------- 彩蛋「龙临」：友方金龙（复用雾冠镇 dragon 模型，金赤配色 + 金环，区别于敌方紫龙） ---------- */
  const ALLY = { group: null, model: null, youngs: [], glow: null, light: null, beam: null, fire: null, k: 0, lastFire: 0, lastMeteor: 0, lastFireRain: 0, execId: -1, execHit: -1 };
  const ALLY_UP = new THREE.Vector3(0, 1, 0);
  function ensureAllyDragon() {
    if (ALLY.group) return;
    const g = new THREE.Group();
    const model = MK.creature('dragon', { seed: 'ally_dragon', name: '龙临', color: 0xffb13c, size: 0.66 });
    model.scale.setScalar(0.78);
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    unifyKitMats(model);
    g.add(model);
    /* 龙神·万龙来朝：两条小一号的幼龙（平时隐藏，龙神降临才出场） */
    for (let i = 0; i < 2; i++) {
      const ym = MK.creature('dragon', { seed: 'ally_young' + i, name: '幼龙' + (i + 1), color: i ? 0xffd27a : 0xffa64d, size: 0.4 });
      ym.scale.setScalar(0.42);
      ym.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      unifyKitMats(ym);
      ym.visible = false;
      g.add(ym);
      ALLY.youngs.push(ym);
    }
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.26, 30),
      new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.12; g.add(glow);
    const light = makeVLight(0xffc46b, 1.7, 9, 2, 35); light.position.set(0, 0.3, 0); g.add(light);
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(0.4, 1, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff8a2c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    beam.visible = false; beam.frustumCulled = false; R.scene.add(beam);
    g.visible = false; R.scene.add(g);
    ALLY.group = g; ALLY.model = model; ALLY.glow = glow; ALLY.light = light; ALLY.beam = beam;
  }
  function syncAlly(state, dt, t) {
    ensureAllyDragon();
    if (!ALLY.group) return;
    const d = state.eggDragon;
    const m = state.eggMeteor;
    const fr = state.eggFire;
    const ex = state.eggExec;
    if (m && m.id !== ALLY.lastMeteor) {
      ALLY.lastMeteor = m.id;
      const mx = wx(m.x), mz = wz(m.y);
      burstAt(mx, 0.8, mz, 16, C(0xffc46b), 2.8);
      spawnRingAt(mx, 0.12, mz, C(0xffc46b), 2.6);
    }
    if (fr && fr.id !== ALLY.lastFireRain) {
      ALLY.lastFireRain = fr.id;
      const fx = wx(fr.x), fz = wz(fr.y);
      burstAt(fx, 0.85, fz, 12, C(0xff8a3a), 2.5);
      spawnRingAt(fx, 0.12, fz, C(0xffb347), 2.3);
    }
    if (ex && ex.id !== ALLY.execId) {
      ALLY.execId = ex.id; ALLY.execHit = -1;
      const exx = wx(ex.x), exz = wz(ex.y);
      burstAt(exx, 0.9, exz, 22, C(0xffd166), 3.2);
      spawnRingAt(exx, 0.12, exz, C(0xffe08a), 4.2);
    }
    if (ex && ALLY.execHit !== ex.id && (ex.p || 0) >= 0.45) {
      ALLY.execHit = ex.id;
      const exx = wx(ex.x), exz = wz(ex.y);
      burstAt(exx, 0.85, exz, 36, C(0xfff0b0), 4.2);
      spawnRingAt(exx, 0.14, exz, C(0xffd166), 6.0);
      if (ALLY.light) ALLY.light.intensity = 5.5;
    }
    let px = 0, py = 0, pz = 0;
    const god = !!(d && d.god);
    if (d) {
      ALLY.k = Math.min(1, ALLY.k + dt * 1.6);
      const ang = (d.age || 0) * 0.85;
      px = Math.cos(ang) * 4.3;
      pz = 0.2 + Math.sin(ang) * 2.7;
      py = 4.3 + Math.sin(ang * 2.1) * 0.2;
      const ent = 1 - ALLY.k;
      px *= 1 - 0.65 * ent; pz -= ent * 4.6; py += ent * 4.8;     /* 从传送门上空飞入 */
      if (d.t < 1.2) py += Math.max(0, 1.2 - d.t) * 4.2;            /* 最后 1.2 秒飞离 */
      /* 借龙屠魔处决：金龙脱离盘旋轨道，扑到 Boss 上空叼起再砸落 */
      if (ex) {
        const exx = wx(ex.x), exz = wz(ex.y), p = Math.max(0, Math.min(1, ex.p || 0));
        if (p < 0.45) { const q = p / 0.45; px = exx + Math.sin(q * Math.PI) * 0.45; pz = exz - 0.55; py = 2.3 + Math.sin(q * Math.PI) * 1.9; }
        else { const q = Math.min(1, (p - 0.45) / 0.4); px = exx; pz = exz - 0.3; py = 2.3 - q * 1.45; }
      }
      ALLY.group.visible = true;
      ALLY.group.position.set(px, py, pz);
      if (ex) ALLY.group.rotation.y = Math.atan2(wx(ex.x) - px, wz(ex.y) - pz + 0.001);
      else ALLY.group.rotation.y = Math.atan2(-Math.sin(ang) * 4.3, Math.cos(ang) * 2.7);
      ALLY.group.scale.setScalar((god ? 0.98 : 0.86) * (0.6 + 0.4 * ALLY.k) * (d.t < 1.2 ? Math.max(0.55, d.t / 1.2) : 1));
      ALLY.glow.material.opacity = (god ? 0.5 : 0.34) + 0.14 * Math.sin(t * 4.2);
      ALLY.glow.material.color.setHex(god ? 0xffe08a : 0xffc94d);
      ALLY.light.intensity = (god ? 2.6 : 1.5) + 0.45 * Math.sin(t * 5.1) + (ex && ALLY.execHit === ex.id ? 3.0 : 0);
      if (ALLY.model) MK.animate(ALLY.model, t * (god ? 1.35 : 1.15), true);
      /* 龙神双幼龙：反方向绕飞 */
      for (let i = 0; i < ALLY.youngs.length; i++) {
        const ym = ALLY.youngs[i];
        ym.visible = god;
        if (!god) continue;
        const a2 = (d.age || 0) * (1.3 + i * 0.14) + i * 2.2 + 0.6;
        const r2 = 3.0 + i * 0.45;
        ym.position.set(Math.cos(a2) * r2, 4.9 + Math.sin(a2 * 2.3 + i) * 0.32, 0.3 + Math.sin(a2) * (1.8 + i * 0.3));
        ym.rotation.y = Math.atan2(-Math.sin(a2) * r2, Math.cos(a2) * (1.8 + i * 0.3));
        MK.animate(ym, t * 1.6 + i, true);
      }
      if (d.fireCount !== ALLY.lastFire) {
        ALLY.lastFire = d.fireCount;
        const tx = d.lastTarget ? wx(d.lastTarget.x) : px, tz = d.lastTarget ? wz(d.lastTarget.y) : pz;
        ALLY.fire = { life: 0.45, max: 0.45, tx, tz };
        burstAt(tx, 0.85, tz, 14, C(0xff9a3c), 2.5);
        spawnRingAt(tx, 0.13, tz, C(0xffc46b), 2.3);
        if (god) spawnRingAt(0, 0.10, 0.4, C(0xffd27a), 6.5);   /* 龙神全屏灼烧：一圈金色火环 */
      }
    } else {
      ALLY.k = Math.max(0, ALLY.k - dt * 2.0);
      ALLY.group.visible = false;
      for (const ym of ALLY.youngs) ym.visible = false;
    }
    if (ALLY.fire) {
      ALLY.fire.life -= dt;
      if (ALLY.fire.life > 0 && d) {
        const mouth = new THREE.Vector3(px, py - 0.18, pz);
        const tgt = new THREE.Vector3(ALLY.fire.tx, 0.8, ALLY.fire.tz);
        const len = Math.max(0.2, mouth.distanceTo(tgt));
        const dir = tgt.clone().sub(mouth).normalize();
        ALLY.beam.visible = true;
        ALLY.beam.position.copy(mouth).addScaledVector(dir, len * 0.5);
        ALLY.beam.quaternion.setFromUnitVectors(ALLY_UP, dir.clone().negate());   /* 锥尖（+Y）朝龙口，底朝落点 */
        const k = Math.max(0, ALLY.fire.life / ALLY.fire.max);
        const w = (god ? 1.35 : 0.85) + (1 - k) * 0.35;
        ALLY.beam.scale.set(w, len, w);
        ALLY.beam.material.opacity = 0.45 + 0.4 * k;
      } else {
        ALLY.beam.visible = false;
        ALLY.fire = null;
      }
    } else if (ALLY.beam) ALLY.beam.visible = false;
  }

  /* ---------- 彩蛋「雷劫·天罚」：从天而降的锯齿雷带（白芯 + 金色外晕）+ 落点闪光照亮战场 ---------- */
  const TB = { core: null, halo: null, light: null, life: 0, max: 0.26, x: 0, z: 0, lastId: -1 };
  const TB_N = 16;
  function ribbonGeo(n) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * (n * 2)), 3));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    return g;
  }
  function ensureThunder() {
    if (TB.core) return;
    const mk = (col, op) => new THREE.Mesh(ribbonGeo(TB_N), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    TB.halo = mk(0xffc24d, 0.5); TB.halo.frustumCulled = false; TB.halo.visible = false; R.scene.add(TB.halo);
    TB.core = mk(0xfffbe6, 1); TB.core.frustumCulled = false; TB.core.visible = false; R.scene.add(TB.core);
    const light = makeVLight(0xfff2b8, 0, 26, 1.4, 100); light.position.set(0, 1.5, 0); R.scene.add(light);
    TB.light = light;
  }
  function tbRibbon(mesh, jagArr, width, x, z) {
    const pos = mesh.geometry.attributes.position, TOP = 17, BOT = 0.85;
    for (let i = 0; i < TB_N; i++) {
      const p = i / (TB_N - 1);
      const y = TOP + (BOT - TOP) * p;
      const hw = width * 0.5 * (0.22 + Math.sin(p * Math.PI) * 0.9);   /* 两端收尖，中段宽 */
      const cx = x + (jagArr[i] || 0);
      pos.setXYZ(i * 2, cx - hw, y, z);
      pos.setXYZ(i * 2 + 1, cx + hw, y, z);
    }
    pos.needsUpdate = true;
  }
  function syncThunder(state, dt, t) {
    ensureThunder();
    const th = state.eggThunder;
    if (th && th.id !== TB.lastId) {
      TB.lastId = th.id;
      TB.x = wx(th.x); TB.z = wz(th.y); TB.life = TB.max;
      burstAt(TB.x, 0.9, TB.z, th.boss ? 34 : 26, C(0xfff0b0), th.boss ? 4.0 : 3.4);
      spawnRingAt(TB.x, 0.12, TB.z, C(0xffe27a), th.boss ? 5.0 : 4.2);
      TB.light.position.set(TB.x, 1.6, TB.z);
    }
    if (TB.life > 0) {
      TB.life -= dt;
      const k = Math.max(0, TB.life / TB.max), vis = k > 0;
      TB.core.visible = vis; TB.halo.visible = vis;
      if (vis) {
        const jag = new Array(TB_N), jagH = new Array(TB_N);
        const flick = Math.floor(t * 26);   /* 每 ~40ms 换一次锯齿，像电弧抖动 */
        const rnd = (i, salt) => { const v = Math.sin((i + salt) * 12.9898 + flick * 78.233 + salt * 37.719) * 43758.5453; return (v - Math.floor(v)) - 0.5; };
        for (let i = 0; i < TB_N; i++) {
          const p = i / (TB_N - 1), env = Math.sin(p * Math.PI);
          jag[i] = (i === 0 || i === TB_N - 1) ? 0 : rnd(i, 1) * env * 3.4;
          jagH[i] = (i === 0 || i === TB_N - 1) ? 0 : rnd(i, 7) * env * 2.5;
        }
        tbRibbon(TB.core, jag, 0.24 + (1 - k) * 0.16, TB.x, TB.z);
        tbRibbon(TB.halo, jagH, 1.35 + (1 - k) * 0.55, TB.x, TB.z);
        TB.core.material.opacity = Math.min(1, k * 1.9);
        TB.halo.material.opacity = 0.5 * k;
        TB.light.intensity = 16 * k;
      } else { TB.life = 0; TB.light.intensity = 0; }
    } else { TB.light.intensity = 0; }
  }

  /* ---------- 新彩蛋 3D 表现：铁壁盾罩 / 城墙探头与巨像 / 时之沙漏去饱和 / 素手行者拳套（在 syncMage 里） ---------- */
  const EGX = { dome: null, domeLight: null, peek: null, golem: null, golemModel: null, golemId: -1, golemHit: false, ringT: 0, sat: 1 };
  function ensureEggX() {
    if (EGX.dome) return;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.7, 22, 11, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    dome.position.set(KEEP.x, 0.02, KEEP.z + 0.2);
    dome.visible = false; R.scene.add(dome);
    const dl = makeVLight(0xffd166, 0, 12, 2, 62); dl.position.set(KEEP.x, 3.2, KEEP.z + 0.8); R.scene.add(dl);
    EGX.dome = dome; EGX.domeLight = dl;
    /* 城门缝探头的小兵（静态小人，无需骨骼） */
    const pgroup = new THREE.Group();
    const pm = MK.person({ id: 'peek_guard', name: '探头小兵', role: '守卫', hero: false, age: 26, rig: false });
    pm.scale.setScalar(0.3);
    pm.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    unifyKitMats(pm);
    pgroup.add(pm);
    pgroup.position.set(CASTLE.x - 0.5, 0.02, CASTLE.z + 1.35);
    pgroup.rotation.y = 0.32;
    pgroup.visible = false; R.scene.add(pgroup);
    EGX.peek = pgroup;
    /* 城墙巨像：从城墙里升起的石头巨人 */
    const ggroup = new THREE.Group();
    const gm = MK.creature('golem', { seed: 'wall_golem', name: '城墙巨像', color: 0xcab58c, size: 1.02 });
    gm.scale.setScalar(0.95);
    gm.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    unifyKitMats(gm);
    ggroup.add(gm);
    ggroup.visible = false; R.scene.add(ggroup);
    EGX.golem = ggroup; EGX.golemModel = gm;
  }
  function syncNewEggs(state, dt, t) {
    ensureEggX();
    /* 铁壁：星冠堡金色盾罩 */
    const iw = !!state.eggIronwall;
    EGX.dome.visible = iw;
    if (iw) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
      EGX.dome.material.opacity = 0.10 + 0.07 * pulse;
      EGX.dome.scale.setScalar(1 + 0.015 * pulse);
      EGX.domeLight.intensity = 2.2 + 0.9 * pulse;
    } else EGX.domeLight.intensity = 0;
    /* 城墙探头预兆：小兵在城门缝探头张望 */
    const pk = !!state.eggPeek;
    EGX.peek.visible = pk;
    if (pk) {
      EGX.peek.position.y = 0.02 + Math.sin(t * 2.3) * 0.035;
      EGX.peek.rotation.y = 0.32 + Math.sin(t * 1.1) * 0.24;
    }
    /* 城墙巨像出击 */
    const gm = state.eggGolem;
    if (gm) {
      if (gm.id !== EGX.golemId) { EGX.golemId = gm.id; EGX.golemHit = false; }
      const p = gm.p || 0;
      const rise = Math.min(1, p / 0.28);
      const gx = wx(gm.x), gz = wz(gm.y);
      const fromX = KEEP.x, fromZ = KEEP.z - 1.2;
      const moveK = Math.max(0, Math.min(1, (p - 0.28) / 0.14));
      const gx2 = fromX + (gx - fromX) * moveK, gz2 = fromZ + (gz - fromZ) * moveK;
      EGX.golem.visible = true;
      EGX.golem.position.set(gx2, 0.02 + rise * 0.6 - (1 - rise) * 0.5, gz2);
      EGX.golem.scale.setScalar(0.95 * (0.3 + 0.7 * rise));
      EGX.golem.rotation.y = Math.atan2(gx - fromX, gz - fromZ);
      if (EGX.golemModel) MK.animate(EGX.golemModel, t * 1.25, true);
      if (!EGX.golemHit && p >= 0.42) {
        EGX.golemHit = true;
        spawnRingAt(gx, 0.12, gz, C(0xffd166), 5.6);
        burstAt(gx, 0.9, gz, 24, C(0xffe08a), 3.4);
      }
    } else { EGX.golem.visible = false; EGX.golemHit = false; }
    /* 时之沙漏：后期去饱和到蓝灰（cw-post uGrade.y）+ 蓝白时间环脉冲 */
    const sg = state.eggSandglass;
    const target = sg ? 0.16 : 1;
    EGX.sat += (target - EGX.sat) * Math.min(1, dt * 4.5);
    R.sat = EGX.sat;
    if (sg) {
      EGX.ringT -= dt;
      if (EGX.ringT <= 0) {
        EGX.ringT = 0.62;
        const mx = mageObj ? mageObj.group.position.x : MAGE_SPOT.x;
        const mz = mageObj ? mageObj.group.position.z : MAGE_SPOT.z;
        spawnRingAt(mx, 0.08, mz, C(0x9fd8ff), 3.2);
        spawnRingAt(0, 0.06, 0.3, C(0xbfe4ff), 4.8);
      }
    }
  }

  /* ---------- 子弹同步 ---------- */
  const bGeo = { core: new THREE.SphereGeometry(0.11, 8, 6), glow: new THREE.SphereGeometry(0.28, 8, 6) };
  const bMats = {};
  function bulletMats(css) {
    if (!bMats[css]) {
      const col = rgbCss(css);
      bMats[css] = {
        core: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1), toneMapped: false }),
        glow: new THREE.MeshBasicMaterial({ color: colorOf(col), transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      };
    }
    return bMats[css];
  }
  const bms = new Map();
  function spawnBulletView(b) {
    const css = b.color || '#ffd166';
    const mats = bulletMats(css);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(bGeo.core, mats.core));
    group.add(new THREE.Mesh(bGeo.glow, mats.glow));
    const sz = (b.sizeMult || 1) * (1 + 0.14 * (b.tier || 0));
    group.scale.setScalar(sz);
    R.scene.add(group);
    const d0 = Math.max(0.6, Math.hypot(wx(b.tx) - wx(b.x), wz(b.ty) - wz(b.y)));
    const sf = staffWorld();   // 记下出膛瞬间的法杖位置，避免施法动作导致弹道抖动
    return { group, color: rgbCss(css), lastX: 0, lastZ: 0, phase: rng() * 6.28, d0, sx: sf.x, sy: sf.y, sz: sf.z };
  }
  /* 法师法杖宝石的世界坐标：子弹从这里"出膛"，视觉上才是法师发的。
     宝珠是法杖部件的子节点，直接取它的世界坐标（含举杖/甩杖/前倾的全部姿态变换）。 */
  const _staffV = new THREE.Vector3();
  function staffWorld() {
    if (mageObj && mageObj.orb) {
      mageObj.orb.getWorldPosition(_staffV);
      return { x: _staffV.x, y: _staffV.y, z: _staffV.z };
    }
    return { x: MAGE_SPOT.x + 0.2 * MAGE_SPOT.scale, y: MAGE_SPOT.y + 0.78 * MAGE_SPOT.scale, z: MAGE_SPOT.z + 0.14 * MAGE_SPOT.scale };
  }
  function syncBullets(state, dt, t) {
    const seen = new Set();
    for (const b of state.bullets) {
      if (!b || b.done) continue;
      seen.add(b);
      let v = bms.get(b);
      if (!v) { v = spawnBulletView(b); bms.set(b, v); }
      const lx = wx(b.x), lz = wz(b.y);              // 逻辑飞行点（命中判定用）
      const tx = wx(b.tx), tz = wz(b.ty);
      // 出膛：从法杖宝石飞到逻辑点，只在前一小段融合；p 是逻辑飞行进度
      const dist = Math.hypot(tx - lx, tz - lz);
      const p = Math.min(1, 1 - dist / v.d0);
      const blend = Math.min(1, p * 6);              // 前 1/6 路程完成出膛融合
      const be = blend * blend * (3 - 2 * blend);    // smoothstep
      const x = v.sx + (lx - v.sx) * be;
      const z = v.sz + (lz - v.sz) * be;
      v.lastX = x; v.lastZ = z;
      const y = (v.sy + (1.75 - v.sy) * be) + Math.sin(t * 16 + v.phase) * 0.06 * be;
      v.group.position.set(x, y, z);
      if (tx !== x || tz !== z) v.group.rotation.y = Math.atan2(tx - x, tz - z);
      if (Math.random() < 0.75) emitParticle(x + (rng() - 0.5) * 0.12, y - 0.02, z + (rng() - 0.5) * 0.12, 0, 0.12, 0, 0.075, v.color, 0.22, 0);
    }
    for (const [b, v] of bms) {
      if (seen.has(b)) continue;
      burstAt(v.lastX, 1.25, v.lastZ, 4, v.color, 1.35);
      R.scene.remove(v.group);
      bms.delete(b);
    }
  }

  /* ---------- 法师（站在城堡前方的地面上） ---------- */
  let mageObj = null;
  /* ---------- 法师：雾冠镇 yu 英雄造型（法师/星术师），站在星冠堡正前方的地面上，法杖宝石按法术色发光 ---------- */
  const MAGE_STYLE = {
    fire_mage: { role: '法师', magic: '星火术', glow: 0xff7a3c, name: '星火法师' },
    ice_witch: { role: '法师', magic: '霜环术', glow: 0x4fc3ff, name: '霜环女巫' },
    nature_druid: { role: '法师', magic: '回春术', glow: 0x6fd35f, name: '回春德鲁伊' },
    shadow_warlock: { role: '星术师', magic: '雷鸣术', glow: 0xb06bff, name: '雷鸣术士' },
  };
  /* 站位：紧贴星冠堡正门前方（城堡上沿外侧），略偏左避开中央最高塔尖的遮挡，才像在守城堡。
     体型比旁边房屋略小（scale 1.2），怪物从上方来时法师在城堡前面拦截。 */
  const MAGE_SPOT = { x: CASTLE.x - 1.25, y: 0.02, z: CASTLE.z + 0.4, scale: 1.2 };
  /* 法师在城堡门口来回漫步：沿正门前这条线（gate z ≈ MAGE_SPOT.z）从左侧溜达到右侧再折返，到端点驻足张望一下。
     x 以城堡中轴为中心左右各约 1.6 世界单位（正门前空地，避开两侧房屋），慢速 ~0.42 单位/秒，单程约 8 秒。 */
  const MAGE_PATROL = { xL: CASTLE.x - 1.75, xR: CASTLE.x + 1.55, z: CASTLE.z + 0.42, speed: 0.42, pauseMin: 1.3, pauseVar: 0.9, pause0: 0.8 };
  let _glowTex = null;
  function glowTexture() {
    if (_glowTex) return _glowTex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.4, 'rgba(255,255,255,0.42)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    _glowTex = new THREE.CanvasTexture(cv);
    return _glowTex;
  }
  /* ---------- 星尘工坊 · 皮肤（数据在 js/content-skins.js 的 window.DustSkins）----------
     只有 id 命中、mage 对得上、且对应皮肤包已在 meta.skinpacks 里买过才生效；
     没皮肤 / 数据缺 / 没买包一律走 MAGE_STYLE 默认外观（和以前一模一样）。 */
  const SKIN_TIER_RANK = { star: 1, season: 2, legend: 3, collector: 4 };
  function equippedSkin(sprite) {
    try {
      const m = (window.Rooms && typeof window.Rooms.meta === 'function') ? window.Rooms.meta() : null;
      if (!m) return null;
      const sid = (m.skinOf && m.skinOf[sprite]) || '';
      if (!sid) return null;
      const list = (window.DustSkins && Array.isArray(window.DustSkins.skins)) ? window.DustSkins.skins : [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (!s || s.id !== sid) continue;
        if (s.mage !== sprite) return null;
        if ((m.skinpacks || []).indexOf(s.pack) < 0) return null;
        if (!SKIN_TIER_RANK[s.tier]) return null;
        return s;
      }
    } catch (e) {}
    return null;
  }
  function skinCol(hex, fallback) {
    try { return new THREE.Color(hex == null ? fallback : hex); } catch (e) { return new THREE.Color(fallback); }
  }
  function skinRaw(hex, fallback) {
    const h = (typeof hex === 'number' && isFinite(hex)) ? hex : fallback;
    return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  }
  /* 布料调色（季节档起）：只动「披风 cape」和「长袍躯干 torso」两个纯衣物部件的顶点色 ——
     保留原明暗，把布料本身的色相换成皮肤主题色；亮色饰件（金扣/衣领/腰带扣）按明度门槛跳过；
     脸/手在 head/arm 部件、法杖宝石在 staff 部件，天然染不到。改的是部件自己的几何副本，不动共享材质 CHAR_MAT。 */
  function tintMageCloth(model, skin) {
    const cfg = skin && skin.cloth;
    const rig = model && model.userData && model.userData.rig;
    if (!cfg || !rig) return;
    const target = skinRaw(cfg.hue, 0x808080);
    const tl = 0.3 * target[0] + 0.59 * target[1] + 0.11 * target[2];
    if (!(tl > 1e-4)) return;
    const amount = cfg.amount == null ? 0.72 : cfg.amount;
    const gain = cfg.gain || 1;
    const maxLum = cfg.maxLum == null ? 0.42 : cfg.maxLum;
    const parts = cfg.parts || ['cape', 'torso'];
    for (let pi = 0; pi < parts.length; pi++) {
      const grp = rig[parts[pi]];
      if (!grp || typeof grp.traverse !== 'function') continue;
      grp.traverse(function (o) {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.color) return;
        const oldGeo = o.geometry;
        let geo;
        try { geo = oldGeo.clone(); } catch (e) { return; }
        const col = geo.attributes.color, d = col.array;
        for (let i = 0; i < col.count; i++) {
          const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2];
          const lum = 0.3 * r + 0.59 * g + 0.11 * b;
          if (lum > maxLum) continue;                     // 亮色饰件保留原色
          const k = lum / tl * gain;
          const nr = Math.min(1, target[0] * k), ng = Math.min(1, target[1] * k), nb = Math.min(1, target[2] * k);
          d[i * 3] = r + (nr - r) * amount;
          d[i * 3 + 1] = g + (ng - g) * amount;
          d[i * 3 + 2] = b + (nb - b) * amount;
        }
        col.needsUpdate = true;
        o.geometry = geo;
        try { if (!(oldGeo.userData && oldGeo.userData.shared)) oldGeo.dispose(); } catch (e) {}
      });
    }
  }
  /* 皮肤粒子（季节档起）：施法瞬间 / 施法余韵里按皮肤主题飘出 流萤·细雪·花瓣·落叶·余烬 等 */
  function emitSkinFx(fx, x, y, z, fired) {
    if (!fx || !fx.cols || !fx.cols.length) return;
    const n = fired ? (fx.castCount == null ? 6 : fx.castCount) : (fx.count || 1);
    const sp = fx.spread == null ? 0.32 : fx.spread;
    const sw = fx.swirl == null ? 0.4 : fx.swirl;
    const vy0 = fx.vy || 0, vyV = fx.vyVar || 0, up = fx.up || 0;
    const size = fx.size || 0.075, life = fx.life || 1.1, grav = fx.grav == null ? 0.4 : fx.grav;
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2;
      const r0 = (0.35 + rng() * 0.75) * sw;
      emitParticle(
        x + (rng() - 0.5) * sp * 2, y + up + (rng() - 0.5) * sp, z + (rng() - 0.5) * sp * 2,
        Math.cos(ang) * r0, vy0 + (rng() - 0.5) * 2 * vyV, Math.sin(ang) * r0,
        size * (0.7 + rng() * 0.6), fx.cols[Math.floor(rng() * fx.cols.length) % fx.cols.length], life * (0.7 + rng() * 0.6), grav);
    }
  }
  function createMage(sprite) {
    const st = MAGE_STYLE[sprite] || MAGE_STYLE.fire_mage;
    /* 星尘工坊皮肤：有效皮肤用它的主色 glow / 副色 sub 替换宝珠、爆闪、身周光晕、头顶宝石、法阵环与点光颜色 */
    const skin = equippedSkin(sprite);
    const rank = skin ? (SKIN_TIER_RANK[skin.tier] || 1) : 0;
    const glowHex = (skin && skin.glow != null) ? skin.glow : st.glow;
    const subHex = (skin && skin.sub != null) ? skin.sub : glowHex;
    const au = (skin && skin.aura) || null;
    const g = new THREE.Group();
    const model = MK.person({ id: 'guardian-' + sprite, name: st.name, role: st.role, hero: true, age: 32, magic: st.magic, rig: true });
    /* 分段骨骼：头（含帽/须）、躯干、左右臂、法杖、披风各自独立部件，由 syncMage 分别摆姿态 */
    const rig = model.userData.rig;
    const ms = model.scale.x;   // 模型内部缩放：宝珠/爆闪挂在法杖部件里，尺寸按它换算
    const rig0 = model.userData.rig;
    model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    if (rig0 && rig0.torso && rig0.torso.children[0]) rig0.torso.children[0].castShadow = true;
    unifyKitMats(model);
    if (skin) { try { tintMageCloth(model, skin); } catch (e) { console.warn('[Game3D] skin cloth tint failed:', e); } }
    g.add(model);
    /* 法杖宝石中心（法杖部件局部坐标 = 宝石局部 - 杖枢轴 [0.27,1.07,0.24]） */
    const gemOff = new THREE.Vector3(rig.gem[0] - 0.27, rig.gem[1] - 1.07, rig.gem[2] - 0.24);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16 / ms, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(glowHex), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    orb.position.copy(gemOff);
    rig.staff.add(orb);
    /* 施法瞬间法杖宝石处的爆闪（平时透明度为 0，发射时随施法脉冲亮起） */
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(glowHex), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    flare.position.copy(gemOff);
    flare.scale.set(0.5 / ms, 0.5 / ms, 1);
    rig.staff.add(flare);
    /* 法师长袍是深藏青色，站在星冠堡深蓝塔顶前容易糊成一片：加一圈暖色光晕把人托出来 */
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(glowHex), transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.position.set(0, 0.55, 0);
    const gs = (au && au.glowScale) || 1;
    glow.scale.set(1.7 * gs, 1.95 * gs, 1);
    g.add(glow);
    /* 头顶标识：一颗发光的菱形宝石，让法师在城堡上一眼可辨——它不随人物动画，只是浮在头顶转 */
    const marker = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(glowHex), transparent: true, opacity: 0.92, toneMapped: false }));
    marker.add(gem);
    const mglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(subHex), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    mglow.scale.set(0.85, 0.85, 1);
    marker.add(mglow);
    marker.position.set(0, 1.42, 0);
    g.add(marker);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(subHex), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    const light = makeVLight(glowHex, 4.2, 5.5, 2, 70);
    light.position.set(0.3, 1.0, 0.55);
    g.add(light);
    /* 皮肤 · 传说档起：额外光环。传说 = 一道环绕光环 + 脚下一圈薄环；典藏 = 双环环绕 + 脚下金环（随施法脉冲放大发亮） */
    const auraRings = [];
    if (au) {
      const royal = skin.tier === 'collector' || au.style === 'royal';
      const defs = royal ? [
        { r: 0.54, tube: 0.022, tilt: 1.05, y: 0.82, color: au.color, spd: 1.25, ph: 0, op: 0.62 },
        { r: 0.46, tube: 0.017, tilt: -0.72, y: 0.98, color: au.color2, spd: -0.9, ph: 1.7, op: 0.58 },
        { r: 0.68, tube: 0.014, flat: true, y: 0.04, color: au.color, spd: 0.5, ph: 0.3, op: 0.5 },
      ] : [
        { r: 0.52, tube: 0.016, tilt: 1.0, y: 0.86, color: au.color, spd: 0.75, ph: 0, op: 0.5 },
        { r: 0.62, tube: 0.012, flat: true, y: 0.035, color: au.color2, spd: -0.45, ph: 0.6, op: 0.38 },
      ];
      for (let ai = 0; ai < defs.length; ai++) {
        const d = defs[ai];
        const mat = new THREE.MeshBasicMaterial({ color: skinCol(d.color, glowHex), transparent: true, opacity: d.op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        const geo = d.flat ? new THREE.RingGeometry(d.r * 0.84, d.r, 36) : new THREE.TorusGeometry(d.r, d.tube, 6, 44);
        const mesh = new THREE.Mesh(geo, mat);
        const holder = new THREE.Group();
        holder.position.y = d.y;
        if (d.flat) { mesh.rotation.x = -Math.PI / 2; holder.add(mesh); }
        else { mesh.rotation.x = Math.PI / 2; holder.rotation.order = 'YXZ'; holder.rotation.x = d.tilt; holder.add(mesh); }
        g.add(holder);
        auraRings.push({ holder: holder, mesh: mesh, spd: d.spd, ph: d.ph, flat: !!d.flat, baseOp: d.op });
      }
    }
    /* 皮肤 · 季节粒子 / 典藏施法特效：把数据里的色号换成粒子系统要的 rgb 数组 */
    const fxRaw = (skin && skin.fx) || null;
    const fx = fxRaw ? {
      type: fxRaw.type || '', cols: (fxRaw.colors && fxRaw.colors.length ? fxRaw.colors : [glowHex]).map(function (h) { try { return C(h); } catch (e) { return [1, 1, 1]; } }),
      count: fxRaw.count, castCount: fxRaw.castCount, size: fxRaw.size, life: fxRaw.life, grav: fxRaw.grav,
      vy: fxRaw.vy, vyVar: fxRaw.vyVar, spread: fxRaw.spread, up: fxRaw.up, swirl: fxRaw.swirl, rate: fxRaw.rate
    } : null;
    const castRaw = (skin && skin.cast && rank >= 4) ? skin.cast : null;
    /* 彩蛋「素手行者」奖励：双手金拳套光环 + 暖金辉光（默认隐藏，barehandGlow 时亮起） */
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const gaGeo = new THREE.TorusGeometry(0.09, 0.03, 6, 14);
    const fistL = new THREE.Mesh(gaGeo, goldMat); fistL.position.set(0, -0.27, 0); fistL.visible = false;
    const fistR = new THREE.Mesh(gaGeo, goldMat); fistR.position.set(0, -0.27, 0); fistR.visible = false;
    if (rig.armL) rig.armL.add(fistL);
    if (rig.armR) rig.armR.add(fistR);
    const fistGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd76a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    fistGlow.position.set(0, 0.62, 0); fistGlow.scale.set(1.5, 1.65, 1); fistGlow.visible = false;
    g.add(fistGlow);
    g.position.set(MAGE_SPOT.x, MAGE_SPOT.y, MAGE_PATROL.z);
    g.rotation.y = 0.2;
    g.scale.setScalar(MAGE_SPOT.scale);
    R.scene.add(g);
    /* 漫步状态：x/z 当前位置、target 折返点、pause 驻足剩余秒、walkT 摆腿相位、move 行走权重 0..1、dir 行进方向 */
    const patrol = { x: MAGE_SPOT.x, z: MAGE_PATROL.z, target: MAGE_PATROL.xR, pause: MAGE_PATROL.pause0, walkT: 0.6, move: 0, dir: 1, yaw: 0.2, step: 0 };
    return { group: g, model, rig, ms, orb, flare, ring, glow, light, marker, gem, patrol, color: C(glowHex), color2: C(subHex), baseY: g.position.y, flash: 0, bp: 0, bpv: 0, tw: 0, twv: 0, ob: 0, obv: 0, st: 0, stv: 0, cl: 0, clv: 0, prevFlash: 0, wasFlash: false, fistL, fistR, fistGlow,
      /* 星尘工坊皮肤运行期状态：倍率 / 光环 / 季节粒子 / 典藏施法特效 / 当前皮肤 id */
      glowMult: (au && au.glowMult) || 1, lightMult: (au && au.lightMult) || 1, flareMult: (au && au.flareMult) || 1,
      auraRings, auraPulse: 0, fx, castFx: castRaw ? { ringScale: castRaw.ringScale || 1.7, burst: castRaw.burst || 10, groundRing: castRaw.groundRing || 2.2 } : null,
      skinId: skin ? skin.id : '', skinTier: skin ? skin.tier : '', skinRank: rank };
  }
  /* 阻尼弹簧 x'' = -k·(x - target) - c·x'：给一次速度冲量就会「快速到位 → 过冲 → 回弹衰减」，比 sin 脉冲更自然
     （k 越大越硬，c 越小回弹拖得越久；内部固定按 ≤1/180s 子步积分，30fps 和 144fps 下手感一致） */
  function spring1(o, xk, vk, target, k, c, dt) {
    /* 调用方未初始化字段时（如后加的 bank/bankV）按 0 起步，否则 undefined 会让弹簧算出 NaN */
    let x = Number.isFinite(o[xk]) ? o[xk] : 0, v = Number.isFinite(o[vk]) ? o[vk] : 0;
    const n = Math.max(1, Math.ceil(dt * 180)), h = dt / n;
    for (let i = 0; i < n; i++) { v += (-k * (x - target) - c * v) * h; x += v * h; }
    o[xk] = x; o[vk] = v;
    return x;
  }
  /* 朝向阻尼：把 cur 角度按权重 k 转向 want（走最短圆弧，避免 ±π 处绕远路） */
  function mageTurn(cur, want, k) {
    let d = (want - cur) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    return cur + d * k;
  }
  function syncMage(state, dt, t) {
    if (!mageObj) return;
    const m = state.mage || {};
    const ft = m.flashTimer || 0;
    /* 开火判定：每次开火 flashTimer 重置为 0.3s；射速够快（最短 0.18s）时它会一直 >0，
       所以要同时比较「是否比上一帧变大」，否则连发时施法动作不会重新触发 */
    const fired = ft > 0 && (ft > mageObj.prevFlash + 0.04 || !mageObj.wasFlash);
    mageObj.prevFlash = ft;
    mageObj.wasFlash = ft > 0;
    if (fired) {
      mageObj.flash = 1;
      /* 弹簧冲量：躯干前扑 → 拧身 → 举杖 → 手腕甩杖（最脆最快先出去先回）→ 披风被带着软软滞后摆动 */
      mageObj.bpv += 64; mageObj.twv += 53; mageObj.obv += 68; mageObj.stv += 42; mageObj.clv += 26;
    }
    mageObj.flash = Math.max(0, mageObj.flash - dt * 4.5);
    const bp = spring1(mageObj, 'bp', 'bpv', 0, 900, 30, dt);    // 躯干前倾（硬、快）
    const tw = spring1(mageObj, 'tw', 'twv', 0, 760, 24, dt);    // 拧身（软一点，错开）
    const ob = spring1(mageObj, 'ob', 'obv', 0, 1100, 30, dt);   // 右臂举杖（快）
    const st = spring1(mageObj, 'st', 'stv', 0, 1300, 26, dt);   // 手腕甩杖（最脆）
    const cl = spring1(mageObj, 'cl', 'clv', 0, 190, 12, dt);    // 披风滞后（软、拖得久）
    const f = mageObj.flash;
    const up = bp > 0 ? bp : 0, dn = bp < 0 ? -bp : 0;
    const cs = up;
    mageObj.auraPulse = Math.max(0, (mageObj.auraPulse || 0) - dt * 3.0);   /* 皮肤光环的施法脉冲回落 */
    /* ---- 城堡门口来回漫步：走到端点 → 驻足张望 → 折返 ---- */
    const pt = mageObj.patrol;
    let moving = 0;
    if (pt.pause > 0) {
      pt.pause -= dt;
      if (pt.pause <= 0) pt.target = pt.x <= (MAGE_PATROL.xL + MAGE_PATROL.xR) * 0.5 ? MAGE_PATROL.xR : MAGE_PATROL.xL;
    } else {
      const dx = pt.target - pt.x;
      if (Math.abs(dx) < 0.02) {
        pt.x = pt.target;
        pt.pause = MAGE_PATROL.pauseMin + MAGE_PATROL.pauseVar * ((Math.sin(pt.step * 2.7) + 1) * 0.5);
        pt.step++;
      } else {
        const step = Math.min(Math.abs(dx), MAGE_PATROL.speed * dt);
        pt.x += Math.sign(dx) * step;
        pt.dir = Math.sign(dx);
        moving = 1;
      }
    }
    pt.move += (moving - pt.move) * Math.min(1, dt * 7);
    if (!moving && pt.move < 0.004) pt.move = 0;
    pt.walkT += dt * (6.2 + MAGE_PATROL.speed * 6.5) * (0.3 + 0.7 * pt.move);   // 移动时约 1.07 个摆腿周期/秒
    /* 朝向：走路面朝行进方向（模型正脸朝 +Z：右走 yaw=+π/2、左走 -π/2）；驻足转回正前方并慢速左右张望 */
    const scanYaw = 0.22 + 0.36 * Math.sin(t * 0.62);
    const wantYaw = pt.move > 0.3 ? pt.dir * Math.PI * 0.5 : scanYaw;
    pt.yaw = mageTurn(pt.yaw, wantYaw, Math.min(1, dt * (pt.move > 0.3 ? 6.5 : 3.2)));
    mageObj.group.position.x = pt.x;
    mageObj.group.position.z = pt.z;
    mageObj.group.rotation.y = pt.yaw;
    const w = pt.move, sw = Math.sin(pt.walkT), cw = Math.cos(pt.walkT), idleW = 1 - w;
    mageObj.group.position.y = mageObj.baseY + Math.sin(t * 2.0) * 0.006 + 0.05 * up - 0.02 * dn
      + Math.abs(cw) * 0.030 * w;      // 走路双脚交错时的上下起伏（角色局部单位，约 0.015 世界单位）
    const rig = mageObj.rig;
    if (rig) {
      /* 待机呼吸：原型 hero 的整身偶极摆（6.6t，约 1Hz）看起来像原地踏步，法师这里把幅度压到 ~1/5，
         只留慢频呼吸 + 袍角/披风微风轻摆；真正的迈步交给下面走路相位驱动双腿 */
      const br = Math.sin(t * 1.8), br2 = Math.sin(t * 1.25 + 0.7);
      for (const mm of rig.meshes) {
        const inf = mm.morphTargetInfluences;
        if (inf && inf.length >= 2) { const a = 0.16 * br2; inf[0] = a < 0 ? -a : 0; inf[1] = a > 0 ? a : 0; }
      }
      rig.sway.position.y = -0.012 * br;
      rig.sway.rotation.z = 0.012 * br2;
      rig.sway.rotation.x = 0.008 * br;
      rig.sway.scale.y = 1 + 0.002 * br;
      /* 步态 + 施法叠加：双腿绕髋反相摆动、左臂与左腿反相摆臂、右臂持杖只轻晃（杖身反向抵消保持竖直）、
         躯干微前倾并随步频轻扭、披风被行进风带向后方拖摆 */
      const stride = 0.30 * w * sw;    // 步幅 17°：再大前腿会顶出长袍前面，这个幅度脚掌明显前后迈步又不穿袍
      rig.legL.rotation.x = -stride;
      rig.legR.rotation.x = stride;
      rig.torso.rotation.x = -0.26 * bp + 0.055 * w + 0.012 * Math.sin(t * 1.1);
      rig.torso.rotation.y = -0.20 * tw + 0.08 * w * sw;
      rig.torso.rotation.z = 0.05 * tw + 0.012 * Math.sin(t * 1.1) + 0.035 * w * sw;
      rig.head.rotation.x = 0.16 * bp - 0.05 * ob - 0.035 * w + 0.015 * w * Math.cos(pt.walkT * 2);
      rig.head.rotation.y = 0.14 * tw + 0.05 * idleW * Math.sin(t * 0.7) + 0.06 * w * sw;
      rig.head.rotation.z = -0.04 * tw;
      rig.armR.rotation.x = -0.95 * ob + 0.10 * w * sw;
      rig.armR.rotation.y = -0.12 * tw;
      rig.staff.rotation.x = 0.75 * ob - 0.50 * st - 0.10 * w * sw + 0.02 * Math.sin(t * 2.1);
      rig.staff.rotation.z = 0.06 * Math.sin(t * 1.6);
      rig.armL.rotation.x = 0.30 * bp - 0.18 * ob + 0.42 * w * sw;
      rig.armL.rotation.y = 0.05 * w * sw;
      rig.armL.rotation.z = -0.42 * bp - 0.05 * w;
      rig.cape.rotation.x = 0.55 * cl + w * (0.20 + 0.05 * Math.sin(pt.walkT * 2 + 0.6)) + 0.03 * Math.sin(t * 1.3);
      rig.cape.rotation.z = 0.04 * Math.sin(t * 1.9) + 0.04 * w * Math.sin(pt.walkT);
    }
    /* 宝珠/爆闪挂在法杖部件上（位置随举杖/甩杖自动走），这里只管亮度和缩放 */
    const gm = mageObj.glowMult || 1, lm = mageObj.lightMult || 1, fm = mageObj.flareMult || 1;   /* 皮肤：典藏档光晕/爆闪/点光更亮 */
    mageObj.orb.scale.setScalar(1 + 0.22 * Math.sin(t * 4.2) + 0.9 * f + 0.42 * up + 0.25 * Math.max(0, ob - 0.8));
    mageObj.orb.material.opacity = Math.min(1, 0.55 + 0.15 * Math.sin(t * 4.2) + 0.35 * f + 0.15 * up);
    if (mageObj.flare) {
      const fs = (0.35 + 0.8 * cs + 0.12 * Math.max(0, ob - 0.6)) * fm / mageObj.ms;
      mageObj.flare.scale.set(fs, fs, 1);
      mageObj.flare.material.opacity = Math.min(1, 0.46 * cs * fm);
    }
    mageObj.ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3.1) + 0.3 * f + 0.7 * cs);
    mageObj.ring.material.opacity = 0.26 + 0.1 * Math.sin(t * 3.1) + 0.3 * f + 0.18 * cs;
    if (mageObj.glow) mageObj.glow.material.opacity = Math.min(1, (0.5 + 0.12 * Math.sin(t * 4.2) + 0.35 * f + 0.1 * cs) * gm);
    if (mageObj.light) mageObj.light.intensity = (3.4 + 0.7 * Math.sin(t * 4.2) + 2.2 * f + 0.7 * cs) * lm;
    /* 皮肤光环（传说一环绕 + 脚环；典藏双环绕 + 脚环）：绕着法师转，施法瞬间放大发亮 */
    if (mageObj.auraRings && mageObj.auraRings.length) {
      const ap = mageObj.auraPulse || 0;
      for (let ai = 0; ai < mageObj.auraRings.length; ai++) {
        const ar = mageObj.auraRings[ai];
        ar.holder.rotation.y = t * ar.spd + ar.ph;
        const as = 1 + 0.05 * Math.sin(t * 2.7 + ar.ph) + 0.4 * ap;
        ar.mesh.scale.setScalar(as);
        ar.mesh.material.opacity = Math.min(1, ar.baseOp * (0.82 + 0.18 * Math.sin(t * 3.3 + ar.ph)) + 0.35 * ap);
      }
    }
    /* 头顶宝石：持续自转 + 上下浮动，发射瞬间放大一下，远远就能认出施法者 */
    if (mageObj.marker) {
      mageObj.marker.rotation.y = t * 1.6;
      mageObj.marker.position.y = 1.42 + Math.sin(t * 2.8) * 0.09 + 0.16 * cs;
      mageObj.marker.scale.setScalar(1 + 0.28 * f + 0.06 * Math.sin(t * 3.6) + 0.25 * cs);
    }
    /* 施法瞬间：法杖宝石处爆闪 + 一圈向外扩散的法阵环（姿态已在本帧摆好，取最新杖位） */
    if (fired) {
      const sf = staffWorld();
      spawnRingAt(sf.x, sf.y, sf.z, mageObj.color, 1.0);
      burstAt(sf.x, sf.y, sf.z, 6, mageObj.color, 1.8);
      /* 皮肤 · 典藏档专属施法特效：副色大法阵 + 加倍爆闪 + 脚下一圈光环，并让身周光环脉冲放大 */
      if (mageObj.castFx) {
        const cf = mageObj.castFx;
        spawnRingAt(sf.x, sf.y, sf.z, mageObj.color2, cf.ringScale);
        burstAt(sf.x, sf.y, sf.z, cf.burst, mageObj.color2, 2.3);
        spawnRingAt(mageObj.group.position.x, 0.07, mageObj.group.position.z, mageObj.color2, cf.groundRing);
        mageObj.auraPulse = 1;
      }
    }
    if (cs > 0.3 && Math.random() < 0.85) { const sf = staffWorld(); emitParticle(sf.x, sf.y, sf.z, (rng() - 0.5) * 1.2, 1.0 + rng(), (rng() - 0.5) * 1.2, 0.08, mageObj.color, 0.3, 1.2); }
    /* 皮肤粒子（季节档起）：施法瞬间喷一簇，余韵里按概率持续飘出 流萤 / 细雪 / 花瓣 / 落叶 / 余烬 */
    if (mageObj.fx) {
      const fxc = mageObj.fx;
      if (fired || (cs > 0.25 && Math.random() < (fxc.rate == null ? 0.45 : fxc.rate))) { const sf = staffWorld(); emitSkinFx(fxc, sf.x, sf.y, sf.z, fired); }
    }
    /* 素手行者：金拳套光环 */
    const bh = !!state.eggBarehand;
    if (mageObj.fistL) { mageObj.fistL.visible = bh; mageObj.fistR.visible = bh; }
    if (bh) {
      const pz = 0.55 + 0.25 * Math.sin(t * 6.2);
      if (mageObj.fistL) mageObj.fistL.material.opacity = pz;
      if (mageObj.fistGlow) { mageObj.fistGlow.visible = true; mageObj.fistGlow.material.opacity = 0.32 + 0.2 * Math.sin(t * 5.4); }
    } else if (mageObj.fistGlow) mageObj.fistGlow.visible = false;
  }

  /* ---------- 星尘工坊：即时换肤 ----------
     工坊里点「装备 / 卸下」后 rooms.js 调 Game3D.refreshMageSkin()：
     按 meta.skinOf 就地重建当前法师并替换 mageObj（位置/漫步/施法弹簧状态原样接着用），
     3D 没初始化或 mageObj 不存在时安全 no-op。 */
  function disposeMageObj(old) {
    if (!old) return;
    try {
      if (old.light) {
        const li = VLIGHTS.indexOf(old.light);
        if (li >= 0) VLIGHTS.splice(li, 1);
        if (old.light.dispose) old.light.dispose();
      }
    } catch (e) {}
    const grp = old.group;
    if (!grp || typeof grp.traverse !== 'function') return;
    grp.traverse(function (o) {
      try {
        if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
        if (o.material && !(o.material.userData && o.material.userData.shared) && !o.material.__veg) o.material.dispose();
      } catch (e) {}
    });
  }
  function refreshMageSkin() {
    if (!inited || !R.scene || !mageObj) return false;
    try {
      const old = mageObj;
      const keep = {
        patrol: old.patrol,
        flash: old.flash, bp: old.bp, bpv: old.bpv, tw: old.tw, twv: old.twv,
        ob: old.ob, obv: old.obv, st: old.st, stv: old.stv, cl: old.cl, clv: old.clv,
        prevFlash: old.prevFlash, wasFlash: old.wasFlash,
      };
      try { R.scene.remove(old.group); } catch (e) {}
      disposeMageObj(old);
      const nu = createMage(OPTS.mageSprite);
      if (keep.patrol) {
        nu.patrol = keep.patrol;
        nu.group.position.x = keep.patrol.x;
        nu.group.position.z = keep.patrol.z;
        nu.group.rotation.y = keep.patrol.yaw;
      }
      nu.flash = keep.flash; nu.bp = keep.bp; nu.bpv = keep.bpv; nu.tw = keep.tw; nu.twv = keep.twv;
      nu.ob = keep.ob; nu.obv = keep.obv; nu.st = keep.st; nu.stv = keep.stv; nu.cl = keep.cl; nu.clv = keep.clv;
      nu.prevFlash = keep.prevFlash; nu.wasFlash = keep.wasFlash;
      mageObj = nu;
      M.mageSkin = nu.skinId || '';
      return true;
    } catch (err) {
      console.warn('[Game3D] refreshMageSkin failed:', err);
      return false;
    }
  }

  /* ---------- 地图宝箱（可点击） ---------- */
  let chestObj = null, chestWorld = null;
  function createChest() {
    const s = new Soup();
    s.box(0.62, 0.34, 0.42, 0, 0.17, 0, P.wood, { l: L_WOOD, rough: 0.8 });
    s.box(0.66, 0.08, 0.46, 0, 0.34, 0, P.gold, { l: L_METAL, rough: 0.4 });
    s.box(0.66, 0.06, 0.46, 0, 0.04, 0, P.gold, { l: L_METAL, rough: 0.4 });
    s.box(0.08, 0.34, 0.44, 0, 0.17, 0, P.gold, { l: L_METAL, rough: 0.4 });
    s.sph(0.1, 0, 0.42, 0, P.gold, { sc: [1, 0.7, 1], emis: 0.7, w: 8, h: 6 });
    const g = new THREE.Group();
    g.add(addShadow(new THREE.Mesh(s.build(), MAT.world)));
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.76, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.22), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.03; g.add(halo);
    const light = makeVLight(0xffc050, 2.2, 6, 2, 55); light.position.set(0, 0.8, 0); g.add(light);
    g.visible = false;
    R.scene.add(g);
    return { group: g, halo, light };
  }
  function syncChest(state, dt, t) {
    if (!chestObj) return;
    const c = state.chestOnMap;
    if (!c) { chestObj.group.visible = false; chestWorld = null; return; }
    chestWorld = { x: wx(c.x), z: wz(c.y), y: 0.45 };
    chestObj.group.visible = true;
    chestObj.group.position.set(chestWorld.x, 0.06 + Math.sin(t * 2.2) * 0.09, chestWorld.z);
    chestObj.group.rotation.y = Math.sin(t * 1.3) * 0.4;
    chestObj.halo.scale.setScalar(1 + 0.12 * Math.sin(t * 3.4));
    chestObj.light.intensity = 1.9 + 0.8 * Math.sin(t * 4);
  }
  /* ---------- 奇遇房 3D 布景（轻量版 B）：一个通用小舞台，按 ev id 换主色 ---------- */
  const EV_ID_COLOR = {
    fountain: 0x54c8ff, fox: 0xf5a54c, dice: 0xd7d7e0, elder: 0xb98cff,
    mushroom: 0xff7ea8, campfire: 0xff9a3c,
  };
  function buildEventScene() {
    const g = new THREE.Group();
    const s = new Soup();
    /* 石台底座 */
    s.cyl(1.5, 0.24, 0, 0.12, 0, P.stone, { l: L_MASON, rt: 1.08, rough: 0.85 });
    s.cyl(1.26, 0.10, 0, 0.27, 0, P.stoneL, { l: L_MASON, rt: 1.06, rough: 0.8 });
    const base = new THREE.Mesh(s.build(), MAT.world);
    addShadow(base); g.add(base);
    /* 中心道具：发光水晶柱（统一造型，颜色按奇遇） */
    const prop = new THREE.Group();
    const ps = new Soup();
    ps.cyl(0.42, 0.78, 0, 0.68, 0, P.crystal, { l: L_METAL, rt: 0.96, rough: 0.4, emis: 0.06 });
    ps.sph(0.34, 0, 1.16, 0, P.crystal, { l: L_METAL, rough: 0.35, emis: 0.1 });
    const crystal = new THREE.Mesh(ps.build(), MAT.world);
    addShadow(crystal); prop.add(crystal);
    /* 环绕的几块小石头 */
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      const rs = new Soup();
      rs.box(0.26, 0.22 + (i % 2) * 0.1, 0.24, Math.cos(a) * 1.05, 0.38, Math.sin(a) * 1.05, P.stoneD, { l: L_ROCK, rough: 0.9 });
      prop.add(new THREE.Mesh(rs.build(), MAT.world));
    }
    g.add(prop);
    /* 地面光环 + 点光 */
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.72, 34), new THREE.MeshBasicMaterial({ color: 0x54c8ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.25; g.add(halo);
    const light = makeVLight(0x54c8ff, 2.4, 8, 2, 90);
    light.position.set(0, 1.5, 0); g.add(light);
    g.position.set(EV_STAGE.x, 0, EV_STAGE.z);
    g.visible = false;
    R.scene.add(g);
    return { group: g, prop, halo, light };
  }
  function enterEventScene(id) {
    if (!inited) return false;
    if (!EV.scene) EV.scene = buildEventScene();
    EV.id = id || null;
    const col = EV_ID_COLOR[id] || 0x54c8ff;
    const c = new THREE.Color(col);
    EV.scene.halo.material.color.copy(c);
    EV.scene.light.color.copy(c);
    EV.propLight = EV.scene.light;
    EV.prop = EV.scene.prop;
    /* 动态选址：在候选空地里挑离现有建筑最远的一处，避免被房子/树挡住 */
    let best = EV_STAGE_SPOTS[0], bestD = -1;
    const bs = S.buildings || [];
    for (const c of EV_STAGE_SPOTS) {
      let d = 1e9;
      for (const b of bs) d = Math.min(d, Math.hypot(b.x - c.x, b.z - c.z) - (b.r || 0.6));
      d = Math.min(d, distToLanes(c.x, c.z) - 1.2);   /* 离三条路也留点距离 */
      if (d > bestD) { bestD = d; best = c; }
    }
    EV_STAGE.x = best.x; EV_STAGE.z = best.z;
    EV_CAM.tx = best.x - 1.2; EV_CAM.tz = best.z - 0.2;
    EV.scene.group.position.set(best.x, 0, best.z);
    EV.active = true;
    return true;
  }
  function exitEventScene() {
    EV.active = false;
    EV.id = null;
  }

  const _proj = new THREE.Vector3();
  function hitChest(cx, cy) {
    if (!chestWorld || !chestObj || !chestObj.group.visible) return false;
    _proj.set(chestWorld.x, chestWorld.y, chestWorld.z).project(R.cam);
    if (_proj.z > 1 || _proj.z < -1) return false;
    const sx = (_proj.x * 0.5 + 0.5) * W;
    const sy = (1 - (_proj.y * 0.5 + 0.5)) * H;
    return Math.hypot(cx - sx, cy - sy) < 66;
  }

  /* ---------- 世界与生命周期 ---------- */
  let inited = false, active = false;
  const OPTS = {};
  /* 每帧根据 state 检查是否要换局 / 换幕 / 城防状态变化：只在变化的那一帧重搭对应部分 */
  function ensureWorld(state) {
    if (!state) return;
    const seed = (state.runSeed || 20261218) >>> 0;
    const act = clamp(state.act || 1, 1, 3);
    const m = state.mage || {};
    const dmg = (m.maxHp && m.hp / m.maxHp < 0.34) ? 1 : 0;
    if (seed !== S.runSeed) {
      S.act = act; S.dmg = dmg;
      S.runSeed = seed;
      rebuildTowers(act);
      rebuildAll(seed, act, dmg);
      return;
    }
    if (act !== S.act) {
      S.act = act;
      rebuildTowers(act);
      applyLighting();
      rebuildVillage(seed, act, S.dmg);
    }
    if (dmg !== S.dmg) {
      S.dmg = dmg;
      rebuildVillage(seed, S.act, dmg);
    }
  }

  function initWorld() {
    initRenderer();
    /* 阴影：PCF 软阴影（原 PCFShadowMap 边硬、放大后有阶梯），阴影贴图桌面 3072 / 小屏 2048 */
    R.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    initMaterials();
    resizeRenderer();
    initLights();
    S.portals = []; S.portalGroups = []; S.towers = []; S.towerGroups = []; S.towerLights = []; S.sails = []; S.npcs = []; S.animals = [];
    portalFx.length = 0;
    R.scene.add(buildLanes());
    R.scene.add(buildCastle());
    rebuildTowers(1);
    S.act = 1; S.dmg = 0;
    rebuildAll(20261218, 1, 0);
    mageObj = createMage(OPTS.mageSprite);
    chestObj = createChest();
    initParticles();
    initRings();
    /* 后处理参数：比 cinderwatch 更亮、更适合学生 */
    if (R.mats && R.mats.comp) {
      R.mats.comp.uniforms.uGrade.value.set(1.32, 1.06, 0.32, 1.0);
      /* 色彩量化档位 30 → 128：原档位配合抖动会让草地/岩石出现明显色带和颗粒 */
      R.mats.comp.uniforms.uBloom.value.set(0.28, 0.42, 128);
      R.mats.comp.uniforms.uLift.value.set(0.012, 0.018, 0.03);
    }
    if (R.mats && R.mats.up) {
      R.mats.up.uniforms.uGrain.value = 0.006;   /* 胶片颗粒 0.028 → 0.006，不再糊住细节 */
      R.mats.up.uniforms.uSmooth.value = 1;      /* 平滑上采样，替代像素块放大 */
    }
    if (R.mats && R.mats.atmo) {
      R.mats.atmo.uniforms.uMist.value.set(-0.4, 0.55, 0.45, 0.06);
      R.mats.atmo.uniforms.uMistAmb.value.set(0.04, 0.055, 0.085);
    }
  }

  function init(opts) {
    if (inited) return true;
    if (typeof THREE === 'undefined' || typeof R === 'undefined' || !MK || !MK.creature || !CWM || !CWM.create) return false;
    OPTS.mageSprite = (opts && opts.mageSprite) || 'fire_mage';
    const gl = document.getElementById('gl3d');
    if (!gl) { M.error = 'missing #gl3d'; return false; }
    try {
      R.canvasEl = gl;
      R.hostEl = gl;
      const small = Math.min(window.innerWidth, window.innerHeight) < 760 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
      /* 清晰度档位（12-19 性能优化）：默认改成 1.0×（不再默认 1.5× 超采样 + 4×MSAA 叠在一起，
         像素量直接降 2.25 倍）；低端核显（Intel HD/UHD 3~6 开头、手机 GPU、软件渲染）
         开局直接跳到 0.92× 关 MSAA 那档。帧率不够时 HD 自适应会更快降档（见 frame），?ss=倍数 可固定。 */
      R.minTexel = 1;
      R.sharp = 1;
      R.maxDpr = Math.min(2, window.devicePixelRatio || 1);
      if (small) { R.maxPix = 1700000; R.maxIH = 1080; R.maxIW = 1920; }
      else { R.maxPix = 3400000; R.maxIH = 1700; R.maxIW = 2400; }
      HD.tiers = small
        ? [{ ss: 1.0, msaa: 2 }, { ss: 0.9, msaa: 0 }, { ss: 0.8, msaa: 0 }, { ss: 0.68, msaa: 0 }]
        : [{ ss: 1.0, msaa: 4 }, { ss: 0.92, msaa: 0 }, { ss: 0.82, msaa: 0 }, { ss: 0.72, msaa: 0 }, { ss: 0.62, msaa: 0 }];
      HD.gpu = detectLowGpu();
      HD.idx = HD.gpu ? 1 : 0; HD.low = 0; HD.high = 0; HD.acc = 0; HD.n = 0; HD.fixed = false;
      const ssArg = _numArg('ss', -1);
      if (ssArg >= 0) { HD.tiers = [{ ss: Math.min(3, Math.max(0.5, ssArg)), msaa: ssArg >= 1.05 ? 4 : 0 }]; HD.fixed = true; }
      applyHdTier();
      OPTS.small = small;
      initWorld();
      inited = true;
      resizeRenderer();
      applyCamera();
      R.fade = 1; R.exposure = 1.32 + (S.expBoost || 0);
      updateLights();
      renderFrame();
      return true;
    } catch (err) {
      M.error = String(err && err.message || err);
      console.warn('[Game3D] init failed:', err);
      inited = false;
      return false;
    }
  }

  /* ---------- NPC 生活化：在家门口小范围溜达 / 驻足张望 / 抬手招呼，不再傻站着不动 ---------- */
  function npcYawTo(cur, want, k) {
    let d = (want - cur) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    return cur + d * k;
  }
  function updateNpcs(dt, t) {
    for (const n of S.npcs) {
      const m = n.model, rig = m.userData.rig;
      let moving = 0;
      if (n.state === 'walk') {
        const tp = n.route[n.target];
        const dx = tp.x - n.x, dz = tp.z - n.z, d = Math.hypot(dx, dz);
        if (d < 0.05) {
          n.x = tp.x; n.z = tp.z; n.ri = n.target; n.state = 'idle';
          n.timer = 2.4 + ((n.seed * 0.37) % 1) * 3.2;
          n.idleYaw = n.target === 0
            ? n.homeRot + (((n.seed * 0.13) % 1) - 0.5) * 0.34
            : n.yaw + (((n.seed * 0.71) % 1) - 0.5) * 0.7;
          n.stops++;
        } else {
          const step = Math.min(d, n.speed * dt);
          n.x += dx / d * step; n.z += dz / d * step;
          n.wantYaw = Math.atan2(dx, dz);
          moving = 1;
        }
      } else {
        n.timer -= dt;
        if (n.timer <= 0) {
          if (n.route.length > 1) {
            n.target = (n.ri + 1) % n.route.length;
            n.state = 'walk';
          } else n.timer = 2.6 + ((n.seed * 0.53) % 1) * 2.4;
        }
      }
      n.move += (moving - n.move) * Math.min(1, dt * 8);
      if (!moving && n.move < 0.004) n.move = 0;
      n.walkT += dt * (6.8 + n.speed * 7) * (0.25 + n.move);
      n.yaw = npcYawTo(n.yaw, moving ? n.wantYaw : n.idleYaw, Math.min(1, dt * (moving ? 7.5 : 2.6)));
      m.position.x = n.x; m.position.z = n.z;
      m.rotation.y = n.yaw;
      const w = n.move, idle = 1 - w;
      const sw = Math.sin(n.walkT);
      MK.animate(m, t + n.phase, w > 0.4);
      m.position.y = 0.02 + Math.abs(sw) * 0.028 * w;   /* 走路小颠步 */
      if (!rig) continue;
      const look = Math.sin(t * 0.52 + n.phase) * 0.55 + Math.sin(t * 0.23 + n.phase * 2.1) * 0.28;
      const cyc = ((t * 0.115 + n.seed * 0.29) % 1 + 1) % 1;    /* 约 8~12s 一次招呼动作，只在驻足时 */
      const g = cyc < 0.12 ? Math.sin(cyc / 0.12 * Math.PI) : 0;
      const wave = g * g * idle;
      rig.head.rotation.y = idle * look * 0.85 + w * sw * 0.06;
      rig.head.rotation.x = idle * (Math.sin(t * 0.9 + n.phase) * 0.05 - 0.10 * wave) - w * 0.03;
      rig.torso.rotation.x = w * 0.07 + idle * 0.015 + wave * 0.06;
      rig.torso.rotation.y = w * sw * 0.1 + idle * look * 0.22;
      rig.armL.rotation.x = sw * 0.52 * w + idle * (0.04 * Math.sin(t * 1.4 + n.phase) - 0.2 * wave);
      rig.armL.rotation.z = -0.28 * wave;
      rig.armR.rotation.x = -sw * 0.52 * w - wave * (1.25 + 0.16 * Math.sin(t * 9.5 + n.phase));
      rig.armR.rotation.z = wave * (0.35 + 0.12 * Math.sin(t * 9.5 + n.phase));
      if (rig.cape) rig.cape.rotation.x = 0.05 + w * 0.16 + 0.04 * Math.sin(t * 1.6 + n.phase);
    }
  }

  function frame(dt, state) {
    if (!inited) return;
    if (!state) return;
    const rawDt = Math.max(0.001, Math.min(0.5, dt || 0.016));
    M.state = state;
    ensureWorld(state);
    dt = Math.min(0.05, dt || 0.016);
    M.time += dt;
    const t = M.time;
    SH.uTime.value = t;
    M.shake = state.shake || 0;
    M.introShake = Math.max(0, M.introShake - dt * 2.4);
    syncMage(state, dt, t);
    syncEnemies(state, dt, t);
    syncAlly(state, dt, t);
    syncThunder(state, dt, t);
    syncNewEggs(state, dt, t);
    syncBullets(state, dt, t);
    syncChest(state, dt, t);
    updateParticles(dt);
    updateRings(dt);
    for (const sl of S.sails) sl.rotation.z = -t * 0.71;
    updateNpcs(dt, t);
    for (const a of S.animals) {
      const ang = t * a.spd + a.phase;
      a.wrap.position.set(a.cx + Math.cos(ang) * a.rad, 0.02 + Math.abs(Math.sin(t * 5.5 + a.phase)) * 0.02, a.cz + Math.sin(ang) * a.rad);
      a.wrap.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
      a.wrap.scale.setScalar(a.scale);
      MK.animate(a.model, t, true);
    }
    for (const pf of portalFx) {
      if (pf.pulse > 0) pf.pulse = Math.max(0, pf.pulse - dt * 3.2);
      const pu = pf.pulse || 0;
      const k = 0.5 + 0.5 * Math.sin(t * 2.6 + pf.phase);
      pf.disc.material.opacity = Math.min(1, 0.7 + 0.28 * k + 0.3 * pu);
      pf.disc.scale.setScalar(0.92 + 0.12 * k + 0.45 * pu);
      pf.ring.scale.setScalar(0.94 + 0.1 * k + 0.8 * pu);
      pf.ring.material.opacity = Math.min(1, 0.4 + 0.25 * k + 0.35 * pu);
      pf.light.intensity = (2.2 + 1.2 * k + 3.6 * pu) * (1 + (S.tod ? S.tod.night : 0) * 0.9);
    }
    if (S.beacon) S.beacon.intensity = 6.2 + 0.9 * Math.sin(t * 7.3) + 0.5 * Math.sin(t * 17.1);
    /* 奇遇特写插值：进房 1→1、出房→0，约 0.5s 平滑过渡；布景只在奇遇时可见 */
    if (EV.active && EV.k < 1) EV.k = Math.min(1, EV.k + dt * 2.2);
    if (!EV.active && EV.k > 0) EV.k = Math.max(0, EV.k - dt * 2.6);
    if (EV.scene) {
      EV.scene.group.visible = EV.k > 0.01;
      if (EV.scene.group.visible) {
        EV.scene.group.position.y = 0.02 + Math.sin(t * 1.6) * 0.04;
        if (EV.prop) EV.prop.rotation.y = Math.sin(t * 0.8) * 0.18;
        if (EV.propLight) EV.propLight.intensity = 2.2 + 0.7 * Math.sin(t * 3.1);
      }
    }
    applyCamera();
    R.fade = 1; R.exposure = 1.32 + (S.expBoost || 0);
    updateLights();
    renderFrame();
    M.frames++;
    /* 高清档位自适应：热身 1.4 秒，每 0.8 秒算一次帧率；
       <22fps 一档就降（≥22 但 <30 连续两档才降），连续六档 >54fps 才升一档（升档给足稳定时间） */
    if (!HD.fixed) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
      if (nowMs - HD.warm < 1400) { HD.acc = 0; HD.n = 0; }
      else {
        HD.acc += rawDt; HD.n++;
        if (HD.acc >= 0.8) {
          const fps = HD.n / HD.acc;
          HD.acc = 0; HD.n = 0;
          if (fps < 30 && HD.idx < HD.tiers.length - 1) {
            HD.high = 0;
            if (++HD.low >= (fps < 22 ? 1 : 2)) { HD.idx++; HD.low = 0; applyHdTier(); }
          } else if (fps > 54 && HD.idx > 0) {
            HD.low = 0;
            if (++HD.high >= 6) { HD.idx--; HD.high = 0; applyHdTier(); }
          } else { HD.low = 0; HD.high = 0; }
        }
      }
    }
  }

  function update(state, dt) {
    if (!active || !inited) return;
    frame(dt, state);
  }

  function setEnabled(on) {
    if (on) {
      if (!inited && !init(OPTS)) return false;
      active = true;
      resizeRenderer();
      if (M.state) frame(0.016, M.state);
      return true;
    }
    active = false;
    return false;
  }

  function resize() {
    if (!inited) return;
    resizeRenderer();
    if (M.state) { applyCamera(); updateLights(); renderFrame(); }
  }

  window.Game3D = {
    isReady: () => inited,
    isActive: () => active,
    isSupported: () => typeof THREE !== 'undefined' && typeof R !== 'undefined' && !!MK && !!MK.creature && !!CWM && !!CWM.create,
    init,
    setEnabled,
    update,
    resize,
    hitChest,
    enterEventScene,
    exitEventScene,
    reset: () => { for (const [e, m] of mons) removeEnemyView(m); mons.clear(); },
    /* 星尘工坊皮肤：工坊里装备/卸下后由 rooms.js 调用；未初始化时安全 no-op */
    refreshMageSkin,
    getMageSkin: () => (mageObj ? { id: mageObj.skinId || '', tier: mageObj.skinTier || '', rank: mageObj.skinRank || 0 } : null),
    getFpsInfo: () => ({ frames: M.frames, iw: R.iw, ih: R.ih, error: M.error, hd: HD.tiers[HD.idx] ? HD.tiers[HD.idx].ss : R.quality, tier: HD.idx }),
    /* 性能诊断：渲染器统计 + 场景规模（?debug=1 的探针和排障用，开销只有一次遍历） */
    getRenderStats: () => {
      const info = R.renderer ? R.renderer.info : null;
      let meshes = 0, instanced = 0, lights = 0, casts = 0, pointLights = 0, tris = 0;
      if (R.scene) R.scene.traverse(o => {
        if (o.isMesh) {
          meshes++;
          if (o.isInstancedMesh) instanced++;
          if (o.castShadow) casts++;
          const g = o.geometry;
          if (g && g.attributes && g.attributes.position) tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
        } else if (o.isLight) {
          lights++;
          if (o.isPointLight) pointLights++;
        }
      });
      return {
        calls: info ? info.render.calls : 0, frameTris: info ? info.render.triangles : 0,
        meshes, instanced, casts, lights, pointLights,
        sceneTris: Math.round(tris), geometries: info ? info.memory.geometries : 0, textures: info ? info.memory.textures : 0,
        programs: info && info.programs ? info.programs.length : 0,
        iw: R.iw, ih: R.ih, quality: R.quality, msaa: R.msaa || 0, tier: HD.idx, tiers: HD.tiers.length, frames: M.frames,
      };
    },
    getWorldInfo: () => ({
      runSeed: S.runSeed, act: S.act, dmg: S.dmg, season: S.season && S.season.key,
      buildings: S.buildings ? S.buildings.map(b => b.type + (b.hp <= 20 ? '*' : '') + 'L' + (b.lvl || '')) : [],
      buildingCount: S.buildings ? S.buildings.length : 0, npcs: S.npcs ? S.npcs.length : 0,
      npcRigs: S.npcs ? S.npcs.filter(n => n.model && n.model.userData && n.model.userData.rig).length : 0,
      npcRoutes: S.npcs ? S.npcs.map(n => n.route ? n.route.length : 0) : [],
      npcMoving: S.npcs ? S.npcs.filter(n => n.move > 0.4).length : 0,
      npcSample: S.npcs ? S.npcs.slice(0, 6).map(n => ({ role: n.role, state: n.state, x: +n.x.toFixed(2), z: +n.z.toFixed(2), hx: +n.homeX.toFixed(2), hz: +n.homeZ.toFixed(2), stops: n.stops })) : [],
      animals: S.animals ? S.animals.length : 0, sails: S.sails ? S.sails.length : 0, looks: S.looks || null,
      looksBias: S.season && S.season.name,
      tod: S.tod && S.tod.key, portalColors: S.portalColors ? S.portalColors.map(h => '#' + h.toString(16).padStart(6, '0')) : [],
      mageSkin: (mageObj && mageObj.skinId) || '', mageSkinTier: (mageObj && mageObj.skinTier) || '',
    }),
  };
  /* 开发调试：?debug=1 时才有，给无头探针查场景/每个 pass 的耗时（正常游玩不挂） */
  if (typeof location !== 'undefined' && /[?&]debug=1/.test(location.search)) {
    window.__G3D = { R, S, M, HD, MAT, renderFrame, applyCamera, applyHdTier, resizeRenderer };
  }
})();
