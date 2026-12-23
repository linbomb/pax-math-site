/* ===== rooms.js —— 房间制（参考杀戮尖塔）+ 跨局成长 =====
 *
 * 只给横屏 3D 版用：desktop.html 加载它，main.js 通过 Rooms 驱动房间制流程。
 *
 * 三层分开，以后加内容只碰第 1 层：
 *   1) 表：TUNE（数值）/ EFFECTS（词条）/ CARDS / EVENTS / ROOM_TYPES / SHOP / UPGRADES
 *   2) 规则：applyEffects() 词条生效器、buildMap() 按规则抽路线、房间状态机
 *   3) 画面：openCamp / openMap / openShop / openEvent（往 #room-screen 里填 DOM）
 *
 * 新内容想单独放一个文件（js/content-xxx.js）也行：加载顺序在 rooms.js 之后，
 * 调 Rooms.extend({ cards:[…], events:[…], rooms:{…}, upgrades:[…], effects:{…} }) 即可，主程序不动。
 */
(function () {
  'use strict';

  /* ============================================================
   * 1) 表 —— 加内容只改这里
   * ============================================================ */

  /* 数值表：调平衡只改这张表，不用翻代码 */
  const TUNE = {
    战斗时长: 98,          // 旧值保留兼容（skipRoomTimer 等）；新机制下时长由"刷完总怪数+清场"决定，不再卡这个秒数
    /* 12-19 按总怪数设计：一间房刷固定总数，时长由真实清怪速度决定（实测中位 15.5 只/分 ≈ 3.9s/只）。
       一幕 10 只、二幕 12 只、三幕 14 只（精英房 +2），不再卡 98 秒。
       12-19 下午「杀一只补一只」：同屏上限降到 3/2/2（精英房不再 +1），有空位时每 1.0s 补 1 只，
       空场 0.15s 内必补（绝不空屏 >1s），满员 0.15s 轮询。不再成波涌出，避免 7~9 只同屏围城。 */
    房间总怪数: [10, 12, 14],
    精英额外怪: 2,
    Boss房小怪: 6,
    补怪间隔: 1.0,         // 场上未满员时，每 1.0s 只补 1 只（杀一只补一只）
    空屏兜底: 0.15,
    Boss前奏: 0,           // Boss 房先来多少秒小怪（12-08 改成 0：不用等，进门直接出 Boss）
    精英房间间隔: 0.9,     // 精英房的出怪间隔 = 本幕 × 这个
    精英房间精英率: [0.2, 0.35, 0.35],  // 精英房里至少这么高概率是精英（第一幕放温和点）
    /* 12-07 他要"取舍不对就过不了"：房间制的压力不再跟着孩子的手速大幅放宽。
       出怪间隔 = 幕设计间隔 × 房间出怪系数；答得慢最多放宽到 慢答放宽 倍（原来 1.6 倍，等于怎么答都守得住）。 */
    /* 12-07 调参：砍掉白送火力后整体松压会把"什么都不买"也救活，改成拉差距 ——
       第二幕松一档、第三幕保持密（弹幕买得值），配下面略降的漏怪伤害。 */
    房间出怪系数: [0.95, 0.78, 0.60],
    房间同屏上限: [3, 2, 2],  // 12-19 下午收紧：原 4/7/9 实测峰值同屏 6~8、通关率仅 ~2.4%；精英房不再额外 +1
    快答加密: 0.2,         // 12-19：题目简单答得飞快时，怪最多密到设计间隔的 0.2 倍（原来 0.85 几乎不加密，一直等怪）
    慢答放宽: 1.15,        // 答得慢只放宽一点点（原来 1.25，再原来 1.6）
    幕间回血: 20,          // 房间制里每过一幕只回这么多
    /* 12-07 补：漏怪原来只扣 4、Boss 漏进城只扣 16 —— 漏十几只都死不了，所以怎么玩都能通关。
       现在越往后漏一只越疼，Boss 漏进城是大出血（原来几乎白送）。
       12-07 调参：第三幕怪密，单只伤害略降 —— 漏得少的局扛得住，乱玩的局照样输。 */
    漏怪伤害: [6, 10, 10],
    Boss漏怪伤害: 50,
    /* 12-19 幕中小王：精英房半场（或本幕最后一场战斗房后半场）额外刷 1 只，不算 Boss、不占 Boss 结算 */
    小王漏怪伤害: 22,       // 小王漏进城扣的城防：比 Boss 50 轻、比小怪 6~10 重
    小王金币: 5,            // 击杀小王的额外金币
    小王进房进度: 0.42,     // 精英房打到这个进度时刷出本幕小王
    小王尾房进度: 0.62,     // 本幕最后一场战斗房（前面没刷过时）到这个进度也刷
    击杀金币: 1, 精英金币: 2, Boss金币: 15,
    升级金币: 2, 升级回血: 5,
    商店价: [30, 55, 85],  // 1/2/3 档卡的默认价（12-20 起每张卡在自己 卡.售价 里写价，没写的按档位拿这个兜底）
    修城墙价: 25, 加固价: 45,
    星尘每幕: 10, 星尘每五杀: 1, 星尘通关: 40,
    进阶间隔: 0.07, 进阶速度: 0.05, 进阶精英: 0.08, 进阶星尘: 0.25,
    /* 12-07 他定：额外效果一律要她挑，不打就自动变强的东西取消。
       原来"连击到 8/18/32/48 自动换箭种"改成到档弹二选一（其中一张才是升箭种）。 */
    /* 12-07 取舍失衡修正：触发档提前到 8/14/22，且一间房最多弹一次 ——
       原来一间房能白拿两次临场强化，是"火力把压力吃掉"的大头。 */
    临场触发连击: [8, 14, 22],   // 连击到这几个数，各弹一次"挑一个强化"
    临场房间上限: 1,             // 一间房最多弹一次
    弹幕上限: 3,                 // 一次同时打几只（升级"弹幕+1"能往上买）
    /* 12-08 奖励跟做题表现挂钩的门槛（按"首答正确率"，不是按提交次数）：
       孩子正常首答正确率大约 80~90%，所以 80% 以下才罚、90% 才多拿一张，
       两条线都不会形同虚设，也不会要求他全对。 */
    多拿卡正确率: 0.9,     // 首答正确率 ≥ 这个数 → 奖励三选一变四选二
    金币减半正确率: 0.8,   // 首答正确率 < 这个数 → 房间金币减半
    统计最少题数: 5,       // 答够这么多题才判定，避免答两道就定生死
    快答秒数: { easy: 6, medium: 10, hard: 15 },  // 各难度"快速答对"的时限（秒）
    /* 12-19 下午 彩蛋（房间制） */
    彩蛋: {
      开关: true,
      龙临连对: 20, 龙临时长: 20, 龙临每局: 1,   // 连对 20 → 金龙助战 20 秒，每局 1 次
      龙息间隔: 1.8, 龙息发数: 2,                // 每 1.8s 一口，伤害=2 发玩家当前伤害
      龙咬Boss间隔: 3.0,                         // 对 Boss 每 3s 扣 1 格（20s≈6 格）
      流星连对: 10, 流星颗数: 5, 流星每局: 2,     // 连对 10 → 5 颗流星砸小怪，每局最多 2 次
      流星间隔: 0.28, 流星雨最长: 4,              // 0.28s 一颗；没怪时最多等 4 秒
      雷劫连对: 30, 雷劫道数: 3, 雷劫每局: 1,     // 连对 30 → 三道天雷，每局 1 次
      雷劫预警: 0.55, 雷劫间隔: 0.26,             // 云层压暗 0.55s 落第一道，之后每 0.26s 一道
      雷劫倍率: 3,                               // 劈小怪 = shotDamage×3；无小怪时每道劈 Boss 1 格
      /* 时之沙漏：连对 25 → 时停 5 秒（怪物/出怪/幕计时/龙临冻结，玩家照常答题射击）；
         时停期间每答对 1 题 +0.5 秒，最多加 3 秒 */
      时停连对: 25, 时停时长: 5, 时停每局: 1, 时停答题加时: 0.5, 时停加时上限: 3,
      /* 龙神·万龙来朝：连对 40 隐藏触发，龙临升级成 25 秒龙神 + 2 条幼龙；
         龙息每 1 秒全屏灼烧小怪，每 4 秒咬 Boss 2 格，结束时漫天火雨 */
      龙神连对: 40, 龙神时长: 25, 龙神每局: 1, 龙神倍率: 1.4,
      龙神龙息间隔: 1.0, 龙神龙息倍率: 1.2, 龙神咬Boss间隔: 4, 龙神咬Boss格: 2,
      龙神幼龙: 2, 龙神火雨颗数: 6,
      /* 铁壁：单幕（含 Boss）0 漏怪 → 下一幕城墙镀金：城防上限 +2 格并回满 2 格 */
      铁壁每局: 1, 铁壁加格: 2,
      /* 借龙屠魔：龙临在场且 Boss 最后一格由龙咬打掉 → 处决演出 + 额外 1 宝箱 + 星尘 */
      屠魔每局: 1, 屠魔宝箱: 1, 屠魔星尘: 5,
      /* 城墙探头：城防只剩最后 1 格（≤此值）进 Boss 房并击杀 Boss → 城防 +2 格 + 巨像出击 */
      城探残血: 10, 城探每局: 1, 城探回格: 2,
      /* 素手行者：整幕不花金币 或 整幕不用蓄力弹通关 → 法师金拳套光环 + 星尘 */
      素手每局: 1, 素手星尘: 5,
    },
    /* 12-20 连对奖励阶梯：只认"整道题一次做对"的连对（竖式一道算一次，答错改对不算），
       每 5 连对发一档；整条连对的平均速度星决定品质（铜/银/金）——做得越快，档位奖励越好。 */
    连对奖励: {
      开关: true,
      进度间隔: 5,
      星比线: { 金: 0.9, 银: 1.45 },      // 本题有效用时 / 预期用时 ≤ 金 → ★★★；≤ 银 → ★★；否则 ★
      品质星线: { 金: 2.4, 银: 1.7 },     // 整条连对平均星数 ≥ 金 → 金档；≥ 银 → 银档；否则 铜档
      预期秒: { columnMul2: 32, columnMul3: 50 },   // 竖式整题预期（TimeEstimate 只收了单步题型）
      奖励表: {
        5:  { 铜: { 金币: 1 },                    银: { 金币: 2 },                       金: { 金币: 3 } },
        10: { 铜: { 金币: 2 },                    银: { 金币: 3 },                       金: { 金币: 5 } },
        15: { 铜: { 金币: 3 },                    银: { 金币: 4, 回血: 1 },              金: { 金币: 5, 回血: 1 } },
        20: { 铜: { 金币: 4, 星尘: 1 },           银: { 金币: 5, 星尘: 1, 回血: 1 },     金: { 金币: 7, 星尘: 2, 宝箱: 1 } },
        25: { 铜: { 金币: 4, 回血: 1 },           银: { 金币: 6, 回血: 1 },              金: { 金币: 8, 回血: 2, 星尘: 1 } },
        30: { 铜: { 金币: 5, 星尘: 1 },           银: { 金币: 7, 星尘: 1 },              金: { 金币: 10, 星尘: 2, 宝箱: 1 } },
        35: { 铜: { 金币: 5 },                    银: { 金币: 6, 回血: 1 },              金: { 金币: 9, 回血: 2 } },
        40: { 铜: { 金币: 6, 星尘: 1 },           银: { 金币: 8, 星尘: 2, 宝箱: 1 },     金: { 金币: 10, 星尘: 3, 强化: 1 } },
        45: { 铜: { 金币: 6 },                    银: { 金币: 8, 回血: 1 },              金: { 金币: 10, 回血: 2, 星尘: 1 } },
        50: { 铜: { 金币: 8, 星尘: 1, 宝箱: 1 },  银: { 金币: 10, 星尘: 2, 宝箱: 1 },    金: { 金币: 14, 星尘: 3, 宝箱: 1, 强化: 1 } },
      },
      /* 50 连对之后每 5 连对继续发（档位封顶，不再膨胀） */
      延续: { 铜: { 金币: 5 }, 银: { 金币: 7, 星尘: 1 }, 金: { 金币: 10, 星尘: 2, 宝箱: 1 } },
    },
  };

  /* 词条表：卡/奇遇/商店只写"词条"，由这里翻译成动作。
     遇到没见过的词条：忽略 + 控制台报一句，绝不让游戏崩。 */
  const EFFECTS = {
    dmgMult:     { 名: '伤害倍率',   apply: (c, v) => { c.mage.dmgMult = (c.mage.dmgMult || 1) * v; } },
    projectiles: { 名: '投射物',     apply: (c, v) => { c.mage.projectiles = (c.mage.projectiles || 1) + v; } },
    /* 12-07 他定"额外效果都要挑，不许自动变强"：箭种不再跟着连击自己升，
       改成连击到档弹二选一，选了就写进 mage.atkTier（main.js 读这个） */
    atkTier:     { 名: '箭种升档',   apply: (c, v) => { c.mage.atkTier = Math.min(4, Math.max(c.mage.atkTier || 0, v)); } },
    /* 弹幕上限：横屏本来封顶 3 只，买了"弹幕+1"才允许 4、5 */
    projCap:     { 名: '弹幕上限',   apply: (c, v) => { c.mage.projCapBonus = (c.mage.projCapBonus || 0) + v; } },
    fireRate:    { 名: '射速倍率',   apply: (c, v) => { c.mage.fireRate = Math.max(0.18, (c.mage.fireRate || 0.6) * v); } },
    splash:      { 名: '爆炸范围',   apply: (c, v) => { c.mage.splashBonus = (c.mage.splashBonus || 0) + v; } },
    chain:       { 名: '连锁',       apply: (c, v) => { c.mage.chainBonus = (c.mage.chainBonus || 0) + v; } },
    queue:       { 名: '上膛',       apply: (c, v) => { c.mage.queueMax = Math.min(4, (c.mage.queueMax || 1) + v); } },
    xpMult:      { 名: '经验倍率',   apply: (c, v) => { c.mage.xpMult = (c.mage.xpMult || 1) * v; } },
    killHeal:    { 名: '击杀回血',   apply: (c, v) => { c.mage.killHeal = (c.mage.killHeal || 0) + v; } },
    heal:        { 名: '回城防',     apply: (c, v) => { c.mage.hp = Math.min(c.mage.maxHp, c.mage.hp + v); } },
    hurt:        { 名: '扣城防',     apply: (c, v) => { c.mage.hp = Math.max(1, c.mage.hp - v); } },   // 最低留 1，不会直接输
    /* 12-08 负值保护："玻璃大炮"这类卡会扣城防上限，不能把城防扣到 1 以下 */
    maxHp:       { 名: '城防上限',   apply: (c, v) => { c.mage.maxHp = Math.max(40, c.mage.maxHp + v); c.mage.hp = Math.min(c.mage.maxHp, Math.max(1, c.mage.hp + v)); } },
    /* 12-08 "强但有毒"的卡用的代价词条：答对扣金币 / 漏怪伤害倍率。
       为什么不用"开火冷却"当代价：一题约 6 秒，开火冷却只有 0.6 秒，
       加 0.2 秒冷却等于没加，孩子根本感觉不到。 */
    goldPerCorrect: { 名: '答对金币', apply: (c, v) => { c.mage.goldPerCorrect = (c.mage.goldPerCorrect || 0) + v; } },
    /* 连击每层伤害加成：替代原来没用的"射速+20%"（答题 6 秒 >> 冷却 0.6 秒，射速永远无感） */
    comboDmg:    { 名: '连击伤害',   apply: (c, v) => { c.mage.comboDmgBonus = (c.mage.comboDmgBonus || 0) + v; } },
    leakMult:    { 名: '漏怪伤害倍率', apply: (c, v) => { c.mage.leakMult = (c.mage.leakMult || 1) * v; } },
    gold:        { 名: '金币',       apply: (c, v) => { addGold(v); } },
    goldPerKill: { 名: '击杀金币',   apply: (c, v) => { c.mage.goldBonus = (c.mage.goldBonus || 0) + v; } },
    bossDmg:     { 名: '对Boss加格', apply: (c, v) => { c.mage.bossBonus = (c.mage.bossBonus || 0) + v; } },
    slowAura:    { 名: '减速光环',   apply: (c, v) => { c.mage.slowAura = Math.min(0.3, (c.mage.slowAura || 0) + v); } },
    flag:        { 名: '开关',       apply: (c, v, fx) => { c.mage[fx.k] = true; } },
    card:        { 名: '送一张卡',   apply: (c, v) => { c.queueCard(v || 1); } },
  };

  /* ============================================================
   * 1.5) 强化总目录 BUFFS —— 所有"能让她变强"的东西只在这里写一遍
   * ------------------------------------------------------------
   * 每项声明：效果（fx 词条）、以及它能从哪些地方拿到。
   *   卡:    { 解锁: 'free' | 'dust', 价: N }   → 进卡池（房间三选一、商店货架）
   *   升级:  { 上限: N, 价: [..] }             → 局内金币买，打完清零
   *   服务:  { 价: N }                         → 商店里能反复买的即时服务
   *   临场:  true                              → 战斗中连击到档弹出的候选
   * 所以下面的 CARDS / UPGRADES / SHOP / PICKS 都是从这张表派生出来的视图。
   * 以后想把某个局内效果挪去局外（或反过来），只改这一行里的字段，不用动逻辑代码。
   * 轴（cat）用于"三选一保证不同类"和"临场二选一不能同轴"。
   * ============================================================ */
  const BUFFS = [
    /* --- 攻击与弹幕 --- */
    /* 12-20 商店内容重排：
       a) 每张卡写自己的「售价」（写在 卡.售价 里；没写的按档位兜底 TUNE.商店价），不再同档一口价；
          定价基准：局内升级「攻击」1 级 20 金给 +15%，1 档卡必须更便宜或更实在，不能比升级还亏。
       b) 说明改成小学生一眼看懂的大白话，写具体结果（60→66），不写「射速/倍率/主力」这类黑话。 */
    { id: 'dmg10', 名: '攻击+10%', emoji: '⚔️', 轴: 'atk', 档: 1, 说明: '每一箭伤害 +10%（60→66）', fx: [{ t: 'dmgMult', v: 1.1 }], 卡: { 解锁: 'free', 售价: 15 } },
    /* 12-07 升级价目整体砍半（1990→995）：一局收入只有 500~800，全买满原来要 2~4 局的钱，
       "钱花在哪"的取舍根本不存在。砍到约 1.3 局收入，才逼着做选择。 */
    /* 12-08 加强：5 级共 350 金币只换 +61% DPS，而一张 proj1 卡白送 +100%，性价比差太远。每级改 +15%（5 级 +101%） */
    { id: 'dmg', 名: '攻击 +15%', 简称: '攻击', 图标: '⚔️', icon: 'sword', 轴: 'atk', 说明: '每一发都更疼一点', fx: [{ t: 'dmgMult', v: 1.15 }], 升级: { 上限: 5, 价: [20, 40, 65, 95, 130] } },
    { id: 'dmg20', 名: '攻击+20%', emoji: '🗡️', 轴: 'atk', 档: 2, 说明: '每一箭伤害 +20%（60→72）', fx: [{ t: 'dmgMult', v: 1.2 }], 卡: { 解锁: 'free', 售价: 45 } },
    /* 12-07 踢出临场池：一题约 6 秒而开火冷却才 0.6 秒，射速在她手里永远无感，临场选它等于白选 */
    /* 12-08 改：原来是"射速+20%"，但一题 6 秒、冷却才 0.6 秒，射速永远不是瓶颈（实测 0.6/0.48/0.8 秒
       都是 60 秒开火 7 次），等于废卡。改成连击每层伤害 +2%（6%→8%），10 连击时多 +20% 伤害。 */
    { id: 'rate', 名: '连击强化', emoji: '🔥', 轴: 'atk', 档: 2, 说明: '连击叠得越高伤害越高：每层 6%→8%', fx: [{ t: 'comboDmg', v: 0.02 }], 卡: { 解锁: 'free', 售价: 40 } },
    { id: 'proj1', 名: '投射物+1', emoji: '🎯', 轴: 'proj', 档: 2, 说明: '一次多射 1 支箭，能同时打 2 只怪', fx: [{ t: 'projectiles', v: 1 }], 卡: { 解锁: 'free', 售价: 55 }, 临场: true },
    /* 12-08 削弱：原来纯 +2 发 = DPS +200%，一张卡顶别人全身家当。加"单发 −25%"后净 +125%，仍是强卡但要付代价 */
    { id: 'proj2', 名: '散射箭', emoji: '💫', 轴: 'proj', 档: 3, 说明: '一次射 3 支箭，每支伤害少 25%', fx: [{ t: 'projectiles', v: 2 }, { t: 'dmgMult', v: 0.75 }], 卡: { 解锁: 'free', 售价: 90 } },
    /* 12-07 把"同时多打一只"从白嫖卡改成花钱买的项目（3→4→5），这样攻击/城防/金币/弹幕四项才真需要挑 */
    { id: 'proj', 名: '弹幕上限 +1', 简称: '弹幕', 图标: '🎯', icon: 'target', 轴: 'proj', 说明: '一次能同时多打一只', fx: [{ t: 'projCap', v: 1 }], 升级: { 上限: 2, 价: [35, 75] } },
    /* --- 范围与连锁（要升到对应箭种才吃满） --- */
    { id: 'splash', 名: '爆炸范围+25', emoji: '💥', 轴: 'aoe', 档: 2, 说明: '爆炸范围 +25（拿到冰爆箭才有效）', fx: [{ t: 'splash', v: 25 }], 卡: { 解锁: 'free', 售价: 40 }, 临场: true },
    /* 12-07 进临场池，但按箭种档位过滤（见 fxUsable）：雷链箭（3 档）没到就选是空卡，干脆不出现 */
    { id: 'chain', 名: '连锁+1 只', emoji: '🔗', 轴: 'aoe', 档: 3, 说明: '雷链箭多串 1 只（拿到雷链箭才有效）', fx: [{ t: 'chain', v: 1 }], 卡: { 解锁: 'free', 售价: 70 }, 临场: true },
    { id: 'slowaura', 名: '寒霜光环', emoji: '❄️', 轴: 'aoe', 档: 2, 说明: '所有小怪走路慢 8%', fx: [{ t: 'slowAura', v: 0.08 }], 卡: { 解锁: 'dust', 价: 40, 售价: 35 }, 临场: true },
    /* --- 节奏与手感 --- */
    { id: 'queue', 名: '上膛+1', emoji: '🔫', 轴: 'feel', 档: 2, 说明: '答对太快也不浪费，能多攒 1 发', fx: [{ t: 'queue', v: 1 }], 卡: { 解锁: 'free', 售价: 45 } },
    { id: 'firstshot', 名: '先手', emoji: '⚡', 轴: 'feel', 档: 2, 说明: '每间房第一只怪一出来就先挨一箭', fx: [{ t: 'flag', k: 'firstShot' }], 卡: { 解锁: 'dust', 价: 40, 售价: 40 } },
    /* 12-07 "漏怪时保住连击"从局外解锁卡挪进局内升级：连击是她打得好坏的尺子，能不能留住该由这局决定 */
    { id: 'combokeep', 名: '连击不散', 简称: '留存', 图标: '🛡️', icon: 'shield', 轴: 'feel', 说明: '漏怪不再清空连击（一局一次）', fx: [{ t: 'flag', k: 'keepCombo' }], 升级: { 上限: 1, 价: [45] } },
    /* --- 经济与经验 --- */
    { id: 'xpboost', 名: '经验+30%', emoji: '📚', 轴: 'xp', 档: 1, 说明: '打怪得的经验多 30%，升级更快', fx: [{ t: 'xpMult', v: 1.3 }], 卡: { 解锁: 'free', 售价: 20 } },
    { id: 'goldrush', 名: '赏金猎人', emoji: '💰', 轴: 'eco', 档: 1, 说明: '每击倒一只怪，多掉 1 个金币', fx: [{ t: 'goldPerKill', v: 1 }], 卡: { 解锁: 'dust', 价: 30, 售价: 25 } },
    { id: 'gold', 名: '击杀金币 +1', 简称: '金币', 图标: '💰', icon: 'coins', 轴: 'eco', 说明: '每倒一只多给 1 金币', fx: [{ t: 'goldPerKill', v: 1 }], 升级: { 上限: 1, 价: [25] } },
    /* --- 城防 --- */
    { id: 'killheal', 名: '击杀回血+2', emoji: '🩹', 轴: 'hp', 档: 2, 说明: '每击倒一只怪，回 2 点城防', fx: [{ t: 'killHeal', v: 2 }], 卡: { 解锁: 'free', 售价: 45 }, 临场: true },
    /* 12-20 和商店服务「修城墙」（25 金回 40）撞效果：卡改成「回 40 + 上限 +10」，
       两者不再同屏卖同一件事；满血时买它也不亏（上限还涨 10）。 */
    { id: 'heal', 名: '回复40城防', emoji: '💚', 轴: 'hp', 档: 1, 说明: '回 40 城防，城防上限再 +10', fx: [{ t: 'heal', v: 40 }, { t: 'maxHp', v: 10 }], 卡: { 解锁: 'free', 售价: 25 }, 临场: true },
    { id: 'maxhp', 名: '城防上限+40', emoji: '❤️', 轴: 'hp', 档: 2, 说明: '城防上限 +40，并补回 40 点城防', fx: [{ t: 'maxHp', v: 40 }], 卡: { 解锁: 'free', 售价: 50 } },
    { id: 'hp', 名: '城防上限 +20', 简称: '城防', 图标: '🏰', icon: 'castle', 轴: 'hp', 说明: '能多漏几只', fx: [{ t: 'maxHp', v: 20 }], 升级: { 上限: 5, 价: [20, 40, 65, 95, 130] } },
    { id: 'svc_heal', 名: '修城墙', 图标: '🧱', icon: 'blocks', 轴: 'hp', 说明: '立刻补回 40 城防（满血不能买）', fx: [{ t: 'heal', v: 40 }], 服务: { 价: TUNE.修城墙价 } },
    { id: 'svc_maxhp', 名: '加固城墙', 图标: '🏰', icon: 'castle', 轴: 'hp', 说明: '城防上限 +30，并补回 30 城防', fx: [{ t: 'maxHp', v: 30 }], 服务: { 价: TUNE.加固价 } },
    { id: 'revive', 名: '复活币', emoji: '💫', 轴: 'hp', 档: 3, 说明: '城防归零时自动复活，回到一半城防（每局一次）', fx: [{ t: 'flag', k: 'revive' }], 卡: { 解锁: 'dust', 价: 60, 售价: 80 } },
    /* --- 打 Boss --- */
    { id: 'bossslayer', 名: '屠龙', emoji: '🐉', 轴: 'boss', 档: 3, 说明: '打 Boss 时每箭多削一格（只对 Boss 有效）', fx: [{ t: 'bossDmg', v: 1 }], 卡: { 解锁: 'dust', 价: 50, 售价: 70 } },
    /* --- 四个法师的专属卡 --- */
    { id: 'fire_splash', 名: '烈焰飞溅', emoji: '🔥', 轴: 'char', 档: 2, 说明: '击倒怪时 30% 机会炸到旁边（范围 60）', fx: [{ t: 'flag', k: 'fireSplash' }], 卡: { 解锁: 'free', 售价: 45 }, 法师: 'fire_mage' },
    { id: 'ice_shield', 名: '寒冰护盾', emoji: '❄️', 轴: 'char', 档: 2, 说明: '每 25 秒凝出冰盾，替你挡一次漏怪', fx: [{ t: 'flag', k: 'iceShield' }], 卡: { 解锁: 'free', 售价: 45 }, 法师: 'ice_witch' },
    { id: 'druid_heal', 名: '生命绽放', emoji: '🌿', 轴: 'char', 档: 2, 说明: '每击倒一只怪，回 1 点城防', fx: [{ t: 'flag', k: 'druidHeal' }], 卡: { 解锁: 'free', 售价: 45 }, 法师: 'nature_druid' },
    /* 12-20 去掉没用的「射速+10%」（6 秒一题，冷却 0.6 秒，永远不是瓶颈，等于白写），改成实打实的伤害 +25% */
    { id: 'shadow_power', 名: '暗影之力', emoji: '🌑', 轴: 'char', 档: 2, 说明: '每一箭伤害 +25%', fx: [{ t: 'dmgMult', v: 1.25 }], 卡: { 解锁: 'free', 售价: 55 }, 法师: 'shadow_warlock' },
    /* --- 12-08 "强但有毒"三张：代价都放在 6 秒节奏里能感觉到的地方（金币/城防/漏怪伤害），
       不用射速/冷却那种无感数值。三选一里出现它们，就得判断当前局势扛不扛得住。 --- */
    { id: 'glass', 名: '玻璃大炮', emoji: '💎', 轴: 'atk', 档: 2, 说明: '伤害 +50%，但城防上限 −40', fx: [{ t: 'dmgMult', v: 1.5 }, { t: 'maxHp', v: -40 }], 卡: { 解锁: 'free', 售价: 65 } },
    { id: 'greed', 名: '贪财', emoji: '🤑', 轴: 'eco', 档: 2, 说明: '每倒一只多掉 2 金币，漏怪伤害 +50%', fx: [{ t: 'goldPerKill', v: 2 }, { t: 'leakMult', v: 1.5 }], 卡: { 解锁: 'free', 售价: 50 } },
    { id: 'heavy', 名: '重箭', emoji: '🏹', 轴: 'atk', 档: 3, 说明: '伤害 +80%，但每答对一题扣 1 金币', fx: [{ t: 'dmgMult', v: 1.8 }, { t: 'goldPerCorrect', v: -1 }], 卡: { 解锁: 'free', 售价: 80 } },
  ];

  /* 卡牌/选项上的 emoji 换成图标；表里没有的原样保留 */
  const EMOJI_ICON = {
    '⚔️': 'sword', '⚔': 'sword', '🗡️': 'sword', '🗡': 'sword', '🏹': 'target',
    '🎯': 'target', '💫': 'sparkle', '✨': 'sparkle', '💥': 'sparkle', '🔗': 'chain',
    '❄️': 'snowflake', '❄': 'snowflake', '🔫': 'target', '⚡': 'lightning',
    '🛡️': 'shield', '🛡': 'shield', '📚': 'book', '💰': 'coins', '🩹': 'heart',
    '💚': 'heart', '❤️': 'heart', '❤': 'heart', '🏰': 'castle', '🧱': 'blocks',
    '🐉': 'crown', '🔥': 'fire', '🌿': 'leaf', '🌑': 'sparkle', '⏩': 'speed-fast',
    '🎁': 'gift', '🏪': 'shop', '💀': 'skull', '👑': 'crown', '❓': 'question',
  };
  function emojiIcon(emoji, size) {
    const name = EMOJI_ICON[emoji];
    return (window.Icons && name && Icons.has(name)) ? Icons.html(name, size || 16) : emoji;
  }

  /* DOM 里插图标；图标缺失时退回原来的 emoji */
  function ic(name, size, fallback) {
    return (window.Icons && Icons.has(name)) ? Icons.html(name, size || 16) : (fallback || '');
  }

  /* 派生视图：老代码读的还是 CARDS / UPGRADES / SHOP，字段名一个字没变 */
  const CARDS = BUFFS.filter(b => b.卡).map(b => ({
    id: b.id, name: b.名, emoji: b.emoji, tier: b.档, cat: b.轴, desc: b.说明, fx: b.fx,
    mage: b.法师, unlock: { type: b.卡.解锁, cost: b.卡.价 || 0 },
    /* 12-20 商店售价：逐卡写（卡.售价），没写就用档位默认价 */
    shopPrice: b.卡.售价 || TUNE.商店价[(b.档 || 1) - 1],
  }));
  const UPGRADES = BUFFS.filter(b => b.升级).map(b => ({
    id: b.id, 名: b.名, 简称: b.简称 || b.名, 图标: b.图标 || b.emoji, icon: b.icon, 说明: b.说明, 上限: b.升级.上限, 价格: b.升级.价, fx: b.fx,
  }));
  const PICKS = BUFFS.filter(b => b.临场);
  const SHOP = {
    服务: BUFFS.filter(b => b.服务).map(b => ({ id: b.id, 名: b.名, 图标: b.图标 || b.emoji, icon: b.icon, 说明: b.说明, 价: b.服务.价, fx: b.fx })),
  };


  /* 奇遇表：一行一个奇遇。选项要么直接给结果（text+fx），要么抽签（branches，带概率 p）。
     needGold 表示金币不够就不给选。fx 里写 {t:'card', v:档} 就是"送一张卡"。 */
  const EVENTS = [
    { id: 'fountain', name: '魔法泉水', emoji: '💧',
      text: '路边有一口冒泡的泉水。喝了可能舒服，也可能闹肚子。',
      options: [
        { label: '喝一口', note: '回 40 城防', text: '泉水凉丝丝的，城墙上的裂缝好像小了一圈。', fx: [{ t: 'heal', v: 40 }] },
        { label: '灌满水壶带走', note: '换 20 金币', text: '你把水壶灌满，路上找小贩换成了金币。', fx: [{ t: 'gold', v: 20 }] },
        { label: '数一数泉眼', note: '小考验 · 答对回 30 城防、+15 金币；答错保底 +5 金币',
          trial: { q: '每个泉眼每分钟冒 2.4 升水，三个泉眼一齐冒。接满一个能装 18 升的水桶，要多少分钟？', answer: 2.5, unit: '分钟', hint: '先算三个泉眼 1 分钟一共冒多少升，再看 18 升里有几个“1 分钟的冒水量”。',
            okText: '算对了！你按着数接了满满一桶泉水，凉丝丝的，城防回来了不少，还多出 15 金币。',
            failText: '两次都没算对。守泉的老人摆摆手，还是塞给你 5 金币当辛苦费。',
            fx: [{ t: 'heal', v: 30 }, { t: 'gold', v: 15 }], failFx: [{ t: 'gold', v: 5 }] } },
      ] },
    { id: 'fox', name: '迷路的商人', emoji: '🦊',
      text: '一只背着大包的小狐狸商人说他迷路了，急得直转圈。',
      options: [
        { label: '给他指路', note: '免费拿一张 2 档以上的卡', text: '小狐狸千恩万谢，从包里摸出一张卡塞给你。', fx: [{ t: 'card', v: 2 }] },
        { label: '买他的好货', note: '花 30 金币，拿一张 3 档卡', needGold: 30, text: '小狐狸眼睛一亮，把压箱底的那张卡卖给了你。', fx: [{ t: 'gold', v: -30 }, { t: 'card', v: 3 }] },
        { label: '帮他理货', note: '小考验 · 答对免费拿 3 档卡；答错保底 +10 金币',
          trial: { q: '小狐狸的卡牌每 3 捆正好 36 张，每捆一样多。照这样算，他包里 7 捆再加 5 张，一共有多少张？', answer: 89, unit: '张', hint: '先算 1 捆有多少张，再算 7 捆有多少张，最后别忘了加上多出来的 5 张。',
            okText: '算对了！小狐狸眼睛一亮，从包底摸出一张压箱底的 3 档卡塞给你：\u201c数得真准！\u201d',
            failText: '两次都没算对。小狐狸挠挠头，还是丢给你 10 金币当谢礼。',
            fx: [{ t: 'card', v: 3 }], failFx: [{ t: 'gold', v: 10 }] } },
      ] },
    { id: 'dice', name: '赌徒的骰子', emoji: '🎲',
      text: '一个戴高帽的怪人摇着骰子，问你要不要玩一把。',
      options: [
        { label: '玩一把', note: '一半机会赢 40 金币，一半机会输 20 城防',
          branches: [
            { p: 0.5, text: '骰子停在六点！他数出 40 金币推到你面前。', fx: [{ t: 'gold', v: 40 }] },
            { p: 0.5, text: '骰子停在一点……他笑眯眯地敲掉你 20 点城防。', fx: [{ t: 'hurt', v: 20 }] },
          ] },
        { label: '不玩', note: '稳拿 8 金币走人', text: '你摇摇头。他耸耸肩，丢给你 8 金币。', fx: [{ t: 'gold', v: 8 }] },
        { label: '算骰子点数', note: '小考验 · 答对 +35 金币；答错保底 +6 金币',
          trial: { q: '怪人连掷 4 次骰子，平均每次 3.5 点。他又掷了第 5 次，5 次的平均数是 4 点。第 5 次是几点？', answer: 6, unit: '点', hint: '先算前 4 次一共多少点，再算 5 次一共应该是多少点，两次的总点数相差的就是第 5 次。',
            okText: '算对了！怪人哈哈一笑，抓起 35 金币推到你面前。',
            failText: '两次都没算对。怪人耸耸肩，丢给你 6 金币。',
            fx: [{ t: 'gold', v: 35 }], failFx: [{ t: 'gold', v: 6 }] } },
      ] },
    { id: 'elder', name: '老法师的考验', emoji: '🧙',
      text: '一位白胡子老法师说可以教你一招，但要你先替他把城墙补一补。',
      options: [
        { label: '替他修墙', note: '扣 30 城防，拿一张 3 档卡', text: '老法师很满意，随手把一张厉害的卡丢给你。', fx: [{ t: 'hurt', v: 30 }, { t: 'card', v: 3 }] },
        { label: '谢谢他', note: '回 20 城防', text: '老法师点点头，抬手替你把城墙拍了拍。', fx: [{ t: 'heal', v: 20 }] },
        { label: '答他的题', note: '小考验 · 答对拿 3 档卡；答错保底回 10 城防',
          trial: { q: '老法师要刷一面长 12 米、高 4 米的墙，墙上有个长 2 米、宽 1.5 米的长方形门洞不刷。要刷多少平方米？', answer: 45, unit: '平方米', hint: '先算整面墙的面积，再算门洞的面积，最后用墙的面积减去门洞的面积。',
            okText: '算对了！老法师捻着胡子点头：\u201c肯动脑筋的孩子，值得教。\u201d随手丢给你一张 3 档卡。',
            failText: '两次都没算对。老法师摇摇头，抬手替你把城墙拍了拍，回了一点城防。',
            fx: [{ t: 'card', v: 3 }], failFx: [{ t: 'heal', v: 10 }] } },
      ] },
    { id: 'mushroom', name: '发光的蘑菇', emoji: '🍄',
      text: '树下长着几朵会发光的蘑菇，一闪一闪的。',
      options: [
        { label: '采来吃', note: '城防上限 +20', text: '蘑菇味道不错，你觉得自己能多守一会儿。', fx: [{ t: 'maxHp', v: 20 }] },
        { label: '采去卖', note: '换 18 金币', text: '路过的小贩收下了蘑菇，给了你 18 金币。', fx: [{ t: 'gold', v: 18 }] },
        { label: '数一数蘑菇', note: '小考验 · 答对城防上限 +25；答错保底 +8 金币',
          trial: { q: '你把 24 朵白蘑菇和 36 朵蓝蘑菇分别装袋，每袋朵数相同、都正好装完，且每袋尽量多装。一共能装多少袋？', answer: 5, unit: '袋', hint: '每袋尽量多装又正好装完，每袋的朵数就是 24 和 36 的最大公因数；再算两种颜色各装几袋，加起来。',
            okText: '算对了！你把蘑菇一袋一袋分好收起来，光一闪一闪的，觉得自己能多守一阵子了。',
            failText: '两次都没算对。你只挑了一小朵，路过的小贩还是给了你 8 金币。',
            fx: [{ t: 'maxHp', v: 25 }], failFx: [{ t: 'gold', v: 8 }] } },
      ] },
    { id: 'campfire', name: '篝火', emoji: '🔥',
      text: '林子里有一堆还没灭的篝火，正好歇一会儿。',
      options: [
        { label: '歇一会儿', note: '回 60 城防', text: '你靠着火堆打了个盹，城墙的坑补上了不少。', fx: [{ t: 'heal', v: 60 }] },
        { label: '练箭', note: '本局攻击 +8%', text: '你对着树桩练了半个时辰，手更稳了。', fx: [{ t: 'dmgMult', v: 1.08 }] },
        { label: '算一算练箭', note: '小考验 · 答对本局攻击 +10%；答错保底回 15 城防',
          trial: { q: '练箭时你一共射了 38 支箭，射中的比没射中的多 12 支。射中的有多少支？', answer: 25, unit: '支', hint: '先去掉多出来的 12 支，剩下的平均分成两份，一份是没射中的；再加回 12 支就是射中的。',
            okText: '算对了！你按着节奏一箭一箭射完，手越来越稳，箭也更有准头了。',
            failText: '两次都没算对。你靠着火堆歇了歇脚，城墙的坑补回来一点。',
            fx: [{ t: 'dmgMult', v: 1.10 }], failFx: [{ t: 'heal', v: 15 }] } },
      ] },
  ];

  /* 房间表：一行一种房间。
     战斗:true 的房间由 update() 自动出怪和判定结束；战斗:false 的房间由界面按钮推进。 */
  const ROOM_TYPES = {
    /* 12-07 普通房不再白送常驻卡（四种买法全通关、什么都不买还剩 500+ 金币的根源），改给金币；
       常驻卡只出自精英房 / Boss 房 / 宝箱 / 商店，一局 5~6 张。 */
    /* 12-08 普通房给精英房没有的东西（回 10 城防）：原来精英房是"15 金币+大卡"，
       普通房只有 15 金币，收益严格更优，路线二选一等于没有选择。 */
    /* 12-08 金币改成"按答对题数挣"：原来进房白给 15，跟做题表现无关。
       现在每答对一题 +1（Boss +5），封顶见下；一题不答就是 0 金币。 */
    battle: { 名: '普通战斗', 图标: '⚔️', icon: 'sword', 说明: '来一群小怪，答对就倒一只 · 打完回 10 城防', 战斗: true,  时长: TUNE.战斗时长, 每题金币: 1, 金币封顶: 15, 清空奖励: 5, 回血: 10 },
    elite:  { 名: '精英战斗', 图标: '💀', icon: 'skull', 说明: '怪更勤，还混着要两发的精英', 战斗: true,  时长: TUNE.战斗时长, 每题金币: 1, 金币封顶: 15, 清空奖励: 5, 奖励: 'cardBig', 精英: true },
    chest:  { 名: '宝箱',     图标: '🎁', icon: 'gift', 说明: '没有怪。点宝箱答一道选择题', 战斗: false, 金币: 0 },
    shop:   { 名: '商店',     图标: '🏪', icon: 'shop', 说明: '没有怪。用金币买卡、修城墙', 战斗: false, 金币: 0 },
    event:  { 名: '奇遇',     图标: '❓', icon: 'question', 说明: '没有怪。遇到一件小事，自己做决定', 战斗: false, 金币: 0 },
    boss:   { 名: 'Boss',     图标: '👑', icon: 'crown', 说明: '这一幕的最后一战', 战斗: true,  时长: 0, 每题金币: 5, 金币封顶: 35, 清空奖励: 10, 奖励: 'cardBig', boss: true },
  };

  /* 商店服务 / 局内升级都从上面的总目录 BUFFS 派生（见 SHOP、UPGRADES 定义处）。

  /* 法师解锁顺序：赢几次多一个 */
  const MAGE_ORDER = ['fire_mage', 'ice_witch', 'nature_druid', 'shadow_warlock'];
  const MAGE_TRAIT = {
    fire_mage: '烈焰飞溅：击杀有三成概率烧到旁边',
    ice_witch: '寒冰护盾：每 25 秒挡一次漏怪',
    nature_druid: '生命绽放：每倒一只回 1 点城防',
    shadow_warlock: '暗影之力：每一箭伤害 +25%',
  };
  const ASC_INFO = [
    { 名: '普通',    说明: '原本的难度' },
    { 名: '进阶 1',  说明: '怪来得勤 7%、走得快 5%' },
    { 名: '进阶 2',  说明: '怪来得勤 14%、走得快 10%' },
    { 名: '进阶 3',  说明: '怪来得勤 21%、走得快 15%' },
  ];

  /* ============================================================
   * 2) 存档（只加字段、不改字段；缺的字段一律给默认值，老存档永远读得进来）
   * ============================================================ */
  /* 彩蛋图鉴：9 块城墙纹章（全部已实装；放在营地城墙上按稀有度/类型排开） */
  const EGG_CATALOG = [
    /* 未点亮只给朦胧线索（不写题数/条件，触发才有惊喜）；点亮后才展示具体规则 */
    { id: 'meteor',      emoji: '🌠', 名: '流星雨',   已: '连续答对 10 题 → 五颗流星砸小怪',   线索: '线索：老人说，手感越来越顺时，抬头看，夜空会短暂地亮一下……' },
    { id: 'dragon',      emoji: '🐉', 名: '龙临',     已: '连续答对 20 题 → 金龙助战 20 秒', 线索: '线索：营地老人说，答得如有神助时，云层之上会传来一声龙吟……' },
    { id: 'thunder',     emoji: '⚡', 名: '雷劫·天罚', 已: '连续答对 30 题 → 三道天雷，每道 3 倍伤害', 线索: '线索：城里的老人抬头看了看天，说答得足够久、一路不错时，云里会亮起三道白光……' },
    { id: 'sandglass',   emoji: '⏳', 名: '时之沙漏', 已: '连续答对 25 题 → 时停 5 秒，期间照常答题射击，每答对 1 题 +0.5 秒（至多 +3 秒）', 线索: '线索：老人擦了擦旧怀表，说答得一气呵成的时候，连时间都会为你停一小会儿……' },
    { id: 'dragongod',   emoji: '🐲', 名: '龙神·万龙来朝', 已: '连续答对 40 题 → 龙神与双幼龙降临 25 秒：每秒全屏龙息、每 4 秒咬 Boss 2 格，结束时漫天火雨', 线索: '线索：传说连对到连老天都数不清时，云端会落下三条金色的影子……', gold: true },
    { id: 'ironwall',    emoji: '🛡️', 名: '铁壁',     已: '一整幕（含 Boss）零漏怪 → 下一幕城墙镀金：城防上限 +2 格并回满 2 格', 线索: '线索：守门的老兵说，只要一只怪都没放进来守完一幕，城墙自己会披上一层金甲……' },
    { id: 'dragonboss',  emoji: '🐉', 名: '借龙屠魔', 已: '龙临在场时由金龙咬掉 Boss 最后一格 → 金龙叼起 Boss 甩上天砸落处决，额外 1 宝箱 + 5 星尘', 线索: '线索：老人压低声音说，要是让那条金龙的牙齿咬掉 Boss 最后一口气，会有很不一样的事发生……' },
    { id: 'castlepeek',  emoji: '🏰', 名: '城墙探头', 已: '城防只剩最后一格（≤10）时进 Boss 房并击杀 Boss → 城防 +2 格，城墙化巨像出击', 线索: '线索：城中传言，城防快碎的时候，城门缝里会探出一个小脑袋……' },
    { id: 'barehand',    emoji: '✋', 名: '素手行者', 已: '一整幕不花金币 或 不用蓄力弹通关 → 法师戴上金拳套光环，+5 星尘', 线索: '线索：老法师说，不靠外物也能守下一整幕的人，手上会亮起一圈金光……' },
  ];
  function recordEgg(id) {
    const m = meta(); const k = 'egg_' + id;
    const first = !(m[k] > 0);
    m[k] = (m[k] || 0) + 1;
    saveMeta();
    return first;
  }
  function eggList() {
    const m = meta();
    return EGG_CATALOG.map(e => ({ id: e.id, 名: e.名, emoji: e.emoji, soon: !!e.soon, count: m['egg_' + e.id] || 0 }));
  }
  /* 彩蛋奖励用：直接加星尘（绕过通关结算，立刻落盘） */
  function addDust(n) {
    const m = meta();
    const v = Math.max(0, Math.round(n || 0));
    if (v > 0) { m.dust = (m.dust || 0) + v; saveMeta(); }
    return v;
  }

  /* ---------- 连对奖励阶梯（连对计数与速度星由 main.js 的 finishQuestion 传进来） ---------- */
  function streakQuality(avgStars) {
    const cfg = TUNE.连对奖励 || {}; const line = cfg.品质星线 || {};
    const a = +avgStars || 0;
    if (a >= (line.金 != null ? line.金 : 2.4)) return '金';
    if (a >= (line.银 != null ? line.银 : 1.7)) return '银';
    return '铜';
  }
  function streakSpec(streak) {
    const cfg = TUNE.连对奖励; if (!cfg || cfg.开关 === false) return null;
    const n = Math.round(streak || 0); if (n <= 0) return null;
    const table = cfg.奖励表 || {};
    if (table[n]) return table[n];
    const step = cfg.进度间隔 || 5;
    if (n >= step && n % step === 0 && cfg.延续) return cfg.延续;
    return null;
  }
  /* 丝带/HUD 用：当前连对、下一档、当前平均星对应的品质 */
  function streakRewardInfo(streak, avgStars) {
    const cfg = TUNE.连对奖励; if (!cfg || cfg.开关 === false) return null;
    const n = Math.max(0, Math.round(streak || 0));
    const step = cfg.进度间隔 || 5;
    const next = n < step ? step : Math.floor(n / step + 1) * step;
    return { streak: n, next: next, avgStars: Math.round((+avgStars || 0) * 100) / 100, quality: streakQuality(avgStars) };
  }
  /* 发一档连对奖励；奖励只从 金币/回血/星尘/宝箱/临场强化三选一 里出。
     宝箱/强化发不出去（已有宝箱、强化面板还开着）时折算成金币，绝不吞奖励。 */
  function grantStreakReward(streak, avgStars) {
    const r = S.room;
    if (!r || r.state !== 'run' || !r.spec || !r.spec.战斗) return null;
    const specAll = streakSpec(streak); if (!specAll) return null;
    const quality = streakQuality(avgStars);
    const rew = specAll[quality] || specAll.铜;
    if (!rew) return null;
    const got = {};
    if (rew.金币) { addGold(rew.金币); got.金币 = rew.金币; }
    if (rew.星尘) { got.星尘 = addDust(rew.星尘); }
    if (rew.回血) {
      const mg = host.mage(); const before = mg.hp;
      mg.hp = Math.min(mg.maxHp, mg.hp + rew.回血);
      const real = Math.round(mg.hp - before);
      if (real > 0) got.回血 = real;
    }
    if (rew.宝箱) {
      if (host.spawnChest && host.spawnChest()) got.宝箱 = 1;
      else { addGold(2); got.金币 = (got.金币 || 0) + 2; }
    }
    if (rew.强化) {
      if (offerPick(streak, true, 3)) got.强化 = 1;
      else { addGold(3); got.金币 = (got.金币 || 0) + 3; }
    }
    const parts = [];
    if (got.金币) parts.push('+' + got.金币 + ' 金币');
    if (got.回血) parts.push('+' + got.回血 + ' 城防');
    if (got.星尘) parts.push('+' + got.星尘 + ' 星尘');
    if (got.宝箱) parts.push('宝箱');
    if (got.强化) parts.push('挑一个强化');
    const qtxt = quality === '金' ? '★★★ 极速' : quality === '银' ? '★★ 轻快' : '★ 稳过';
    if (host && host.floatText) host.floatText('🔥 ' + streak + ' 连对 · ' + qtxt + (parts.length ? '：' + parts.join(' · ') : ''), quality === '金' ? '#ffe08a' : quality === '银' ? '#cfe8ff' : '#ffd166');
    if (host && host.sfx) host.sfx('correct');
    return { streak: streak, quality: quality, avgStars: Math.round((+avgStars || 0) * 100) / 100, got: got };
  }

  const META_KEY = 'mathguard_meta';
  const META_DEFAULT = { v: 1, dust: 0, runs: 0, wins: 0, asc: 0, ascMax: 0, mage: 'fire_mage', cards: [],
    egg_dragon: 0, egg_meteor: 0, egg_thunder: 0, egg_sandglass: 0, egg_dragongod: 0,
    egg_ironwall: 0, egg_dragonboss: 0, egg_castlepeek: 0, egg_barehand: 0,
    /* 12-23 星尘工坊（买完 10,000 版）：奇遇扩充包 / 皮肤包 / 技能包 */
    evpack_big: 0, skinpacks: [], skillpacks: [],
    skinOf: { fire_mage: '', ice_witch: '', nature_druid: '', shadow_warlock: '' },
    skillEquip: { fire_mage: '', ice_witch: '', nature_druid: '', shadow_warlock: '' } };
  let META = null;

  function mergeDefaults(raw, def) {
    const out = {};
    for (const k of Object.keys(def)) {
      const d = def[k], r = raw ? raw[k] : undefined;
      if (d && typeof d === 'object' && !Array.isArray(d)) out[k] = mergeDefaults(r && typeof r === 'object' ? r : {}, d);
      else if (Array.isArray(d)) out[k] = Array.isArray(r) ? r.slice() : d.slice();
      else out[k] = (typeof r === typeof d) ? r : d;
    }
    return out;
  }
  function loadMeta() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(META_KEY) || 'null'); } catch (e) { raw = null; }
    return mergeDefaults(raw, META_DEFAULT);
  }
  function meta() { if (!META) META = loadMeta(); return META; }
  function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(META)); } catch (e) { /* 存不下就算了，不影响玩 */ } }

  /* ---------- 12-23 星尘工坊：17 个商品，买完正好 10,000 星尘 ----------
     ① 奇遇扩充包 1,000（20 个新事件，内容来自 js/content-events-pack.js，买后 evpack_big=1 才进池）
     ② 皮肤包 4 档（星辉 400 / 季节 600 / 传说 1,000 / 典藏 1,600，内容来自 js/content-skins.js）
     ③ 法师技能包 4 位 × 3 包（初阶 350 / 高阶 550 / 奥义 450，内容来自 js/content-skills.js）
     价格只改这张表；validate() 会断言合计 = DUST_TOTAL。 */
  const DUST_TOTAL = 10000;
  const DUST_GOODS = (function () {
    const list = [
      { id: 'evpack_big', kind: 'event', name: '奇遇扩充包', emoji: '📜', price: 1000, desc: '20 个新奇遇加入奇遇池（6 → 26 个）' },
      { id: 'skinpack_star', kind: 'skin', name: '星辉皮肤包', emoji: '🎨', price: 400, desc: '4 位法师各 1 套：法杖宝珠 / 光晕 / 箭迹换色' },
      { id: 'skinpack_season', kind: 'skin', name: '季节皮肤包', emoji: '🍃', price: 600, desc: '4 位法师各 1 套：换色 + 布料调色 + 季节粒子' },
      { id: 'skinpack_legend', kind: 'skin', name: '传说皮肤包', emoji: '👑', price: 1000, desc: '4 位法师各 1 套：传说外观 + 称号 + 小传 + 结算描边' },
      { id: 'skinpack_collector', kind: 'skin', name: '典藏皮肤包', emoji: '💎', price: 1600, desc: '4 位法师各 1 套：金色名字 + 专属施法特效 + 结算徽记' },
    ];
    const label = { fire_mage: '火焰', ice_witch: '冰霜', nature_druid: '自然', shadow_warlock: '暗影' };
    const tiers = [
      ['basic', '初阶技能包', '🧩', 350, '4 个普通技能（每局带 1 个）'],
      ['high', '高阶技能包', '🌟', 550, '3 个强化技能'],
      ['ultimate', '奥义技能包', '💥', 450, '1 个终极奥义'],
    ];
    for (const mage of MAGE_ORDER) for (const t of tiers) {
      list.push({ id: 'skillpack_' + mage + '_' + t[0], kind: 'skill', mage: mage, tier: t[0], name: label[mage] + '·' + t[1], emoji: t[2], price: t[3], desc: t[4] });
    }
    return list;
  })();
  function goodOwned(m, g) {
    if (!g) return false;
    if (g.kind === 'event') return !!m.evpack_big;
    if (g.kind === 'skin') return (m.skinpacks || []).indexOf(g.id) >= 0;
    if (g.kind === 'skill') return (m.skillpacks || []).indexOf(g.id) >= 0;
    return false;
  }
  function dustOwnedCount() { const m = meta(); let n = 0; for (const g of DUST_GOODS) if (goodOwned(m, g)) n++; return n; }
  /* 星尘扣费统一入口：够才扣、立刻落盘、返回是否成功 */
  function spendDust(n) {
    const m = meta(); const v = Math.max(0, Math.round(n || 0));
    if (!(v > 0) || (m.dust || 0) < v) return false;
    m.dust -= v; saveMeta(); return true;
  }
  function buyGood(id) {
    const g = DUST_GOODS.filter(x => x.id === id)[0]; if (!g) return false;
    const m = meta(); if (goodOwned(m, g)) return false;
    if (!spendDust(g.price)) return false;
    if (g.kind === 'event') m.evpack_big = 1;
    else if (g.kind === 'skin') m.skinpacks.push(g.id);
    else if (g.kind === 'skill') m.skillpacks.push(g.id);
    saveMeta(); return true;
  }
  /* 奇遇池过滤：带 pack 标记的事件，只有买了对应扩充包才进来 */
  function eventAvail(e) { return !e || !e.pack || !!meta()['evpack_' + e.pack]; }

  /* ============================================================
   * 3) 规则：词条生效器 / 路线 / 数值
   * ============================================================ */
  let host = null;                 // main.js 交给我们的"手"（出怪、掉卡、结束…）
  const unknown = [];              // 记录遇到过的陌生词条，给自检脚本看
  const S = { act: 1, step: 0, map: null, room: null, plan: null, gold: 0, up: {}, cards: [], queued: [], usedEvents: [], actsCleared: 0, screen: null };

  function ctx() { return { mage: host.mage(), queueCard: (tier) => { S.queued.push(tier || 1); } }; }

  function applyEffects(list, c) {
    for (const fx of (list || [])) {
      const def = EFFECTS[fx.t];
      if (!def) { if (unknown.indexOf(fx.t) < 0) unknown.push(fx.t); console.warn('[rooms] 不认识的词条，已忽略：' + fx.t); continue; }
      def.apply(c, fx.v == null ? 1 : fx.v, fx);
    }
  }
  function addGold(n) { S.gold = Math.max(0, S.gold + Math.round(n || 0)); }
  function isUnlocked(card) { const m = meta(); return card.unlock.type === 'free' || m.cards.indexOf(card.id) >= 0; }
  function cardPool(mageSprite) { return CARDS.filter(c => isUnlocked(c) && (!c.mage || c.mage === mageSprite) && fxUsable(c.fx)); }
  function mageUnlocked(sprite) { return MAGE_ORDER.indexOf(sprite) <= Math.min(MAGE_ORDER.length - 1, meta().wins || 0); }
  function mageName(sprite) {
    const t = (window.Ent && window.Ent.MAGE_TYPES || []).filter(m => m.sprite === sprite)[0];
    return t ? t.name : sprite;
  }

  /* 路线：每幕 3 步 + Boss。规则保证"恰好 2 步打架、1 步不打架"，所以一局怎么选都打得到 15 分钟。 */
  function pickFree(act, exclude) {
    const pool = act === 1 ? ['chest', 'shop'] : ['shop', 'chest', 'event'];
    const cand = pool.filter(t => t !== exclude);
    return cand[Math.floor(Math.random() * cand.length)];
  }
  function buildMap(act) {
    const freeAt = act === 1 ? 1 : Math.floor(Math.random() * 3);
    /* 12-22 路线变体：偶尔（28%）把这一步非战斗房摆成三选一（宝箱/商店/奇遇，第一幕也能遇一次奇遇），
       其余照旧是 2 选 1；无论哪种，仍是"恰好 2 步打架 + 1 步不打架" */
    const FREE_POOL = ['chest', 'shop', 'event'];
    const steps = [];
    for (let i = 0; i < 3; i++) {
      if (i === freeAt) {
        if (Math.random() < 0.28) steps.push(FREE_POOL.slice());
        else { const a = pickFree(act, null); steps.push([a, pickFree(act, a)]); }
      } else steps.push(['battle', 'elite']);
    }
    return steps;
  }
  /* 是不是本幕最后一场战斗房：后面步骤里已经没有战斗房了（第 3 步是宝箱/商店/奇遇时，看前面那一步） */
  function isLastCombatStep() {
    const map = S.map;
    if (!map || S.step == null) return false;
    for (let i = S.step + 1; i < map.length; i++) {
      const st = map[i] || [];
      if (st.some(t => ROOM_TYPES[t] && ROOM_TYPES[t].战斗)) return false;
    }
    return true;
  }
  function roomPlan(act, spec) {
    const base = host.actPlan(act);
    const a = meta().asc || 0;
    const p = {
      interval: base.interval * (TUNE.房间出怪系数[act - 1] || 1) * (1 - TUNE.进阶间隔 * a),
      jitter: base.jitter,
      cap: TUNE.房间同屏上限[act - 1] || base.cap,
      elite: (base.elite || 0) + TUNE.进阶精英 * a,
      /* 波次制：本房总怪数固定，时长=刷完+清场，不再看 98 秒 */
      total: TUNE.房间总怪数[act - 1] || 12,
    };
    if (spec.精英) { p.interval *= TUNE.精英房间间隔; p.elite = Math.max(p.elite, TUNE.精英房间精英率[act - 1] || 0.35); p.total += TUNE.精英额外怪; }
    if (spec.boss) p.total = TUNE.Boss房小怪;
    return p;
  }
  /* 出怪间隔：main.js 的 herInterval 按"答对约 1.2 题出 1 只"给出手速建议值。
     房间制只做边界收口：快答不快过设计间隔的 0.2 倍、慢答不慢过 1.15 倍。
     原来两头都压在 0.85~1.05，等于把 herInterval 的手速跟随废掉了——
     题目一简单、答得飞快，怪还是按固定节奏来，孩子答完只能干等。现在放开快答这一头。 */
  function spawnGap(plan) {
    const her = host.herInterval(plan);
    return Math.max(plan.interval * TUNE.快答加密, Math.min(plan.interval * TUNE.慢答放宽, her));
  }
  /* 漏一只扣多少城防：房间制按幕递增，Boss 漏进城是大出血 */
  function leakDamage(isBoss, isMini) {
    const mg = host.mage ? host.mage() : null;
    const mult = (mg && mg.leakMult) || 1;   /* "贪财"这类卡的代价：漏怪更疼 */
    if (isBoss) return Math.round(TUNE.Boss漏怪伤害 * mult);
    if (isMini) return Math.round(TUNE.小王漏怪伤害 * mult);
    const a = Math.max(1, Math.min(TUNE.漏怪伤害.length, S.act || 1));
    return Math.round(TUNE.漏怪伤害[a - 1] * mult);
  }
  function dustFor(win, actsCleared, kills, asc) {
    const d = actsCleared * TUNE.星尘每幕 + Math.round(kills / 5) * TUNE.星尘每五杀 + (win ? TUNE.星尘通关 : 0);
    return Math.round(d * (1 + TUNE.进阶星尘 * (asc || 0)));
  }
  function fmt(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return m + ':' + String(s).padStart(2, '0'); }

  /* ============================================================
   * 4) 房间状态机
   * ============================================================ */
  function beginRun() {
    const m = meta();
    S.act = 1; S.step = 0; S.cards = []; S.queued = []; S.usedEvents = []; S.actsCleared = 0; S.room = null; S.miniAct = 0;
    S.gold = 0; S.goldSpentAct = 0;
    S.up = {};                      /* 局内升级每局从 0 开始：通关或失败后再开一局就没了 */
    host.setSpeedMult(1 + TUNE.进阶速度 * (m.asc || 0));
    S.map = buildMap(1);
    if (window.SceneStory) SceneStory.onRunStart();   /* 会话框：新一局重置开场标记 */
    openCamp();
  }

  function enterRoom(type) {
    const spec = ROOM_TYPES[type];
    if (!spec) return;
    closeScreen();
    restoreRoomBuffs();               // 上一间房的临场强化清零（12-07：临场只管本房间）
    const isCombat = !!spec.战斗 && !spec.boss;
    S.room = { type: type, spec: spec, t: 0, spawn: 0.1, spawned: 0, state: 'run', bossOut: false, shop: null, event: null, pickTaken: 0, pickHit: {}, correct: 0, wrong: 0, firstWrong: 0,
      miniOut: false,
      miniAt: spec.精英 ? TUNE.小王进房进度 : TUNE.小王尾房进度,
      miniEligible: isCombat && (!!spec.精英 || isLastCombatStep()) };
    removePick();
    if (spec.boss && host && host.eggBossEnter) host.eggBossEnter();
    if (spec.战斗) {
      snapRoomBuffs();                // 本房间的临场强化从这儿的底子起算
      S.plan = roomPlan(S.act, spec);
      const mg = host.mage();
      if (mg.firstShot) mg.charged = (mg.charged || 0) + 1;   // "先手"卡：每间房第一只怪进场先挨一发
      /* Boss 房进门就出 Boss，Boss 自己的警告浮字已经占了这个位置，再叠一句"开始"会糊成一团 */
      if (!spec.boss) host.floatText(spec.图标 + ' ' + spec.名 + ' 开始！', '#ffd166');
      if (spec.boss && TUNE.Boss前奏 > 0) host.floatText(TUNE.Boss前奏 + ' 秒后 Boss 进场', '#ff9f9f');
    } else if (type === 'chest') {
      S.room.state = 'chest';
      const g = (window.Ent && window.Ent.GEO) || { W: 1280, H: 800 };
      host.placeChest(Math.round(g.W / 2), Math.round(g.H * 0.42));
      host.floatText('点宝箱答题！', '#ffd166');
    } else if (type === 'shop') { openShop(); }
    else if (type === 'event') { openEvent(); }
    /* 会话框（一期）：按季节×幕×第几步的底景句 + 房型句（奇遇按事件 id）出一段旁白 + 老人/守夜人短句 */
    if (window.SceneStory) SceneStory.onEnterRoom(type, { act: S.act, step: S.step, eventId: (S.room && S.room.event && S.room.event.ev && S.room.event.ev.id) || null });
  }

  function update(dt) {
    const r = S.room;
    if (!r || r.state !== 'run' || !r.spec.战斗) return;
    r.t += dt;
    const plan = S.plan;
    /* 12-19 下午「杀一只补一只」：刷固定 total 只，同屏上限 3/2/2；
       有空位时每 补怪间隔(1.0s) 只补 1 只，场上清空 0.15s 内必补，满员 0.15s 轮询等空位。
       时长完全由清怪速度决定，既不会堆一片怪，也绝不空屏超过 1 秒。 */
    r.spawn -= dt;
    if (r.spawn <= 0) {
      const bossDone = r.spec.boss && host.bossResolved();
      if (bossDone || r.spawned >= plan.total) {
        r.spawn = 0.5;   /* 刷完/Boss已了结：低频轮询，结束判定在下面 */
      } else {
        const alive = host.mobCount();
        if (alive < plan.cap) {
          host.spawnEnemy(plan); r.spawned++;
          r.spawn = TUNE.补怪间隔;
        } else r.spawn = TUNE.空屏兜底;   /* 满员，短轮询等空位 */
      }
    } else if (r.spawned < plan.total && !(r.spec.boss && r.bossOut) && r.spawn > TUNE.空屏兜底 && host.mobCount() === 0) {
      /* 空屏兜底：刚清空、下一只还没到点 → 最多再等 0.15s */
      r.spawn = TUNE.空屏兜底;
    }
    if (r.spec.boss && !r.bossOut && r.t >= TUNE.Boss前奏) { r.bossOut = true; host.spawnBoss(); }
    /* 幕中小王：按刷怪进度触发（房间时长不再固定，不能再用时间比例） */
    if (r.miniEligible && !r.miniOut && S.miniAct !== S.act && r.spawned >= plan.total * r.miniAt) {
      r.miniOut = true;
      if (host.spawnMiniBoss) { const got = host.spawnMiniBoss(S.act); if (got) S.miniAct = S.act; }
    }
    const over = r.spec.boss
      ? (r.bossOut && host.bossResolved() && host.aliveCount() === 0)
      : (r.spawned >= plan.total && host.aliveCount() === 0);
    if (over) finishCombat(r);
  }

  /* 调试：手机上把当前战斗房的计时直接推到结束。
     走正常 finishCombat 流程，结算/下一关的验证和真实打完一模一样。 */
  function skipRoomTimer() {
    const r = S.room;
    if (!r || r.state !== 'run' || !r.spec.战斗) return false;
    if (S.plan) r.spawned = S.plan.total;   /* 按总怪数：直接标记刷完，forceFinishRoom 清场后结束判定成立 */
    r.t = Math.max(r.t, (r.spec.时长 || 0) + 0.01);
    if (r.spec.boss) r.bossOut = true;
    host.forceFinishRoom();
    return true;
  }

  function finishCombat(r) {
    restoreRoomBuffs();               // 出房间，临场强化（含箭种升档）清零
    removePick();                     // 没挑完的临场强化跟着房间一起结束
    /* 金币 = 清空奖励 + 答对题数 × 每题金币（封顶）。
       正确率按"首答正确率"算：一题错两次再答对，只算这一题首答错，
       不会因为重试把正确率拉到三成——那才不像孩子真实的水平。 */
    const per = r.spec.每题金币 || 0;
    const cap = r.spec.金币封顶 || 0;
    const answered = r.correct || 0;                       // 最终答对的题数
    const firstRight = Math.max(0, answered - (r.firstWrong || 0));
    const acc = answered ? firstRight / answered : 1;
    const enough = answered >= TUNE.统计最少题数;
    let g = per ? (r.spec.清空奖励 || 0) + answered * per : (r.spec.金币 || 0);
    if (per && cap) g = Math.min(g, cap + (r.spec.清空奖励 || 0));
    const lowAcc = per > 0 && enough && acc < TUNE.金币减半正确率;
    if (lowAcc) g = Math.round(g / 2);
    addGold(g);
    let msg = '房间清空！+' + g + ' 金币';
    if (lowAcc) msg += '（首答正确率 ' + Math.round(acc * 100) + '%，金币减半）';
    if (r.spec.回血) {
      const mg = host.mage();
      const before = mg.hp;
      mg.hp = Math.min(mg.maxHp, mg.hp + r.spec.回血);
      const real = Math.round(mg.hp - before);
      if (real > 0) msg += ' · +' + real + ' 城防';
    }
    host.floatText(msg, '#58d68d');
    /* 整幕打完（Boss 被击杀且没漏进城）：通知 main.js 结算整幕类彩蛋（铁壁/城墙探头/素手行者） */
    if (r.spec.boss && host.eggActCleared && host.bossResolved && host.bossResolved() && !(host.bossLeaked && host.bossLeaked())) host.eggActCleared();
    /* 会话框故事：记下本幕 Boss 是谁、有没有打赢（Boss 残影放到回地图/结算时再播，不打断挑卡） */
    if (r.spec.boss && window.SceneStory) SceneStory.onBossEnd(S.act, {
      kind: host.bossKind ? host.bossKind() : null,
      killed: !!(host.bossResolved && host.bossResolved()) && !(host.bossLeaked && host.bossLeaked()),
    });
    if (!r.spec.奖励) { advance(); return; }   // 普通房：拿金币直接回地图，不弹选卡
    /* 首答正确率 ≥ 门槛（且答够题数）：三选一变成四选二，挑两张 */
    const twoCards = enough && acc >= TUNE.多拿卡正确率;
    r.state = 'reward';
    host.dropReward({
      big: r.spec.奖励 === 'cardBig',
      want: twoCards ? 4 : 3,
      picks: twoCards ? 2 : 1,
      title: (r.spec.boss ? 'Boss 倒下了！' : (r.spec.名 + '结束 · ')) +
        (twoCards ? '首答正确率 ' + Math.round(acc * 100) + '%' : '挑一张卡'),
    });
  }

  /* 往前走一步：3 步走完打 Boss；Boss 打完进下一幕或通关 */
  function advance() {
    S.room = null; removePick();
    if (S.step < 3) { S.step++; openMap(); return; }
    S.actsCleared = S.act;
    if (S.act >= host.actCount()) { host.endGame(true); return; }
    S.act++; S.step = 0; S.goldSpentAct = 0;
    host.enterAct(S.act);
    S.map = buildMap(S.act);
    openMap();
  }

  /* ---- 存档：暂停时把这一局的房间进度压成纯数据，刷新后可恢复 ---- */
  function snapshot() {
    return {
      act: S.act, step: S.step, gold: S.gold,
      up: JSON.parse(JSON.stringify(S.up || {})),
      cards: (S.cards || []).slice(),
      queued: (S.queued || []).slice(),
      usedEvents: (S.usedEvents || []).slice(),
      actsCleared: S.actsCleared || 0,
      miniAct: S.miniAct || 0,
      map: S.map ? S.map.map(st => st.slice()) : null,
      roomType: S.room ? S.room.type : null,
      roomState: S.room ? S.room.state : null,
      screen: S.screen || null,
    };
  }
  /* 恢复：战斗房从这一间重开（怪重新出，金币/卡/血量都保留），非战斗界面回到地图/营地 */
  function restore(snap) {
    if (!snap) return false;
    S.act = Math.max(1, snap.act || 1);
    S.step = Math.max(0, Math.min(3, snap.step || 0));
    S.gold = snap.gold || 0; S.goldSpentAct = 0;
    S.up = snap.up || {};
    S.cards = snap.cards || [];
    S.queued = snap.queued || [];
    S.usedEvents = snap.usedEvents || [];
    S.actsCleared = snap.actsCleared || 0;
    S.miniAct = snap.miniAct || 0;
    S.map = (snap.map && snap.map.length === 3) ? snap.map : buildMap(S.act);
    S.room = null; S.plan = null;
    host.setSpeedMult(1 + TUNE.进阶速度 * (meta().asc || 0));
    const t = snap.roomType;
    if (t && ROOM_TYPES[t] && ROOM_TYPES[t].战斗) enterRoom(t);
    else if (snap.screen === 'camp') openCamp();
    else openMap();
    return true;
  }

  /* ---- main.js 回调 ---- */
  function onRewardTaken() { if (S.room && S.room.state === 'reward') advance(); }
  /* 答题表现计数：金币和卡牌都按这个结算（见 finishCombat）。
     firstWrong 只记"这道题第一次就答错"的次数，重试不再叠加，正确率才符合真实水平。 */
  function onCorrect() { const r = S.room; if (r && r.state === 'run') r.correct = (r.correct || 0) + 1; }
  function onFirstWrong() { const r = S.room; if (r && r.state === 'run') r.firstWrong = (r.firstWrong || 0) + 1; }
  function onWrong() { const r = S.room; if (r && r.state === 'run') r.wrong = (r.wrong || 0) + 1; }

  function onChestClosed(correct) {
    const r = S.room;
    if (!r || r.type !== 'chest' || r.state !== 'chest') return;   /* 战斗里随机掉的宝箱不算房间 */
    if (correct) {
      /* 12-07 真页面调参：卡只出自精英房/Boss 房（任务要求），宝箱答对改给金币 */
      addGold(15); host.floatText('宝箱打开！+15 金币', '#ffd166');
      r.state = 'reward';
      advance();
    } else {
      addGold(3); host.floatText('宝箱溜走了…… +3 金币', '#ff9f9f');
      advance();
    }
  }

  function onLevelUp(level) {
    addGold(TUNE.升级金币);
    const mg = host.mage();
    mg.hp = Math.min(mg.maxHp, mg.hp + TUNE.升级回血);
    host.floatText('⬆️ 升级! Lv.' + level + '  +' + TUNE.升级金币 + ' 金币', '#ffd166');
    host.sfx('correct');
  }

  function onKill(e) {
    const mg = host.mage();
    const base = (e.isBoss ? TUNE.Boss金币 : e.miniBoss ? TUNE.小王金币 : e.elite ? TUNE.精英金币 : TUNE.击杀金币) + (mg.goldBonus || 0);
    const mult = (window.ChestEffects && window.ChestEffects.getGoldMult) ? window.ChestEffects.getGoldMult() : 1;
    addGold(base * mult);
  }

  function onRunEnd(win) {
    const m = meta();
    const acts = win ? host.actCount() : Math.max(0, S.act - 1);
    const dust = dustFor(win, acts, host.kills(), m.asc || 0);
    const unlocks = [];
    const before = m.wins || 0;
    m.dust += dust; m.runs = (m.runs || 0) + 1;
    if (win) {
      m.wins = before + 1;
      const next = Math.min(ASC_INFO.length - 1, (m.asc || 0) + 1);
      if ((m.ascMax || 0) < next && (m.ascMax || 0) === (m.asc || 0)) { m.ascMax = next; unlocks.push('新难度：' + ASC_INFO[next].名); }
      const sp = MAGE_ORDER[Math.min(MAGE_ORDER.length - 1, m.wins)];
      if (m.wins > before && sp && !mageUnlockedBefore(before, sp)) unlocks.push('新法师：' + mageName(sp));
    }
    saveMeta();
    /* 结算页要报"这局买了几级、还剩多少金币"——钱是逼着取舍的，不报出来孩子不知道自己漏了什么 */
    const bought = UPGRADES.filter(u => (S.up[u.id] || 0) > 0);
    const spent = UPGRADES.reduce((s, u) => { let c = 0; for (let i = 0; i < (S.up[u.id] || 0); i++) c += u.价格[i]; return s + c; }, 0);
    const upgLine = bought.length
      ? '⬆️ 本局升级：' + bought.map(u => u.简称 + ' ' + S.up[u.id] + ' 级').join(' · ') + '（花了 ' + spent + '）· 还剩 💰 ' + S.gold
      : '⬆️ 本局一次升级都没买 · 还剩 💰 ' + S.gold;
    return { dust: dust, dustTotal: m.dust, unlocks: unlocks, upgLine: upgLine, upgSpent: spent, goldLeft: S.gold };
  }
  function mageUnlockedBefore(wins, sprite) { return MAGE_ORDER.indexOf(sprite) <= Math.min(MAGE_ORDER.length - 1, wins); }

  function applyCard(card) {
    if (!card || !card.fx) return;
    applyEffects(card.fx, ctx());
    S.cards.push(card.id);
  }

  function ribbon() {
    const bits = ['🚩 第' + S.act + '/' + host.actCount() + '幕 · ' + (S.step < 3 ? '第' + (S.step + 1) + '/3 步' : 'Boss 战')];
    const r = S.room;
    if (r) {
      if (r.spec.boss) {
        if (!r.bossOut && TUNE.Boss前奏 > 0) bits.push('👑 Boss ' + Math.max(0, Math.ceil(TUNE.Boss前奏 - r.t)) + 's 后进场');
        else bits.push(host.bossResolved() ? '✅ Boss 已倒' : '⚔️ Boss 战中');
      } else if (r.spec.战斗) {
        /* 12-19 波次制：显示刷怪进度而非倒计时（时长由怪数决定，不再有固定秒数） */
        const total = S.plan && S.plan.total || 0;
        const left = Math.max(0, total - (r.spawned || 0));
        bits.push(r.spec.图标 + ' ' + r.spec.名 + (total ? (left > 0 ? ' 怪 ' + (r.spawned || 0) + '/' + total : ' 清场中') : ''));
      } else bits.push(r.spec.图标 + ' ' + r.spec.名);
    }
    /* 上膛/蓄力由 main.js 的 drawActRibbon 统一画（两种模式一样），这里别再重复一条 */
    return { bits: bits, sub: '本局 ' + fmt(host.now()) };
  }

  /* ============================================================
   * 5) 画面：营地 / 地图 / 商店 / 奇遇（都往 #room-screen 里填）
   * ============================================================ */
  function $(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }

  function openScreen(name, html) {
    const sc = $('room-screen'), box = $('room-box');
    if (!sc || !box) return;
    box.innerHTML = html;
    sc.classList.remove('hidden');
    S.screen = name;
  }
  function closeScreen() {
    const sc = $('room-screen');
    if (sc) sc.classList.add('hidden');
    if (typeof document !== 'undefined' && document.body.classList.contains('room-event')) {
      document.body.classList.remove('room-event');
      if (window.Game3D && Game3D.exitEventScene) Game3D.exitEventScene();
    }
    S.screen = null;
    if (window.SceneStory) SceneStory.onCloseScreen();   /* 会话框：界面收起时一起收掉 */
  }
  /* 12-19 奇遇房 3D 特写：进房推近布景、关房平滑回战场；Game3D 未激活时调用自动忽略 */
  function eventSceneEnter(id) {
    if (typeof document !== 'undefined') document.body.classList.add('room-event');
    if (window.Game3D && Game3D.enterEventScene) Game3D.enterEventScene(id);
  }
  function isBlocked() { return S.screen !== null; }

  function ownedChips() {
    if (!S.cards.length) return '<span class="rs-none">还没有卡</span>';
    const count = {};
    for (const id of S.cards) count[id] = (count[id] || 0) + 1;
    return Object.keys(count).map(id => {
      const c = CARDS.filter(x => x.id === id)[0];
      return '<span class="rs-chip" title="' + esc(c ? c.name : id) + '">' + (c ? c.emoji : '?') + (count[id] > 1 ? ' ×' + count[id] : '') + '</span>';
    }).join('');
  }
  function headHtml(title, sub) {
    const mg = host ? host.mage() : { hp: 0, maxHp: 0 };
    return '<div class="rs-head"><div><div class="rs-title">' + title + '</div><div class="rs-sub">' + sub + '</div></div>' +
      '<div class="rs-right"><span class="rs-pill">' + (window.Icons ? Icons.html('coins', 15) : '💰') + ' ' + S.gold + '</span><span class="rs-pill">' + (window.Icons ? Icons.html('castle', 15) : '🏰') + ' ' + Math.ceil(mg.hp) + '/' + mg.maxHp + '</span></div></div>';
  }

  /* ---- 营地：选法师、选难度、花星尘 ---- */
  function openCamp() {
    const m = meta();
    const dust = m.dust || 0;
    /* 12-07 他提：全新开局不该摆一屏灰按钮。
       所以只摆"现在真能选 / 真能买"的东西，其余用最底下的一行小字预告。 */
    const openMages = MAGE_ORDER.filter(sp => mageUnlocked(sp));
    const mages = openMages.map(sp => {
      const on = m.mage === sp;
      return '<button class="rs-pick' + (on ? ' on' : '') + '" data-act="mage" data-i="' + sp + '">' +
        '<b>' + esc(mageName(sp)) + '</b><small>' + esc(MAGE_TRAIT[sp]) + '</small></button>';
    }).join('');
    const nextMage = MAGE_ORDER[openMages.length];   // 下一个要解锁的（没有就是 undefined）

    const openAsc = ASC_INFO.filter((a, i) => i <= (m.ascMax || 0));
    const ascs = openAsc.map((a, i) => {
      const on = (m.asc || 0) === i;
      return '<button class="rs-pick' + (on ? ' on' : '') + '" data-act="asc" data-i="' + i + '">' +
        '<b>' + esc(a.名) + '</b><small>' + esc(a.说明) + '</small></button>';
    }).join('');

    /* 星尘现在只用来解锁新卡（永久升级已经改成局内用金币买了） */
    const lockedCards = CARDS.filter(c => c.unlock.type === 'dust' && !isUnlocked(c));
    const showUnlock = lockedCards.some(c => dust >= c.unlock.cost);
    const locked = lockedCards.map(c =>
      '<button class="rs-buy" data-act="unlock" data-i="' + c.id + '"' + (dust < c.unlock.cost ? ' disabled' : '') + '>' +
      '<span class="rs-em">' + emojiIcon(c.emoji, 30) + '</span><span class="rs-bt"><b>' + esc(c.name) + '</b><small>' + esc(c.desc) + '</small></span>' +
      '<span class="rs-cost">' + ic('sparkle', 13, '✨') + ' ' + c.unlock.cost + '</span></button>').join('');

    const right = showUnlock ? '<div class="rs-h2">解锁新卡（进卡池）</div><div class="rs-buygrid">' + locked + '</div>' : '';

    /* 还没解锁 / 还买不起的，用一行小字说清楚，别用按钮占地方 */
    let foot = '';
    if (!m.runs && !dust) {
      foot = '打完第一局回来，这里会多出新法师、新难度，和能用星尘解锁的新卡。';
    } else {
      const bits = [];
      if (nextMage) bits.push('赢 ' + MAGE_ORDER.indexOf(nextMage) + ' 次解锁「' + esc(mageName(nextMage)) + '」');
      if (openAsc.length < ASC_INFO.length) bits.push('打赢上一档开更高难度');
      if (!right) {
        const need = lockedCards.map(c => c.unlock.cost);
        if (need.length) bits.push('星尘攒到 ' + Math.min.apply(null, need) + ' 就能解锁新卡');
        const left = DUST_GOODS.length - dustOwnedCount();
        if (left > 0) bits.push('星尘工坊还有 ' + left + ' 件可解锁');
      }
      foot = bits.join(' · ');
    }

    openScreen('camp',
      '<div class="rs-camp' + (right ? '' : ' one') + '">' +
        '<div class="rs-col">' +
          '<div class="rs-h">' + ic('home', 20, '🏕') + ' 营地</div>' +
          '<div class="rs-note">' + ic('sparkle', 14, '✨') + ' 星尘 <b>' + dust + '</b> · 打过 ' + (m.runs || 0) + ' 局 · 赢过 ' + (m.wins || 0) + ' 次</div>' +
          '<div class="rs-h2">' + (openMages.length > 1 ? '选一个法师' : '法师') + '</div><div class="rs-grid' + (openMages.length > 1 ? '' : ' one') + '">' + mages + '</div>' +
          (openAsc.length > 1 ? '<div class="rs-h2">难度</div><div class="rs-grid">' + ascs + '</div>' : '') +
          '<button class="rs-eggbtn" data-act="eggs">📖 彩蛋图鉴 · 已点亮 ' + EGG_CATALOG.filter(x => !x.soon && (m['egg_' + x.id] || 0) > 0).length + '/' + EGG_CATALOG.filter(x => !x.soon).length + '</button>' +
          (window.SceneStory && SceneStory.loreList ? '<button class="rs-eggbtn" data-act="lore">📜 旧城残影 · 已记下 ' + SceneStory.loreCount() + '/' + SceneStory.loreList().length + '</button>' : '') +
          '<button class="rs-eggbtn" data-act="workshop">' + ic('sparkle', 15, '✨') + ' 星尘工坊 · 收藏 ' + dustOwnedCount() + '/' + DUST_GOODS.length + '</button>' +
          '<button class="rs-go" data-act="go" data-key="1">' + ic('arrow-right', 18, '🚀') + ' 出发</button>' +
        '</div>' +
        (right ? '<div class="rs-col">' + right + '</div>' : '') +
      '</div>' +
      (foot ? '<div class="rs-foot">' + foot + '</div>' : ''));
  }

  /* ---- 彩蛋图鉴：营地城墙上的 9 块纹章 ---- */
  function openEggs() {
    const m = meta();
    const rows = EGG_CATALOG.map(e => {
      if (e.soon) {
        return '<div class="rs-egg soon"><span class="rs-egg-em">' + e.emoji + '</span><b>？？？</b><small>这块纹章还蒙着布，以后再来看看</small><em>待开启</em></div>';
      }
      const n = m['egg_' + e.id] || 0;
      if (!n) return '<div class="rs-egg"><span class="rs-egg-em">' + e.emoji + '</span><b>？？？</b><small>' + esc(e.线索) + '</small><em>尚未发现</em></div>';
      return '<div class="rs-egg got' + (e.gold ? ' gold' : '') + '"><span class="rs-egg-em">' + e.emoji + '</span><b>' + esc(e.名) + '</b><small>' + esc(e.已) + '</small><em>已点亮 · 触发 ' + n + ' 次</em></div>';
    }).join('');
    const active = EGG_CATALOG.filter(x => !x.soon).length;
    const got = EGG_CATALOG.filter(x => !x.soon && (m['egg_' + x.id] || 0) > 0).length;
    const soonN = EGG_CATALOG.filter(x => x.soon).length;
    openScreen('eggs',
      headHtml('📖 彩蛋图鉴', '城墙上有 ' + EGG_CATALOG.length + ' 块纹章 · 已点亮 ' + got + ' / ' + active + (soonN ? '（还有 ' + soonN + ' 块待以后开启）' : '')) +
      '<div class="rs-eggs">' + rows + '</div>' +
      '<button class="rs-go" data-act="eggback" data-key="1">' + ic('arrow-left', 16, '👈') + ' 回到营地</button>');
  }

  /* ---- 旧城残影：12 个 Boss 战后记下的档案（跨局收集，存在 SceneStory 的 mathguard_story_v1.lore 里） ---- */
  function openLore() {
    if (!window.SceneStory || !SceneStory.loreList) return;
    const list = SceneStory.loreList();
    const got = list.filter(x => x.got).length;
    const rows = list.map(x => {
      if (!x.got) return '<div class="rs-egg"><span class="rs-egg-em">🌫️</span><b>？？？</b><small>在石门后遇见它，才看得清它留在旧城里的样子</small><em>尚未看清</em></div>';
      return '<div class="rs-egg got"><span class="rs-egg-em">🕯️</span><b>' + esc(x.name) + '</b><small>' + esc(x.archive) + '</small><em>已记下</em></div>';
    }).join('');
    openScreen('lore',
      headHtml('📜 旧城残影', '已记下 ' + got + ' / ' + list.length + ' 个 · 打败石门后的 Boss 会记下它生前的样子') +
      '<div class="rs-eggs lore">' + rows + '</div>' +
      '<button class="rs-go" data-act="loreback" data-key="1">' + ic('arrow-left', 16, '👈') + ' 回到营地</button>');
  }

  /* ---- ✨ 星尘工坊（12-23）：奇遇扩充包 / 皮肤包 / 法师技能包，17 件合计 10,000 ---- */
  function openWorkshop() {
    const m = meta(); const dust = m.dust || 0; const owned = dustOwnedCount();
    const goodCard = (g) => {
      const has = goodOwned(m, g);
      return '<button class="rs-buy" data-act="buygood" data-i="' + g.id + '"' + (has || dust < g.price ? ' disabled' : '') + '>' +
        '<span class="rs-em">' + emojiIcon(g.emoji, 30) + '</span><span class="rs-bt"><b>' + esc(g.name) + '</b><small>' + esc(g.desc) + '</small></span>' +
        '<span class="rs-cost">' + (has ? '已拥有' : (ic('sparkle', 13, '✨') + ' ' + g.price)) + '</span></button>';
    };
    const evCard = DUST_GOODS.filter(g => g.kind === 'event').map(goodCard).join('');
    const skinCards = DUST_GOODS.filter(g => g.kind === 'skin').map(goodCard).join('');
    const skillCards = DUST_GOODS.filter(g => g.kind === 'skill').map(goodCard).join('');

    /* 已购皮肤：按法师装备（每位法师同时穿 1 套；再点一次卸下） */
    let skinEquip = '';
    if (window.DustSkins && Array.isArray(DustSkins.skins) && (m.skinpacks || []).length) {
      const chips = DustSkins.skins.filter(s => (m.skinpacks || []).indexOf(s.pack) >= 0).map(s => {
        const on = ((m.skinOf || {})[s.mage] || '') === s.id;
        return '<button class="rs-pick' + (on ? ' on' : '') + '" data-act="equipskin" data-i="' + esc(s.id) + '">' +
          '<b>' + emojiIcon(s.emoji || '🎨', 18) + ' ' + esc(s.name) + '</b><small>' + esc(mageName(s.mage)) + (on ? ' · 当前穿着' : '') + '</small></button>';
      }).join('');
      if (chips) skinEquip = '<div class="rs-h2">已拥有的皮肤（点一下穿上 / 再点卸下）</div><div class="rs-grid">' + chips + '</div>';
    }

    /* 已购技能包：每位法师每局只能带 1 个技能（再点一次卸下） */
    let skillEquip = '';
    if (window.DustSkills && DustSkills.skills && (m.skillpacks || []).length) {
      const packRows = [];
      for (const sp of (m.skillpacks || [])) {
        const pack = (DustSkills.packs || []).filter(p => p.id === sp)[0];
        if (!pack) continue;
        const chips = (pack.skills || []).map(sid => {
          const s = DustSkills.skills[sid]; if (!s) return '';
          const on = ((m.skillEquip || {})[s.mage] || '') === s.id;
          return '<button class="rs-pick' + (on ? ' on' : '') + '" data-act="equipskill" data-i="' + esc(s.id) + '">' +
            '<b>' + emojiIcon(s.emoji || '🌀', 18) + ' ' + esc(s.name) + '</b><small>' + esc(s.desc || '') + (on ? ' · 当前携带' : '') + '</small></button>';
        }).join('');
        packRows.push('<div class="rs-note">' + esc(pack.name || sp) + '</div><div class="rs-grid">' + chips + '</div>');
      }
      if (packRows.length) skillEquip = '<div class="rs-h2">已拥有的技能（每位法师每局只能带 1 个；再点一次卸下）</div>' + packRows.join('');
    }

    openScreen('workshop',
      headHtml('✨ 星尘工坊', '星尘 ' + dust + ' · 收藏 ' + owned + ' / ' + DUST_GOODS.length + ' 件 · 目标 ' + DUST_TOTAL) +
      '<div class="rs-h2">📜 奇遇扩充包</div><div class="rs-buygrid">' + evCard + '</div>' +
      '<div class="rs-h2">🎨 皮肤包</div><div class="rs-buygrid">' + skinCards + '</div>' + skinEquip +
      '<div class="rs-h2">🌀 法师技能包</div><div class="rs-buygrid">' + skillCards + '</div>' + skillEquip +
      '<button class="rs-go" data-act="workshopback" data-key="1">' + ic('arrow-left', 16, '👈') + ' 回到营地</button>');
  }

  /* ---- 地图：选下一步的房间 ---- */
  function upgAffordable() {
    return UPGRADES.some(u => { const lv = S.up[u.id] || 0; return lv < u.上限 && S.gold >= u.价格[lv]; });
  }
  function openMap() {
    const opts = S.step < 3 ? S.map[S.step] : ['boss'];
    const track = [0, 1, 2, 3].map(i => {
      const done = i < S.step, cur = i === S.step;
      const label = i < 3
        ? S.map[i].map(t => (window.Icons && ROOM_TYPES[t].icon) ? Icons.html(ROOM_TYPES[t].icon, 14) : ROOM_TYPES[t].图标).join(' / ')
        : (window.Icons ? Icons.html('crown', 14) : '👑');
      return '<span class="rs-node' + (done ? ' done' : '') + (cur ? ' cur' : '') + '">' + (i < 3 ? '第' + (i + 1) + '步' : 'Boss') + '<i>' + label + '</i></span>';
    }).join('<span class="rs-arrow">→</span>');
    const cards = opts.map((t, i) => {
      const s = ROOM_TYPES[t];
      /* 12-08 起战斗房金币改成"清空奖励 + 答对题数 × 每题金币（封顶）"，
         spec 上不再有 金币 字段；这里按新规则拼文案，别再直接读 s.金币 拼出 +undefined 金币 */
      const perGold = s.每题金币 || 0;
      let goldBrief = '';
      if (perGold) {
        goldBrief = '每题 +' + perGold + ' 金币' + (s.金币封顶 ? '（封顶 ' + s.金币封顶 + '）' : '') + (s.清空奖励 ? ' · 清空再 +' + s.清空奖励 : '');
      } else if (s.金币) {
        goldBrief = '+' + s.金币 + ' 金币';
      }
      const reward = s.奖励 === 'cardBig' ? '好卡三选一' : (s.奖励 === 'card' ? '卡三选一' : (t === 'battle' ? goldBrief : (t === 'chest' ? '答对拿好卡' : (t === 'shop' ? '买卡 / 修墙' : '两个选择'))));
      return '<button class="rs-card" data-act="pick" data-i="' + i + '" data-key="' + (i + 1) + '">' +
        '<span class="rs-cem">' + (window.Icons ? Icons.html(s.icon || 'sword', 30) : s.图标) + '</span><b>' + esc(s.名) + '</b><small>' + esc(s.说明) + '</small>' +
        '<em>' + reward + (t !== 'battle' && s.金币 ? ' · +' + s.金币 + ' 金币' : '') + '</em><span class="rs-key">' + (i + 1) + '</span></button>';
    }).join('');
    const can = upgAffordable();
    /* 三选一时 3 号键已经给了第三张房间卡，升级按钮就不再挂 data-key / 快捷键提示，免得按 3 误选房间 */
    const upgKey = opts.length === 3 ? null : '3';
    openScreen('map',
      headHtml(esc(host.actName(S.act)), (S.step < 3 ? '第 ' + (S.step + 1) + ' / 3 步：选一个房间' : '最后一战')) +
      '<div class="rs-track">' + track + '</div>' +
      '<div class="rs-opts' + (opts.length === 1 ? ' one' : (opts.length === 3 ? ' three' : '')) + '">' + cards + '</div>' +
      '<button class="rs-upg' + (can ? ' can' : '') + '" data-act="upgopen"' + (upgKey ? ' data-key="' + upgKey + '"' : '') + '>⬆️ 用金币升级' +
        (can ? ' · 现在买得起！' : '') + (upgKey ? '<span class="rs-key">' + upgKey + '</span>' : '') + '</button>' +
      '<div class="rs-owned">本局拿到的卡：' + ownedChips() + '</div>');
    /* 会话框：第一幕出发前的地图页读一段开场（每局一次） */
    if (window.SceneStory) SceneStory.onMap({ act: S.act, step: S.step });
  }

  /* ---- 升级：只能用金币买，这局结束就清零 ---- */
  let upFlash = null;   /* 刚买的那一项：重画时让它闪一下，孩子一眼看得见"买到了" */
  function openUpgrades() {
    const flash = upFlash; upFlash = null;
    const items = UPGRADES.map(u => {
      const lv = S.up[u.id] || 0, max = lv >= u.上限, cost = max ? 0 : u.价格[lv];
      return '<button class="rs-item up' + (flash === u.id ? ' flash' : '') + '" data-act="upg" data-i="' + u.id + '"' + ((max || S.gold < cost) ? ' disabled' : '') + '>' +
        '<span class="rs-cem">' + (window.Icons && u.icon ? Icons.html(u.icon, 34) : u.图标) + '</span><b>' + esc(u.名) + '</b><small>' + esc(u.说明) + ' · 已升 ' + lv + '/' + u.上限 + '</small>' +
        '<em>' + (max ? '已满级' : ic('coins', 13, '💰') + ' ' + cost) + '</em></button>';
    }).join('');
    openScreen('upg',
      headHtml(ic('arrow-up', 17, '⬆️') + ' 升级', '只能用金币买 · 通关或失败后清零') +
      (flash ? '<div class="rs-ok">' + ic('check', 14, '✅') + ' 买好了：' + esc(UPGRADES.filter(x => x.id === flash)[0].名) + '（现在第 ' + S.up[flash] + ' 级）</div>' : '') +
      '<div class="rs-opts three">' + items + '</div>' +
      '<button class="rs-go" data-act="upgback" data-key="1">' + ic('arrow-left', 16, '👈') + ' 回到地图</button>');
  }
  function buyUpgrade(id) {
    const u = UPGRADES.filter(x => x.id === id)[0]; if (!u) return;
    const lv = S.up[id] || 0; if (lv >= u.上限) return;
    const cost = u.价格[lv]; if (S.gold < cost) return;
    addGold(-cost); S.goldSpentAct = (S.goldSpentAct || 0) + cost; S.up[id] = lv + 1;
    applyEffects(u.fx, ctx());
    host.sfx('coin');
    upFlash = id;
    openUpgrades();
  }

  /* ---- 商店 ---- */
  /* 12-20 货架规则（只改内容层）：
     - 条件卡不上架：连锁+1、爆炸范围+25 还没拿到雷链箭/冰爆箭时不卖（和临场强化一样按 live 过滤）；
     - 满血不卖纯回血的东西（卡和城墙服务都算）；
     - 价格读每张卡自己的 shopPrice（卡.售价），没写的按档位兜底；
     - 两项城墙服务都摆出来，不再随机只给 1 项（随机拿掉一项不是取舍，只是运气）。 */
  function onlyHealFx(fxList) { return (fxList || []).length > 0 && fxList.every(fx => fx.t === 'heal'); }
  function shopCardUsable(c) {
    if (!fxUsable(c.fx, true)) return false;
    const mg = (host && host.mage && host.mage()) || {};
    if (onlyHealFx(c.fx) && (mg.hp || 0) >= (mg.maxHp || 0)) return false;
    return true;
  }
  function svcBuyable(s) {
    if (!s || S.gold < s.价) return false;
    const mg = (host && host.mage && host.mage()) || {};
    if (onlyHealFx(s.fx) && (mg.hp || 0) >= (mg.maxHp || 0)) return false;
    return true;
  }
  function openShop() {
    const r = S.room;
    if (!r.shop) {
      const pool = cardPool(host.mage().sprite).filter(shopCardUsable);
      const pick = (tier) => {
        const c = pool.filter(x => x.tier === tier && !r.shop.used.some(u => u.card.id === x.id));
        const from = c.length ? c : pool.filter(x => !r.shop.used.some(u => u.card.id === x.id));
        return from.length ? from[Math.floor(Math.random() * from.length)] : null;
      };
      r.shop = { used: [] };
      for (let t = 1; t <= 3; t++) {
        const c = pick(t);
        if (c) r.shop.used.push({ card: c, price: c.shopPrice || TUNE.商店价[(c.tier || t) - 1], sold: false });
      }
    }
    const items = r.shop.used.map((u, i) =>
      '<button class="rs-item" data-act="buycard" data-i="' + i + '"' + ((u.sold || S.gold < u.price) ? ' disabled' : '') + '>' +
      '<span class="rs-cem">' + u.card.emoji + '</span><b>' + esc(u.card.name) + '</b><small>' + esc(u.card.desc) + '</small>' +
      '<em>' + (u.sold ? '已卖完' : ic('coins', 13, '💰') + ' ' + u.price) + '</em></button>').join('');
    const svc = SHOP.服务.map((s, si) =>
      '<button class="rs-item svc" data-act="buysvc" data-i="' + si + '"' + (svcBuyable(s) ? '' : ' disabled') + '>' +
      '<span class="rs-cem">' + (window.Icons && s.icon ? Icons.html(s.icon, 34) : s.图标) + '</span><b>' + esc(s.名) + '</b><small>' + esc(s.说明) + '</small><em>' + (window.Icons ? Icons.html('coins', 13) : '💰') + ' ' + s.价 + '</em></button>').join('');
    openScreen('shop',
      headHtml(ic('shop', 17, '🏪') + ' 商店', '钱不够的按钮是灰的 · 买完点"离开商店"') +
      '<div class="rs-opts three">' + items + '</div>' +
      '<div class="rs-opts two">' + svc + '</div>' +
      '<button class="rs-go" data-act="leave" data-key="1">' + ic('arrow-right', 16, '🚪') + ' 离开商店</button>');
  }

  /* ---- 奇遇 ---- */
  function openEvent() {
    const r = S.room;
    if (!r.event) {
      /* 12-23 奇遇扩充包：带 pack 标记的事件只有买了对应扩充包（meta.evpack_<pack>）才进池 */
      const avail = EVENTS.filter(eventAvail);
      const src = avail.length ? avail : EVENTS;
      const pool = src.filter(e => S.usedEvents.indexOf(e.id) < 0);
      const pickFrom = pool.length ? pool : src;
      const ev = pickFrom[Math.floor(Math.random() * pickFrom.length)];
      S.usedEvents.push(ev.id);
      r.event = { ev: ev, chosen: -1, text: '', trial: null };
    }
    const ev = r.event.ev;
    eventSceneEnter(ev.id);
    /* 奇遇小考验（12-23）：和宝箱题不一样——这是和事件绑定的填空题（题面是情境应用题），
       用键盘敲数字作答，两次机会：答对拿加码，答错两次拿保底 */
    if (r.event.chosen < 0 && r.event.trial) {
      const o = ev.options[r.event.trial.optIdx] || {};
      const t = o.trial || {};
      const tr = r.event.trial;
      const hintLine = tr.lastWrong ? '<div class="rs-story rs-trial-hint">💡 ' + esc(t.hint || '再读一遍题，慢慢算。') + '（还有 1 次机会）</div>' : '';
      const msgLine = tr.msg ? '<div class="rs-trial-msg">' + esc(tr.msg) + '</div>' : '';
      openScreen('event',
        headHtml(esc(ev.name), '奇遇 · 小考验') +
        '<div class="rs-story">' + esc(t.q || '') + '</div>' + hintLine + msgLine +
        '<div class="rs-trial-row">' +
          '<input id="trial-input" class="rs-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="在这儿输入答案" value="' + esc(tr.lastVal || '') + '">' +
          (t.unit ? '<span class="rs-unit">' + esc(t.unit) + '</span>' : '') +
          '<button class="rs-go rs-trial-submit" data-act="trialsubmit">交卷（Enter）</button>' +
        '</div>');
      const inp = $('trial-input');
      if (inp) { try { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* 忽略 */ } }
      return;
    }
    if (r.event.chosen < 0) {
      const opts = ev.options.map((o, i) =>
        '<button class="rs-card" data-act="event" data-i="' + i + '" data-key="' + (i + 1) + '"' + ((o.needGold && S.gold < o.needGold) ? ' disabled' : '') + '>' +
        '<b>' + esc(o.label) + '</b><small>' + esc(o.note || '') + '</small>' + (o.needGold ? '<em>需要 ' + o.needGold + ' 金币</em>' : '') +
        '<span class="rs-key">' + (i + 1) + '</span></button>').join('');
      openScreen('event',
        headHtml(esc(ev.name), '奇遇 · 选一个') +
        '<div class="rs-story">' + esc(ev.text) + '</div>' +
        '<div class="rs-opts">' + opts + '</div>');
    } else {
      openScreen('event',
        headHtml(esc(ev.name), '奇遇') +
        '<div class="rs-story">' + esc(r.event.text) + '</div>' +
        '<button class="rs-go" data-act="eventok" data-key="1">继续</button>');
    }
  }
  function applyEventFx(fx) {
    const c = ctx();
    applyEffects((fx || []).filter(f => f.t !== 'card'), c);
    applyEffects((fx || []).filter(f => f.t === 'card'), c);   // card 词条只是排队，等界面关掉再掉卡
  }
  function chooseEvent(i) {
    const r = S.room; if (!r || !r.event || r.event.chosen >= 0 || r.event.trial) return;
    const o = r.event.ev.options[i]; if (!o) return;
    if (o.needGold && S.gold < o.needGold) return;
    /* 带 trial 的选项先不结算：进「小考验」页，答对才拿 fx，两次答错拿 failFx */
    if (o.trial) {
      r.event.trial = { optIdx: i, tries: 0, lastWrong: false, lastVal: '', msg: '' };
      if (host && host.sfx) host.sfx('keyClick');
      openEvent();
      return;
    }
    let text = o.text || '', fx = o.fx || [];
    if (o.branches) {
      let roll = Math.random(), pickd = o.branches[o.branches.length - 1];
      for (const b of o.branches) { if (roll < b.p) { pickd = b; break; } roll -= b.p; }
      text = pickd.text; fx = pickd.fx || [];
    }
    r.event.chosen = i; r.event.text = text;
    applyEventFx(fx);
    host.sfx('coin');
    openEvent();
  }
  /* 奇遇小考验交卷：答对 → 拿选项奖励（fx，含加码）；错 1 次 → 给提示再试；错第 2 次 → 拿保底（failFx） */
  function submitEventTrial() {
    const r = S.room; const ev = r && r.event; const tr = ev && ev.trial;
    if (!tr) return false;
    const o = ev.ev.options[tr.optIdx] || {}; const t = o.trial || {};
    const inp = $('trial-input');
    const raw = String(inp ? inp.value : (tr.lastVal || '')).trim();
    tr.lastVal = raw;
    if (!raw) { tr.msg = '先在框里写一个答案，再交卷。'; openEvent(); return false; }
    const v = Number(raw);
    if (isFinite(v) && Math.abs(v - Number(t.answer)) < 0.001) {
      tr.tries++;
      ev.chosen = tr.optIdx;
      ev.text = t.okText || o.text || '答对了！';
      ev.trial = null;
      applyEventFx(t.fx || o.fx || []);
      if (host && host.sfx) host.sfx('correct');
      openEvent();
      return true;
    }
    tr.tries++;
    if (tr.tries >= 2) {
      ev.chosen = tr.optIdx;
      ev.text = t.failText || '两次都没答对，只能拿保底了。';
      ev.trial = null;
      applyEventFx(t.failFx || []);
      if (host && host.sfx) host.sfx('wrong');
      openEvent();
      return false;
    }
    tr.lastWrong = true;
    tr.msg = '没算对，再读一遍题试试。';
    if (host && host.sfx) host.sfx('wrong');
    openEvent();
    return false;
  }
  function flushQueued() {
    if (!S.queued.length) return false;
    const tier = Math.max.apply(null, S.queued); S.queued = [];
    S.room.state = 'reward';
    host.dropReward({ big: tier >= 2, want: 3, minTier: tier, title: '挑一张卡' });
    return true;
  }

  /* ============================================================
   * 5.5) 战斗中的"到档挑一个强化"（12-07 他定：额外效果一律要她挑，不许自动变强）
   * ------------------------------------------------------------
   * 原来连击到 8/18/32/48 自己换箭种 —— 打久了不用看屏幕就在变强，选择就没了。
   * 现在连击到档弹两张让她挑：一张是升一档箭种，另一张从临场池抽（不同轴）。
   * 挑了就"花掉连击"（连击倍率归零），所以什么时候换是道判断题：
   *   现在换 → 拿到常驻强化，但接下来的连击加成断了；
   *   不换   → 继续攒倍率，可答错一次连击归零，这一档就白到了。
   * 面板不暂停战斗；数字键仍归答题，所以按钮不绑 data-key（绑了会把"1"当选项，答案就输不进去）。
   * ============================================================ */
  let pick = null;

  /* ---- 临场强化只在本房间有效（12-07）----
   * 连击弹窗挑的强化（含箭种升档）跟房间走，进下一间房清零；
   * 血量是资源不是增益，不清（她临场选的"回复城防"出了房也留着）。
   * 实现：进战斗房前把会被临场碰的法师字段拍张快照，出房间写回去。 */
  const ROOM_BUFF_FIELDS = ['atkTier', 'projectiles', 'splashBonus', 'chainBonus', 'slowAura', 'killHeal'];
  let roomBuffSnap = null;
  function snapRoomBuffs() {
    const mg = (host && host.mage && host.mage()) || null;
    if (!mg) return;
    roomBuffSnap = {};
    for (const k of ROOM_BUFF_FIELDS) roomBuffSnap[k] = mg[k];
  }
  function restoreRoomBuffs() {
    if (!roomBuffSnap) return;
    const mg = (host && host.mage && host.mage()) || null;
    if (mg) for (const k of ROOM_BUFF_FIELDS) mg[k] = roomBuffSnap[k];
    roomBuffSnap = null;
  }

  function projCap() { const mg = (host && host.mage && host.mage()) || {}; return TUNE.弹幕上限 + (mg.projCapBonus || 0); }
  function fxUsable(fxList, live) {
    const mg = (host && host.mage && host.mage()) || {};
    for (const fx of (fxList || [])) {
      if (fx.t === 'projectiles' && (mg.projectiles || 1) + fx.v > projCap()) return false;   // 顶格了还出这张就是废卡
      if (fx.t === 'slowAura' && (mg.slowAura || 0) >= 0.3) return false;
      if (fx.t === 'queue' && (mg.queueMax || 1) >= 4) return false;
      if (fx.t === 'flag' && mg[fx.k]) return false;
      if (fx.t === 'atkTier' && (mg.atkTier || 0) >= fx.v) return false;
      /* 12-07 临场池按箭种档位过滤：爆炸范围要冰爆箭（2 档）以上、连锁要雷链箭（3 档）以上，
         箭种没到选了就是空卡。商店/奖励里的常驻卡不过滤 —— 买了留着，升到档就有用。 */
      if (live && fx.t === 'splash' && (mg.atkTier || 0) < 2) return false;
      if (live && fx.t === 'chain' && (mg.atkTier || 0) < 3) return false;
    }
    return true;
  }
  function arrowName(tier) {
    const al = ((window.Ent && Ent.ATK_LEVELS) || [])[tier] || {};
    return { 名: '换成' + (al.name || '更强的箭'), emoji: al.emoji || '🏹', 说明: (al.name || '') + '：' + (al.desc || '') };
  }
  function offerPick(th, free, n) {
    if (pick) return false;
    const want = Math.max(2, n || 2);
    const mg = (host && host.mage && host.mage()) || {};
    const next = Math.max(0, Math.min(4, mg.atkTier || 0)) + 1;
    const opts = [];
    if (next <= 4) {
      const a = arrowName(next);
      opts.push({ id: 'arrow' + next, 名: a.名, emoji: a.emoji, 轴: 'arrow', 说明: a.说明, fx: [{ t: 'atkTier', v: next }] });
    }
    const pool = PICKS.filter(b => fxUsable(b.fx, true));
    while (opts.length < want && pool.length) {
      let pickIdx = -1;
      for (let guard = 0; guard < pool.length * 2; guard++) {
        const k = Math.floor(Math.random() * pool.length);
        if (!opts.some(o => o.轴 === pool[k].轴)) { pickIdx = k; break; }
      }
      if (pickIdx < 0) break;
      const b = pool.splice(pickIdx, 1)[0];
      opts.push(b);
    }
    if (opts.length < 2) return false;
    pick = { opts: opts, at: th, free: !!free };
    drawPick();
    return true;
  }
  function comboTick(combo) {
    const r = S.room;
    if (!r || r.state !== 'run' || !r.spec || !r.spec.战斗 || pick) return;
    if ((r.pickTaken || 0) >= TUNE.临场房间上限) return;
    const hit = r.pickHit || (r.pickHit = {});
    for (let i = 0; i < TUNE.临场触发连击.length; i++) {
      const th = TUNE.临场触发连击[i];
      if (hit[i] || combo < th) continue;
      hit[i] = 1; r.pickTaken = (r.pickTaken || 0) + 1;
      if (offerPick(th)) return;
    }
  }
  function takePick(i) {
    if (!pick) return;
    const b = pick.opts[i]; if (!b) return;
    const free = !!pick.free;
    pick = null; removePick();
    applyEffects(b.fx, ctx());
    if (host) {
      if (!free) host.resetCombo();          // 连击到档的强化要花掉连击；连对奖励的免费强化不用
      host.floatText(b.emoji + ' ' + b.名 + '！' + (free ? '（连对奖励）' : '（连击花掉了）'), '#ffd166');
      host.sfx('correct');
    }
  }
  function drawPick() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('buff-pick');
    if (!el) {
      el = document.createElement('div');
      el.id = 'buff-pick';
      (document.getElementById('game-area') || document.body).appendChild(el);
      el.addEventListener('click', (e) => {
        const b = e.target.closest ? e.target.closest('[data-pick]') : null;
        if (!b || b.disabled) return;
        takePick(Number(b.getAttribute('data-pick')));
      });
    }
    el.className = 'bfp-show';
    el.innerHTML = '<div class="bfp-tip">' + ic('lightning', 14, '⚡') + (pick.free ? ' 连对到 ' + pick.at + '，挑一个强化（战斗不停 · 用鼠标点）' : ' 连击到 ' + pick.at + '，挑一个（战斗不停 · 用鼠标点）') + '</div>' +
      pick.opts.map((b, i) => '<button class="bfp-opt" data-pick="' + i + '"><b>' + emojiIcon(b.emoji, 20) + ' ' + esc(b.名) + '</b><small>' + esc(b.说明) + '</small></button>').join('');
  }
  function removePick() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('buff-pick');
    if (el) { el.className = ''; el.innerHTML = ''; }
  }

  /* ---- 点击 / 键盘 ---- */
  function onClick(e) {
    const b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b || b.disabled) return;
    const act = b.getAttribute('data-act'), i = b.getAttribute('data-i');
    if (host) host.sfx('keyClick');
    if (act === 'go') { closeScreen(); openMap(); }
    else if (act === 'pick') { const opts = S.step < 3 ? S.map[S.step] : ['boss']; enterRoom(opts[Number(i)]); }
    else if (act === 'mage') { const m = meta(); if (!mageUnlocked(i) || m.mage === i) return; m.mage = i; saveMeta(); if (typeof location !== 'undefined') location.reload(); }
    else if (act === 'asc') { const m = meta(), n = Number(i); if (n > (m.ascMax || 0) || m.asc === n) return; m.asc = n; saveMeta(); openCamp(); }
    else if (act === 'unlock') { const m = meta(), c = CARDS.filter(x => x.id === i)[0]; if (!c || isUnlocked(c) || m.dust < c.unlock.cost) return; m.dust -= c.unlock.cost; m.cards.push(c.id); saveMeta(); openCamp(); }
    else if (act === 'eggs') { openEggs(); }
    else if (act === 'eggback') { openCamp(); }
    else if (act === 'lore') { openLore(); }
    else if (act === 'loreback') { openCamp(); }
    else if (act === 'workshop') { openWorkshop(); }
    else if (act === 'workshopback') { openCamp(); }
    else if (act === 'buygood') { if (buyGood(i) && host && host.sfx) host.sfx('coin'); openWorkshop(); }
    else if (act === 'equipskin') {
      const m = meta(); const s = ((window.DustSkins && DustSkins.skins) || []).filter(x => x.id === i)[0];
      if (!s || (m.skinpacks || []).indexOf(s.pack) < 0) return;
      m.skinOf[s.mage] = (m.skinOf[s.mage] === s.id) ? '' : s.id; saveMeta();
      if (window.Game3D && Game3D.refreshMageSkin) { try { Game3D.refreshMageSkin(); } catch (e) { /* 3D 没开就算 */ } }
      openWorkshop();
    }
    else if (act === 'equipskill') {
      const m = meta(); const s = (window.DustSkills && DustSkills.skills) ? DustSkills.skills[i] : null;
      if (!s || (m.skillpacks || []).indexOf(s.pack) < 0) return;
      m.skillEquip[s.mage] = (m.skillEquip[s.mage] === s.id) ? '' : s.id; saveMeta();
      openWorkshop();
    }
    else if (act === 'upgopen') { openUpgrades(); }
    else if (act === 'upg') { buyUpgrade(i); }
    else if (act === 'upgback') { openMap(); }
    else if (act === 'buycard') { const u = S.room && S.room.shop && S.room.shop.used[Number(i)]; if (!u || u.sold || S.gold < u.price) return; addGold(-u.price); S.goldSpentAct = (S.goldSpentAct || 0) + u.price; u.sold = true; applyCard(u.card); host.sfx('coin'); openShop(); }
    else if (act === 'buysvc') { const s = SHOP.服务[Number(i)]; if (!svcBuyable(s)) return; addGold(-s.价); S.goldSpentAct = (S.goldSpentAct || 0) + s.价; applyEffects(s.fx, ctx()); host.sfx('coin'); openShop(); }
    else if (act === 'leave') { closeScreen(); advance(); }
    else if (act === 'event') { chooseEvent(Number(i)); }
    else if (act === 'trialsubmit') { submitEventTrial(); }
    else if (act === 'eventok') { closeScreen(); if (!flushQueued()) advance(); }
  }
  /* main.js 选奖励卡时会调 swallow(e)：同一下按键不能既"选卡"又"点地图第 1 项"。
     不能靠 e.defaultPrevented —— 合成事件（cancelable=false）上 preventDefault 是空操作。 */
  let swallowed = null;
  function swallow(e) { swallowed = e; }
  function onKey(e) {
    if (!S.screen) return;
    /* 小考验的输入框里敲字，不算“选第几个房间/选项” */
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (swallowed === e) { swallowed = null; return; }
    if (e.defaultPrevented) return;
    const b = $('room-box'); if (!b) return;
    const t = b.querySelector('[data-key="' + e.key + '"]');
    if (t && !t.disabled) { e.preventDefault(); t.click(); }
  }
  /* 小考验输入框里按 Enter = 交卷（挂在 #room-screen 上，随 DOM 重绘不用重绑） */
  function onRoomKey(e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'trial-input') {
      e.preventDefault();
      e.stopPropagation();
      submitEventTrial();
    }
  }
  function init() {
    const sc = $('room-screen');
    if (sc && !sc.__roomsBound) { sc.addEventListener('click', onClick); sc.addEventListener('keydown', onRoomKey); sc.__roomsBound = true; }
    if (typeof document !== 'undefined' && !document.__roomsKeys) { document.addEventListener('keydown', onKey); document.__roomsKeys = true; }
  }

  /* ============================================================
   * 6) 自检：加完内容跑一下（test/check-content.js 就是调它）
   * ============================================================ */
  function checkFx(list, where, out) {
    for (const fx of (list || [])) if (!EFFECTS[fx.t]) out.push(where + '：不认识的词条 ' + fx.t);
  }
  function validate() {
    const out = [], seen = {};
    /* 总目录：每一项至少挂一个入口，入口写错就会出现"某强化谁都拿不到" */
    for (const b of BUFFS) {
      if (!b.id || !b.名 || !b.轴 || !b.fx) out.push('目录项 ' + (b.id || '?') + ' 缺字段（id / 名 / 轴 / fx）');
      if (!(b.卡 || b.升级 || b.服务 || b.临场)) out.push('目录项 ' + b.id + ' 哪个入口都没挂，永远拿不到');
      if (b.升级 && (!Array.isArray(b.升级.价) || b.升级.价.length !== b.升级.上限)) out.push('目录项 ' + b.id + ' 升级的价条数和上限对不上');
      if (b.卡 && b.卡.售价 !== undefined && !(b.卡.售价 > 0)) out.push('目录项 ' + b.id + ' 的商店售价不对');
      checkFx(b.fx, '目录项 ' + b.id, out);
    }
    for (const c of CARDS) {
      if (seen[c.id]) out.push('卡片 id 重复：' + c.id); seen[c.id] = 1;
      ['name', 'emoji', 'tier', 'cat', 'desc', 'fx', 'unlock'].forEach(k => { if (c[k] === undefined) out.push('卡片 ' + c.id + ' 缺字段 ' + k); });
      if (c.tier < 1 || c.tier > 3) out.push('卡片 ' + c.id + ' 的 tier 只能是 1~3');
      if (c.unlock && c.unlock.type === 'dust' && !(c.unlock.cost > 0)) out.push('卡片 ' + c.id + ' 的解锁价不对');
      if (!(c.shopPrice > 0)) out.push('卡片 ' + c.id + ' 的商店售价不对');
      if (c.mage && MAGE_ORDER.indexOf(c.mage) < 0) out.push('卡片 ' + c.id + ' 的 mage 不存在：' + c.mage);
      checkFx(c.fx, '卡片 ' + c.id, out);
    }
    const eseen = {};
    /* 12-23 星尘工坊自检：定价合计必须是 DUST_TOTAL，id 不重复 */
    { const dseen = {}; let sum = 0;
      for (const g of DUST_GOODS) {
        if (dseen[g.id]) out.push('星尘商品 id 重复：' + g.id); dseen[g.id] = 1;
        if (!g.name || !g.kind || !(g.price > 0)) out.push('星尘商品 ' + g.id + ' 缺字段或价格不对');
        sum += g.price || 0;
      }
      if (sum !== DUST_TOTAL) out.push('星尘工坊定价合计 ' + sum + ' ≠ 目标 ' + DUST_TOTAL);
    }
    for (const e of EVENTS) {
      if (eseen[e.id]) out.push('奇遇 id 重复：' + e.id); eseen[e.id] = 1;
      if (!e.name || !e.text || !(e.options && e.options.length >= 2)) { out.push('奇遇 ' + e.id + ' 缺字段'); continue; }
      e.options.forEach((o, i) => {
        if (!o.label) out.push('奇遇 ' + e.id + ' 选项 ' + i + ' 没有 label');
        if (!o.branches && !o.fx && !o.trial) out.push('奇遇 ' + e.id + ' 选项 ' + i + ' 既没有 fx 也没有 branches（或 trial）');
        checkFx(o.fx, '奇遇 ' + e.id + ' 选项 ' + i, out);
        (o.branches || []).forEach((b, j) => {
          if (!(b.p > 0)) out.push('奇遇 ' + e.id + ' 选项 ' + i + ' 分支 ' + j + ' 的概率不对');
          checkFx(b.fx, '奇遇 ' + e.id + ' 选项 ' + i + ' 分支 ' + j, out);
        });
        if (o.branches) { const sum = o.branches.reduce((a, b) => a + b.p, 0); if (Math.abs(sum - 1) > 1e-6) out.push('奇遇 ' + e.id + ' 选项 ' + i + ' 的分支概率加起来不是 1'); }
        if (o.trial) {
          const t = o.trial;
          if (!t.q || typeof t.answer !== 'number' || !isFinite(t.answer)) out.push('奇遇 ' + e.id + ' 选项 ' + i + ' 的小考验缺 q / answer');
          checkFx(t.fx, '奇遇 ' + e.id + ' 选项 ' + i + ' 小考验', out);
          checkFx(t.failFx, '奇遇 ' + e.id + ' 选项 ' + i + ' 小考验保底', out);
        }
      });
    }
    for (const k of Object.keys(ROOM_TYPES)) {
      const r = ROOM_TYPES[k];
      ['名', '图标', '说明', '战斗'].forEach(f => { if (r[f] === undefined) out.push('房间 ' + k + ' 缺字段 ' + f); });
      if (r.战斗 && !r.boss && !(r.时长 > 0)) out.push('房间 ' + k + ' 是战斗房但没写时长');
      if (r.战斗 && r.奖励 && r.奖励 !== 'card' && r.奖励 !== 'cardBig') out.push('房间 ' + k + ' 的奖励类型不认识：' + r.奖励);
    }
    for (const u of UPGRADES) {
      if (!(u.上限 > 0) || !Array.isArray(u.价格) || u.价格.length !== u.上限) out.push('升级 ' + u.id + ' 的价格条数和上限对不上');
      checkFx(u.fx, '升级 ' + u.id, out);
    }
    for (const s of SHOP.服务) checkFx(s.fx, '商店服务 ' + s.id, out);
    /* 路线不变量：任何一幕都必须是"恰好 2 步打架 + 1 步不打架" */
    if (host) {
      for (let act = 1; act <= host.actCount(); act++) {
        for (let k = 0; k < 200; k++) {
          const map = buildMap(act);
          if (map.length !== 3) { out.push('第 ' + act + ' 幕路线不是 3 步'); break; }
          const fights = map.filter(st => st.every(t => ROOM_TYPES[t].战斗)).length;
          const frees = map.filter(st => st.every(t => !ROOM_TYPES[t].战斗)).length;
          if (fights !== 2 || frees !== 1) { out.push('第 ' + act + ' 幕路线不合规则：打架 ' + fights + ' 步、不打架 ' + frees + ' 步'); break; }
          if (map.some(st => st.length < 2 || st.length > 3 || new Set(st).size !== st.length)) { out.push('第 ' + act + ' 幕路线有一步的选项不对（要 2~3 个互不相同的房间）'); break; }
        }
      }
    }
    return out;
  }

  /* 往表里加内容（以后新内容放单独文件时用） */
  function extend(pack) {
    const out = [];
    if (pack.effects) Object.assign(EFFECTS, pack.effects);
    (pack.cards || []).forEach(c => { if (CARDS.some(x => x.id === c.id)) out.push('卡片 id 已存在：' + c.id); else CARDS.push(c); });
    (pack.events || []).forEach(e => { if (EVENTS.some(x => x.id === e.id)) out.push('奇遇 id 已存在：' + e.id); else EVENTS.push(e); });
    if (pack.rooms) for (const k of Object.keys(pack.rooms)) { if (ROOM_TYPES[k]) out.push('房间 id 已存在：' + k); else ROOM_TYPES[k] = pack.rooms[k]; }
    if (pack.upgrades) pack.upgrades.forEach(u => { if (UPGRADES.some(x => x.id === u.id)) out.push('升级 id 已存在：' + u.id); else UPGRADES.push(u); });
    const bad = validate().concat(out);
    if (bad.length) console.warn('[rooms] 内容包有问题：\n' + bad.join('\n'));
    return bad;
  }

  window.Rooms = {
    TUNE: TUNE, EFFECTS: EFFECTS, BUFFS: BUFFS, CARDS: CARDS, EVENTS: EVENTS, ROOM_TYPES: ROOM_TYPES, UPGRADES: UPGRADES, SHOP: SHOP, PICKS: PICKS,
    MAGE_ORDER: MAGE_ORDER, ASC_INFO: ASC_INFO, META_DEFAULT: META_DEFAULT,
    setHost: (h) => { host = h; }, init: init, meta: meta, saveMeta: saveMeta,
    isBlocked: isBlocked, update: update, beginRun: beginRun, enterRoom: enterRoom,
    onRewardTaken: onRewardTaken, onChestClosed: onChestClosed, onLevelUp: onLevelUp, onKill: onKill, onRunEnd: onRunEnd,
    onCorrect: onCorrect, onWrong: onWrong, onFirstWrong: onFirstWrong,
    applyCard: applyCard, cardPool: cardPool, ribbon: ribbon, gold: () => S.gold, addGold: addGold, state: () => S, unknown: unknown,
    spentAct: () => S.goldSpentAct || 0, addDust: addDust,
    streakRewardInfo: streakRewardInfo, grantStreakReward: grantStreakReward,
    buildMap: buildMap, dustFor: dustFor, validate: validate, extend: extend, swallow: swallow, leakDamage: leakDamage,
    comboTick: comboTick, takePick: takePick, projCap: projCap, fxUsable: fxUsable, pickOpen: () => !!pick,
    skipRoomTimer: skipRoomTimer, snapshot: snapshot, restore: restore,
    recordEgg: recordEgg, eggs: eggList, eggCatalog: EGG_CATALOG,
    /* 12-23 星尘工坊 */
    spendDust: spendDust, buyGood: buyGood, dustGoods: DUST_GOODS, dustTotal: DUST_TOTAL,
    workshopOwned: dustOwnedCount, openWorkshop: openWorkshop, eventAvail: eventAvail,
    /* 12-23 奇遇小考验 */
    openEvent: openEvent, chooseEvent: chooseEvent, submitEventTrial: submitEventTrial,
  };
})();
