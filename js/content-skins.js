/* ===== content-skins.js —— 星尘工坊 · 皮肤包（4 档 × 4 法师 = 16 套）=====
 *
 * 约定接口（js/rooms.js 的星尘工坊页面直接读 window.DustSkins）：
 *   window.DustSkins = {
 *     skins: [
 *       { id, pack, mage, tier, name, emoji, desc, title?, ...视觉参数 }
 *     ]
 *   }
 *   - pack 只能是 rooms.js DUST_GOODS 里的 4 个 id：skinpack_star / skinpack_season / skinpack_legend / skinpack_collector
 *   - mage ∈ fire_mage / ice_witch / nature_druid / shadow_warlock
 *   - 装备状态存在 meta.skinOf[mage] = skinId（空字符串 = 默认外观），由 rooms.js 写入
 *   - 3d/game3d.js 的 createMage / refreshMageSkin 负责按装备的皮肤换色
 *
 * 四档的视觉分层（3d/game3d.js 按这里的字段读）：
 *   星辉 star      —— glow（主色）+ sub（副色）：法杖宝珠 / 施法爆闪 / 身周光晕 / 头顶宝石 / 脚下法阵环全换色；
 *                     css / subCss 留给 2D 箭迹与结算文字用。
 *   季节 season    —— 星辉基础上 + cloth（披风/长袍躯干布料换色相，保留明暗，不碰肤色/饰件/法杖宝石）
 *                     + fx（施法时飘出的季节粒子：流萤 / 细雪 / 花瓣 / 落叶）。
 *   传说 legend    —— 季节基础上 + title 专属称号 + bio 小传 + nameColor / outline（结算描边色）
 *                     + aura（3D 里加一圈环绕光环，光晕略放大）。
 *   典藏 collector —— 传说基础上 + gold（金色名字 #ffd76a）+ aura(style:'royal' 双环 + 脚下金环 + 更亮的施法光晕)
 *                     + cast（专属施法特效：副色大法阵 + 加倍爆闪 + 脚下光环脉冲）+ emblem / emblemName（结算徽记）。
 *
 * 字段速查：
 *   公共   id pack mage tier name emoji desc glow sub css subCss
 *   季节+  cloth{ hue, amount, gain, maxLum, parts }  fx{ type, name, colors[], count, castCount, size, life, grav, vy, vyVar, spread, up, swirl, rate }
 *   传说+  title bio nameColor outline aura{ style, color, color2, glowScale, glowMult, lightMult, flareMult }
 *   典藏   gold emblem emblemName cast{ name, ringScale, burst, groundRing }
 */
