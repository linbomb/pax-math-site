/* ===== chestEffects.js —— 宝箱题即时效果系统 =====
 * 16 种题型对应即时生效的 buff/效果（共 12 种）
 *
 * A. 两种怪物总 HP → 生命恢复
 * B. 射击后剩余 HP → 残血收割
 * C. 剩余到达时间 → 时间冻结
 * E. 总射击次数 → 多重射击
 * F. 平均速度 → 双倍经验
 * H. 到达时间差 → 时间减速
 * I. 连击伤害 → 伤害提升
 * J. 因数个数 → 因数炸弹
 * K. 魔法阵面积 → 城墙护盾
 * L. 城墙体积 → 城墙护盾
 * M. 折扣价 → 金币翻倍
 * N. 命中率 → 射速提升
 * O. 单位换算 → 射速提升
 * P. 经过时间 → 时间减速
 * Q. 数列规律 → 星辰爆破
 * R. 逆推原数 → 星辰爆破
 */
(function () {
  // 弹字位置跟着画布走（原来写死 320/400，横屏 960×720 会偏到角落）
  const GEOC = (typeof Ent !== 'undefined' && Ent.GEO) ? Ent.GEO : { W: 640, H: 960 };
  const CX = GEOC.W / 2, CY = Math.round(GEOC.H * 0.42);

  // 效果状态追踪
  const activeEffects = {
    freeze: { active: false, timer: 0 },        // 时间冻结
    slowmo: { active: false, timer: 0 },        // 时间减速
    expBoost: { active: false, timer: 0 },      // 双倍经验
    dmgBoost: { active: false, timer: 0, mult: 1 },    // 伤害提升
    multiShot: { active: false, count: 0, uses: 0 },  // 多重射击（uses=剩余次数）
    shield: { active: false, timer: 0 },        // 城墙护盾（漏怪不扣城防）
    goldBoost: { active: false, timer: 0 },     // 金币翻倍
    rapidFire: { active: false, timer: 0 },     // 射速提升（攻击冷却缩短）
  };

  // ========== A. 生命恢复（强化版）==========
  // 回复 20-40 HP（HP>80%时改为加分）
  function effectA(answer, mage, floatTexts, Sfx, score) {
    if (mage.hp > mage.maxHp * 0.8) {
      // 血量健康时改为加分
      const bonusScore = Math.min(100, Math.max(50, Math.floor(answer / 4)));
      if (score !== undefined) {
        score.value += bonusScore;
      }
      floatTexts.push({ x: CX, y: CY, text: "⭐ 血量健康，+" + bonusScore + "分", color: "#ffd166", life: 1.5, t: 0 });
      Sfx.burstGlow(CX, CY, "#ffd166", 5, 60);
      return;
    }
    const healAmt = Math.min(40, Math.max(20, Math.floor(answer / 8)));
    const oldHp = mage.hp;
    mage.hp = Math.min(mage.maxHp, mage.hp + healAmt);
    const actualHeal = mage.hp - oldHp;
    if (actualHeal > 0) {
      floatTexts.push({ x: mage.x, y: mage.y - 80, text: "💚 恢复+" + actualHeal + "HP", color: "#66cc33", life: 1.5, t: 0 });
      Sfx.burstGlow(mage.x, mage.y - 40, "#66cc33", 5, 50);
    }
  }

  // ========== B. 直接击杀（强化版）==========
  // 直接击杀最多5个敌人，不看HP
  function effectB(answer, enemies, floatTexts, Sfx, onKill) {
    let killCount = 0;
    const maxKills = 5;
    const sorted = enemies.filter(e => e.alive && !e.isBoss)
      .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
    for (const e of sorted) {
      if (killCount >= maxKills) break;
      e.hp = 0;
      e.alive = false;
      killCount++;
      if (onKill) onKill(e);   // 记账：击杀数、连击、分数都要算
      floatTexts.push({ x: e.x, y: e.y - 20, text: "💀 击杀!", color: "#ff4444", life: 1.0, t: 0 });
    }
    if (killCount > 0) {
      floatTexts.push({ x: CX, y: CY, text: "⚔️ 直接击杀 ×" + killCount, color: "#ffd166", life: 2.0, t: 0 });
      Sfx.burstRing(CX, CY, "#ff4444", 30, 100);
    }
  }

  // ========== C. 时间冻结（强化版）==========
  // 冻结 6-10 秒
  function effectC(answer, floatTexts, Sfx) {
    const freezeDuration = Math.min(10, Math.max(6, Math.floor(answer / 4)));
    activeEffects.freeze.active = true;
    activeEffects.freeze.timer = freezeDuration;
    floatTexts.push({ x: CX, y: CY, text: "❄️ 时间冻结 " + freezeDuration + "秒", color: "#7ec8e3", life: 2.0, t: 0 });
    Sfx.burstRing(CX, CY, "#7ec8e3", 25, 150);
  }

  // ========== E. 多重射击（强化版）==========
  // 下3次攻击每次发射额外X颗子弹
  function effectE(answer, floatTexts, Sfx) {
    const extraShots = Math.min(6, Math.max(3, Math.floor(answer / 3)));
    activeEffects.multiShot.active = true;
    activeEffects.multiShot.count = extraShots;
    activeEffects.multiShot.uses = 3;  // 持续3次攻击
    floatTexts.push({ x: CX, y: CY, text: "🎯 多重射击 +" + extraShots + "×3次", color: "#ffd166", life: 2.0, t: 0 });
    Sfx.burstGlow(CX, CY, "#ffd166", 4, 60);
  }

  // ========== F. 双倍经验（强化版）==========
  // 经验获取翻倍，持续 15 秒
  function effectF(answer, floatTexts, Sfx) {
    const expMult = 2;
    const duration = 15;
    activeEffects.expBoost.active = true;
    activeEffects.expBoost.timer = duration;
    floatTexts.push({ x: CX, y: CY, text: "✨ 双倍经验 " + duration + "秒", color: "#ffd166", life: 2.0, t: 0 });
    Sfx.burstGlow(CX, CY, "#ffd166", 6, 80);
  }

  // ========== H. 时间减速（强化版）==========
  // 怪物速度降到 30%，持续 8 秒
  function effectH(answer, floatTexts, Sfx) {
    const slowDuration = 8;
    activeEffects.slowmo.active = true;
    activeEffects.slowmo.timer = slowDuration;
    floatTexts.push({ x: CX, y: CY, text: "🕐 时间减速 " + slowDuration + "秒", color: "#a0c4ff", life: 2.0, t: 0 });
    Sfx.burstRing(CX, CY, "#a0c4ff", 20, 120);
  }

  // ========== I. 伤害提升（强化版）==========
  // 伤害提升 50-80%，持续 12 秒（不叠加，只刷新持续时间）
  function effectI(answer, mage, floatTexts, Sfx) {
    const boostPercent = Math.min(80, Math.max(50, 45 + Math.floor(answer / 3)));
    const boostMult = 1 + boostPercent / 100;
    // 如果已激活，先恢复原始伤害倍数
    if (activeEffects.dmgBoost.active && mage._savedDmgMult !== undefined) {
      mage.dmgMult = mage._savedDmgMult;
    }
    activeEffects.dmgBoost.active = true;
    activeEffects.dmgBoost.timer = 12;
    activeEffects.dmgBoost.mult = boostMult;
    mage._savedDmgMult = mage.dmgMult || 1;
    mage.dmgMult = (mage.dmgMult || 1) * boostMult;
    floatTexts.push({ x: CX, y: CY, text: "💪 伤害+" + boostPercent + "% (12秒)", color: "#ff6b6b", life: 2.0, t: 0 });
    Sfx.burstGlow(CX, CY, "#ff6b6b", 5, 70);
  }

  // ========== J. 因数炸弹（强化版）==========
  // 炸掉 2-5 个怪物
  function effectJ(answer, enemies, floatTexts, Sfx, onKill) {
    const factors = [];
    for (let i = 1; i <= answer; i++) {
      if (answer % i === 0) factors.push(i);
    }
    const maxKills = Math.min(5, Math.max(2, Math.floor(factors.length / 2)));
    let killCount = 0;
    const sorted = enemies.filter(e => e.alive && !e.isBoss).sort((a, b) => b.hp - a.hp);
    for (const e of sorted) {
      if (killCount >= maxKills) break;
      e.hp = 0;
      e.alive = false;
      killCount++;
      if (onKill) onKill(e);
      floatTexts.push({ x: e.x, y: e.y - 20, text: "💥 轰炸!", color: "#ff8844", life: 1.0, t: 0 });
      Sfx.burstRing(e.x, e.y, "#ff8844", 15, 50);
    }
    if (killCount > 0) {
      floatTexts.push({ x: CX, y: CY, text: "💣 因数炸弹 ×" + killCount, color: "#ffd166", life: 2.0, t: 0 });
    }
  }

  // ========== K/L. 城墙护盾（强化版）==========
  // 持续期间漏怪不扣城防
  function effectShield(answer, floatTexts, Sfx) {
    const duration = Math.min(12, Math.max(6, Math.floor(answer / 8)));
    activeEffects.shield.active = true;
    activeEffects.shield.timer = duration;
    floatTexts.push({ x: CX, y: CY, text: "🛡️ 城墙护盾 " + duration + "秒", color: "#8ecae6", life: 2.0, t: 0 });
    Sfx.burstRing(CX, CY, "#8ecae6", 24, 110);
  }

  // ========== M. 金币翻倍 ==========
  // 持续期间击杀金币 ×2
  function effectGold(answer, floatTexts, Sfx) {
    const duration = Math.min(15, Math.max(8, Math.floor(answer / 6)));
    activeEffects.goldBoost.active = true;
    activeEffects.goldBoost.timer = duration;
    floatTexts.push({ x: CX, y: CY, text: "💰 金币×2 " + duration + "秒", color: "#ffd166", life: 2.0, t: 0 });
    Sfx.burstGlow(CX, CY, "#ffd166", 6, 70);
  }

  // ========== N/O. 射速提升 ==========
  // 10 秒内攻击冷却 ×0.6（结束恢复原来的 fireRate）
  function effectRapid(answer, mage, floatTexts, Sfx) {
    const duration = 10;
    if (activeEffects.rapidFire.active && mage._savedFireRate !== undefined) {
      mage.fireRate = mage._savedFireRate;   // 重新触发时先恢复，避免叠加
    }
    activeEffects.rapidFire.active = true;
    activeEffects.rapidFire.timer = duration;
    mage._savedFireRate = mage.fireRate || 0.6;
    mage.fireRate = Math.max(0.18, mage._savedFireRate * 0.6);
    floatTexts.push({ x: CX, y: CY, text: "⚡ 射速提升 " + duration + "秒", color: "#ffd166", life: 2.0, t: 0 });
    Sfx.burstGlow(CX, CY, "#ffd166", 4, 60);
  }

  // ========== Q/R. 星辰爆破 ==========
  // 全场非首领敌人损失 40% 最大生命（残血直接被炸死）
  function effectNova(answer, enemies, floatTexts, Sfx, onKill) {
    let hitCount = 0, killCount = 0;
    for (const e of enemies) {
      if (!e.alive || e.isBoss) continue;
      const dmg = Math.ceil(e.maxHp * 0.4);
      e.hp = Math.max(0, e.hp - dmg);
      hitCount++;
      floatTexts.push({ x: e.x, y: e.y - 20, text: "💥 -" + dmg, color: "#ffd166", life: 1.0, t: 0 });
      if (e.hp <= 0) {
        e.alive = false;
        killCount++;
        if (onKill) onKill(e);
      }
    }
    if (hitCount > 0) {
      floatTexts.push({ x: CX, y: CY, text: "💫 星辰爆破 ×" + hitCount, color: "#ffd166", life: 2.0, t: 0 });
      Sfx.burstRing(CX, CY, "#ffd166", 30, 140);
    }
  }

  // ========== 效果更新（每帧调用） ==========
  function updateEffects(dt, mage, enemies, floatTexts) {
    // 时间冻结
    if (activeEffects.freeze.active) {
      activeEffects.freeze.timer -= dt;
      if (activeEffects.freeze.timer <= 0) {
        activeEffects.freeze.active = false;
        floatTexts.push({ x: CX, y: CY, text: "❄️ 冻结结束", color: "#7ec8e3", life: 1.0, t: 0 });
      }
    }

    // 时间减速
    if (activeEffects.slowmo.active) {
      activeEffects.slowmo.timer -= dt;
      if (activeEffects.slowmo.timer <= 0) {
        activeEffects.slowmo.active = false;
        floatTexts.push({ x: CX, y: CY, text: "🕐 减速结束", color: "#a0c4ff", life: 1.0, t: 0 });
      }
    }

    // 双倍经验
    if (activeEffects.expBoost.active) {
      activeEffects.expBoost.timer -= dt;
      if (activeEffects.expBoost.timer <= 0) {
        activeEffects.expBoost.active = false;
        floatTexts.push({ x: CX, y: CY, text: "✨ 双倍经验结束", color: "#ffd166", life: 1.0, t: 0 });
      }
    }

    // 伤害提升
    if (activeEffects.dmgBoost.active) {
      activeEffects.dmgBoost.timer -= dt;
      if (activeEffects.dmgBoost.timer <= 0) {
        activeEffects.dmgBoost.active = false;
        if (mage._savedDmgMult !== undefined) {
          mage.dmgMult = mage._savedDmgMult;
          delete mage._savedDmgMult;
        }
        floatTexts.push({ x: CX, y: CY, text: "💪 伤害恢复", color: "#ff6b6b", life: 1.0, t: 0 });
      }
    }

    // 城墙护盾
    if (activeEffects.shield.active) {
      activeEffects.shield.timer -= dt;
      if (activeEffects.shield.timer <= 0) {
        activeEffects.shield.active = false;
        floatTexts.push({ x: CX, y: CY, text: "🛡️ 护盾结束", color: "#8ecae6", life: 1.0, t: 0 });
      }
    }

    // 金币翻倍
    if (activeEffects.goldBoost.active) {
      activeEffects.goldBoost.timer -= dt;
      if (activeEffects.goldBoost.timer <= 0) {
        activeEffects.goldBoost.active = false;
        floatTexts.push({ x: CX, y: CY, text: "💰 金币加成结束", color: "#ffd166", life: 1.0, t: 0 });
      }
    }

    // 射速提升
    if (activeEffects.rapidFire.active) {
      activeEffects.rapidFire.timer -= dt;
      if (activeEffects.rapidFire.timer <= 0) {
        activeEffects.rapidFire.active = false;
        if (mage && mage._savedFireRate !== undefined) {
          mage.fireRate = mage._savedFireRate;
          delete mage._savedFireRate;
        }
        floatTexts.push({ x: CX, y: CY, text: "⚡ 射速恢复", color: "#ffd166", life: 1.0, t: 0 });
      }
    }
  }

  // ========== 获取多重射击数量 ==========
  function consumeMultiShot() {
    if (!activeEffects.multiShot.active) return 1;
    const count = activeEffects.multiShot.count;
    activeEffects.multiShot.uses--;
    if (activeEffects.multiShot.uses <= 0) {
      activeEffects.multiShot.active = false;
      activeEffects.multiShot.count = 0;
      activeEffects.multiShot.uses = 0;
    }
    return 1 + count;  // 基础1颗 + 额外X颗
  }

  // ========== 检查冻结状态 ==========
  function isFrozen() {
    return activeEffects.freeze.active;
  }

  // ========== 获取减速因子 ==========
  function getSlowmoFactor() {
    return activeEffects.slowmo.active ? 0.4 : 1.0;
  }

  // ========== 应用宝箱题效果 ==========
  function applyChestEffect(type, answer, ctx) {
    const { mage, enemies, floatTexts, Sfx, score, onKill } = ctx;
    switch (type) {
      case 'chestA': effectA(answer, mage, floatTexts, Sfx, score); break;
      case 'chestB': effectB(answer, enemies, floatTexts, Sfx, onKill); break;
      case 'chestC': effectC(answer, floatTexts, Sfx); break;
      case 'chestE': effectE(answer, floatTexts, Sfx); break;
      case 'chestF': effectF(answer, floatTexts, Sfx); break;
      case 'chestH': effectH(answer, floatTexts, Sfx); break;
      case 'chestI': effectI(answer, mage, floatTexts, Sfx); break;
      case 'chestJ': effectJ(answer, enemies, floatTexts, Sfx, onKill); break;
      case 'chestK':
      case 'chestL': effectShield(answer, floatTexts, Sfx); break;
      case 'chestM': effectGold(answer, floatTexts, Sfx); break;
      case 'chestN':
      case 'chestO': effectRapid(answer, mage, floatTexts, Sfx); break;
      case 'chestP': effectH(answer, floatTexts, Sfx); break;
      case 'chestQ':
      case 'chestR': effectNova(answer, enemies, floatTexts, Sfx, onKill); break;
    }
  }

  // ========== 获取经验倍率 ==========
  function getExpBoost() {
    return activeEffects.expBoost.active ? 2 : 1;
  }

  // ========== 获取金币倍率（击杀金币用）==========
  function getGoldMult() {
    return activeEffects.goldBoost.active ? 2 : 1;
  }

  // ========== 检查护盾状态 ==========
  function isShielded() {
    return activeEffects.shield.active;
  }

  // ========== 重置所有效果 ==========
  function resetEffects(mage) {
    activeEffects.freeze = { active: false, timer: 0 };
    activeEffects.slowmo = { active: false, timer: 0 };
    activeEffects.expBoost = { active: false, timer: 0 };
    activeEffects.dmgBoost = { active: false, timer: 0, mult: 1 };
    activeEffects.multiShot = { active: false, count: 0, uses: 0 };
    activeEffects.shield = { active: false, timer: 0 };
    activeEffects.goldBoost = { active: false, timer: 0 };
    activeEffects.rapidFire = { active: false, timer: 0 };
    if (mage) {
      delete mage._savedDmgMult;
      if (mage._savedFireRate !== undefined) {
        mage.fireRate = mage._savedFireRate;
        delete mage._savedFireRate;
      }
    }
  }

  window.ChestEffects = {
    applyChestEffect,
    updateEffects,
    consumeMultiShot,
    isFrozen,
    isShielded,
    getSlowmoFactor,
    getExpBoost,
    getGoldMult,
    resetEffects,
    activeEffects,  // 暴露给渲染层用于显示效果状态
  };
})();
