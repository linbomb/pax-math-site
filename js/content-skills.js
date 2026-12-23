/* ===== content-skills.js —— 星尘工坊 · 法师技能包（4 位法师 × 3 包 = 12 包 / 32 个技能）=====
 *
 * 约定接口（js/rooms.js 的星尘工坊页面直接读 window.DustSkills，main.js 负责执行效果）：
 *   window.DustSkills = {
 *     packs: [ { id, mage, tier, name, emoji, desc, skills: [skillId, ...] } ],   // 12 个包
 *     skills: { skillId: { id, pack, mage, name, emoji, desc } }                 // 32 个技能
 *   }
 *   - 包 id 必须和 rooms.js DUST_GOODS 对齐：skillpack_<mage>_basic / _high / _ultimate
 *   - basic = 4 个普通技能；high = 3 个强化技能；ultimate = 1 个终极奥义
 *   - 装备状态存在 meta.skillEquip[mage] = skillId（空字符串 = 不带）；每局每位法师最多带 1 个
 *   - 技能全部自动/被动触发；运行逻辑集中在 js/main.js 的 SKILL 运行时（按 id 去掉 skill_ 前缀匹配）
 */
(function () {
  'use strict';

  const MAGE_LABEL = { fire_mage: '火焰', ice_witch: '冰霜', nature_druid: '自然', shadow_warlock: '暗影' };
  const TIER_META = {
    basic:    { label: '初阶技能包', emoji: '🧩', desc: '4 个普通技能 · 常驻微幅效果（每局带 1 个）' },
    high:     { label: '高阶技能包', emoji: '🌟', desc: '3 个强化技能 · 带条件或冷却（每局带 1 个）' },
    ultimate: { label: '奥义技能包', emoji: '💥', desc: '1 个终极奥义 · 每局 1 次的救场大招（每局带 1 个）' },
  };

  /* [法师, 档位, 英文短名, 名称, emoji, 一句话效果] —— 顺序即工坊里的展示顺序 */
  const DEFS = [
    /* ---- 🔥 火焰法师 ---- */
    ['fire_mage', 'basic', 'fire_ember', '余烬', '🔥', '击杀后留下余烬，2 秒后灼烧旁边最近的 1 只怪（30% 一箭伤害）'],
    ['fire_mage', 'basic', 'fire_wall', '火墙', '🧱', '每一幕开头的前 2 只怪各挨 1 箭'],
    ['fire_mage', 'basic', 'fire_scorch', '灼热', '♨️', '对残血怪（剩余血量 ≤35%）伤害 +20%'],
    ['fire_mage', 'basic', 'fire_tongue', '火舌', '🌋', '连对每满 10 下，下一箭带溅射'],
    ['fire_mage', 'high', 'fire_blast', '炎爆', '💥', '每 12 次击杀引爆全场小怪，各挨 1 箭'],
    ['fire_mage', 'high', 'fire_storm', '烈焰风暴', '🌪️', '每幕 1 次：城防 ≤50% 时自动全屏灼烧 5 秒'],
    ['fire_mage', 'high', 'fire_meltarmor', '熔甲', '🔨', 'Boss 在场上时，每 6 秒多削 1 格'],
    ['fire_mage', 'ultimate', 'fire_phoenix', '凤凰涅槃', '🦅', '每局 1 次：城防归零时化火重生，回 40% 城防并清场'],

    /* ---- ❄️ 冰霜女巫 ---- */
    ['ice_witch', 'basic', 'ice_frostmark', '霜痕', '❄️', '一次做对就冻住最前面的 1 只怪 1.4 秒'],
    ['ice_witch', 'basic', 'ice_shard', '碎冰', '💠', '击杀后向最近的 2 只怪弹出碎冰，各造成 40% 一箭伤害'],
    ['ice_witch', 'basic', 'ice_armor', '冰甲', '🛡️', '每一幕第一次漏怪不扣城防'],
    ['ice_witch', 'basic', 'ice_snowball', '雪球', '⛄', '连对每满 8 下，下一箭落点小范围冰冻 1 秒'],
    ['ice_witch', 'high', 'ice_nova', '极寒新星', '🌟', '每幕 1 次：城防 ≤30% 时自动全场冻结 3 秒'],
    ['ice_witch', 'high', 'ice_winter', '永冬', '🥶', '每局 1 次：连对到 15 时，本幕小怪速度 −25%'],
    ['ice_witch', 'high', 'ice_shield', '冰晶护盾', '🔰', '每一幕获得 1 层护盾，挡下 1 次漏怪'],
    ['ice_witch', 'ultimate', 'ice_zero', '绝对零度', '🧊', '每局 1 次：城防 ≤40% 时全场冻结 5 秒，期间伤害 +50%'],

    /* ---- 🌿 自然德鲁伊 ---- */
    ['nature_druid', 'basic', 'nature_vines', '藤蔓', '🌿', '每一幕开头的 2 只怪被缠住 2 秒'],
    ['nature_druid', 'basic', 'nature_thorns', '荆棘', '🌵', '漏怪时对最前面的怪还手 1 箭'],
    ['nature_druid', 'basic', 'nature_sprout', '芽生', '🌱', '每一幕开场城防 +6'],
    ['nature_druid', 'basic', 'nature_rings', '年轮', '🪵', '城防上限 +10（开局生效）'],
    ['nature_druid', 'high', 'nature_bloom', '绽放', '🌸', '连对每满 5 下回 2 城防'],
    ['nature_druid', 'high', 'nature_moonlight', '月华', '🌙', '每幕 1 次：城防 ≤65% 时自动回 20 城防'],
    ['nature_druid', 'high', 'nature_roots', '树根', '🌳', '每一幕开场 10 秒内所有怪减速 10%'],
    ['nature_druid', 'ultimate', 'nature_tree', '生命之树', '🌲', '每局 1 次：城防归零时回 50% 城防，并获得 5 秒护盾'],

    /* ---- 🌑 暗影术士 ---- */
    ['shadow_warlock', 'basic', 'shadow_strike', '影袭', '🗡️', '每 6 次击杀，下一箭伤害 ×2'],
    ['shadow_warlock', 'basic', 'shadow_clone', '分身', '👥', '蓄力攒满 3 发时，下一发蓄力弹立刻分身多射 1 箭'],
    ['shadow_warlock', 'basic', 'shadow_scab', '暗痂', '🩹', '每 8 次击杀回 1 金币'],
    ['shadow_warlock', 'basic', 'shadow_step', '影步', '👣', '每一幕开始获得 1 发蓄力'],
    ['shadow_warlock', 'high', 'shadow_chain', '暗影锁链', '⛓️', '每 8 次击杀弹射最近的 3 只怪，各 60% 一箭伤害'],
    ['shadow_warlock', 'high', 'shadow_nightfall', '夜幕', '🌃', '每一幕开始，本幕所有小怪速度 −15%'],
    ['shadow_warlock', 'high', 'shadow_souleater', '噬魂', '👻', '本局每 10 次击杀伤害 +4%，最多 +20%'],
    ['shadow_warlock', 'ultimate', 'shadow_myriad', '万影归宗', '🌑', '每局 1 次：连对到 20 后 8 秒内，每次答对多射 1 支影箭'],
  ];

  const packs = [];
  const skills = {};
  const packMap = {};
  const MAGES = ['fire_mage', 'ice_witch', 'nature_druid', 'shadow_warlock'];
  const TIERS = ['basic', 'high', 'ultimate'];

  /* 先把包按 法师 × 档位 建好（固定顺序），再往里塞技能 */
  for (const mage of MAGES) {
    for (const tier of TIERS) {
      const tm = TIER_META[tier];
      const p = {
        id: 'skillpack_' + mage + '_' + tier,
        mage: mage,
        tier: tier,
        name: MAGE_LABEL[mage] + '·' + tm.label,
        emoji: tm.emoji,
        desc: tm.desc,
        skills: [],
      };
      packs.push(p);
      packMap[p.id] = p;
    }
  }

  for (const d of DEFS) {
    const mage = d[0], tier = d[1], sid = 'skill_' + d[2];
    const packId = 'skillpack_' + mage + '_' + tier;
    const pack = packMap[packId];
    const sk = { id: sid, pack: packId, mage: mage, tier: tier, name: d[3], emoji: d[4], desc: d[5] };
    skills[sid] = sk;
    if (pack) pack.skills.push(sid);
  }

  window.DustSkills = { packs: packs, skills: skills };
})();