(function () {
  'use strict';

  var PACKS = {
    star: 'skinpack_star',
    season: 'skinpack_season',
    legend: 'skinpack_legend',
    collector: 'skinpack_collector'
  };

  var RAW = [
    /* ================= 🎨 星辉皮肤包（400）：宝珠 / 施法光晕 / 箭迹换色 ================= */
    {
      id: 'skin_star_fire_mage', tier: 'star', mage: 'fire_mage', name: '流金晨星', emoji: '🌅',
      glow: 0xffb347, sub: 0xffe9b0,
      desc: '法杖宝珠与施法光晕镀上日出的流金，光晕与箭迹拖出一道暖金尾焰。'
    },
    {
      id: 'skin_star_ice_witch', tier: 'star', mage: 'ice_witch', name: '湛蓝极星', emoji: '💠',
      glow: 0x7fe3ff, sub: 0xd9f7ff,
      desc: '宝珠透出极地般的湛蓝，光晕与箭迹像划过夜空的冷星。'
    },
    {
      id: 'skin_star_nature_druid', tier: 'star', mage: 'nature_druid', name: '青翠星芽', emoji: '🌱',
      glow: 0x8dffb0, sub: 0xdcffe9,
      desc: '新芽般的翠光裹住法杖，光晕与箭迹都带上清新的青绿。'
    },
    {
      id: 'skin_star_shadow_warlock', tier: 'star', mage: 'shadow_warlock', name: '紫晶夜星', emoji: '🌌',
      glow: 0xcf8cff, sub: 0xf0dcff,
      desc: '宝珠换成紫晶的夜光，光晕与箭迹拉出一道星夜紫。'
    },

    /* ================= 🍃 季节皮肤包（600）：换色 + 披风布料调色 + 季节粒子 ================= */
    {
      id: 'skin_season_fire_mage', tier: 'season', mage: 'fire_mage', name: '盛夏流萤', emoji: '🌻',
      glow: 0xff9a3c, sub: 0xffd27a,
      cloth: { hue: 0xd85a1e, amount: 0.72, gain: 1.15, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'firefly', name: '流萤', colors: [0xfff2a0, 0xffc04a, 0xffe08a], count: 1, castCount: 6, size: 0.07, life: 1.2, grav: -0.06, vy: 0.42, vyVar: 0.3, spread: 0.32, up: 0.15, swirl: 0.35, rate: 0.45 },
      desc: '长袍染成盛夏的赤金，施法时流萤从杖尖缓缓升起。'
    },
    {
      id: 'skin_season_ice_witch', tier: 'season', mage: 'ice_witch', name: '凛冬初雪', emoji: '❄️',
      glow: 0xa8e4ff, sub: 0xffffff,
      cloth: { hue: 0x86b6e8, amount: 0.75, gain: 0.95, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'snow', name: '细雪', colors: [0xffffff, 0xdff4ff, 0xbfe6ff], count: 1, castCount: 6, size: 0.08, life: 1.35, grav: 0.16, vy: -0.18, vyVar: 0.22, spread: 0.36, up: 0.3, swirl: 0.22, rate: 0.5 },
      desc: '披风染成冬夜的冰蓝，法杖一抬便飘下细细的雪。'
    },
    {
      id: 'skin_season_nature_druid', tier: 'season', mage: 'nature_druid', name: '暮春花瓣', emoji: '🌸',
      glow: 0xffa8d0, sub: 0xc8ffd8,
      cloth: { hue: 0x74c96a, amount: 0.72, gain: 1.1, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'petal', name: '花瓣', colors: [0xffc0dd, 0xffe6f0, 0xff9ecb], count: 1, castCount: 6, size: 0.08, life: 1.25, grav: 0.5, vy: 0.26, vyVar: 0.3, spread: 0.34, up: 0.2, swirl: 0.85, rate: 0.45 },
      desc: '嫩绿的披风兜着春风，施法时花瓣打着旋儿飘落。'
    },
    {
      id: 'skin_season_shadow_warlock', tier: 'season', mage: 'shadow_warlock', name: '深秋暮叶', emoji: '🍂',
      glow: 0xd96a4a, sub: 0xffc07a,
      cloth: { hue: 0x9c4a2a, amount: 0.75, gain: 1.15, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'leaf', name: '落叶', colors: [0xd96b3a, 0xf2b45a, 0xb84a2a, 0xe08a3c], count: 1, castCount: 6, size: 0.09, life: 1.3, grav: 0.85, vy: 0.3, vyVar: 0.28, spread: 0.4, up: 0.25, swirl: 0.95, rate: 0.45 },
      desc: '暗色披风换成深秋枫褐，施法时枯叶随影旋落。'
    },

    /* ================= 👑 传说皮肤包（1,000）：季节基础 + 专属称号 / 小传 / 结算描边 + 环绕光环 ================= */
    {
      id: 'skin_legend_fire_mage', tier: 'legend', mage: 'fire_mage', name: '炎阳薪王', emoji: '☄️',
      title: '不熄之火',
      bio: '他把王国最后一炉圣火背在身上，走过一百个落雪的冬天，火一直没有熄。',
      glow: 0xff6a2a, sub: 0xffd15a, nameColor: '#ffc37a', outline: '#ff8a3c',
      cloth: { hue: 0xc23a1a, amount: 0.78, gain: 1.2, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'firefly', name: '余烬', colors: [0xffd15a, 0xff7a3c, 0xffb347], count: 1, castCount: 7, size: 0.065, life: 0.95, grav: -0.12, vy: 0.85, vyVar: 0.45, spread: 0.3, up: 0.1, swirl: 0.3, rate: 0.55 },
      aura: { style: 'halo', color: 0xffb347, color2: 0xffe9b0, glowScale: 1.12, glowMult: 1.08, lightMult: 1.08, flareMult: 1.12 },
      desc: '传说外观：赤金长袍与余烬，身周多一圈旋转的炎纹光环；附专属称号「不熄之火」与小传。'
    },
    {
      id: 'skin_legend_ice_witch', tier: 'legend', mage: 'ice_witch', name: '永冬月姬', emoji: '🌙',
      title: '极夜守望',
      bio: '她在极夜尽头的冰钟楼下守望，钟声响一次，雪便落一寸。',
      glow: 0x6fb8ff, sub: 0xffffff, nameColor: '#bfe6ff', outline: '#6fb8ff',
      cloth: { hue: 0x5f8fe8, amount: 0.8, gain: 1.05, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'snow', name: '霜雪', colors: [0xffffff, 0x9fdcff, 0xdff4ff], count: 1, castCount: 8, size: 0.08, life: 1.4, grav: 0.14, vy: -0.12, vyVar: 0.22, spread: 0.42, up: 0.35, swirl: 0.3, rate: 0.55 },
      aura: { style: 'halo', color: 0x9fdcff, color2: 0xffffff, glowScale: 1.12, glowMult: 1.08, lightMult: 1.08, flareMult: 1.12 },
      desc: '传说外观：冰蓝长袍与霜雪，身周多一圈旋转的霜月光环；附专属称号「极夜守望」与小传。'
    },
    {
      id: 'skin_legend_nature_druid', tier: 'legend', mage: 'nature_druid', name: '森罗牧者', emoji: '🌳',
      title: '万木之心',
      bio: '传说他听得懂每一片叶子的呼吸，森林便把最古老的种子交给了他。',
      glow: 0x4fe0a0, sub: 0xd9ffb0, nameColor: '#a8f0a0', outline: '#4fe0a0',
      cloth: { hue: 0x2f9a5a, amount: 0.78, gain: 1.12, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'petal', name: '新叶', colors: [0xd9ffb0, 0x8fe07a, 0x5fe0a0], count: 1, castCount: 7, size: 0.085, life: 1.3, grav: 0.35, vy: 0.3, vyVar: 0.35, spread: 0.38, up: 0.25, swirl: 0.8, rate: 0.55 },
      aura: { style: 'halo', color: 0x8fe08a, color2: 0xd9ffb0, glowScale: 1.12, glowMult: 1.08, lightMult: 1.08, flareMult: 1.12 },
      desc: '传说外观：翠色长袍与新叶，身周多一圈旋转的青藤光环；附专属称号「万木之心」与小传。'
    },
    {
      id: 'skin_legend_shadow_warlock', tier: 'legend', mage: 'shadow_warlock', name: '万影君侯', emoji: '🌑',
      title: '长夜之主',
      bio: '他没有影子——因为整座城邦的夜色，都归他一人执掌。',
      glow: 0x9a5cff, sub: 0xe0b0ff, nameColor: '#d0b0ff', outline: '#9a5cff',
      cloth: { hue: 0x4a2f8a, amount: 0.8, gain: 1.2, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'firefly', name: '影烬', colors: [0xb06bff, 0x6b3cff, 0xe0b0ff], count: 1, castCount: 7, size: 0.07, life: 1.15, grav: -0.1, vy: 0.6, vyVar: 0.4, spread: 0.34, up: 0.15, swirl: 0.45, rate: 0.55 },
      aura: { style: 'halo', color: 0xb07cff, color2: 0xe0b0ff, glowScale: 1.12, glowMult: 1.08, lightMult: 1.08, flareMult: 1.12 },
      desc: '传说外观：暗紫长袍与影烬，身周多一圈旋转的夜曜光环；附专属称号「长夜之主」与小传。'
    },

    /* ================= 💎 典藏皮肤包（1,600）：金色名字 + 双环光环 + 专属施法特效 + 结算徽记 ================= */
    {
      id: 'skin_collector_fire_mage', tier: 'collector', mage: 'fire_mage', name: '凤鸣曜天', emoji: '🔥',
      title: '凤凰真火',
      bio: '它每五百年在星冠堡前的火里重生一次，焰羽落下的地方，便长出星尘。',
      glow: 0xff8a2a, sub: 0xffe066, gold: true, nameColor: '#ffd76a', outline: '#ffb347',
      emblem: '🔥', emblemName: '凤凰徽记', castName: '凤羽连环',
      cloth: { hue: 0xd9481e, amount: 0.82, gain: 1.28, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'firefly', name: '凤羽星火', colors: [0xffe066, 0xff8a2a, 0xfff2b0], count: 1, castCount: 9, size: 0.07, life: 1.0, grav: -0.14, vy: 0.9, vyVar: 0.5, spread: 0.32, up: 0.1, swirl: 0.4, rate: 0.6 },
      aura: { style: 'royal', color: 0xffd24a, color2: 0xfff2b0, glowScale: 1.28, glowMult: 1.25, lightMult: 1.3, flareMult: 1.3 },
      cast: { name: '凤羽连环', ringScale: 1.75, burst: 12, groundRing: 2.4 },
      desc: '典藏外观：金色名字、金环双绕与更亮的施法光晕；专属施法特效「凤羽连环」（副色大法阵 + 加倍爆闪 + 脚下一圈金环）。结算挂「凤凰徽记」。'
    },
    {
      id: 'skin_collector_ice_witch', tier: 'collector', mage: 'ice_witch', name: '万载玄冰', emoji: '🧊',
      title: '永冬女皇',
      bio: '她把自己封进了万载不化的玄冰，只留下一枚会发光的星冠，替她守着长夜。',
      glow: 0x7fd4ff, sub: 0xffe9a8, gold: true, nameColor: '#ffd76a', outline: '#9fe8ff',
      emblem: '❄️', emblemName: '霜冠徽记', castName: '玄冰星环',
      cloth: { hue: 0x3f6fd8, amount: 0.82, gain: 1.15, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'snow', name: '冰晶星屑', colors: [0xffffff, 0x9fe8ff, 0xffe9a8], count: 1, castCount: 10, size: 0.085, life: 1.4, grav: 0.12, vy: -0.1, vyVar: 0.25, spread: 0.44, up: 0.35, swirl: 0.4, rate: 0.6 },
      aura: { style: 'royal', color: 0xffd76a, color2: 0x9fe8ff, glowScale: 1.28, glowMult: 1.25, lightMult: 1.3, flareMult: 1.3 },
      cast: { name: '玄冰星环', ringScale: 1.75, burst: 12, groundRing: 2.4 },
      desc: '典藏外观：金色名字、金蓝双环与更亮的施法光晕；专属施法特效「玄冰星环」（金蓝大法阵 + 加倍爆闪 + 脚下一圈金环）。结算挂「霜冠徽记」。'
    },
    {
      id: 'skin_collector_nature_druid', tier: 'collector', mage: 'nature_druid', name: '万木长青', emoji: '🍀',
      title: '世界树之息',
      bio: '世界树把最后一片金叶交给了他，从此他的杖尖永远开着花。',
      glow: 0x64f0a0, sub: 0xffee8a, gold: true, nameColor: '#ffd76a', outline: '#8dffb0',
      emblem: '🌿', emblemName: '长青徽记', castName: '万木绽放',
      cloth: { hue: 0x2f8f4a, amount: 0.82, gain: 1.25, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'petal', name: '金叶星屑', colors: [0xffee8a, 0x8dffb0, 0xd9ffb0], count: 1, castCount: 9, size: 0.09, life: 1.35, grav: 0.3, vy: 0.32, vyVar: 0.4, spread: 0.42, up: 0.25, swirl: 0.9, rate: 0.6 },
      aura: { style: 'royal', color: 0xffe066, color2: 0x8dffb0, glowScale: 1.28, glowMult: 1.25, lightMult: 1.3, flareMult: 1.3 },
      cast: { name: '万木绽放', ringScale: 1.75, burst: 12, groundRing: 2.4 },
      desc: '典藏外观：金色名字、金绿双环与更亮的施法光晕；专属施法特效「万木绽放」（金绿大法阵 + 加倍爆闪 + 脚下一圈金环）。结算挂「长青徽记」。'
    },
    {
      id: 'skin_collector_shadow_warlock', tier: 'collector', mage: 'shadow_warlock', name: '永夜星主', emoji: '🌠',
      title: '万影归宗',
      bio: '他把整片夜空收进袖中，每一颗星都是他放出去的影子。',
      glow: 0xb07cff, sub: 0xffe066, gold: true, nameColor: '#ffd76a', outline: '#b07cff',
      emblem: '🌌', emblemName: '永夜徽记', castName: '群星归位',
      cloth: { hue: 0x3a2a8c, amount: 0.84, gain: 1.3, maxLum: 0.42, parts: ['cape', 'torso'] },
      fx: { type: 'firefly', name: '星夜影烬', colors: [0xffe066, 0xb07cff, 0x6b3cff], count: 1, castCount: 9, size: 0.07, life: 1.15, grav: -0.12, vy: 0.68, vyVar: 0.45, spread: 0.36, up: 0.15, swirl: 0.5, rate: 0.6 },
      aura: { style: 'royal', color: 0xffd76a, color2: 0xb07cff, glowScale: 1.28, glowMult: 1.25, lightMult: 1.3, flareMult: 1.3 },
      cast: { name: '群星归位', ringScale: 1.75, burst: 12, groundRing: 2.4 },
      desc: '典藏外观：金色名字、金紫双环与更亮的施法光晕；专属施法特效「群星归位」（金紫大法阵 + 加倍爆闪 + 脚下一圈金环）。结算挂「永夜徽记」。'
    }
  ];

  function cssOf(hex, fallback) {
    var n = (typeof hex === 'number' && isFinite(hex)) ? hex : fallback;
    return '#' + ('000000' + (n & 0xffffff).toString(16)).slice(-6);
  }

  var SKINS = RAW.map(function (s) {
    var o = {};
    for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) o[k] = s[k];
    o.pack = PACKS[o.tier];
    o.css = cssOf(o.glow, 0xffffff);
    o.subCss = cssOf(o.sub, o.glow);
    return o;
  });

  window.DustSkins = {
    skins: SKINS,
    packs: PACKS,
    tiers: ['star', 'season', 'legend', 'collector'],
    byId: function (id) {
      for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
      return null;
    }
  };
})();
