/* ===== main.js - Single Mage Mode ===== */
/* 只保留 3D 版本：竖屏版已下线，2D 战场视图与切换开关也已移除，
   本文件只由 desktop.html（横屏）加载，3D 场景由 3d/game3d.js 负责。 */
(function () {
  const $ = (id) => document.getElementById(id);
  const canvas = $("stage");
  const ctx = canvas.getContext("2d");
  const GEO = Ent.GEO, W = GEO.W, H = GEO.H;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const MAX_LIFE = 10;
  /* 城墙：只有漏怪会扣，答错不扣（答对必倒一只，答错只是没开枪） */
  const LEAK_DMG = 4, BOSS_LEAK_DMG = 16, ACT_REPAIR = 70;
  const RESTART_GUARD_MS = 800;
  const SAVE_KEY = "mathguard_progress";   /* 暂停时的局内存档：刷新后可选恢复 */
  const PATHS = Ent.PATHS, PATH = Ent.PATH, MAGE = Ent.MAGE, DECORATIONS = Ent.DECORATIONS;

  const COMBO_BONUS = Ent.COMBO_BONUS, ENEMY_TYPES = Ent.ENEMY_TYPES;
  const ACTS = Ent.ACTS;
  /* 3D 版本（唯一版本）：战场固定由 Game3D 渲染，没有 2D 回退 */
  let view3dActive = false;
  let view3dError = null;
  /* 房间制（参考杀戮尖塔）+ 跨局成长：桌面版固定加载 rooms.js */
  const ROOM_MODE = true;
  const RESTART_LABEL = '🏕 回营地 · 再来一局';
  let SPEED_MULT = 1;        // 进阶难度/光环对走路速度的倍率
  /* 位数够了之后还要"手停下来"多久才替她提交。
     12-06 他拍板：不要发射按钮，答完就自动发射 —— 宽限回到原来那种很短的一下下，
     只是留一点余地给"答案位数多、最后一位还在按"的情况。 */
  const IDLE_BASE = 0.2, IDLE_MIN = 0.2, IDLE_MAX = 0.35;
  function autoSubmitDelay() {
    const q = mage.question;
    /* 竖式题用当前行的答案估算，避免按最终积位数拖长延迟 */
    const ans = (q && q.isColumn && q.steps) ? q.steps[q.stepIdx].answer : (q && q.answer);
    let extra = 0;
    if (ans != null && window.TimeEstimate) { try { extra = TimeEstimate.estimate({ answer: ans, text: q.text, type: q.type }).input * 0.8; } catch (e) { extra = 0; } }
    if (!extra && ans != null) extra = String(ans).replace(/[^0-9]/g, '').length * 0.32;
    return Math.max(IDLE_MIN, Math.min(IDLE_MAX, IDLE_BASE + extra));
  }

  const USERS = ["Sally", "Pax", "Beta"];
  const USER_EMOJIS = { Sally: "\u{1F467}", Pax: "\u{1F9D2}", Beta: "\u{1F476}" };
  const USERNAME_RE = /^[\u4e00-\u9fffA-Za-z0-9_\-]{1,20}$/;
  function isValidUsername(u) { return typeof u === 'string' && USERNAME_RE.test(u); }
  const storedUser = localStorage.getItem("mathguard_current_user") || "";
  let currentUser = isValidUsername(storedUser) ? storedUser : "";

  function getUserScores() { return localStorage.getItem("mathguard_user_scores") ? JSON.parse(localStorage.getItem("mathguard_user_scores")) : {}; }
  function saveUserScores(s) { localStorage.setItem("mathguard_user_scores", JSON.stringify(s)); }
  function getUserBestScore(u) { const s = getUserScores(); return (s[u] && s[u].best) || 0; }
  function updateUserScore(u, n) {
    const s = getUserScores();
    if (!s[u]) s[u] = { best: 0, history: [] };
    if (n > s[u].best) s[u].best = n;
    s[u].history.push({ score: n, date: Date.now() });
    if (s[u].history.length > 10) s[u].history = s[u].history.slice(-10);
    saveUserScores(s);
  }
  function setCurrentUser(u) {
    currentUser = u;
    localStorage.setItem("mathguard_current_user", u);
    updateUserDisplay();
    if (typeof MathGen !== 'undefined' && MathGen.setUser) MathGen.setUser(u);  // 按用户切换薄弱题型权重表
  }
  function updateUserDisplay() {
    const display = $("current-user-display");
    if (display) {
      const emoji = USER_EMOJIS[currentUser] || "🎮";
      display.textContent = emoji + " " + currentUser;
    }
  }
  function showUsernameScreen() {
    const screen = $("username-screen");
    if (screen) {
      screen.classList.remove("hidden");
      const input = $("username-input");
      if (input) {
        input.value = currentUser;
        setTimeout(() => input.focus(), 100);
      }
    }
    hideUserMenu();
  }
  function hideUsernameScreen() {
    const screen = $("username-screen");
    if (screen) {
      screen.classList.add("hidden");
    }
  }
  function toggleUserMenu(event) {
    event.stopPropagation();
    const menu = $("user-menu");
    if (menu) {
      menu.classList.toggle("hidden");
    }
  }
  function hideUserMenu() {
    const menu = $("user-menu");
    if (menu) {
      menu.classList.add("hidden");
    }
  }
  function clearLocalData() {
    if (confirm("确定要清空所有本地数据吗？\n这将删除所有用户的分数记录，但不会影响答题统计数据。")) {
      localStorage.removeItem("mathguard_user_scores");
      localStorage.removeItem("mathguard_current_user");
      localStorage.removeItem(SAVE_KEY);
      currentUser = "";
      hideUserMenu();
      showUsernameScreen();
      alert("本地存储已清空，请重新输入用户名");
    }
  }
  
  // Menu click handlers (replacing inline onclick)
  $("current-user-display").addEventListener("click", (e) => { e.stopPropagation(); toggleUserMenu(e); });
  $("menu-switch-user").addEventListener("click", () => showUsernameScreen());
  $("menu-clear-data").addEventListener("click", () => clearLocalData());

  let enemies = [], bullets = [], floatTexts = [], lightningArcs = [];
  let score = 0, combo = 0, maxCombo = 0, kills = 0;
  let elapsed = 0;
  let spawnTimer = 0, running = false, paused = false, gameOver = false;
  let lastTime = 0, animId = 0, inputBuf = "";
  /* ---- 右上角帧率角标：按真实 rAF 间隔每 0.5 秒结算一次 ---- */
  let fpsValue = 0, fpsWinT = 0, fpsWinN = 0;
  function fpsTick(ts) {
    fpsWinN++;
    if (!fpsWinT) { fpsWinT = ts; return; }
    const span = ts - fpsWinT;
    if (span >= 500) { fpsValue = Math.round(fpsWinN * 1000 / span); fpsWinT = ts; fpsWinN = 0; }
  }
  function fpsBadgeLabel() { return (fpsValue > 0 ? fpsValue : "--") + " FPS"; }
  function fpsBadgeWidth() {
    ctx.save(); ctx.font = "bold 14px \"Microsoft YaHei\", sans-serif";
    const w = Math.ceil(ctx.measureText(fpsBadgeLabel()).width) + 20;
    ctx.restore();
    return w;
  }
  function drawFpsBadge() {
    if (!running) return;
    const label = fpsBadgeLabel();
    const bw = fpsBadgeWidth(), bh = 24, x = W - 14 - bw, y = 10;
    const col = fpsValue >= 50 ? "#7fe0a0" : fpsValue >= 28 ? "#ffd166" : "#ff6b6b";
    ctx.save();
    ctx.beginPath(); roundRect(ctx, x, y, bw, bh, 8);
    ctx.fillStyle = "rgba(8, 15, 30, 0.74)"; ctx.fill();
    ctx.strokeStyle = "rgba(120, 180, 255, 0.4)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.font = "bold 14px \"Microsoft YaHei\", sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = col;
    ctx.fillText(label, x + bw / 2, y + bh / 2 + 1);
    ctx.restore();
  }
  let restartUnlockTimer = 0, restartPointerArmed = false;
  let autoSubmitTimer = 0;
  let totalLeaks = 0, totalAnswers = 0, correctAnswers = 0;
  let answerLog = [];
  /* ---- 幕（局长骨架）+ 手感相关状态 ---- */
  let act = 1, actElapsed = 0, actBossDone = false, actBossKilled = false, actBossLeaked = false, won = false;
  let actBossKind = null;    /* 本幕实际出场的 Boss kind（会话框故事：战后残影按它取，12-20） */
  let runSeed = 1, bossPick = [], miniPick = [], bossAffix = [], runModKey = 'none', runModAnnounced = false, weatherKey = 'clear';   /* 12-19：每局场景种子 + 三幕 Boss / 小王 / Boss 词缀 / 群落特性预抽结果；12-22 加 weatherKey 天候（见 rollRun） */
  let shotQueue = [];        // 答对了但箭还在冷却 → 攒着，冷却一到立刻放，绝不白答
  let lockedTarget = null;   // 点地图圈住的目标；不点就自动打最靠近城墙的那只
  let autoTarget = null;     // 自动锁定的那一只（只用于画面标记）
  let lastKeyRealTime = 0;   // 上一次按键的真实时刻（自动提交要"手停下来"才算）
  let wrongTries = 0;        // 当前这题答错几次（错两次自动把技巧亮出来）
  let recentCorrectTs = []; // 最近 60 秒答对的时间戳，用来把出怪节奏贴到她的真实手速
  let questionStartMs = 0;  // 当前这道题是什么时候显示出来的，用来判断"快速答对"（<8 秒）
  let dotHintShown = false;  // 当前这题是否提醒过"小数点只需一个"
  let shake = 0;             // 击杀/screen shake
  let chargeFlash = 0;       // 场上没怪时答对 → 蓄力，下一只一进场就爆
  /* 12-19 下午 彩蛋：连续答对计数 + 龙临/流星雨状态 + 覆盖层特效 */
  let answerStreak = 0;
  /* 12-20 连对奖励：整道题一次做对才 +1 连对；速度星累计进本条连对，平均星数决定奖励品质（铜/银/金） */
  let streakStars = 0;       // 当前这条连对累计的速度星总数（均值 = streakStars / answerStreak）
  let qHadWrong = false;     // 当前这道题是否答错过（答错后改对不算一次做对，也不加连对）
  let qActiveMs = 0;         // 当前这道题的有效答题时间（逐帧累计，不含暂停/地图/奖励/宝箱弹窗）
  let qLastStars = 0;        // 最近一道题拿到的速度星（1~3）
  let lastStreakReward = null; // 最近一次连对奖励发放结果（调试/测试用）
  let eggRun = { dragon: 0, meteor: 0, thunder: 0, sandglass: 0, dragongod: 0, ironwall: 0, dragonboss: 0, castlepeek: 0, barehand: 0 };
  let dragon = null;          // { t, max, age, breath, bossBreath, fires:[], fireCount, lastTarget, god? }
  let meteorRain = null;      // { t, left, next, max }
  let eggFx = [];             // 覆盖层：流星/火雨拖尾/撞击
  let eggMeteorSeq = 0, eggMeteorLast = null;
  let thunderStorm = null;    // 雷劫·天罚 { t, age, left, next }（left 落完后再留 0.5s 余辉）
  let thunderFx = [];         // 落雷折线（3D 雷柱由 Game3D 画）
  let eggThunderSeq = 0, eggThunderLast = null, eggFlash = 0;
  /* 12-19 晚 新彩蛋状态：时之沙漏 / 龙神火雨 / 借龙屠魔处决 / 铁壁 / 城墙探头 / 素手行者 */
  let sandglass = null;       // { t, max, age, ext, extMax } 时停：t 剩余秒数
  let fireRain = null;        // 龙神结束火雨 { t, left, next }
  let eggFireSeq = 0, eggFireLast = null;
  let dragonExec = null;      // 借龙屠魔处决演出 { id, t, max, hit, x, y, boss }
  let dragonExecSeq = 0;
  let eggGolem = null;        // 城墙探头奖励：城墙巨像出击 { id, t, max, x, y }
  let eggGolemSeq = 0;
  let ironWall = false;       // 本局已得铁壁：城墙镀金（3D 金色盾罩）
  let pendingIronwall = false;// 整幕零漏怪达成，下一幕开局生效
  let barehandGlow = false;   // 本局已得素手行者：法师金拳套光环
  let actLeaks = 0;           // 本幕漏怪数（铁壁判定）
  let actUsedCharge = false;  // 本幕是否用过蓄力弹（素手行者判定）
  let actEggChecked = false;  // 本幕整幕类彩蛋是否已结算
  let castlePeekArmed = false;// 进 Boss 房时城防见底：城门探头预兆中（城墙探头）
  let questionStartTime = 0;
  let firstInputTime = 0;
  let inputModifications = 0;

  // 宝箱题状态
  let chestQuestion = null;           // 当前宝箱题 {type, text, answer, options, hint}
  let chestOnMap = null;              // 地图上的宝箱对象 {x, y, pulse}
  let chestSelectedIndex = -1;        // 玩家选择的选项索引
  let chestFeedbackTimer = 0;         // 答题反馈显示计时
  let chestFeedbackCorrect = false;   // 答题是否正确
  let chestQuestionOpen = false;      // 宝箱题目界面是否打开
  let killsSinceLastChest = 0;        // 上次宝箱掉落后的击杀数
  const MIN_KILLS_FOR_CHEST = 8;      // 至少击杀 8 只怪才可能掉落宝箱
  const PITY_KILLS = 20;              // 保底：击杀 20 只必掉宝箱
  let hasSubmitted = false;
  let inputDirty = false;     // 玩家动过输入才允许自动提交；否则答错后会每 0.2 秒把同一个错答案再交一遍
  let chestOpenRealTime = 0;          // 宝箱题打开时的真实时间（毫秒）
  const CHEST_HINT_DELAY = 30;        // 提示按钮延迟显示时间（秒）
  const CHEST_PANEL_W = 600;          // 宝箱题面板宽度
  const CHEST_CLOSE_DELAY = 0.28;     // 答完后至少过这么久才显示/允许关闭，防手快连点误关
  const CHEST_FADE = 0.16;            // 奖励框 / 关闭按钮弹入动画时长（秒）
  let chestHover = null;              // 鼠标悬停目标：'opt0'..'opt3' / 'hint' / 'close' / null
  let chestPressed = null;            // 按住中的目标（按下反馈）
  let chestAnsweredAt = 0;            // 提交答案的时刻（毫秒）
  let chestPanelHAnim = 0;            // 面板高度过渡动画的当前值

  function logAnswer(question, userAnswer, isCorrect) {
    const timeSpent = questionStartTime > 0 ? (Date.now() - questionStartTime) / 1000 : 0;
    const thinkingTime = firstInputTime > 0 ? (firstInputTime - questionStartTime) / 1000 : 0;
    answerLog.push({
      timestamp: Date.now(),
      questionText: question.text,
      questionType: question.type,
      difficulty: question.difficulty,
      correctAnswer: question.answer,
      userAnswer: userAnswer,
      isCorrect: isCorrect,
      timeSpent: Math.round(timeSpent * 10) / 10,
      thinkingTime: Math.round(thinkingTime * 10) / 10,
      inputModifications: inputModifications,
    });
  }

  function resetQuestionTracking() {
    questionStartTime = Date.now();
    firstInputTime = 0;
    inputModifications = 0;
    hasSubmitted = false;
    dotHintShown = false;
    qActiveMs = 0; qHadWrong = false;
  }

  /* 宝箱题也记一笔答题日志（questionType: chestX），后台/错误本可见。
     不动 totalAnswers/correctAnswers，避免影响正确率相关的机制。 */
  function logChestAnswer(question, userAnswer, isCorrect) {
    const timeSpent = chestOpenRealTime > 0 ? Math.round((Date.now() - chestOpenRealTime) / 100) / 10 : 0;
    answerLog.push({
      timestamp: Date.now(),
      questionText: question.text,
      questionType: question.type,
      difficulty: question.difficulty,
      correctAnswer: question.answer,
      userAnswer: String(userAnswer),
      isCorrect: isCorrect,
      timeSpent: timeSpent,
      thinkingTime: timeSpent,
      inputModifications: 0,
    });
  }

  async function submitAnswerLog() {
    if (answerLog.length === 0) return;
    const data = {
      user: currentUser,
      sessionDate: Date.now(),
      gameDuration: Math.round(elapsed),
      score: score,
      kills: kills,
      totalAnswers: totalAnswers,
      correctAnswers: correctAnswers,
      accuracy: totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0,
      answers: answerLog,
    };
    try {
      await fetch('/api/answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } catch (e) {
      console.warn('Failed to submit answer log:', e);
    }
    saveAnswerCheckpoint();
  }

  /* 静态站没有 /api/answers，本地留一份，中途关掉浏览器也不全丢 */
  function saveAnswerCheckpoint() {
    try {
      localStorage.setItem("mathguard_last_log", JSON.stringify(Object.assign({ savedAt: Date.now(), act: act }, {
        user: currentUser, gameDuration: Math.round(elapsed), score: score, kills: kills,
        totalAnswers: totalAnswers, correctAnswers: correctAnswers, answers: answerLog,
      })));
    } catch (e) { /* 存不下就算了，不影响玩 */ }
  }

  const CHAR_REWARD = {
    'fire_mage': { id: 'fire_splash', cat: 'char', tier: 2, name: '烈焰飞溅', emoji: '🔥', desc: '击杀30%概率溅射60范围', apply: () => { mage.fireSplash = true; } },
    'ice_witch': { id: 'ice_shield', cat: 'char', tier: 2, name: '寒冰护盾', emoji: '❄️', desc: '每25秒获得冰盾挡一次漏怪', apply: () => { mage.iceShield = true; mage.iceShieldTimer = 25; mage.iceShieldActive = false; } },
    'nature_druid': { id: 'druid_heal', cat: 'char', tier: 2, name: '生命绽放', emoji: '🌿', desc: '每次击杀回复1HP', apply: () => { mage.druidHeal = true; } },
    'shadow_warlock': { id: 'shadow_power', cat: 'char', tier: 2, name: '暗影之力', emoji: '🌑', desc: '每一箭伤害 +25%', apply: () => { mage.shadowPower = true; mage.dmgMult = (mage.dmgMult || 1) * 1.25; } },
  };

  function getRewardPool() {
    /* 房间制：卡池来自 rooms.js 的卡片表（含用星尘解锁的新卡） */
    if (ROOM_MODE) return Rooms.cardPool(MAGE.sprite);
    return [
      { id: 'dmg10', cat: 'atk', tier: 1, name: '攻击+10%', emoji: '⚔️', desc: '每发更疼一点', apply: () => { mage.dmgMult = (mage.dmgMult || 1) * 1.1; } },
      { id: 'dmg20', cat: 'atk', tier: 2, name: '攻击+20%', emoji: '🗡️', desc: '升级箭种前的主力', apply: () => { mage.dmgMult = (mage.dmgMult || 1) * 1.2; } },
      { id: 'proj1', cat: 'proj', tier: 2, name: '投射物+1', emoji: '🎯', desc: '一次打两只', apply: () => { mage.projectiles = (mage.projectiles || 1) + 1; } },
      { id: 'proj2', cat: 'proj', tier: 3, name: '投射物+2', emoji: '💫', desc: '一次打三只', apply: () => { mage.projectiles = (mage.projectiles || 1) + 2; } },
      { id: 'rate', cat: 'atk', tier: 2, name: '射速+20%', emoji: '⏩', desc: '冷却更短，连击更好接', apply: () => { mage.fireRate = Math.max(0.18, (mage.fireRate || MAGE.baseFireRate) * 0.8); } },
      { id: 'splash', cat: 'aoe', tier: 2, name: '爆炸范围+25', emoji: '💥', desc: '落点周围一起挨打', apply: () => { mage.splashBonus = (mage.splashBonus || 0) + 25; } },
      { id: 'chain', cat: 'aoe', tier: 3, name: '连锁+1 只', emoji: '🔗', desc: '雷链箭多穿一只', apply: () => { mage.chainBonus = (mage.chainBonus || 0) + 1; } },
      { id: 'queue', cat: 'feel', tier: 2, name: '上膛+1', emoji: '🔫', desc: '答对太快也不浪费，能攒一发', apply: () => { mage.queueMax = Math.min(4, (mage.queueMax || 1) + 1); } },
      { id: 'xpboost', cat: 'xp', tier: 1, name: '经验+30%', emoji: '📚', desc: '升级更快，卡拿得更多', apply: () => { mage.xpMult = (mage.xpMult || 1) * 1.3; } },
      { id: 'killheal', cat: 'hp', tier: 2, name: '击杀回血+2', emoji: '🩹', desc: '每倒一只回 2 点城防', apply: () => { mage.killHeal = (mage.killHeal || 0) + 2; } },
      { id: 'heal', cat: 'hp', tier: 1, name: '回复40城防', emoji: '💚', desc: '把漏怪挖的坑补回来', apply: () => { mage.hp = Math.min(mage.maxHp, mage.hp + 40); } },
      { id: 'maxhp', cat: 'hp', tier: 2, name: '城防上限+40', emoji: '❤️', desc: '能多漏几只', apply: () => { mage.maxHp += 40; mage.hp += 40; } },
      CHAR_REWARD[MAGE.sprite],
    ];
  }

  let pendingRewards = null;
  let level = 1;
  let currentXP = 0;
  let xpToNextLevel = 80;

  function gainXP(amount) {
    // 应用宝箱双倍经验效果
    const expMult = (typeof ChestEffects !== 'undefined') ? ChestEffects.getExpBoost() : 1;
    currentXP += Math.round(amount * expMult * (mage.xpMult || 1));
    while (currentXP >= xpToNextLevel) {
      currentXP -= xpToNextLevel;
      level++;
      xpToNextLevel = Math.round(80 * Math.pow(1.3, level - 1));
      /* 横屏房间制：升级不再掉卡（卡只从房间/商店/宝箱/奇遇来），改给金币 + 回一点城防 */
      if (ROOM_MODE) { Rooms.onLevelUp(level); continue; }
      tryDropReward(mage.x, mage.y - 60, false);
      floatTexts.push({ x: mage.x, y: mage.y - 100, text: "⬆️ 升级! Lv." + level, color: "#ffd166", life: 1.5, t: 0 });
      SFX.correct();
    }
    updateHUD();
  }

  function tryDropReward(x, y, big, opts) {
    if (pendingRewards) return;
    const pool = getRewardPool();
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const want = (opts && opts.want) || (big ? 3 : 2);
    const minTier = (opts && opts.minTier) || (big ? 2 : 1);
    const order = shuffled.filter(r => r.tier >= minTier).concat(shuffled);
    const choices = [];
    /* 先保证类别不同（不会三张全是加攻击），不够再放宽 */
    for (const strict of [true, false]) {
      for (const r of order) {
        if (choices.length >= want) break;
        if (choices.includes(r)) continue;
        if (strict && choices.some(c => c.cat === r.cat)) continue;
        choices.push(r);
      }
    }
    pendingRewards = { choices, x, y, t: 0, big: !!big, title: opts && opts.title,
      picks: (opts && opts.picks) || 1, taken: 0 };
    SFX.correct();
  }

  function applyReward(idx) {
    if (!pendingRewards || idx < 0 || idx >= pendingRewards.choices.length) return;
    const reward = pendingRewards.choices[idx];
    if (ROOM_MODE) Rooms.applyCard(reward); else reward.apply();
    floatTexts.push({ x: mage.x, y: mage.y - 60, text: reward.emoji + ' ' + reward.name, color: "#ffd166", life: 1.2, t: 0 });
    pendingRewards.taken = (pendingRewards.taken || 0) + 1;
    /* 正确率高的房间可以挑两张：挑完第一张不关面板，把已选的从选项里拿掉继续挑 */
    if (pendingRewards.picks > 1 && pendingRewards.taken < pendingRewards.picks) {
      pendingRewards.choices.splice(idx, 1);
      SFX.correct();
      updateHUD();
      return;
    }
    pendingRewards = null;
    if (ROOM_MODE) Rooms.onRewardTaken();
    updateHUD();
  }

  let mage = { x: MAGE.x, y: MAGE.y, question: null, cooldown: 0, flashTimer: 0, dmg: MAGE.baseDmg, range: MAGE.baseRange, fireRate: MAGE.baseFireRate, projectiles: 1, projSizeMult: 1, hp: MAGE.baseHp, maxHp: MAGE.baseHp };

  function initMage() {
    mage.question = null; mage.cooldown = 0; mage.flashTimer = 0; mage.dmg = MAGE.baseDmg;
    mage.projectiles = 1; mage.projSizeMult = 1; mage.hp = MAGE.baseHp; mage.maxHp = MAGE.baseHp;
    mage.fireSplash = false; mage.iceShield = false; mage.iceShieldTimer = 25; mage.iceShieldActive = false;
    /* 房间制：箭种靠她挑、弹幕上限靠她买，所以每局从零开始 */
    mage.atkTier = 0; mage.projCapBonus = 0;
    mage.druidHeal = false; mage.shadowPower = false;
    /* 卡片带来的增量（旧代码里没有，新增） */
    mage.dmgMult = 1; mage.fireRate = MAGE.baseFireRate;
    mage.queueMax = 1; mage.splashBonus = 0; mage.chainBonus = 0;
    mage.xpMult = 1; mage.killHeal = 0; mage.charged = 0;
    /* 房间制新卡带来的增量（置零即可） */
    mage.goldBonus = 0; mage.bossBonus = 0; mage.slowAura = 0;
    mage.keepCombo = false; mage.firstShot = false; mage.revive = false;
    SPEED_MULT = 1;
    shotQueue.length = 0; lockedTarget = null; chargeFlash = 0;
    generateNewQuestion();
  }

  /* ============================================================
   * 星尘工坊 · 法师技能运行时（数据在 js/content-skills.js 的 window.DustSkills）
   * 规则：每局最多带 1 个技能（meta.skillEquip[当前法师]），默认不带；
   *       必须已拥有对应技能包、且 skill.mage 与当前法师一致，否则视为无技能。
   *       技能全部自动/被动触发，不占按键；所有挂点集中在本段的小函数里。
   *       技能 key = 技能 id 去掉 "skill_" 前缀（如 skill_fire_ember → fire_ember）。
   * ============================================================ */
  let SK = { def: null, key: '' };     // 本局携带的技能与运行时状态（skillBeginRun 时整体重建）
  let skillDelayed = [];               // 延迟生效的小效果 { t, fn }

  function skillKey() { return SK.key || ''; }
  function skillLater(t, fn) { skillDelayed.push({ t: t, fn: fn }); }

  /* 从存档解析本局携带的技能（没买包 / 法师不匹配 / id 不认识 一律当没带） */
  function resolveRunSkill() {
    if (!ROOM_MODE || !window.Rooms || !Rooms.meta || !window.DustSkills) return null;
    const m = Rooms.meta();
    const sprite = MAGE.sprite;
    const id = ((m.skillEquip || {})[sprite] || '');
    if (!id) return null;
    const sk = DustSkills.skills && DustSkills.skills[id];
    if (!sk || sk.mage !== sprite || !sk.pack) return null;
    if ((m.skillpacks || []).indexOf(sk.pack) < 0) return null;
    return sk;
  }

  /* 一局开始（startGame）：清空计数器、重新解析技能、执行开局被动（年轮 +10 上限） */
  function skillBeginRun() {
    skillDelayed = [];
    const def = resolveRunSkill();
    SK = {
      def: def, key: def ? String(def.id).replace(/^skill_/, '') : '',
      wallLeft: 0, vinesLeft: 0, wardLeft: 0,                          /* 每幕：火墙 / 藤蔓 / 冰甲·冰晶护盾 */
      rootsAct: 0, rootsUntil: 0, winterAct: 0, nightAct: 0,           /* 树根 / 永冬 / 夜幕 */
      stormAct: 0, storm: null, novaAct: 0, zeroUsed: false, zeroT: 0, /* 烈焰风暴 / 极寒新星 / 绝对零度 */
      moonAct: 0, meltT: 0,                                            /* 月华 / 熔甲 */
      tongueNext: false, snowballNext: false, strikeNext: false, cloneReady: false,
      embers: [], blasting: false,                                     /* 余烬 / 炎爆防重入 */
      winterUsed: false, phoenixUsed: false, treeUsed: false, treeShieldT: 0, myriadUsed: false, myriadT: 0,
    };
    if (SK.key === 'nature_rings') { mage.maxHp += 10; mage.hp = Math.min(mage.maxHp, mage.hp + 10); }
    skillOnActStart(1);
  }

  /* 每幕开场（startGame 的第 1 幕 + enterActRoomMode 的新一幕） */
  function skillOnActStart(n) {
    const k = skillKey();
    if (!k) return;
    SK.wallLeft = 0; SK.vinesLeft = 0; SK.wardLeft = 0;
    SK.rootsAct = 0; SK.winterAct = 0; SK.nightAct = 0;
    if (k === 'fire_wall') SK.wallLeft = 2;
    if (k === 'nature_vines') SK.vinesLeft = 2;
    if (k === 'ice_armor' || k === 'ice_shield') SK.wardLeft = 1;
    if (k === 'nature_roots') { SK.rootsAct = n; SK.rootsUntil = elapsed + 10; }
    if (k === 'shadow_nightfall') SK.nightAct = n;
    if (k === 'nature_sprout') {
      const before = mage.hp;
      mage.hp = Math.min(mage.maxHp, mage.hp + 6);
      if (mage.hp > before) floatTexts.push({ x: mage.x, y: mage.y - 70, text: "🌱 芽生 +" + Math.round(mage.hp - before) + " 城防", color: "#66cc33", life: 1.4, t: 0 });
    }
    if (k === 'shadow_step') {
      mage.charged = Math.min(3, (mage.charged || 0) + 1);
      floatTexts.push({ x: mage.x, y: mage.y - 84, text: "👣 影步：蓄力 +1", color: "#c8a0ff", life: 1.3, t: 0 });
    }
  }

  /* 怪刚进场（spawnEnemy 里、useCharge 之前）：火墙 / 藤蔓 */
  function skillOnSpawn(e) {
    const k = skillKey();
    if (!k || !e || !e.alive) return;
    if (k === 'fire_wall' && SK.wallLeft > 0) {
      SK.wallLeft--;
      skillLater(0.3, () => {
        if (!e.alive) return;
        floatTexts.push({ x: e.x, y: e.y - 34, text: "🧱 火墙!", color: "#ff8844", life: 0.8, t: 0 });
        Sfx.burstRing(e.x, e.y, "#ff8844", 26);
        damageEnemy(e, shotDamage(), { ally: true, mark: "🔥" });
      });
    } else if (k === 'nature_vines' && SK.vinesLeft > 0) {
      SK.vinesLeft--;
      e.freezeT = Math.max(e.freezeT || 0, 2);
      floatTexts.push({ x: e.x, y: e.y - 34, text: "🌿 藤蔓缠绕 2 秒", color: "#66cc33", life: 0.9, t: 0 });
    }
  }

  /* 起手一波溅射（碎冰 / 暗影锁链）：向最近的 count 只怪各打 frac 倍一箭伤害。
     溅射打死的怪不再触发新的溅射（SK._bouncing 防连锁滚雪球）。 */
  function skillBounce(from, count, frac, color, mark, label) {
    if (!from) return;
    const cand = enemies.filter(o => o.alive && o !== from && !o.isBoss)
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    let n = 0;
    SK._bouncing = (SK._bouncing || 0) + 1;
    try {
      for (const o of cand) {
        if (n >= count) break;
        lightningArcs.push({ x1: from.x, y1: from.y, x2: o.x, y2: o.y, t: 0, life: 0.32 });
        Sfx.burstSpark(o.x, o.y, color, 4, 80);
        n++;
        damageEnemy(o, Math.max(1, Math.round(shotDamage() * frac)), { ally: true, mark: mark });
      }
    } finally { SK._bouncing--; }
    if (n > 0) floatTexts.push({ x: from.x, y: from.y - 44, text: label + " ×" + n, color: color, life: 0.9, t: 0 });
  }

  /* 击杀（onEnemyKill 末尾）：余烬 / 炎爆 / 碎冰 / 影袭 / 暗痂 / 暗影锁链 */
  function skillOnKill(e) {
    const k = skillKey();
    if (!k) return;
    if (k === 'fire_ember') {
      /* 三条路在 1280 宽地图上门洞相隔约 400px，余烬搜索半径给 420 才够得着"旁边那一只" */
      let best = null, bd = 420;
      for (const o of enemies) {
        if (!o.alive || o === e || o.isBoss) continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y);
        if (d <= bd) { bd = d; best = o; }
      }
      if (best) {
        SK.embers.push({ target: best, t: 2 });
        floatTexts.push({ x: e.x, y: e.y - 42, text: "🔥 余烬", color: "#ff8844", life: 0.9, t: 0 });
      }
    } else if (k === 'fire_blast') {
      if (kills > 0 && kills % 12 === 0 && !SK.blasting) {
        SK.blasting = true;
        floatTexts.push({ x: W / 2, y: H * 0.34, text: "💥 炎爆！全场小怪各挨 1 发", color: "#ff8844", life: 1.4, t: 0 });
        SFX.boom(); shake = Math.max(shake, 8);
        skillLater(0.15, () => {
          for (const o of enemies.filter(x => x.alive && !x.isBoss)) {
            if (o.alive) damageEnemy(o, shotDamage(), { ally: true, mark: "🔥" });
          }
          SK.blasting = false;
        });
      }
    } else if (k === 'ice_shard') {
      if (!SK._bouncing) skillBounce(e, 2, 0.4, "#7ec8e3", "❄️", "❄️ 碎冰");
    } else if (k === 'shadow_strike') {
      if (kills > 0 && kills % 6 === 0 && !SK.strikeNext) {
        SK.strikeNext = true;
        floatTexts.push({ x: mage.x, y: mage.y - 92, text: "🗡️ 影袭就绪：下一箭 ×2", color: "#c8a0ff", life: 1.2, t: 0 });
      }
    } else if (k === 'shadow_scab') {
      if (kills > 0 && kills % 8 === 0) {
        if (ROOM_MODE && Rooms.addGold) Rooms.addGold(1);
        floatTexts.push({ x: e.x, y: e.y - 44, text: "🩹 暗痂 +1 金币", color: "#c8a0ff", life: 1.0, t: 0 });
      }
    } else if (k === 'shadow_chain') {
      if (kills > 0 && kills % 8 === 0 && !SK._bouncing) skillBounce(e, 3, 0.6, "#aa44ff", "🌑", "🌑 暗影锁链");
    }
  }

  /* 整题做完（finishQuestion 末尾）：连对 / 一次做对类技能 */
  function skillOnAnswer(firstTry) {
    const k = skillKey();
    if (!k || !firstTry) return;
    const st = answerStreak;
    if (k === 'fire_tongue' && st > 0 && st % 10 === 0) {
      SK.tongueNext = true;
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "🌋 火舌就绪：下一箭带溅射", color: "#ff8844", life: 1.2, t: 0 });
    } else if (k === 'ice_frostmark') {
      const t = findNearestEnemy();
      if (t) {
        t.freezeT = Math.max(t.freezeT || 0, 1.4);
        floatTexts.push({ x: t.x, y: t.y - 34, text: "❄️ 霜痕冻结 1.4s", color: "#7ec8e3", life: 0.8, t: 0 });
        Sfx.burstGlow(t.x, t.y, "#7ec8e3", 4, 40);
      }
    } else if (k === 'ice_snowball' && st > 0 && st % 8 === 0) {
      SK.snowballNext = true;
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "⛄ 雪球就绪：下一箭小范围冰冻", color: "#bfe9ff", life: 1.2, t: 0 });
    } else if (k === 'ice_winter' && !SK.winterUsed && st >= 15) {
      SK.winterUsed = true; SK.winterAct = act;
      for (const e of enemies) { if (e.alive) e.speed = baseSpeedOf(e); }
      floatTexts.push({ x: W / 2, y: H * 0.36, text: "🥶 永冬！本幕小怪速度 −25%", color: "#7ec8e3", life: 1.8, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#7ec8e3", 40);
    } else if (k === 'nature_bloom' && st > 0 && st % 5 === 0) {
      const before = mage.hp;
      mage.hp = Math.min(mage.maxHp, mage.hp + 2);
      if (mage.hp > before) floatTexts.push({ x: mage.x, y: mage.y - 92, text: "🌸 绽放 +" + Math.round(mage.hp - before) + " 城防", color: "#ff9fd0", life: 0.9, t: 0 });
    } else if (k === 'shadow_myriad' && !SK.myriadUsed && st >= 20) {
      SK.myriadUsed = true; SK.myriadT = 8;
      floatTexts.push({ x: W / 2, y: H * 0.36, text: "🌑 万影归宗！8 秒内每题多射 1 支影箭", color: "#c8a0ff", life: 1.8, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#aa44ff", 44);
    }
  }

  /* 万影归宗：多射的 1 支影箭（优先打另一只，只有一只就打它） */
  function skillShadowArrow(tgt) {
    let t = null;
    if (tgt) {
      const other = enemies.filter(o => o.alive && o !== tgt).sort((a, b) => advanceRatio(b) - advanceRatio(a))[0];
      t = other || (tgt.alive ? tgt : null);
    }
    if (!t) t = findNearestEnemy();
    if (!t) return;
    floatTexts.push({ x: mage.x, y: mage.y - 76, text: "🌑 影箭!", color: "#c8a0ff", life: 0.7, t: 0 });
    bullets.push({ x: mage.x, y: mage.y - 30, tx: t.x, ty: t.y, target: t, dmg: shotDamage(), speed: 720, color: "#aa44ff",
      type: "arrow", mageType: "shadow_warlock", sizeMult: 1, tier: curTier(), atkName: "影箭", splash: 0, chain: 0, nova: false, hitList: [], freezeR: 0 });
  }

  /* 漏怪抵挡（冰甲 / 冰晶护盾 / 生命之树护盾）；被挡下返回 true，不扣城防 */
  function skillBlockLeak(e) {
    const k = skillKey();
    if (!k) return false;
    if (k === 'nature_tree' && SK.treeShieldT > 0) {
      floatTexts.push({ x: mage.x, y: mage.y - 60, text: "🌲 生命之树护盾抵挡!", color: "#58d68d", life: 1.0, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#58d68d", 30);
      return true;
    }
    if ((k === 'ice_armor' || k === 'ice_shield') && SK.wardLeft > 0) {
      SK.wardLeft--;
      floatTexts.push({ x: mage.x, y: mage.y - 60, text: k === 'ice_armor' ? "🛡️ 冰甲抵挡!" : "🔰 冰晶护盾抵挡!", color: "#8ecae6", life: 1.0, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#7ec8e3", 28);
      return true;
    }
    return false;
  }
  /* 漏怪时（漏怪结算后）：荆棘还手 1 箭 */
  function skillOnLeak(e) {
    if (skillKey() !== 'nature_thorns') return;
    skillLater(0.12, () => {
      const t = findNearestEnemy();
      if (!t) return;
      floatTexts.push({ x: t.x, y: t.y - 34, text: "🌵 荆棘还手!", color: "#66cc33", life: 0.9, t: 0 });
      lightningArcs.push({ x1: mage.x, y1: mage.y - 30, x2: t.x, y2: t.y, t: 0, life: 0.3 });
      damageEnemy(t, shotDamage(), { ally: true, mark: "🌿" });
    });
  }
  /* 城防归零的救场（在「复活币」之后调用）；返回 true = 救回来了，不结束 */
  function skillOnLethal() {
    const k = skillKey();
    if (k === 'fire_phoenix' && !SK.phoenixUsed) {
      SK.phoenixUsed = true;
      mage.hp = Math.max(1, Math.round(mage.maxHp * 0.4));
      let hadBoss = false;
      for (const o of enemies) { if (o.alive) { if (o.isBoss) hadBoss = true; o.alive = false; } }
      if (hadBoss) { actBossKilled = true; actBossLeaked = false; }
      enemies = []; bullets.length = 0; shotQueue.length = 0; skillDelayed = []; SK.embers = []; SK.storm = null;
      floatTexts.push({ x: W / 2, y: H * 0.34, text: "🦅 凤凰涅槃！城防回到 40% 并清场", color: "#ffb347", life: 2.4, t: 0 });
      SFX.boom(); shake = Math.max(shake, 12);
      return true;
    }
    if (k === 'nature_tree' && !SK.treeUsed) {
      SK.treeUsed = true;
      mage.hp = Math.max(1, Math.round(mage.maxHp * 0.5));
      SK.treeShieldT = 5;
      floatTexts.push({ x: W / 2, y: H * 0.34, text: "🌲 生命之树！城防回到 50%，5 秒护盾", color: "#58d68d", life: 2.4, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#58d68d", 50);
      return true;
    }
    return false;
  }

  /* 每帧（update 里，updateEggs 之后）：延迟效果 + 定时触发类技能 + 状态计时 */
  function updateSkill(dt) {
    if (skillDelayed.length) {
      const list = skillDelayed; skillDelayed = [];
      for (const s of list) {
        s.t -= dt;
        if (s.t > 0) { skillDelayed.push(s); continue; }
        try { s.fn(); } catch (err) { console.warn("[skill] delayed fx failed:", err); }
      }
    }
    const k = skillKey();
    if (!k) return;
    /* 余烬：2 秒后灼烧目标（先取快照再清空，避免灼烧击杀新写的余烬被覆盖） */
    if (SK.embers && SK.embers.length) {
      const cur = SK.embers; SK.embers = [];
      for (const em of cur) {
        em.t -= dt;
        if (em.t > 0) { SK.embers.push(em); continue; }
        const t = em.target;
        if (t && t.alive) {
          floatTexts.push({ x: t.x, y: t.y - 30, text: "🔥 余烬灼烧", color: "#ff8844", life: 0.8, t: 0 });
          Sfx.burstSpark(t.x, t.y, "#ff8844", 5, 70);
          damageEnemy(t, Math.max(1, Math.round(shotDamage() * 0.3)), { ally: true, mark: "🔥" });
        }
      }
    }
    /* 生命之树：护盾剩余秒数 */
    if (SK.treeShieldT > 0) SK.treeShieldT = Math.max(0, SK.treeShieldT - dt);
    /* 万影归宗：多射影箭的 8 秒窗口 */
    if (SK.myriadT > 0) SK.myriadT = Math.max(0, SK.myriadT - dt);
    const hpRatio = mage.maxHp > 0 ? mage.hp / mage.maxHp : 1;
    /* 烈焰风暴：每幕 1 次，城防 ≤50% 自动全屏灼烧 5 秒（每秒 tick 一次，小怪各 25% 一箭伤害） */
    if (k === 'fire_storm') {
      if (!SK.storm && SK.stormAct !== act && hpRatio <= 0.5) {
        SK.stormAct = act; SK.storm = { t: 5, tick: 0 };
        floatTexts.push({ x: W / 2, y: H * 0.36, text: "🌪️ 烈焰风暴！全屏灼烧 5 秒", color: "#ff8844", life: 1.8, t: 0 });
        SFX.boom(); shake = Math.max(shake, 8);
      }
      if (SK.storm) {
        SK.storm.t -= dt; SK.storm.tick -= dt;
        if (SK.storm.tick <= 0) {
          SK.storm.tick = 1;
          for (const o of enemies.filter(x => x.alive && !x.isBoss)) {
            if (o.alive) damageEnemy(o, Math.max(1, Math.round(shotDamage() * 0.25)), { ally: true, mark: "🔥" });
          }
          Sfx.burstRing(W / 2, H * 0.45, "#ff8844", 100);
        }
        if (SK.storm.t <= 0) SK.storm = null;
      }
    }
    /* 熔甲：Boss 在场上时每 6 秒多削 1 格 */
    if (k === 'fire_meltarmor') {
      const boss = enemies.filter(o => o.alive && o.isBoss)[0];
      if (boss) {
        SK.meltT += dt;
        if (SK.meltT >= 6) {
          SK.meltT -= 6;
          if (boss.alive) {
            floatTexts.push({ x: boss.x, y: boss.y - 46, text: "🔨 熔甲：Boss −1 格", color: "#ffb347", life: 1.0, t: 0 });
            Sfx.burstSpark(boss.x, boss.y, "#ffb347", 6, 90);
            damageEnemy(boss, 1, { grids: 1, ally: true, mark: "🔥" });
          }
        }
      } else SK.meltT = 0;
    }
    /* 极寒新星：每幕 1 次，城防 ≤30% 全场冻结 3 秒 */
    if (k === 'ice_nova' && SK.novaAct !== act && hpRatio <= 0.3) {
      SK.novaAct = act;
      for (const o of enemies) { if (o.alive) o.freezeT = Math.max(o.freezeT || 0, 3); }
      floatTexts.push({ x: W / 2, y: H * 0.36, text: "🌟 极寒新星！全场冻结 3 秒", color: "#7ec8e3", life: 1.8, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#7ec8e3", 46);
    }
    /* 绝对零度：每局 1 次，城防 ≤40% 全场冻结 5 秒，期间伤害 +50% */
    if (k === 'ice_zero') {
      if (!SK.zeroUsed && hpRatio <= 0.4) {
        SK.zeroUsed = true; SK.zeroT = 5;
        for (const o of enemies) { if (o.alive) o.freezeT = Math.max(o.freezeT || 0, 5); }
        floatTexts.push({ x: W / 2, y: H * 0.36, text: "🧊 绝对零度！全场冻结 5 秒，伤害 +50%", color: "#bfe9ff", life: 2.0, t: 0 });
        SFX.boom(); shake = Math.max(shake, 8);
      }
      if (SK.zeroT > 0) SK.zeroT = Math.max(0, SK.zeroT - dt);
    }
    /* 月华：每幕 1 次，城防 ≤65% 自动回 20 城防 */
    if (k === 'nature_moonlight' && SK.moonAct !== act && hpRatio <= 0.65) {
      SK.moonAct = act;
      const before = mage.hp;
      mage.hp = Math.min(mage.maxHp, mage.hp + 20);
      floatTexts.push({ x: mage.x, y: mage.y - 74, text: "🌙 月华 +" + Math.round(mage.hp - before) + " 城防", color: "#cfe8ff", life: 1.8, t: 0 });
      Sfx.burstGlow(mage.x, mage.y - 30, "#cfe8ff", 6, 60);
    }
  }

  /* 右上角技能徽记：本局携带的星尘技能（emoji + 名字 + 当前状态；没带就不画） */
  function drawSkillBadge() {
    const def = SK.def;
    if (!def || !SK.key) return;
    let extra = "";
    if (SK.zeroT > 0) extra = " " + SK.zeroT.toFixed(1) + "s";
    else if (SK.myriadT > 0) extra = " " + Math.ceil(SK.myriadT) + "s";
    else if (SK.storm) extra = " " + Math.ceil(SK.storm.t) + "s";
    else if (SK.treeShieldT > 0) extra = " " + Math.ceil(SK.treeShieldT) + "s";
    else if (SK.strikeNext) extra = " ×2";
    else if (SK.tongueNext) extra = " 溅射";
    else if (SK.snowballNext) extra = " 冰冻";
    else if (SK.cloneReady) extra = " 就绪";
    else if (SK.wardLeft > 0) extra = " 🛡" + SK.wardLeft;
    const txt = def.emoji + " " + def.name + extra;
    const col = def.mage === 'ice_witch' ? "#7ec8e3" : def.mage === 'nature_druid' ? "#7fd66b" : def.mage === 'shadow_warlock' ? "#c08cff" : "#ff9f43";
    ctx.save();
    ctx.font = "bold 13px \"Microsoft YaHei\", sans-serif";
    const w = Math.ceil(ctx.measureText(txt).width) + 18, h = 24;
    const x = W - 12 - w, y = 86;
    ctx.fillStyle = "rgba(10,18,38,0.72)";
    ctx.beginPath(); roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#eaf2ff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(txt, x + 9, y + h / 2 + 1);
    ctx.restore();
  }

  // ========== 宝箱题系统 ==========
  /* 宝箱房里（只有宝箱、没有怪，等玩家点宝箱）：战斗题同样不算数 */
  function chestRoomWaiting() {
    if (!ROOM_MODE || typeof Rooms === "undefined" || !Rooms.state) return false;
    const r = Rooms.state().room;
    return !!(r && r.type === "chest" && r.state === "chest");
  }
  /* 宝箱题打开期间 / 宝箱房里：战斗题不可输入、不可提交、不可自动交卷 */
  function battleAnswerBlocked() {
    return !!(chestQuestionOpen || chestRoomWaiting());
  }
  function spawnChestOnMap(x, y) {
    if (typeof ChestGen === 'undefined') return;
    // 在地图随机位置生成宝箱（房间制的宝箱房会给一个固定位置）
    const chestX = x != null ? x : 100 + Math.random() * (W - 200);
    const chestY = y != null ? y : 100 + Math.random() * (H - 300);
    chestOnMap = { x: chestX, y: chestY, pulse: 0 };
    floatTexts.push({ x: chestX, y: chestY - 30, text: "🎁 宝箱出现!", color: "#ffd166", life: 2.0, t: 0 });
  }

  function openChestQuestion() {
    if (!chestOnMap || chestQuestionOpen) return;
    chestQuestion = ChestGen.generate();
    chestQuestionOpen = true;
    chestQuestion._showHint = false;
    chestSelectedIndex = -1;
    chestFeedbackTimer = 0;
    chestAnsweredAt = 0;
    chestPanelHAnim = 0;
    chestHover = null;
    chestPressed = null;
    chestOpenRealTime = Date.now();  // 记录打开的真实时间
    paused = true;
    /* 打开宝箱题后战斗题不能再答：清掉没交的输入，免得关掉宝箱题后自动补交 */
    inputBuf = ""; inputDirty = false; autoSubmitTimer = 0;
    updateInputDisplay();
    const hp = $("hint-popup"); if (hp) hp.classList.add("hidden");
  }

  function handleChestAnswer(selectedIdx) {
    if (!chestQuestion || chestSelectedIndex >= 0) return;
    chestSelectedIndex = selectedIdx;
    chestAnsweredAt = Date.now();
    chestQuestion._showHint = false;
    chestHover = null;
    chestPressed = null;
    const stageEl = $("stage");
    if (stageEl) stageEl.style.cursor = "default";
    const selectedValue = chestQuestion.options[selectedIdx];
    const isCorrect = selectedValue === chestQuestion.answer;
    chestFeedbackCorrect = isCorrect;
    logChestAnswer(chestQuestion, selectedValue, isCorrect);

    if (isCorrect) {
      // 立即应用效果
      if (typeof ChestEffects !== 'undefined') {
        const scoreObj = { value: score };
        const effectType = chestQuestion.effectType || chestQuestion.type;
        const effectAnswer = chestQuestion.effectAnswer ?? chestQuestion.answer;
        ChestEffects.applyChestEffect(effectType, effectAnswer, {
          mage: mage,
          enemies: enemies,
          floatTexts: floatTexts,
          Sfx: Sfx,
          score: scoreObj,
          onKill: (e) => {
            kills++; combo++; if (combo > maxCombo) maxCombo = combo;
            const gain = Math.floor(e.score * 0.5);
            score += gain; scoreObj.value += gain;   // scoreObj 会被回写，两边都要加
            SFX.coin(); updateMageStats(); gainXP(8); onEnemyKill(e);
          },
        });
        score = scoreObj.value;  // 更新分数
      }
      SFX.correct();
      score += 50;  // 宝箱题奖励分数
      // 记录奖励描述用于显示
      chestQuestion._rewardText = getRewardText(chestQuestion.effectType || chestQuestion.type, chestQuestion.effectAnswer ?? chestQuestion.answer);
    } else {
      SFX.wrong();
      chestQuestion._rewardText = null;
    }
    // 不自动关闭，等待用户点击关闭按钮
  }

  // 获取奖励描述文本
  function getRewardText(type, answer) {
    const texts = {
      chestA: "💚 生命恢复\n恢复 " + Math.min(40, Math.max(20, Math.floor(answer / 8))) + " 点生命值\n(HP>80%时改为+" + Math.min(100, Math.max(50, Math.floor(answer / 4))) + "分)",
      chestB: "⚔️ 直接击杀\n立即击杀最多 5 个敌人\n无视HP",
      chestC: "❄️ 时间冻结\n所有敌人停止移动 " + Math.min(10, Math.max(6, Math.floor(answer / 4))) + " 秒",
      chestE: "🎯 多重射击\n下3次攻击每次额外发射 " + Math.min(6, Math.max(3, Math.floor(answer / 3))) + " 颗子弹",
      chestF: "✨ 双倍经验\n15 秒内获得经验翻倍\n升级更快！",
      chestH: "🕐 时间减速\n所有敌人速度降低 70%\n持续 8 秒",
      chestI: "💪 伤害提升\n攻击力提升 " + Math.min(80, Math.max(50, 45 + Math.floor(answer / 3))) + "%\n持续 12 秒",
      chestJ: "💣 因数炸弹\n根据答案因数数量\n击杀 2-5 个敌人",
      chestK: "🛡️ 城墙护盾\n" + Math.min(12, Math.max(6, Math.floor(answer / 8))) + " 秒内漏怪不扣城防",
      chestL: "🛡️ 城墙护盾\n" + Math.min(12, Math.max(6, Math.floor(answer / 8))) + " 秒内漏怪不扣城防",
      chestM: "💰 金币翻倍\n" + Math.min(15, Math.max(8, Math.floor(answer / 6))) + " 秒内击杀金币 ×2",
      chestN: "⚡ 射速提升\n10 秒内攻击冷却缩短 40%",
      chestO: "⚡ 射速提升\n10 秒内攻击冷却缩短 40%",
      chestP: "🕐 时间减速\n所有敌人速度降低 70%\n持续 8 秒",
      chestQ: "💫 星辰爆破\n全场非首领敌人\n损失 40% 最大生命",
      chestR: "💫 星辰爆破\n全场非首领敌人\n损失 40% 最大生命",
    };
    return texts[type] || "🎁 神秘奖励";
  }

  /* ===== 宝箱题弹窗辅助：换行测量 / 命中检测 / 关闭 ===== */

  /* 按可用宽度把文字拆成多行；数字保持整块不被拆开，供高亮着色 */
  function chestWrap(ctx, text, maxW) {
    const tokens = String(text).split(/(\d+)/).filter(Boolean);
    const lines = [];
    let line = [], lineW = 0;
    const pushLine = () => { if (line.length) { lines.push(line); line = []; lineW = 0; } };
    for (const tk of tokens) {
      const isNum = /^\d+$/.test(tk);
      const parts = isNum ? [tk] : Array.from(tk);
      for (const part of parts) {
        if (!isNum && part === ' ' && line.length === 0) continue;
        const w = ctx.measureText(part).width;
        if (lineW + w > maxW && line.length) pushLine();
        line.push({ t: part, num: isNum });
        lineW += w;
      }
    }
    pushLine();
    return lines;
  }

  /* 宝箱题弹窗当前鼠标位置对应什么可点区域 */
  function chestHitTest(cx, cy) {
    if (!chestQuestion || !chestQuestionOpen) return null;
    if (chestSelectedIndex < 0) {
      for (let i = 0; i < 4; i++) {
        const b = chestQuestion['_btn' + i];
        if (b && cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) return 'opt' + i;
      }
      if (chestQuestion._hintBtn) {
        const hb = chestQuestion._hintBtn;
        if (cx >= hb.x && cx <= hb.x + hb.w && cy >= hb.y && cy <= hb.y + hb.h) return 'hint';
      }
    } else if (chestQuestion._closeBtn) {
      const cb = chestQuestion._closeBtn;
      if (cx >= cb.x && cx <= cb.x + cb.w && cy >= cb.y && cy <= cb.y + cb.h) return 'close';
    }
    return null;
  }

  /* 答完需要等一小会儿才允许关闭（关闭按钮出现后才算） */
  function chestCanClose() {
    return chestSelectedIndex >= 0 && (Date.now() - chestAnsweredAt) / 1000 >= CHEST_CLOSE_DELAY;
  }

  /* 统一关闭宝箱题弹窗（鼠标点击 / 键盘 / 作弊都走这里） */
  function closeChestQuestion() {
    const correct = chestFeedbackCorrect;
    chestQuestion = null;
    chestQuestionOpen = false;
    chestSelectedIndex = -1;
    chestOnMap = null;  // 移除地图上的宝箱
    chestHover = null;
    chestPressed = null;
    chestPanelHAnim = 0;
    const stageEl = $("stage");
    if (stageEl) stageEl.style.cursor = "";
    if (ROOM_MODE) Rooms.onChestClosed(correct);
    paused = false;
  }

  function drawChestQuestionUI() {
    if (!chestQuestion) return;
    const canvas = $("stage");
    const ctx = canvas.getContext("2d");
    const panelW = CHEST_PANEL_W;
    const nowMs = Date.now();
    const answered = chestSelectedIndex >= 0;
    const sinceAnswer = answered ? (nowMs - chestAnsweredAt) / 1000 : 0;
    const showClose = answered && sinceAnswer >= CHEST_CLOSE_DELAY;
    const popT = answered ? Math.min(1, sinceAnswer / CHEST_FADE) : 0;  // 结果区弹入进度

    /* ---- 先量文字、算布局：面板高度按「未答 / 答对 / 答错」三态自适应 ---- */
    const padX = 34;
    ctx.font = "bold 26px 'Microsoft YaHei', sans-serif";
    const qLines = chestWrap(ctx, chestQuestion.text, panelW - padX * 2 - 32);
    const qLineH = 34;
    const qBoxH = Math.max(84, qLines.length * qLineH + 28);
    const qBoxY = 78;                               // 以下 Y 都是相对 py 的偏移
    const optY = qBoxY + qBoxH + 24;
    const optW = (panelW - padX * 2 - 18) / 2;
    const optH = 74, optGap = 18;
    const optBottom = optY + optH * 2 + optGap;

    const hintUnlocked = (nowMs - chestOpenRealTime) / 1000 >= CHEST_HINT_DELAY;
    let hintLines = [];
    if (!answered && chestQuestion._showHint && chestQuestion.hint) {
      ctx.font = "16px 'Microsoft YaHei', sans-serif";
      hintLines = chestWrap(ctx, chestQuestion.hint, panelW - padX * 2 - 36);
    }
    const hintBoxH = hintLines.length ? hintLines.length * 24 + 20 : 0;
    const hintBtnH = 42;

    let resH = 0, rewardLines = null;
    if (answered) {
      if (chestFeedbackCorrect) {
        rewardLines = (chestQuestion._rewardText || "🎁 神秘奖励").split("\n");
        resH = rewardLines.length * 24 + 20;
      } else {
        resH = 58;
      }
    }
    const resY = optBottom + 22;
    const closeY = resY + resH + 16;

    let panelH;
    if (!answered) {
      let bottom;
      if (hintLines.length) bottom = optBottom + 16 + hintBoxH + 12 + hintBtnH;
      else if (hintUnlocked && chestQuestion.hint) bottom = optBottom + 18 + hintBtnH;
      else if (chestQuestion.hint) bottom = optBottom + 66;
      else bottom = optBottom + 18;
      panelH = bottom + 26;
    } else {
      panelH = closeY + 48 + 26;
    }
    if (panelH > H - 32) panelH = H - 32;

    /* 高度切换做个很短的过渡，避免答完那一帧面板突然跳一下 */
    if (!chestPanelHAnim || Math.abs(chestPanelHAnim - panelH) < 0.5) chestPanelHAnim = panelH;
    else chestPanelHAnim += (panelH - chestPanelHAnim) * 0.3;
    const curH = chestPanelHAnim;
    const px = (W - panelW) / 2;
    const py = Math.max(12, (H - curH) / 2);
    const cx = W / 2;
    const abs = (relY) => py + relY;

    ctx.save();
    /* 半透明暗幕 */
    ctx.fillStyle = "rgba(4,10,22,0.82)";
    ctx.fillRect(0, 0, W, H);

    /* 深蓝面板 + 金边（和 HUD 同一套配色） */
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    const panelGrad = ctx.createLinearGradient(0, py, 0, py + curH);
    panelGrad.addColorStop(0, "#203a66");
    panelGrad.addColorStop(1, "#11223f");
    ctx.fillStyle = panelGrad;
    ctx.beginPath(); roundRect(ctx, px, py, panelW, curH, 22); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); roundRect(ctx, px + 1, py + 1, panelW - 2, curH - 2, 21); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath(); roundRect(ctx, px + 5, py + 5, panelW - 10, curH - 10, 18); ctx.stroke();

    /* 内容裁剪在面板圆角内，高度过渡时不会溢出 */
    ctx.save();
    ctx.beginPath(); roundRect(ctx, px, py, panelW, curH, 22); ctx.clip();

    /* 标题：像素图标 + 金/红标题字 */
    const titleIcon = !answered ? "gift" : (chestFeedbackCorrect ? "star" : "alert");
    const titleText = !answered ? "宝箱上锁了" : (chestFeedbackCorrect ? "宝箱打开啦!" : "答错了，宝箱消失了");
    ctx.font = "bold 32px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = (answered && !chestFeedbackCorrect) ? "#ff9f9f" : "#ffd166";
    const titleW = ctx.measureText(titleText).width;
    const tIcon = window.Icons ? Icons.img(titleIcon) : null;
    const tIconS = 34, tIconGap = 12;
    const hasTIcon = !!(tIcon && tIcon.complete && tIcon.naturalWidth);
    const totalTitleW = titleW + (hasTIcon ? tIconS + tIconGap : 0);
    let titleX = cx;
    if (hasTIcon) {
      const ix = cx - totalTitleW / 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tIcon, ix, py + 44 - tIconS / 2, tIconS, tIconS);
      ctx.restore();
      titleX = ix + tIconS + tIconGap + titleW / 2;
    }
    ctx.fillText(titleText, titleX, py + 45);

    /* 题目框（高度随换行行数变化，左侧金条贴合圆角） */
    const qx = px + padX, qw = panelW - padX * 2, qy = abs(qBoxY);
    ctx.fillStyle = "rgba(7,16,34,0.72)";
    ctx.beginPath(); roundRect(ctx, qx, qy, qw, qBoxH, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.28)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); roundRect(ctx, qx, qy, qw, qBoxH, 14); ctx.stroke();
    ctx.save();
    ctx.beginPath(); roundRect(ctx, qx, qy, qw, qBoxH, 14); ctx.clip();
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(qx, qy, 6, qBoxH);
    ctx.restore();

    ctx.font = "bold 26px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const qStartY = qy + qBoxH / 2 - (qLines.length - 1) * qLineH / 2;
    for (let li = 0; li < qLines.length; li++) {
      let lx = qx + 26;
      const ly = qStartY + li * qLineH;
      for (const seg of qLines[li]) {
        ctx.fillStyle = seg.num ? "#ffd166" : "#eaf2ff";
        ctx.fillText(seg.t, lx, ly);
        lx += ctx.measureText(seg.t).width;
      }
    }

    /* 四个选项（2×2） */
    for (let i = 0; i < 4; i++) {
      const row = Math.floor(i / 2), col = i % 2;
      const bx = px + padX + col * (optW + optGap);
      const by = abs(optY) + row * (optH + optGap);
      const isSel = chestSelectedIndex === i;
      const isAnswer = chestQuestion.options[i] === chestQuestion.answer;
      const hovered = chestHover === 'opt' + i && !answered;
      const pressed = chestPressed === 'opt' + i && !answered;

      let bg = "#16294a", border = "#2a4a7a", text = "#eaf2ff", lw = 2;
      if (!answered) {
        if (hovered) { bg = "#1f3b6b"; border = "#ffd166"; }
        if (pressed) { bg = "#142846"; border = "#ffd166"; }
      } else if (isSel) {
        if (chestFeedbackCorrect) { bg = "#123a26"; border = "#58d68d"; text = "#9df2b8"; lw = 3; }
        else { bg = "#3a1820"; border = "#ff5c5c"; text = "#ffb3b3"; lw = 3; }
      } else if (isAnswer && !chestFeedbackCorrect) {
        bg = "#123a26"; border = "#58d68d"; text = "#9df2b8"; lw = 3;
      } else if (answered) {
        bg = "#12213c"; border = "#223a5e"; text = "#6f86a8"; lw = 1.5;
      }

      ctx.save();
      if (pressed) {
        ctx.translate(bx + optW / 2, by + optH / 2);
        ctx.scale(0.965, 0.965);
        ctx.translate(-(bx + optW / 2), -(by + optH / 2));
      }
      if (hovered) { ctx.shadowColor = "rgba(255,209,102,0.35)"; ctx.shadowBlur = 14; }
      ctx.fillStyle = bg;
      ctx.beginPath(); roundRect(ctx, bx, by, optW, optH, 14); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.strokeStyle = border;
      ctx.lineWidth = lw;
      ctx.beginPath(); roundRect(ctx, bx, by, optW, optH, 14); ctx.stroke();
      ctx.restore();

      /* 左侧数字角标：数字键 1-4 / A-D 都能选 */
      const badgeS = 26, bdx = bx + 12, bdy = by + optH / 2 - badgeS / 2;
      ctx.fillStyle = answered ? "rgba(255,255,255,0.04)" : "rgba(255,209,102,0.12)";
      ctx.beginPath(); roundRect(ctx, bdx, bdy, badgeS, badgeS, 7); ctx.fill();
      ctx.strokeStyle = answered ? "rgba(255,255,255,0.10)" : "rgba(255,209,102,0.42)";
      ctx.lineWidth = 1;
      ctx.beginPath(); roundRect(ctx, bdx, bdy, badgeS, badgeS, 7); ctx.stroke();
      ctx.font = "bold 15px 'Silkscreen', 'Microsoft YaHei', sans-serif";
      ctx.fillStyle = answered ? "#5c7394" : "#ffd166";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), bdx + badgeS / 2, bdy + badgeS / 2 + 1);

      /* 选项文字 */
      ctx.font = "bold 27px 'Microsoft YaHei', sans-serif";
      ctx.fillStyle = text;
      ctx.fillText(chestQuestion.options[i], bx + optW / 2 + 12, by + optH / 2);

      /* 对错角标：不只靠红绿区分 */
      if (answered && (isSel || (isAnswer && !chestFeedbackCorrect))) {
        const ok = isSel ? chestFeedbackCorrect : true;
        const br = 13, bxc = bx + optW - 18, byc = by + 18;
        ctx.fillStyle = ok ? "#58d68d" : "#ff5c5c";
        ctx.beginPath(); ctx.arc(bxc, byc, br, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#08131f";
        ctx.font = "bold 17px 'Microsoft YaHei', sans-serif";
        ctx.fillText(ok ? "✓" : "✗", bxc, byc + 1);
      }

      chestQuestion['_btn' + i] = { x: bx, y: by, w: optW, h: optH };
    }

    /* 未答状态：提示倒计时 / 提示按钮 / 展开的提示内容 */
    chestQuestion._hintBtn = null;
    if (!answered) {
      if (chestQuestion.hint && hintUnlocked) {
        const hbW = 168, hbX = cx - hbW / 2;
        let hbY;
        if (hintLines.length) {
          const boxX = px + padX, boxW = panelW - padX * 2;
          const boxY = abs(optBottom) + 16;
          ctx.fillStyle = "rgba(74,122,255,0.12)";
          ctx.beginPath(); roundRect(ctx, boxX, boxY, boxW, hintBoxH, 10); ctx.fill();
          ctx.strokeStyle = "rgba(110,150,255,0.45)";
          ctx.lineWidth = 1;
          ctx.beginPath(); roundRect(ctx, boxX, boxY, boxW, hintBoxH, 10); ctx.stroke();
          ctx.font = "16px 'Microsoft YaHei', sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          for (let li = 0; li < hintLines.length; li++) {
            let lx = boxX + 18;
            const ly = boxY + 22 + li * 24;
            for (const seg of hintLines[li]) {
              ctx.fillStyle = seg.num ? "#ffd166" : "#cfe0ff";
              ctx.fillText(seg.t, lx, ly);
              lx += ctx.measureText(seg.t).width;
            }
          }
          hbY = boxY + hintBoxH + 12;
        } else {
          hbY = abs(optBottom) + 18;
        }
        const hov = chestHover === 'hint', pressed = chestPressed === 'hint';
        ctx.fillStyle = pressed ? "#142846" : (hov ? "#1f3b6b" : "#172c4f");
        ctx.strokeStyle = hov ? "#ffd166" : "rgba(255,209,102,0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); roundRect(ctx, hbX, hbY, hbW, hintBtnH, 12); ctx.fill(); ctx.stroke();
        ctx.font = "bold 17px 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "#ffd166";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(hintLines.length ? "收起提示" : "💡 查看提示", cx, hbY + hintBtnH / 2);
        chestQuestion._hintBtn = { x: hbX, y: hbY, w: hbW, h: hintBtnH };
      } else if (chestQuestion.hint) {
        /* 30 秒前：提示解锁进度条 + 剩余秒数，让玩家知道有提示 */
        const elapsedSec = (nowMs - chestOpenRealTime) / 1000;
        const leftSec = Math.max(0, Math.ceil(CHEST_HINT_DELAY - elapsedSec));
        const ratio = Math.min(1, Math.max(0, elapsedSec / CHEST_HINT_DELAY));
        const barW = 220, barH = 5, barX = cx - barW / 2, barY = abs(optBottom) + 26;
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.beginPath(); roundRect(ctx, barX, barY, barW, barH, 2.5); ctx.fill();
        if (ratio > 0.005) {
          ctx.fillStyle = "rgba(255,209,102,0.78)";
          ctx.beginPath(); roundRect(ctx, barX, barY, Math.max(barH, barW * ratio), barH, 2.5); ctx.fill();
        }
        ctx.font = "14px 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "rgba(234,242,255,0.5)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("💡 提示将在 " + leftSec + " 秒后解锁", cx, barY + 26);
      }
    }

    /* 答完状态：奖励 / 正误结果框 + 延迟出现的关闭按钮 */
    chestQuestion._closeBtn = null;
    if (answered) {
      const resX = px + padX, resW = panelW - padX * 2;
      const ry = abs(resY);
      const ease = 1 - Math.pow(1 - popT, 3);
      const scale = 0.92 + 0.08 * ease;
      ctx.save();
      ctx.globalAlpha = Math.min(1, popT);
      ctx.translate(cx, ry + resH / 2);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -(ry + resH / 2));
      if (chestFeedbackCorrect) {
        ctx.fillStyle = "rgba(255,209,102,0.12)";
        ctx.beginPath(); roundRect(ctx, resX, ry, resW, resH, 12); ctx.fill();
        ctx.strokeStyle = "rgba(255,209,102,0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); roundRect(ctx, resX, ry, resW, resH, 12); ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let i = 0; i < rewardLines.length; i++) {
          ctx.font = i === 0 ? "bold 20px 'Microsoft YaHei', sans-serif" : "17px 'Microsoft YaHei', sans-serif";
          ctx.fillStyle = i === 0 ? "#ffd166" : "#d7e4fb";
          ctx.fillText(rewardLines[i], cx, ry + 22 + i * 24);
        }
      } else {
        ctx.fillStyle = "rgba(255,92,92,0.10)";
        ctx.beginPath(); roundRect(ctx, resX, ry, resW, resH, 12); ctx.fill();
        ctx.strokeStyle = "rgba(255,92,92,0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); roundRect(ctx, resX, ry, resW, resH, 12); ctx.stroke();
        ctx.font = "bold 19px 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "#ffb3b3";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("正确答案是 " + chestQuestion.answer, cx, ry + resH / 2 + 1);
      }
      ctx.restore();

      if (showClose) {
        const cbW = 180, cbH = 48, cbX = cx - cbW / 2, cbY = abs(closeY);
        const cT = Math.min(1, (sinceAnswer - CHEST_CLOSE_DELAY) / CHEST_FADE);
        const hov = chestHover === 'close', pressed = chestPressed === 'close';
        ctx.save();
        ctx.globalAlpha = cT;
        if (pressed) {
          ctx.translate(cx, cbY + cbH / 2);
          ctx.scale(0.96, 0.96);
          ctx.translate(-cx, -(cbY + cbH / 2));
        }
        if (chestFeedbackCorrect) {
          ctx.fillStyle = pressed ? "#e6b84f" : (hov ? "#ffe08a" : "#ffd166");
          ctx.beginPath(); roundRect(ctx, cbX, cbY, cbW, cbH, 12); ctx.fill();
          ctx.font = "bold 20px 'Microsoft YaHei', sans-serif";
          ctx.fillStyle = "#16294a";
        } else {
          ctx.fillStyle = pressed ? "#5a1d27" : (hov ? "#4a2029" : "#3a1a22");
          ctx.beginPath(); roundRect(ctx, cbX, cbY, cbW, cbH, 12); ctx.fill();
          ctx.strokeStyle = hov ? "#ff8a8a" : "#c9525f";
          ctx.lineWidth = 1.5;
          ctx.beginPath(); roundRect(ctx, cbX, cbY, cbW, cbH, 12); ctx.stroke();
          ctx.font = "bold 20px 'Microsoft YaHei', sans-serif";
          ctx.fillStyle = "#ffc2c2";
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(chestFeedbackCorrect ? "✓ 关闭" : "✗ 关闭", cx, cbY + cbH / 2 + 1);
        ctx.restore();
        chestQuestion._closeBtn = { x: cbX, y: cbY, w: cbW, h: cbH };
      }
    }

    ctx.restore();  /* 内容裁剪 */
    ctx.restore();
  }

  function colorMath(text) {
    return text
      .replace(/\+/g, '<b style="color:#2f7a3a;font-size:1.1em">+</b>')
      .replace(/\u2212/g, '<b style="color:#b03020;font-size:1.1em">\u2212</b>')
      .replace(/\u00d7/g, '<b style="color:#a8620a;font-size:1.1em">\u00d7</b>')
      .replace(/\u00f7/g, '<b style="color:#1f6a9a;font-size:1.1em">\u00f7</b>');
  }
  /* 题目区渲染：普通题=单行；竖式题=多行算式同时摆出，当前行高亮、已答行打勾。
     其余 UI（难度徽章、答案框、键盘、hint）完全沿用原样。 */
  /* 竖式题：按位对齐的乘法竖式，3 个待填结果对应 3 个 step */
  function renderColumn(q) {
    const { W, a, b, p1, p2, total } = q.column;
    const idx = q.stepIdx;
    const sp = (n) => '<span class="vsp"></span>'.repeat(n);            // 前导空格，1ch 宽
    const digits = (s) => [...String(s)].map(c => `<i>${c}</i>`).join('');
    const numRow = (n, mul) => {                                        // 静态行：被乘数/乘数
      const s = String(n);
      return `<div class="vrow"><span class="vmul-cell">${mul ? '×' : ''}</span>${sp(W - s.length)}${digits(s)}</div>`;
    };
    /* 待填行：已填=数字+✓，当前=高亮问号，未填=问号。
       shift=1 表示真实试卷写法：这一行左移一位，末位对十位（体现×十位），末尾不补0。 */
    const slotRow = (n, step, shift) => {
      shift = shift || 0;
      const s = String(n);
      const done = step < idx, active = step === idx;
      const cls = "vrow vslot" + (done ? " done" : "") + (active ? " active" : "");
      const lead = sp(Math.max(0, W - s.length - shift));               // 前导空格（左移则少一格）
      const tail = shift ? sp(shift) : '';                              // 左移行末尾补空格占位，保持等宽
      const cells = done
        ? lead + digits(s) + tail + '<b class="vok">✓</b>'
        : lead + [...s].map(() => '<i class="vfill">?</i>').join('') + tail;
      return `<div class="${cls}"><span class="vmul-cell"></span>${cells}</div>`;
    };
    const rule = `<div class="vrule" style="width:${W + 1}ch"></div>`;
    return `<div class="vcol">` +
      numRow(a, false) + numRow(b, true) + rule +
      slotRow(p1, 0) + slotRow(p2, 1, 1) + rule + slotRow(total, 2) +   /* p2 左移一位，末位对十位 */
      `</div>`;
  }
  function renderQuestionDisplay(q) {
    const box = $("question-display");
    const tips = $("tips");
    /* 竖式题更高，会顶到开局提示条；竖式题期间临时隐藏提示条 */
    if (tips) tips.style.display = (q.isColumn && q.steps) ? "none" : "";
    if (q.isColumn && q.column) {
      box.classList.add("column");
      box.innerHTML = renderColumn(q);
    } else {
      box.classList.remove("column");
      box.innerHTML = `<span class="q-text">${colorMath(q.text)}</span>`;
    }
    fitQuestion();
  }
  let questionSwapUsed = false;   // 本局战斗题"换一题"是否已使用（每局仅一次）
  let swapUiSig = "";

  function presentNewQuestion(q) {
    mage.question = q;
    resetQuestionTracking();
    const badge = $("difficulty-badge");
    badge.textContent = `${q.difficultyName} ${q.multiplier}x`;
    badge.className = q.difficulty;
    renderQuestionDisplay(q);
    const hintBtn = $("btn-hint");
    const hintPopup = $("hint-popup");
    if (q.hint) {
      hintBtn.classList.remove("hidden");
      hintPopup.classList.add("hidden");
    } else {
      hintBtn.classList.add("hidden");
      hintPopup.classList.add("hidden");
    }
    wrongAnswerTimer = 0;
    questionStartMs = performance.now();
  }
  function generateNewQuestion() {
    const q = MathGen.generate();
    MathGen.setLast(q);
    presentNewQuestion(q);
  }

  /* 战斗房内主动换题：每局一次，不记答题、不记错题、不扣连击；题有问题时不至于卡关 */
  function battleRoomQuestionActive() {
    if (!running || gameOver || paused || pendingRewards || chestQuestionOpen) return false;
    if (ROOM_MODE && Rooms.isBlocked()) return false;
    const r = ROOM_MODE ? Rooms.state().room : null;
    return !!(mage.question && r && r.state === "run" && r.spec && r.spec.战斗);
  }
  function swapBattleQuestion() {
    if (questionSwapUsed) {
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "本局换一题机会已用完", color: "#fbbf24", life: 1.2, t: 0 });
      return false;
    }
    if (!battleRoomQuestionActive()) {
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "只能在战斗房答题时换题", color: "#ff9f9f", life: 1.2, t: 0 });
      return false;
    }
    const old = mage.question;
    let next = MathGen.generate();
    /* 只需避开刚卡住的那道题；生成 8 次仍撞题也接受，避免循环卡死 */
    for (let i = 0; i < 8 && next && old && next.text === old.text; i++) next = MathGen.generate();
    if (!next) return false;

    questionSwapUsed = true;
    inputBuf = ""; inputDirty = false; wrongTries = 0;
    hasSubmitted = false; autoSubmitTimer = 0; lastKeyRealTime = Date.now();
    updateInputDisplay();
    const qb = $("question-display"); if (qb) qb.classList.remove("urgent");
    const kb = $("keypad"); if (kb) kb.classList.remove("hot");
    const hp = $("hint-popup"); if (hp) hp.classList.add("hidden");
    MathGen.setLast(next);
    presentNewQuestion(next);
    floatTexts.push({ x: mage.x, y: mage.y - 92, text: "🔄 已换一题（本局机会已用完）", color: "#9be7ff", life: 1.6, t: 0 });
    SFX.keyClick();
    updateSwapButton(true);
    return true;
  }
  function updateSwapButton(force) {
    const btn = $("btn-swap");
    if (!btn) return;
    const active = battleRoomQuestionActive();
    const sig = active + "|" + questionSwapUsed;
    if (!force && sig === swapUiSig) return;
    swapUiSig = sig;
    btn.classList.toggle("hidden", !active);
    btn.disabled = questionSwapUsed;
    btn.textContent = questionSwapUsed ? "已换过" : "换一题";
    btn.title = questionSwapUsed ? "本局换一题机会已使用" : "遇到有问题的题可以换一道（每局仅一次）";
    btn.setAttribute("aria-label", questionSwapUsed ? "本局已换过一题" : "换一题，本局仅一次");
  }
  function fitQuestion() {
    const box = $("question-display"), txt = box.firstElementChild;
    if (!txt || !box.clientHeight) return;
    /* 竖式题：字号交给 CSS（多行要收窄），不做单行缩放 */
    if (box.classList.contains("column")) { box.style.fontSize = ""; return; }
    const cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    /* 字号由 CSS 的 em 决定（跟着画布放大），这里只在题目太长时按比例缩回去 */
    box.style.fontSize = "";
    const base = parseFloat(getComputedStyle(box).fontSize);
    const w = txt.offsetWidth;
    if (w > avail) box.style.fontSize = (base * avail / w) + "px";
  }
  new ResizeObserver(fitQuestion).observe($("question-display"));
  function updateMageStats() {
    /* "连击强化"卡会给 mage.comboDmgBonus（每层 +2%），基础是 6%/层 */
    const perCombo = COMBO_BONUS.dmgPerCombo + (mage.comboDmgBonus || 0);
    const m = Math.min(COMBO_BONUS.maxComboMult, 1 + combo * perCombo);
    mage.dmg = Math.round(MAGE.baseDmg * m);
    /* 连击每变一次就问一下房间制要不要弹"到档挑强化"（只在战斗中也只在她答对时才有机会触发） */
    if (ROOM_MODE) Rooms.comboTick(combo);
  }
  function actPlan() { return ACTS[Math.min(act, ACTS.length) - 1]; }

  /* 出怪节奏贴着她的手速（12-19 重做）：题目简单时她答得飞快，原来快答最多只加密到 0.85 倍、
     而且开场 30 秒完全不介入，结果"答完题一直等怪"。现在按"答对约 1.2 题出 1 只"来定：
     her 是最近 60 秒答对题数，72/her 就是对应间隔（答得越快怪来得越勤）。
     下限 1.1 秒防潮水，上限设计间隔的 1.5 倍——答得慢时怪来得稀，别堆到脸上。
     房间制还有一道边界收口（Rooms.spawnGap），这里给的是"手速建议值"。 */
  function herInterval(plan) {
    if (elapsed < 5) return plan.interval;
    const cut = Date.now() - 60000;
    while (recentCorrectTs.length && recentCorrectTs[0] < cut) recentCorrectTs.shift();
    const her = Math.max(2, recentCorrectTs.length);
    return Math.max(1.1, Math.min(plan.interval * 1.5, 72 / her));
  }
  /* 自动索敌：打"最靠前"的那只（沿路走得最远的），不是离法师最近的 */
  function advanceRatio(e) { const p = PATHS[e.lane || 0]; return p && p.len ? e.pathPos / p.len : 0; }
  function findNearestEnemy() { let b = null, badv = -1; for (const e of enemies) { if (!e.alive) continue; const a = advanceRatio(e); if (a > badv) { badv = a; b = e; } } return b; }
  function pickTarget() { if (lockedTarget && lockedTarget.alive) return lockedTarget; lockedTarget = null; return findNearestEnemy(); }
  function hasBossAlive() { return enemies.some(e => e.alive && e.isBoss); }
  /* 一箭现在多疼 + 这只还差几发（画在怪头上，让"该先打谁"变成看得见的判断） */
  /* 星尘技能：噬魂（每 10 杀 +4%，封顶 +20%）/ 绝对零度（冻结期间伤害 +50%）都并进一箭伤害里 */
  function shotDamage() {
    let m = 1;
    if (skillKey() === 'shadow_souleater') m += Math.min(0.2, Math.floor(kills / 10) * 0.04);
    if (SK.zeroT > 0) m += 0.5;
    if (m === 1) return Math.max(1, Math.round(mage.dmg * (mage.dmgMult || 1)));
    return Math.max(1, Math.round(mage.dmg * (mage.dmgMult || 1) * m));
  }
  /* 现在用的是哪一档箭。
     12-07 他定"额外效果都要挑、不许自动变强"：房间制里箭种不再跟着连击自己升，
     改成连击到档由 rooms.js 弹两张让她挑，结果记在 mage.atkTier。 */
  function curTier() { return Math.max(0, Math.min(4, mage.atkTier || 0)); }
  function shotsToKill(e) {
    if (!e.alive) return 0;
    if (e.isBoss) {
      const per = (e.ability === 'armor' ? 1 : 2) + (mage.bossBonus || 0);
      const shield = e.shieldHp > 0 ? e.shieldHp : 0;
      return Math.max(1, Math.ceil(e.bossGrids / per)) + shield;
    }
    const d = shotDamage();
    if (e.ability === 'armor') return Math.max(1, Math.ceil(e.hp / Math.max(5, Math.round(d * 0.4))));
    const n = Math.max(1, Math.ceil(e.hp / d));
    /* 护盾只挡第一发（那一发只掉 1 点），不是"每发都只掉 1 点"——原来这里标出 57 发，吓人 */
    if (e.ability === 'shield' && e.shieldHp > 0) return n + 1;
    return n;
  }

  function pickLane() {
    if (PATHS.length < 2) return 0;
    const load = PATHS.map(() => 0);
    for (const e of enemies) if (e.alive && !e.isBoss && e.lane != null) load[e.lane]++;
    let best = 0;
    for (let i = 1; i < load.length; i++) if (load[i] < load[best]) best = i;
    return Math.random() < 0.3 ? Math.floor(Math.random() * PATHS.length) : best;
  }

  function baseSpeedOf(e) {
    const p = PATHS[e.lane || 0];
    if (!p) return 40;
    const base = e.isBoss ? Ent.bossSpeed(act, p.len, e.type) : Ent.mobSpeed(e.type, e.actN || act, p.len);
    /* 进阶难度（走路更快）和"寒霜光环"卡（走路更慢）都只作用在小怪身上 */
    const aura = e.isBoss ? 1 : (1 - (mage.slowAura || 0));
    /* L4 词缀「疾行」+15%；「狂怒」触发后半血加速 40%（并入基础速度，冲刺结束重置时不会丢） */
    const affixMul = (e.affix === 'swift' ? 1.15 : 1) * (e.affix === 'fury' && e.rageTriggered ? 1.4 : 1);
    /* 天候「薄雾」：只放慢小怪，Boss 不受影响 */
    const weatherMul = e.isBoss ? 1 : (weatherInfo().enemySpeed || 1);
    /* 星尘技能：永冬（本幕小怪 −25%）/ 夜幕（本幕小怪 −15%） */
    const k = skillKey();
    const skillMul = e.isBoss ? 1 : (k === 'ice_winter' && SK.winterAct === act ? 0.75 : (k === 'shadow_nightfall' && SK.nightAct === act ? 0.85 : 1));
    return base * SPEED_MULT * aura * affixMul * weatherMul * skillMul;
  }

  /* 12-19 Boss 出场动作按模型定制：[style, 时长秒]（3D 动画见 game3d.js 的 introPose）
     orbit 盘旋俯冲 / swoop 滑翔悬停落地 / slam 天降砸地 / emerge 破土而出 / charge 狂奔急刹 / pounce 贴地连扑
     grace 高跃轻落 / stomp 三步重踏 / thread 蛛丝垂降 / rise 沙土升起 / assemble 碎骨聚拢 / glide 俯冲滑翔 / mist 黑雾浮现 */
  const BOSS_INTRO = {
    ancient_dragon: ['orbit', 3.3],
    phoenix:        ['swoop', 2.6],
    dragon:         ['slam', 1.9],
    golem:          ['emerge', 2.0],
    stone_idol:     ['emerge', 2.0],
    ogre_chief:     ['charge', 1.7],
    dire_wolf:      ['pounce', 1.5],
    stag_lord:      ['grace', 1.9],
    frost_jotun:    ['stomp', 2.3],
    spider_queen:   ['thread', 2.4],
    buried_king:    ['rise', 2.2],
    bone_giant:     ['assemble', 2.2],
  };
  const MINI_INTRO = {
    mini_gargoyle:  ['glide', 1.4],
    mini_necro:     ['mist', 1.4],
  };
  function addEnemy(kind, o) {
    const t = ENEMY_TYPES[kind];
    const lane = o.lane != null ? o.lane : pickLane();
    const p = PATHS[lane];
    const isBoss = !!o.isBoss, isMini = !!o.miniBoss;
    const actN = o.actN || act;
    /* 12-19 L4：Boss 词缀（每局每幕预抽 bossAffix；调试可用 o.affix 覆盖，传 null 关闭） */
    const affixKey = isBoss ? (o.affix !== undefined ? o.affix : (bossAffix[actN - 1] || null)) : null;
    const affix = (affixKey && Ent.BOSS_AFFIXES && Ent.BOSS_AFFIXES[affixKey]) ? affixKey : null;
    /* 幕中小王（isMini）不是 Boss：走小怪血量/结算，但血量按 miniBossHp 给 2~3 发、不加精英技能 */
    const hp = o.hp || (isBoss ? Ent.bossHp(actN, kind) : isMini ? Ent.miniBossHp(actN) : Math.round(Ent.mobHp(kind, actN, o.elite) * (o.hpMult || 1)));
    const bgBaseRaw = isBoss ? (o.bossGrids || Ent.bossGrids(actN)) : 0;
    /* 词缀「厚甲」：+2 格 = 多答对 1 发（armor 型先加再折半，同样是多 1 发） */
    const bgBase = bgBaseRaw + (affix === 'tough' ? 2 : 0);
    /* armor 型 Boss：总格数减半、每发只掉 1 格 → 需要的答题数和普通 Boss 一样，但一格一格啃 */
    const bg = isBoss && t.ability === 'armor' ? Math.max(1, Math.ceil(bgBase / 2)) : bgBase;
    const perf = perfScore();
    let a = isBoss ? (t.ability || null) : (isMini ? null : (Ent.shouldKeepAbility(t.ability, perf) ? t.ability : null));
    /* L4：本来没带技能的普通/精英怪，按幕随机抽 1 个技能（受本局群落特性加权）；召唤物不抽 */
    if (!isBoss && !isMini && !a && !o.noSkill) {
      if (o.ability) a = o.ability;
      else {
        const mod = runModInfo();
        const rolled = Ent.rollMobSkill ? Ent.rollMobSkill(actN, !!o.elite, mod.bias) : null;
        if (rolled) a = rolled;
      }
    }
    const wards = isBoss && affix === 'ward' ? 1 : 0;
    /* Boss/小王进场：先停在传送门口演一段进场动画再开始走。
       12-19 起按模型/身份定制出场动作（style + 时长）；
       逻辑层照旧在进场期间冻结行走/技能，免得动画还没落地怪已经沿路走了半截。 */
    const bIntro = isBoss ? BOSS_INTRO[kind] : null;
    const mIntro = isMini ? MINI_INTRO[kind] : null;
    const introStyle = bIntro ? bIntro[0] : (mIntro ? mIntro[0] : (isBoss ? 'leap' : (isMini ? 'drop' : null)));
    const introDur = bIntro ? bIntro[1] : (mIntro ? mIntro[1] : (isBoss ? 1.8 : (isMini ? 1.2 : 0)));
    const e = {
      /* 12-08：精英怪换成手绘魔王（8 帧序列），和普通怪一眼分得开 */
      type: kind, emoji: t.emoji, sprite: ((o.elite || isMini) && !isBoss) ? 'boss_evil' : t.sprite, name: t.name,
      hp, maxHp: hp, lane, pathLen: p.len, pathPos: o.pathPos || 0,
      x: p.pts[0].x, y: p.pts[0].y, speed: 0, score: t.score, alive: true,
      isBoss, miniBoss: isMini, elite: !!o.elite, actN, bossGrids: bg, bossMaxGrids: bg, ability: a,
      affix, affixName: affix ? Ent.BOSS_AFFIXES[affix].name : null,
      affixTimer: 11, affixHeals: (t.ability === 'armor' ? 1 : 2),
      shieldHp: (a === 'shield' ? 1 : 0) + wards, dashTimer: 3 + Math.random() * 3, dashActive: 0,
      regenAccum: 0, blinkTimer: 6 + Math.random() * 4, rageTriggered: false,
      revived: false, splitDone: false, hitFlash: 0,
      summonTimer: 4 + Math.random() * 3, ultimateTriggered: false,
      introT: 0, introDur, introStyle,
      look: o.look || null, summonedBy: null,
    };
    e.speed = baseSpeedOf(e);
    enemies.push(e);
    return e;
  }

  function spawnEnemy(planOverride) {
    const plan = planOverride || actPlan();
    const alive = enemies.filter(e => e.alive && !e.isBoss).length;
    if (alive >= plan.cap) return;
    if (!runModAnnounced) {
      runModAnnounced = true;
      const mod = runModInfo();
      floatTexts.push({ x: W / 2, y: H * 0.25, text: mod.icon + " 本局特性：" + mod.name + " · " + mod.desc, color: "#9be7ff", life: 3.0, t: 0 });
      const wx = weatherInfo();
      if (weatherKey !== 'clear') {
        floatTexts.push({ x: W / 2, y: H * 0.30, text: wx.icon + " 今日天候：" + wx.name + " · " + wx.desc, color: "#ffe08a", life: 3.2, t: 0 });
      }
    }
    const pool = Ent.POOLS[Math.min(act, Ent.POOLS.length) - 1];
    const kind = pool[Math.floor(Math.random() * pool.length)];
    const elite = Math.random() < (plan.elite || 0);
    const e = addEnemy(kind, { elite });
    if (e.elite) { e.score = Math.round(e.score * 1.8); }
    skillOnSpawn(e);   /* 星尘技能：火墙 / 藤蔓（要在 useCharge 之前） */
    useCharge(e);
  }

  function spawnActBoss() {
    const plan = actPlan();
    actBossDone = true; actBossKilled = false; actBossLeaked = false;   /* 房间制里由 rooms.js 调进来，标记在这里一起置 */
    const pool = (plan.bossPool && plan.bossPool.length) ? plan.bossPool : [plan.boss];
    let kind = (bossPick[act - 1] && ENEMY_TYPES[bossPick[act - 1]]) ? bossPick[act - 1] : null;
    if (!kind) kind = pool[Math.floor(Math.random() * pool.length)];
    actBossKind = kind;
    const e = addEnemy(kind, { isBoss: true, lane: Math.floor(PATHS.length / 2) });
    floatTexts.push({ x: W / 2, y: H * 0.34, text: "⚠️ " + (e.affixName ? "【" + e.affixName + "】" : "") + e.name + "来了！第" + act + "幕的Boss", color: "#ff4444", life: 2.2, t: 0 });
    SFX.act(); shake = Math.max(shake, 8);
    useCharge(e);
  }

  /* 幕中小王（L3b）：由 rooms.js 在精英房半场（或本幕最后一场战斗房后半场）调进来；
     每幕预抽 1 只（miniPick，池见 ACTS.miniPool），不是 Boss：不走 Boss 结算、不占 actBossDone */
  function spawnActMiniBoss(a) {
    const an = Math.min(Math.max(1, a || act), ACTS.length);
    const plan = ACTS[an - 1];
    const pool = (plan.miniPool && plan.miniPool.length) ? plan.miniPool : null;
    if (!pool) return null;
    let kind = (miniPick[an - 1] && ENEMY_TYPES[miniPick[an - 1]]) ? miniPick[an - 1] : null;
    if (!kind) kind = pool[Math.floor(Math.random() * pool.length)];
    const e = addEnemy(kind, { miniBoss: true, lane: Math.floor(Math.random() * PATHS.length), actN: an, hp: Ent.miniBossHp(an) });
    floatTexts.push({ x: W / 2, y: H * 0.34, text: "⚠️ 小王 " + e.name + " 出现了！", color: "#ffb347", life: 2.0, t: 0 });
    SFX.act(); shake = Math.max(shake, 4);
    useCharge(e);
    return { type: e.type, name: e.name, mini: true };
  }

  /* 蓄力弹：场上没怪时答对的那一发，不吞掉，留给下一只进场的怪 */
  function useCharge(e) {
    if (mage.charged && mage.charged > 0 && e.alive) {
      mage.charged--;
      actUsedCharge = true;
      floatTexts.push({ x: e.x, y: e.y - 34, text: "⚡蓄力弹!", color: "#ffd166", life: 0.9, t: 0 });
      Sfx.burstRing(e.x, e.y, "#ffd166", 46);
      damageEnemy(e, shotDamage() * 2);
      /* 星尘技能：分身（蓄力攒满 3 发时，这一发蓄力弹立刻分身多射 1 箭） */
      if (skillKey() === 'shadow_clone' && SK.cloneReady) {
        SK.cloneReady = false;
        const t2 = (e.alive ? e : findNearestEnemy());
        if (t2) {
          floatTexts.push({ x: t2.x, y: t2.y - 38, text: "👥 分身影箭!", color: "#c8a0ff", life: 0.9, t: 0 });
          Sfx.burstSpark(t2.x, t2.y, "#aa44ff", 6, 90);
          damageEnemy(t2, shotDamage(), { ally: true, mark: "🌑" });
        }
      }
    }
  }

  /* 同屏怪不多（≤6），只做一点点的"挤"，不再靠拥挤把怪拖慢 */
  function crowdFactor() { const n = enemies.filter(e => e.alive).length; return n <= 3 ? 1.0 : Math.max(0.85, 1 - (n - 3) * 0.05); }
  function perfScore() { const a = totalAnswers > 0 ? correctAnswers / totalAnswers : 0.5, cb = Math.min(1, combo / 15), lp = Math.min(1, totalLeaks / 8); return Math.round(a * 55 + cb * 30 + (1 - lp) * 15); }
  /* 12-19 L4：本局群落特性（决定普通/精英怪随机技能的加权方向，见 entities.js 的 RUN_MODS） */
  function runModInfo() {
    if (window.Ent && Ent.runModOf) return Ent.runModOf(runModKey);
    return { key: 'none', name: '平静群落', icon: '🌿', desc: '怪物技能不偏科', bias: {} };
  }
  /* L5 天候（12-22）：每局再抽 1 条轻量天候（定义见 entities.js 的 WEATHERS） */
  function weatherInfo() {
    if (window.Ent && Ent.weatherOf) return Ent.weatherOf(weatherKey);
    return { key: 'clear', name: '晴天', icon: '☀️', desc: '', w: 0 };
  }
  /* 怪沿自己的那条路走（原来是直线穿场地），走完就到城墙 */
  function moveEnemy(e, dt) {
    if (typeof ChestEffects !== 'undefined' && ChestEffects.isFrozen()) return;
    if (e.freezeT > 0) return;   /* 星尘技能：单体冻结（霜痕 / 雪球 / 藤蔓 / 极寒新星 / 绝对零度） */
    const rootMul = (skillKey() === 'nature_roots' && SK.rootsAct === act && elapsed < SK.rootsUntil) ? 0.9 : 1;   /* 树根：每幕开场 10 秒减速 10% */
    const slowFactor = (typeof ChestEffects !== 'undefined' ? ChestEffects.getSlowmoFactor() : 1.0) * rootMul;
    const s = e.speed * crowdFactor() * slowFactor * dt;
    if (s <= 0) return;
    const p = PATHS[e.lane || 0];
    if (!p) { e.atEnd = true; return; }
    e.pathPos = Math.min(p.len, e.pathPos + s);
    if (e.pathPos >= p.len - 1) { e.atEnd = true; e.x = p.end.x; e.y = p.end.y; return; }
    const pt = Ent.pointAt(p.pts, e.pathPos);
    e.x = pt.x; e.y = pt.y;
  }

  /* 答对 → 上膛开火。冷却没好就排队（可升级"上膛+1"），一次答对都不会白费 */
  function requestShot(tgt, diffMult) {
    if (!tgt) return false;
    if (mage.cooldown > 0) {
      const cap = mage.queueMax || 1;
      if (shotQueue.length >= cap) shotQueue.shift();   // 满了顶掉最旧那发，让最新一次答对生效
      shotQueue.push({ tgt, diffMult });
      floatTexts.push({ x: mage.x, y: mage.y - 76, text: "🔫 上膛 " + shotQueue.length + "/" + cap, color: "#ffd166", life: 0.7, t: 0 });
      SFX.charge();
    } else {
      mageFire(tgt, diffMult);
    }
    return true;
  }

  function mageFire(tgt, diffMult) {
    if (!tgt) return;
    const tier = curTier();
    const al = Ent.ATK_LEVELS[tier];
    mage.cooldown = mage.fireRate; mage.flashTimer = 0.3; SFX.shot(tier);
    const mt = MAGE.sprite;
    if (mt === "fire_mage") Sfx.muzzleFlash(mage.x, mage.y - 30, "#ff6600");
    else if (mt === "ice_witch") { Sfx.burstRing(mage.x, mage.y - 30, "#2288bb", 20); Sfx.burstGlow(mage.x, mage.y - 30, "#3399cc", 3, 30); }
    else if (mt === "nature_druid") Sfx.burstGlow(mage.x, mage.y - 30, "#66cc33", 5, 40);
    else if (mt === "shadow_warlock") { Sfx.burstRing(mage.x, mage.y - 30, "#aa44ff", 18); Sfx.burstSpark(mage.x, mage.y - 30, "#7733bb", 4, 50); }
    if (tier >= 2) Sfx.burstRing(mage.x, mage.y - 30, al.color, 26 + tier * 6);
    let finalDmg = Math.round(shotDamage() * (al.dmg || 1));
    /* 星尘技能：影袭（每 6 杀，下一箭 ×2） */
    if (skillKey() === 'shadow_strike' && SK.strikeNext) { SK.strikeNext = false; finalDmg *= 2; floatTexts.push({ x: mage.x, y: mage.y - 84, text: "🗡️ 影袭 ×2!", color: "#c8a0ff", life: 0.9, t: 0 }); }
    /* 溅射/连锁/全屏只在换成对应箭种后才吃加成，避免低级箭偷偷变强 */
    let splash = tier >= 2 ? (al.splash || 0) + (mage.splashBonus || 0) : 0;
    /* 星尘技能：火舌（连对满 10 下，下一箭带溅射） */
    if (skillKey() === 'fire_tongue' && SK.tongueNext) { SK.tongueNext = false; splash += 85; floatTexts.push({ x: mage.x, y: mage.y - 84, text: "🌋 火舌·溅射箭!", color: "#ff8844", life: 0.9, t: 0 }); }
    /* 星尘技能：雪球（连对满 8 下，下一箭落点小范围冰冻 1 秒） */
    let freezeR = 0;
    if (skillKey() === 'ice_snowball' && SK.snowballNext) { SK.snowballNext = false; freezeR = 60; }
    const chain = tier >= 3 ? (al.chain || 0) + (mage.chainBonus || 0) : 0;
    const nova = !!al.nova;
    const baseProj = mage.projectiles || 1;
    /* 宝箱的"多重射击"以前没人读，这里真的接上 */
    const msMult = (typeof ChestEffects !== 'undefined' && ChestEffects.consumeMultiShot) ? ChestEffects.consumeMultiShot() : 1;
    /* 最多同时打几只由房间制的总目录管（TUNE.弹幕上限 + 买了"弹幕+1"升级），买一级多打一只。 */
    const projCapN = Rooms.projCap();
    const projCount = Math.min(projCapN, baseProj * (diffMult || 1) + Math.max(0, msMult - 1));
    const sizeMult = (mage.projSizeMult || 1) * (1 + tier * 0.14);
    const targets = [tgt];
    if (projCount > 1) {
      const sorted = enemies.filter(e => e.alive && e !== tgt).sort((a, b) => Math.hypot(a.x - tgt.x, a.y - tgt.y) - Math.hypot(b.x - tgt.x, b.y - tgt.y));
      for (let i = 0; i < Math.min(projCount - 1, sorted.length); i++) targets.push(sorted[i]);
    }
    for (let p = 0; p < projCount; p++) {
      const target = targets[p] || tgt;
      const spread = projCount > 1 ? (p - (projCount - 1) / 2) * 0.15 : 0;
      const tx = target.x + Math.cos(spread) * 20;
      const ty = target.y + Math.sin(spread) * 20;
      bullets.push({ x: mage.x, y: mage.y - 30, tx, ty, target, dmg: finalDmg, speed: 600 + tier * 70,
        color: al.color, type: "arrow", mageType: MAGE.sprite, sizeMult, tier, atkName: al.name, splash, chain, nova, hitList: [], freezeR });
    }
  }

  function onEnemyKill(e) {
    /* 房间制：每倒一只给金币（精英/Boss 更多，"赏金猎人"卡再加） */
    if (ROOM_MODE) Rooms.onKill(e);
    /* 每一次"倒一只"的手感：音效升调 + 火花 + 轻微震屏 + 连击跳字 */
    const tier = curTier();
    SFX.kill(combo, e.isBoss);
    shake = Math.max(shake, e.isBoss ? 12 : 2.5 + tier * 1.5);
    const tc = Ent.ATK_LEVELS[tier].color;
    Sfx.burstSpark(e.x, e.y, tc, 6 + tier * 3, 150);
    if (tier >= 1) Sfx.burstRing(e.x, e.y, tc, 30 + tier * 12);
    if (combo > 0 && combo % 5 === 0) {
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "🔥" + combo + " 连击 · " + Ent.ATK_LEVELS[tier].name, color: "#ffd166", life: 1.1, t: 0 });
    }
    if (mage.killHeal) {
      const oldHp = mage.hp;
      mage.hp = Math.min(mage.maxHp, mage.hp + mage.killHeal);
      if (mage.hp > oldHp) floatTexts.push({ x: mage.x, y: mage.y - 64, text: "🩹+" + (mage.hp - oldHp), color: "#58d68d", life: 0.7, t: 0 });
    }
    if (mage.fireSplash && Math.random() < 0.3) {
      const splashDmg = Math.round(e.maxHp * 0.4);
      const splashRange = 60;
      let splashCount = 0;
      for (const other of enemies) {
        if (!other.alive || other === e) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= splashRange) {
          other.hp -= splashDmg;
          other.hitFlash = 0.1;
          if (other.hp <= 0) { other.alive = false; splashCount++; }
          floatTexts.push({ x: other.x, y: other.y - 20, text: "🔥-" + splashDmg, color: "#ff6600", life: 0.6, t: 0 });
        }
      }
      if (splashCount > 0 || enemies.some(o => Math.hypot(o.x - e.x, o.y - e.y) <= splashRange)) {
        Sfx.burst(e.x, e.y, "#ff6600", 12, 80);
        floatTexts.push({ x: e.x, y: e.y - 40, text: "🔥烈焰飞溅!", color: "#ff6600", life: 0.8, t: 0 });
      }
    }
    if (mage.druidHeal) {
      const healAmt = 1;
      const oldHp = mage.hp;
      mage.hp = Math.min(mage.maxHp, mage.hp + healAmt);
      if (mage.hp > oldHp) {
        floatTexts.push({ x: mage.x, y: mage.y - 60, text: "🌿+" + (mage.hp - oldHp) + "HP", color: "#66cc33", life: 0.8, t: 0 });
        Sfx.burstGlow(mage.x, mage.y - 30, "#66cc33", 3, 30);
      }
    }
    // 宝箱掉落逻辑：普通怪5%概率，Boss 25%概率，受最小击杀数限制，20只保底
    killsSinceLastChest++;
    /* 天候「星夜」：起掉门槛 / 保底击杀数 ×0.75，掉率 ×1.5 */
    const wxc = weatherInfo();
    const minKillsChest = Math.max(1, Math.round(MIN_KILLS_FOR_CHEST * (wxc.chestThreshold || 1)));
    const pityKills = Math.max(minKillsChest + 1, Math.round(PITY_KILLS * (wxc.chestThreshold || 1)));
    if (killsSinceLastChest >= minKillsChest && !chestOnMap && !chestQuestion) {
      const dropChance = (e.isBoss ? 0.25 : 0.05) * (wxc.chestChance || 1);
      const isPity = killsSinceLastChest >= pityKills;  // 保底必掉
      if (isPity || Math.random() < dropChance) {
        spawnChestOnMap();
        killsSinceLastChest = 0;  // 重置击杀计数
      }
    }
    skillOnKill(e);   /* 星尘技能：余烬 / 炎爆 / 碎冰 / 影袭 / 暗痂 / 暗影锁链 */
  }

  /* opt.ally=true：彩蛋（龙/流星）打的伤害 —— 照常扣血/破盾/触发分裂复活，
     但不加连击、不给金币/经验/击杀回血/掉宝箱（只记击杀数并给少量分数）。 */
  function damageEnemy(e, dmg, opt) {
    const ally = !!(opt && opt.ally);
    const allyMark = (opt && opt.mark) || "🐉";   /* 助战击杀的加分浮字图标：龙 🐉 / 雷 ⚡ */
    if (e.isBoss && e.bossGrids !== undefined) {
      /* 护盾型 Boss / 词缀「护盾」：一层盾挡一发（只破盾、不掉格）；多一层就多挡一发 */
      if (e.shieldHp > 0) {
        e.shieldHp -= 1; e.hitFlash = 0.12;
        floatTexts.push({ x: e.x, y: e.y - 30, text: e.shieldHp > 0 ? "\u{1F6E1}\u7834\u76FE! \u8FD8\u5269 " + e.shieldHp + " \u5C42" : "\u{1F6E1}\u7834\u76FE!", color: "#7ec8e3", life: 0.7, t: 0 });
        return;
      }
      const per = (opt && opt.grids) ? opt.grids : ((opt && opt.oneGrid) ? 1 : ((e.ability === 'armor' ? 1 : 2) + (mage.bossBonus || 0)));
      e.bossGrids = Math.max(0, e.bossGrids - per); e.hp = Math.round(e.maxHp * (e.bossGrids / e.bossMaxGrids));
      e.hitFlash = 0.12;
      if (e.bossGrids <= 0) {
        if ((e.ability === 'revive' || e.affix === 'undying') && !e.revived) {
          e.revived = true;
          const frac = e.ability === 'revive' ? 0.4 : 0.25;
          e.bossMaxGrids = Math.max(1, Math.ceil(e.bossMaxGrids * frac));
          e.bossGrids = e.bossMaxGrids;
          e.hp = Math.round(e.maxHp * frac);
          e.speed = baseSpeedOf(e) * 1.3;
          floatTexts.push({ x: e.x, y: e.y - 40, text: e.affix === 'undying' ? "\u{267B}\uFE0F \u4E0D\u706D\u91CD\u751F!" : "\u{1F525}\u6d85\u69c3\u590d\u6d3b!", color: e.affix === 'undying' ? "#ff8ad8" : "#ff6600", life: 1, t: 0 });
          return;
        }
        e.alive = false; actBossKilled = true; kills++;
        if (ally) {
          const b = Math.floor(e.score * 0.25); score += b;
          floatTexts.push({ x: e.x, y: e.y - 40, text: allyMark + "+" + b, color: "#ffd166", life: 1, t: 0 });
        } else {
          combo++; if (combo > maxCombo) maxCombo = combo;
          const b = Math.floor(e.score * (1 + combo * 0.05)); score += b;
          floatTexts.push({ x: e.x, y: e.y - 40, text: "+" + b, color: "#ffd166", life: 1, t: 0 });
          updateMageStats(); gainXP(40); onEnemyKill(e);
        }
      }
      return;
    }
    if (e.ability === 'shield' && e.shieldHp > 0) { e.shieldHp = 0; dmg = 1; floatTexts.push({ x: e.x, y: e.y - 30, text: "\u{1F6E1}\u7834\u76fe!", color: "#7ec8e3", life: 0.6, t: 0 }); }
    /* 星尘技能：灼热（残血怪 = 剩余血量 ≤35%，受伤 +20%） */
    if (skillKey() === 'fire_scorch' && e.hp > 0 && e.maxHp > 0 && e.hp <= e.maxHp * 0.35) dmg = Math.round(dmg * 1.2);
    if (e.ability === 'armor') dmg = Math.max(5, Math.round(dmg * 0.4));
    e.hp -= dmg; e.hitFlash = 0.1; floatTexts.push({ x: e.x, y: e.y - 20, text: (ally ? (allyMark === "🐉" ? "🔥-" : allyMark + "-") : "-") + Math.round(dmg), color: ally ? "#ffb347" : MAGE.color, life: 0.7, t: 0 });
    if (e.hp <= 0) {
      if (e.ability === 'revive' && !e.revived) { e.revived = true; e.hp = Math.round(e.maxHp * 0.4); e.speed = baseSpeedOf(e) * 1.3; floatTexts.push({ x: e.x, y: e.y - 40, text: "\u{1F525}\u6d85\u69c3\u590d\u6d3b!", color: "#ff6600", life: 1, t: 0 }); return; }
      if (e.ability === 'split' && !e.splitDone && !e.isBoss) { e.splitDone = true; for (let i = 0; i < 2; i++) { const m = { ...e, hp: Math.round(e.maxHp * 0.3), maxHp: Math.round(e.maxHp * 0.3), pathPos: Math.max(0, e.pathPos - 14 - i * 10), score: Math.round(e.score * 0.3), splitDone: true, alive: true }; enemies.push(m); } floatTexts.push({ x: e.x, y: e.y - 30, text: "\u{1F47b}\u5206\u88c2!", color: "#c8a0ff", life: 0.7, t: 0 }); }
      e.alive = false; kills++;
      if (ally) {
        const b = Math.floor(e.score * 0.25); score += b;
        floatTexts.push({ x: e.x, y: e.y - 40, text: allyMark + "+" + b, color: "#ffd166", life: 0.9, t: 0 });
      } else {
        combo++; if (combo > maxCombo) maxCombo = combo;
        const b = Math.floor(e.score * (1 + combo * 0.05)); score += b;
        floatTexts.push({ x: e.x, y: e.y - 40, text: "+" + b, color: "#ffd166", life: 0.9, t: 0 });
        SFX.coin(); updateMageStats(); gainXP(15); onEnemyKill(e);
      }
    }
  }

  /* ============ 彩蛋：连对 → 龙临（20 秒金龙助战）/ 流星雨（5 颗流星） ============ */
  function eggCfg() { return (ROOM_MODE && window.Rooms && Rooms.TUNE && Rooms.TUNE.彩蛋) || null; }
  function eggsOn() { const c = eggCfg(); return !!(c && c.开关 && !gameOver); }
  function eggBattleOn() {
    if (!ROOM_MODE || !eggsOn()) return false;
    const r = Rooms.state().room;
    return !!(r && r.state === 'run' && r.spec && r.spec.战斗);
  }
  function eggRecord(id, 名称) {
    const first = (ROOM_MODE && Rooms.recordEgg) ? Rooms.recordEgg(id) : true;
    if (first) floatTexts.push({ x: W / 2, y: H * 0.42, text: "📖 彩蛋图鉴点亮「" + 名称 + "」", color: "#ffe9a8", life: 1.9, t: 0 });
  }
  function eggFrontMob() {
    let best = null, adv = -1;
    for (const e of enemies) {
      if (!e.alive || e.isBoss || e.miniBoss) continue;
      const a = advanceRatio(e);
      if (a > adv) { adv = a; best = e; }
    }
    return best;
  }
  function triggerDragon() {
    const c = eggCfg(); if (!c) return false;
    dragon = { t: c.龙临时长 || 20, max: c.龙临时长 || 20, age: 0, breath: 0.7, bossBreath: 0.9, fires: [], fireCount: 0, lastTarget: null, god: false };
    eggRun.dragon++;
    if (SFX.act) SFX.act();
    if (SFX.boom) SFX.boom();
    shake = Math.max(shake, 9);
    floatTexts.push({ x: W / 2, y: H * 0.30, text: "🐉 龙临！连对 " + (c.龙临连对 || 20) + " 题 · 助战 " + (c.龙临时长 || 20) + " 秒！", color: "#ffd166", life: 2.4, t: 0 });
    eggRecord('dragon', '龙临');
    return true;
  }
  function dragonFireAt(e, dmg, opt) {
    if (!dragon) return;
    dragon.fireCount++;
    dragon.lastTarget = { x: e.x, y: e.y };
    dragon.fires.push({ x: e.x, y: e.y, t: 0, life: 0.45 });
    Sfx.burstSpark(e.x, e.y, "#ffb347", 8, 130);
    Sfx.burstRing(e.x, e.y, "#ffcf6b", 28);
    shake = Math.max(shake, 2.4);
    damageEnemy(e, dmg, opt);
  }
  function dragonBreath() {
    const c = eggCfg(); if (!c || !dragon) return false;
    if (dragon.god) {
      /* 龙神：每口龙息全屏灼烧（所有小怪一起挨打），不加连击/金币，走 ally 语义 */
      const list = enemies.filter(e => e.alive && !e.isBoss);
      if (!list.length) return false;
      const dmg = Math.round(shotDamage() * (c.龙神龙息倍率 || 1.2));
      dragon.fireCount++;
      dragon.lastTarget = { x: list[0].x, y: list[0].y };
      for (const e of list) {
        if (!e.alive) continue;
        Sfx.burstSpark(e.x, e.y, "#ffd27a", 4, 90);
        damageEnemy(e, dmg, { ally: true, mark: "🔥" });
      }
      shake = Math.max(shake, 3.2);
      return true;
    }
    const tgt = eggFrontMob();
    if (!tgt) return false;
    dragonFireAt(tgt, Math.round(shotDamage() * (c.龙息发数 || 2)), { ally: true });
    return true;
  }
  function dragonBiteBoss() {
    const c = eggCfg(); if (!c || !dragon) return false;
    const boss = enemies.filter(e => e.alive && e.isBoss)[0];
    if (boss) {
      const grids = dragon.god ? (c.龙神咬Boss格 || 2) : 1;
      /* 借龙屠魔：Boss 最后一格（或龙神一口能咬掉的最后一口气）由龙咬打掉 → 进处决演出 */
      const canRevive = (boss.ability === 'revive' || boss.affix === 'undying') && !boss.revived;
      if (eggRun.dragonboss < (c.屠魔每局 || 1) && !dragonExec && boss.bossGrids !== undefined && boss.bossGrids <= grids && !canRevive) {
        startDragonExec(boss);
        return true;
      }
      dragonFireAt(boss, 99999, { ally: true, grids: grids, mark: "🐉" });
      return true;
    }
    const mini = enemies.filter(e => e.alive && e.miniBoss)[0];
    if (mini) { dragonFireAt(mini, shotDamage(), { ally: true }); return true; }
    return false;
  }
  function triggerMeteor() {
    const c = eggCfg(); if (!c) return false;
    meteorRain = { t: 0, left: c.流星颗数 || 5, next: 0.08, max: c.流星雨最长 || 4 };
    eggRun.meteor++;
    if (SFX.act) SFX.act();
    floatTexts.push({ x: W / 2, y: H * 0.34, text: "🌠 流星雨！连对 " + (c.流星连对 || 10) + " 题，流星来帮忙！", color: "#ffd166", life: 2.0, t: 0 });
    eggRecord('meteor', '流星雨');
    return true;
  }
  function dropMeteor() {
    const c = eggCfg(); if (!c) return false;
    const pool = enemies.filter(e => e.alive && !e.isBoss && !e.miniBoss);
    if (!pool.length) return false;
    const e = pool[Math.floor(Math.random() * pool.length)];
    const mx = e.x, my = e.y;
    eggFx.push({ kind: 'meteor', x: mx, y: my, t: 0, life: 0.55 });
    eggMeteorLast = { id: ++eggMeteorSeq, x: mx, y: my };
    Sfx.burstRing(mx, my, "#ffd166", 34);
    Sfx.burstSpark(mx, my, "#ffb347", 10, 140);
    if (SFX.boom) SFX.boom();
    shake = Math.max(shake, 4);
    damageEnemy(e, shotDamage(), { ally: true });
    return true;
  }
  /* 雷劫·天罚：连对 30 → 压暗云层 0.55s 后落 3 道天雷（每道 0.26s）；劈随机小怪 = shotDamage×3，
     场上只剩 Boss 时每道劈 Boss 1 格；同样走 ally 伤害（不加连击/金币/经验/掉宝，只计击杀 + 0.25×分） */
  function triggerThunder() {
    const c = eggCfg(); if (!c) return false;
    thunderStorm = { t: 0, age: 0, left: c.雷劫道数 || 3, next: c.雷劫预警 == null ? 0.55 : c.雷劫预警 };
    eggRun.thunder++;
    if (SFX.act) SFX.act();
    if (SFX.boom) SFX.boom();
    shake = Math.max(shake, 10);
    floatTexts.push({ x: W / 2, y: H * 0.30, text: "⚡ 雷劫·天罚！连对 " + (c.雷劫连对 || 30) + " 题，三道天雷落下！", color: "#fff2a8", life: 2.4, t: 0 });
    eggRecord('thunder', '雷劫·天罚');
    return true;
  }
  function strikeThunder() {
    const c = eggCfg(); if (!c) return false;
    let tgt = null, boss = null;
    const pool = enemies.filter(e => e.alive && !e.isBoss);
    if (pool.length) tgt = pool[Math.floor(Math.random() * pool.length)];
    else { boss = enemies.filter(e => e.alive && e.isBoss)[0]; if (!boss) return false; }
    const isBoss = !!boss;
    const tx = isBoss ? boss.x : tgt.x, ty = isBoss ? boss.y : tgt.y;
    eggThunderLast = { id: ++eggThunderSeq, x: tx, y: ty, boss: isBoss };
    thunderFx.push({ x: tx, y: ty, t: 0, life: isBoss ? 0.46 : 0.4, seed: Math.random() * 1000, boss: isBoss });
    eggFlash = Math.max(eggFlash, isBoss ? 0.85 : 0.7);
    shake = Math.max(shake, isBoss ? 11 : 7);
    Sfx.burstSpark(tx, ty, "#fff6c0", isBoss ? 22 : 16, 210);
    Sfx.burstRing(tx, ty, "#ffe27a", isBoss ? 62 : 46);
    if (SFX.boom) SFX.boom();
    if (boss) damageEnemy(boss, 99999, { ally: true, oneGrid: true, mark: "⚡" });
    else damageEnemy(tgt, Math.round(shotDamage() * (c.雷劫倍率 || 3)), { ally: true, mark: "⚡" });
    return true;
  }

  /* ============ 12-19 晚 新彩蛋：时之沙漏 / 龙神 / 铁壁 / 借龙屠魔 / 城墙探头 / 素手行者 ============ */
  /* 时之沙漏：连对 25 → 时停 5 秒（怪物/出怪/幕计时/龙临冻结，玩家照常答题射击），期间答对 +0.5s */
  function triggerSandglass() {
    const c = eggCfg(); if (!c) return false;
    const dur = c.时停时长 || 5;
    const step = c.时停答题加时 || 0.5;
    sandglass = { t: dur, max: dur, age: 0, ext: 0, extMax: Math.max(1, Math.round((c.时停加时上限 || 3) / step)) };
    eggRun.sandglass++;
    if (SFX.act) SFX.act();
    shake = Math.max(shake, 4);
    floatTexts.push({ x: W / 2, y: H * 0.30, text: "⏳ 时之沙漏！连对 " + (c.时停连对 || 25) + " 题 · 时停 " + dur + " 秒，照常答题射击！", color: "#cfe8ff", life: 2.4, t: 0 });
    eggRecord('sandglass', '时之沙漏');
    return true;
  }
  /* 龙神·万龙来朝：连对 40 隐藏触发，把龙临升级成龙神（1.4×、25 秒、双幼龙）；若当前没有龙则直接召唤 */
  function triggerDragongod() {
    const c = eggCfg(); if (!c) return false;
    const dur = c.龙神时长 || 25;
    const base = dragon || { age: 0, breath: 0.4, bossBreath: 0.7, fires: [], fireCount: 0, lastTarget: null };
    dragon = Object.assign(base, { t: dur, max: dur, god: true, breath: Math.min(base.breath == null ? 0.4 : base.breath, 0.5), bossBreath: Math.min(base.bossBreath == null ? 0.7 : base.bossBreath, 0.7) });
    eggRun.dragongod++;
    if (SFX.act) SFX.act();
    if (SFX.boom) SFX.boom();
    shake = Math.max(shake, 12);
    floatTexts.push({ x: W / 2, y: H * 0.28, text: "🐉 龙神·万龙来朝！连对 " + (c.龙神连对 || 40) + " 题，三龙降世！", color: "#ffe08a", life: 2.8, t: 0 });
    eggRecord('dragongod', '龙神·万龙来朝');
    return true;
  }
  /* 龙神结束时漫天火雨：6 颗火球随机砸小怪（只剩 Boss 时每颗劈 1 格） */
  function triggerFireRain() {
    const c = eggCfg(); if (!c) return 0;
    const n = c.龙神火雨颗数 || 6;
    fireRain = { t: 0, left: n, next: 0.12 };
    floatTexts.push({ x: W / 2, y: H * 0.32, text: "🐉 龙神归天 · 漫天火雨落下！", color: "#ffcf6b", life: 2.0, t: 0 });
    return n;
  }
  function dropFireRain() {
    const pool = enemies.filter(e => e.alive && !e.isBoss);
    let tx, ty, boss = null;
    if (pool.length) {
      const e = pool[Math.floor(Math.random() * pool.length)];
      tx = e.x; ty = e.y;
      eggFx.push({ kind: 'fire', x: tx, y: ty, t: 0, life: 0.5 });
      eggFireLast = { id: ++eggFireSeq, x: tx, y: ty };
      Sfx.burstRing(tx, ty, "#ffb347", 32);
      Sfx.burstSpark(tx, ty, "#ff8c3a", 8, 120);
      damageEnemy(e, Math.round(shotDamage() * 0.9), { ally: true, mark: "🔥" });
    } else {
      boss = enemies.filter(e => e.alive && e.isBoss)[0];
      if (!boss) return false;
      tx = boss.x; ty = boss.y;
      eggFx.push({ kind: 'fire', x: tx, y: ty, t: 0, life: 0.5 });
      eggFireLast = { id: ++eggFireSeq, x: tx, y: ty };
      Sfx.burstRing(tx, ty, "#ffb347", 44);
      damageEnemy(boss, 99999, { ally: true, oneGrid: true, mark: "🔥" });
    }
    shake = Math.max(shake, 3);
    if (SFX.boom) SFX.boom();
    return true;
  }
  /* 借龙屠魔：处决演出（短暂定格 0.95 秒，0.45 秒处砸落结算），结束后正常进 Boss 房结算 */
  function startDragonExec(boss) {
    if (dragonExec) return false;
    const c = eggCfg(); if (!c) return false;
    dragonExec = { id: ++dragonExecSeq, t: 0, max: 0.95, hit: false, x: boss.x, y: boss.y, boss: boss };
    eggRun.dragonboss++;
    if (SFX.act) SFX.act();
    if (SFX.boom) SFX.boom();
    shake = Math.max(shake, 10);
    floatTexts.push({ x: W / 2, y: H * 0.26, text: "🐉 借龙屠魔！金龙叼起 Boss 甩上云端！", color: "#ffd166", life: 2.2, t: 0 });
    eggRecord('dragonboss', '借龙屠魔');
    return true;
  }
  /* 进 Boss 房：城防只剩最后一格（≤ 城探残血）→ 城门探头预兆（不弹字、不剧透） */
  function eggBossEnter() {
    const c = eggCfg();
    castlePeekArmed = !!(c && eggsOn() && mage.hp <= (c.城探残血 || 10) && eggRun.castlepeek < (c.城探每局 || 1));
  }
  /* 整幕打完（Boss 被击杀且没漏进城）：铁壁 / 城墙探头 / 素手行者 结算 */
  function eggActCleared() {
    const c = eggCfg(); if (!c || !eggsOn() || actEggChecked) return;
    actEggChecked = true;
    const won = actBossKilled && !actBossLeaked;
    const nextActExists = act < ACTS.length;
    /* 铁壁：整幕 0 漏怪 → 下一幕城墙镀金 +2 格（最后一幕没有下一幕，不触发） */
    if (won && nextActExists && actLeaks === 0 && eggRun.ironwall < (c.铁壁每局 || 1)) {
      eggRun.ironwall++;
      pendingIronwall = true;
      floatTexts.push({ x: W / 2, y: H * 0.30, text: "🛡️ 铁壁！本幕零漏怪 · 下一幕城墙镀金 +" + (c.铁壁加格 || 2) + " 格！", color: "#ffe08a", life: 2.4, t: 0 });
      eggRecord('ironwall', '铁壁');
    }
    /* 城墙探头：残血进 Boss 房且击杀 Boss（没漏进城） → 城防 +2 格 + 城墙巨像出击 */
    if (won && castlePeekArmed && eggRun.castlepeek < (c.城探每局 || 1)) {
      eggRun.castlepeek++;
      castlePeekArmed = false;
      const add = c.城探回格 || 2;
      mage.hp = Math.min(mage.maxHp, mage.hp + add);
      eggGolem = { id: ++eggGolemSeq, t: 0, max: 2.4, x: mage.x, y: mage.y };
      if (SFX.act) SFX.act();
      if (SFX.boom) SFX.boom();
      shake = Math.max(shake, 10);
      floatTexts.push({ x: W / 2, y: H * 0.32, text: "🗿 城墙探头！城魂觉醒 · 城墙化巨像出击，城防 +" + add, color: "#ffe08a", life: 2.6, t: 0 });
      eggRecord('castlepeek', '城墙探头');
    }
    /* 素手行者：整幕不花金币 或 不用蓄力弹通关 → 金拳套光环 + 星尘 */
    const noSpend = (window.Rooms && Rooms.spentAct) ? Rooms.spentAct() === 0 : true;
    if (eggRun.barehand < (c.素手每局 || 1) && (noSpend || !actUsedCharge)) {
      eggRun.barehand++;
      barehandGlow = true;
      if (ROOM_MODE && Rooms.addDust) Rooms.addDust(c.素手星尘 || 5);
      floatTexts.push({ x: W / 2, y: H * 0.38, text: "✋ 素手行者！" + (noSpend ? "整幕未花金币" : "整幕未用蓄力弹") + " · 金拳套加身 +" + (c.素手星尘 || 5) + " 星尘", color: "#ffe08a", life: 2.6, t: 0 });
      eggRecord('barehand', '素手行者');
    }
    castlePeekArmed = false;
  }

  function updateEggs(dt) {
    if (eggFlash > 0) eggFlash = Math.max(0, eggFlash - dt * 3.6);
    for (const f of thunderFx) f.t += dt;
    thunderFx = thunderFx.filter(f => f.t < f.life);
    for (const f of eggFx) f.t += dt;
    eggFx = eggFx.filter(f => f.t < f.life);
    /* 城墙巨像演出（与彩蛋开关无关，独立走完） */
    if (eggGolem) {
      eggGolem.t += dt;
      if (eggGolem.t >= eggGolem.max) eggGolem = null;
    }
    if (!eggsOn()) { thunderStorm = null; sandglass = null; fireRain = null; dragonExec = null; return; }
    /* 借龙屠魔处决：0.45s 砸落结算，0.95s 结束（期间战场定格，走完照常进房间结算） */
    if (dragonExec) {
      dragonExec.t += dt;
      if (!dragonExec.hit && dragonExec.t >= 0.45) {
        dragonExec.hit = true;
        const boss = dragonExec.boss;
        const c = eggCfg();
        if (boss && boss.alive) {
          boss.shieldHp = 0;
          damageEnemy(boss, 99999, { ally: true, grids: Math.max(1, boss.bossGrids || 1), mark: "🐉" });
        }
        shake = Math.max(shake, 13);
        if (SFX.boom) SFX.boom();
        if (c && c.屠魔宝箱 !== 0 && !chestOnMap && !chestQuestion && typeof spawnChestOnMap === 'function') spawnChestOnMap();
        const dust = c ? (c.屠魔星尘 || 5) : 5;
        if (ROOM_MODE && Rooms.addDust) Rooms.addDust(dust);
        floatTexts.push({ x: W / 2, y: H * 0.36, text: "💥 借龙屠魔！额外宝箱 + 星尘 +" + dust, color: "#ffd166", life: 2.4, t: 0 });
      }
      if (dragonExec.t >= dragonExec.max) dragonExec = null;
    }
    /* 时之沙漏：时停期间只走自己的计时，其余彩蛋（龙临/流星/天罚/火雨）全部冻结 */
    if (sandglass) {
      sandglass.age += dt; sandglass.t -= dt;
      if (sandglass.t <= 0) {
        sandglass = null;
        floatTexts.push({ x: W / 2, y: H * 0.32, text: "⏳ 时停结束，时间恢复流动", color: "#cfe8ff", life: 1.5, t: 0 });
      }
      return;
    }
    if (dragon) {
      dragon.age += dt; dragon.t -= dt;
      if (dragon.t <= 0) {
        const wasGod = dragon.god;
        dragon = null;
        if (wasGod) triggerFireRain();
        else floatTexts.push({ x: W / 2, y: H * 0.30, text: "🐉 龙临结束，巨龙飞回云端", color: "#ffe9a8", life: 1.6, t: 0 });
      } else {
        const c = eggCfg();
        dragon.breath -= dt;
        if (dragon.breath <= 0) dragon.breath = dragonBreath() ? (dragon.god ? (c.龙神龙息间隔 || 1.0) : (c.龙息间隔 || 1.8)) : 0.35;
        dragon.bossBreath -= dt;
        if (dragon.bossBreath <= 0) dragon.bossBreath = dragonBiteBoss() ? (dragon.god ? (c.龙神咬Boss间隔 || 4) : (c.龙咬Boss间隔 || 3)) : 0.35;
        for (const f of dragon.fires) f.t += dt;
        dragon.fires = dragon.fires.filter(f => f.t < f.life);
      }
    }
    if (fireRain) {
      fireRain.t += dt; fireRain.next -= dt;
      if (fireRain.next <= 0) {
        fireRain.next = 0.13;
        if (dropFireRain()) fireRain.left--;
        if (fireRain.left <= 0) fireRain = null;
      }
      if (fireRain && fireRain.t > 5) fireRain = null;
    }
    if (meteorRain) {
      const c = eggCfg();
      meteorRain.t += dt; meteorRain.next -= dt;
      if (meteorRain.next <= 0) {
        meteorRain.next = c.流星间隔 || 0.28;
        if (dropMeteor()) meteorRain.left--;
        if (meteorRain.left <= 0) meteorRain = null;
      }
      if (meteorRain && meteorRain.t > meteorRain.max) meteorRain = null;
    }
    if (thunderStorm) {
      const c = eggCfg();
      if (!c) thunderStorm = null;
      else if (thunderStorm.left > 0) {
        thunderStorm.t += dt; thunderStorm.age += dt; thunderStorm.next -= dt;
        if (thunderStorm.next <= 0) {
          if (strikeThunder()) {
            thunderStorm.left--;
            thunderStorm.next = thunderStorm.left > 0 ? (c.雷劫间隔 || 0.26) : 0.5;   /* 落完留 0.5s 余辉淡出 */
          } else {
            thunderStorm.next = 0.3;   /* 暂时没目标就等下一只怪/下一次换房 */
          }
          if (thunderStorm.age > 12) thunderStorm = null;   /* 防卡死 */
        }
      } else {
        thunderStorm.next -= dt;
        if (thunderStorm.next <= 0) thunderStorm = null;
      }
    }
  }

  function applyBulletHit(b) {
    const hx = b.target.alive ? b.target.x : b.tx, hy = b.target.alive ? b.target.y : b.ty;
    const mt = b.mageType || "fire_mage";
    if (mt === "fire_mage") { Sfx.burstSpark(hx, hy, "#ff6600", 8, 120); Sfx.burst(hx, hy, "#ffcc00", 4, 60); }
    else if (mt === "ice_witch") { Sfx.burstRing(hx, hy, "#2288bb", 35); Sfx.burstGlow(hx, hy, "#3399cc", 5, 50); }
    else if (mt === "nature_druid") { Sfx.burstGlow(hx, hy, "#66cc33", 8, 70); Sfx.burst(hx, hy, "#ccff66", 4, 50); }
    else if (mt === "shadow_warlock") { Sfx.burstRing(hx, hy, "#aa44ff", 30); Sfx.burstSpark(hx, hy, "#7733bb", 6, 100); }
    if (b.type === "arrow" || b.type === "fire") { if (b.target && b.target.alive) { damageEnemy(b.target, b.dmg); } }
    /* 连击升档后的箭种效果 */
    if ((b.type === "arrow" || b.type === "fire") && b.splash > 0) {
      Sfx.burstRing(hx, hy, b.color, b.splash);
      lightningArcs.push({ x1: hx - b.splash, y1: hy, x2: hx + b.splash, y2: hy, t: 0, life: 0.4, ring: true, cx: hx, cy: hy, maxR: b.splash });
      for (const e of [...enemies]) { if (!e.alive || e === b.target) continue; if (Math.hypot(e.x - hx, e.y - hy) <= b.splash) damageEnemy(e, Math.round(b.dmg * 0.6)); }
    }
    if ((b.type === "arrow" || b.type === "fire") && b.chain > 0) {
      const hit = new Set(b.target ? [b.target] : []);
      let from = { x: hx, y: hy };
      for (let c = 0; c < b.chain; c++) {
        let best = null, bd = Infinity;
        for (const e of enemies) { if (!e.alive || hit.has(e)) continue; const d = Math.hypot(e.x - from.x, e.y - from.y); if (d < bd && d <= 200) { bd = d; best = e; } }
        if (!best) break;
        lightningArcs.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, t: 0, life: 0.35 });
        Sfx.burstSpark(best.x, best.y, b.color, 4, 90);
        hit.add(best); from = { x: best.x, y: best.y };
        damageEnemy(best, Math.round(b.dmg * (0.8 - c * 0.15)));
      }
    }
    if ((b.type === "arrow" || b.type === "fire") && b.nova) {
      for (const e of [...enemies]) { if (!e.alive || e === b.target) continue; damageEnemy(e, Math.round(b.dmg * 0.5)); }
      floatTexts.push({ x: W / 2, y: H * 0.3, text: "🌟全屏齐射!", color: "#fff2b0", life: 1.1, t: 0 });
      SFX.boom(); shake = Math.max(shake, 10);
    }
    /* 星尘技能：雪球（落点小范围冰冻 1 秒） */
    if ((b.type === "arrow" || b.type === "fire") && b.freezeR > 0) {
      Sfx.burstRing(hx, hy, "#bfe9ff", b.freezeR);
      lightningArcs.push({ x1: hx - b.freezeR, y1: hy, x2: hx + b.freezeR, y2: hy, t: 0, life: 0.4, ring: true, cx: hx, cy: hy, maxR: b.freezeR });
      for (const e of [...enemies]) { if (!e.alive) continue; if (Math.hypot(e.x - hx, e.y - hy) <= b.freezeR) e.freezeT = Math.max(e.freezeT || 0, 1.0); }
      floatTexts.push({ x: hx, y: hy - 40, text: "⛄ 雪球冰冻 1 秒!", color: "#bfe9ff", life: 0.9, t: 0 });
    }
    if (b.type === "ice") { SFX.boom(); lightningArcs.push({ x1: b.tx - b.splash, y1: b.ty, x2: b.tx + b.splash, y2: b.ty, t: 0, life: 0.4, ring: true, cx: b.tx, cy: b.ty, maxR: b.splash }); for (const e of enemies) { if (!e.alive) continue; if (Math.hypot(e.x - b.tx, e.y - b.ty) <= b.splash) damageEnemy(e, b.dmg * (e === b.target ? 1 : 0.6)); } }
  }

  function moveBullet(b, dt) {
    const alive = b.target && b.target.alive;
    if (!alive && b.type !== "ice") {
      /* 飞过去的路上目标已经被打死了：有范围效果的仍飞到位（那发不算白费），否则静默消失 */
      if (!(b.splash > 0 || b.chain > 0 || b.nova || b.freezeR > 0)) { b.done = true; return; }
    }
    const tx = alive ? b.target.x : b.tx, ty = alive ? b.target.y : b.ty;
    if (alive) { b.tx = tx; b.ty = ty; }   // 记住最新位置，落点判定才不会飘
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), s = b.speed * dt;
    if (d <= s + 4) { b.x = tx; b.y = ty; applyBulletHit(b); b.done = true; }
    else { b.x += (dx / d) * s; b.y += (dy / d) * s; }
  }

  /* 一道题的预期用时（秒）：竖式题显式配置；其余用 TimeEstimate 的读+算+输入估计 */
  function questionExpectedSec(q) {
    const cfg = (ROOM_MODE && window.Rooms && Rooms.TUNE && Rooms.TUNE.连对奖励) || null;
    const ov = cfg && cfg.预期秒;
    if (q && ov && ov[q.type] != null) return ov[q.type];
    if (q && window.TimeEstimate) {
      try { const t = TimeEstimate.estimate(q).total; if (t > 0) return t; } catch (e) { /* 估不了就用兜底 */ }
    }
    return 5;
  }
  /* 速度星：有效答题时间 / 预期时间 的比值越小星越多（1~3） */
  function streakSpeedStars(q) {
    const cfg = (ROOM_MODE && window.Rooms && Rooms.TUNE && Rooms.TUNE.连对奖励) || null;
    const th = (cfg && cfg.星比线) || { 金: 0.9, 银: 1.45 };
    const active = Math.max(0.2, qActiveMs / 1000);
    const exp = questionExpectedSec(q);
    const ratio = exp > 0 ? active / exp : 9;
    const stars = ratio <= (th.金 || 0.9) ? 3 : (ratio <= (th.银 || 1.45) ? 2 : 1);
    return { stars: stars, ratio: Math.round(ratio * 100) / 100, active: Math.round(active * 10) / 10, expected: Math.round(exp * 100) / 100 };
  }

  /* 12-20 统一收口：一道题真正做完时结算一次（竖式题是最后一行答完才算，中间行不重复计数）。
     - 整道题一次做对才 +1 连对并累加速度星；答错后改对不算（连对归零）
     - 连对奖励阶梯按整条连对平均星数发铜/银/金（Rooms.grantStreakReward）
     - 快答金币、重箭扣款、连对彩蛋、时停加时都收到这里，避免竖式分步/重试重复触发 */
  function finishQuestion(q) {
    const firstTry = !qHadWrong;
    let stars = 0, ratio = 9;
    if (firstTry) {
      answerStreak++;
      const st = streakSpeedStars(q);
      stars = st.stars; ratio = st.ratio;
      streakStars += stars;
      qLastStars = stars;
      /* 天候「落雪」：答对一题多 +1 经验 */
      const wxp = weatherInfo().xpPerCorrect || 0;
      if (wxp) gainXP(wxp);
    } else {
      answerStreak = 0; streakStars = 0; qLastStars = 0;
    }
    if (ROOM_MODE) {
      Rooms.onCorrect();
      /* 快速答对：整题只发一次，且必须一次做对（用有效答题时间，暂停/宝箱弹窗不算） */
      if (firstTry) {
        const FAST = (Rooms.TUNE && Rooms.TUNE.快答秒数) || { easy: 6, medium: 10, hard: 15 };
        const lv = (q && q.difficulty) || 'medium';
        const fastMs = (FAST[lv] || 10) * 1000 * (weatherInfo().fastBonus || 1);   /* 天候「山风」放宽快答金币宽限 */
        if (qActiveMs <= fastMs) {
          Rooms.addGold(1);
          floatTexts.push({ x: mage.x, y: mage.y - 110, text: "⚡ 快速 +1 金币", color: "#ffd166", life: 1.0, t: 0 });
        }
        /* "重箭"这类卡的代价：每答对一题扣金币，扣到 0 为止，不会扣成负数 */
        if (mage.goldPerCorrect) {
          const cur = Rooms.gold(), d = mage.goldPerCorrect;
          Rooms.addGold(d < 0 ? Math.max(d, -cur) : d);
        }
        /* 连对奖励阶梯：一题只判一次档 */
        if (Rooms.grantStreakReward && eggBattleOn()) {
          lastStreakReward = Rooms.grantStreakReward(answerStreak, answerStreak ? streakStars / answerStreak : 0);
        }
      }
    }
    /* 彩蛋：连对到档立刻触发（10 流星雨 / 20 龙临 / 25 时之沙漏 / 30 雷劫·天罚 / 40 龙神）。
       漏怪/换房不清零，只有答错清零；触发前零提示。 */
    if (eggBattleOn()) {
      const ec = eggCfg();
      if (ec && answerStreak === ec.流星连对 && eggRun.meteor < ec.流星每局 && !meteorRain) triggerMeteor();
      if (ec && answerStreak === ec.龙临连对 && eggRun.dragon < ec.龙临每局 && !dragon) triggerDragon();
      if (ec && answerStreak === ec.时停连对 && eggRun.sandglass < (ec.时停每局 || 1) && !sandglass) triggerSandglass();
      if (ec && answerStreak === ec.雷劫连对 && eggRun.thunder < ec.雷劫每局 && !thunderStorm) triggerThunder();
      if (ec && answerStreak === ec.龙神连对 && eggRun.dragongod < ec.龙神每局) triggerDragongod();
    }
    /* 时之沙漏：时停期间每答对 1 题 +0.5 秒（最多 +3 秒） */
    if (firstTry && sandglass && eggCfg()) {
      const ec = eggCfg();
      if (sandglass.ext < sandglass.extMax) {
        const add = ec.时停答题加时 || 0.5;
        sandglass.ext++; sandglass.t += add;
        floatTexts.push({ x: mage.x, y: mage.y - 104, text: "⏳ 时停 +" + add + " 秒", color: "#cfe8ff", life: 1.0, t: 0 });
      }
    }
    skillOnAnswer(firstTry);   /* 星尘技能：连对 / 一次做对类（火舌 / 霜痕 / 雪球 / 永冬 / 绽放 / 万影归宗） */
    return { streak: answerStreak, stars: stars, ratio: ratio, firstTry: firstTry };
  }

  function submitAnswer(str) {
    if (!str && str !== "0") return;
    if (hasSubmitted) return;
    if (battleAnswerBlocked()) return;
    hasSubmitted = true;
    inputDirty = false;
    totalAnswers++;
    const q = mage.question;
    /* 竖式题：当前应判定的是"正在答的那一行"，不是最终结果 */
    const curAnswer = (q && q.isColumn && q.steps) ? q.steps[q.stepIdx].answer : (q && q.answer);
    const num = parseFloat(str), correct = q && !isNaN(num) && Math.abs(num - curAnswer) < (q.decimal ? 0.01 : 0.001);
    if (q) logAnswer(q, str, correct);
    if (correct) {
      combo++; correctAnswers++; if (combo > maxCombo) maxCombo = combo;
      recentCorrectTs.push(Date.now());
      updateMageStats(); MathGen.correct(); SFX.correct();
      /* 连对/速度星/快答金币/连对奖励/彩蛋/时停加时都等整道题做完在 finishQuestion 里统一结算 */
      const tgt = pickTarget(), diffMult = mage.question ? mage.question.multiplier : 1;
      if (tgt) { requestShot(tgt, diffMult); }
      else {
        /* 场上没怪：这一发不吞，变成蓄力，下一只一进场就爆 */
        mage.charged = Math.min(3, (mage.charged || 0) + 1);
        chargeFlash = 1;
        floatTexts.push({ x: mage.x, y: mage.y - 92, text: "⚡ 蓄力 " + mage.charged + " 发，等下一只", color: "#ffd166", life: 1.2, t: 0 });
        Sfx.burstGlow(mage.x, mage.y - 30, "#ffd166", 6, 45);
        /* 星尘技能：分身（蓄力攒满 3 发 → 下一发蓄力弹立刻分身多射 1 箭） */
        if (skillKey() === 'shadow_clone' && mage.charged >= 3 && !SK.cloneReady) {
          SK.cloneReady = true;
          floatTexts.push({ x: mage.x, y: mage.y - 84, text: "👥 分身就绪：下一发蓄力弹多 1 箭", color: "#c8a0ff", life: 1.3, t: 0 });
        }
      }
      /* 星尘技能：万影归宗（8 秒内每次答对多射 1 支影箭） */
      if (skillKey() === 'shadow_myriad' && SK.myriadT > 0) skillShadowArrow(tgt);
      inputBuf = ""; wrongTries = 0; updateInputDisplay();
      const qb = $("question-display"); if (qb) qb.classList.remove("urgent");
      const kb = $("keypad"); if (kb) kb.classList.remove("hot");
      autoSubmitTimer = 0;
      /* 竖式题：这一行答对已经照常发了一发。若还有后续行，只推进高亮、留在本题继续答；
         全部行答完才算整道题做完，进 finishQuestion 结算连对/速度星并生成下一道题。
         中途换行不重置整题计时：一道竖式题只算一次连对、一次速度。 */
      if (q && q.isColumn && q.steps && q.stepIdx < q.steps.length - 1) {
        q.stepIdx++;
        renderQuestionDisplay(q);
        hasSubmitted = false;
      } else {
        finishQuestion(q);
        generateNewQuestion();
      }
    } else {
      /* 答错只是这发没打出去：不掉城防、不清输入，让他自己改那位数字 */
      wrongTries++;
      const firstWrongOfQ = !qHadWrong;
      qHadWrong = true;
      combo = 0; answerStreak = 0; streakStars = 0; qLastStars = 0; updateMageStats(); SFX.wrong(); MathGen.wrong();
      if (ROOM_MODE) { Rooms.onWrong(); if (firstWrongOfQ) Rooms.onFirstWrong(); }
      floatTexts.push({ x: mage.x, y: mage.y - 70, text: "✗ 这发没打出去", color: "#fbbf24", life: 0.9, t: 0 });
      const q = mage.question;
      if (wrongTries >= 2 && q && q.hint) {
        const popup = $("hint-popup");
        if (popup) { popup.textContent = "💡 " + q.hint; popup.classList.remove("hidden"); }
      } else if (wrongTries >= 2) {
        floatTexts.push({ x: W / 2, y: H * 0.42, text: "看看是哪一步出的问题", color: "#a0b4d0", life: 1.2, t: 0 });
      }
      hasSubmitted = false;
      autoSubmitTimer = 0; lastKeyRealTime = Date.now();
    }
  }

  function roundRect(c, x, y, w, h, r) { c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); }

  const FT_EMOJI = {
    "🔥": "fire", "⚔️": "sword", "⚔": "sword", "💰": "coins", "⭐": "star",
    "🏰": "castle", "⚡": "lightning", "❄️": "snowflake", "❄": "snowflake",
    "🎯": "target", "💀": "skull", "🏆": "trophy", "🎁": "gift", "👑": "crown",
    "🛡️": "shield", "🛡": "shield", "💾": "save", "⬆️": "arrow-up", "⬆": "arrow-up",
    "🩹": "heart", "❤️": "heart", "❤": "heart", "💚": "heart", "🌿": "leaf",
    "🔫": "target", "💫": "sparkle", "🌟": "sparkle", "✨": "sparkle", "🎉": "sparkle",
    "⚠️": "alert", "⚠": "alert", "💨": "speed-fast", "💦": "speed-fast",
    "👻": "user-plus", "🧱": "blocks", "🏅": "trophy", "🔄": "reload",
    "🗑️": "trash", "🗑": "trash", "📊": "chart", "💡": "question",
    "⏱": "clock", "🚩": "flag", "🎮": "user-plus", "✗": "close", "✕": "close",
    "🧊": "snowflake", "📈": "chart", "💥": "sparkle", "📖": "book", "📚": "book",
  };
  function splitFloatEmoji(text) {
    const m = /^([\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?)\s*/u.exec(text);
    if (!m) return { icon: null, text };
    const icon = FT_EMOJI[m[1].replace(/\uFE0F/g, "")];
    return icon ? { icon, text: text.slice(m[0].length) } : { icon: null, text };
  }
  /* 把 "🔥 文字" 变成 "图标 文字"，给 DOM 用 */
  /* 战况面板图鉴里的小怪物头像：优先用素材图，取不到再退回 emoji */
  function bpSprite(key, fallback) {
    if (window.Sprites && key) {
      /* 有些 key 是横排序列图（N 帧并排），用背景图按高度铺开、容器裁掉右边，
         只露第一帧；单帧图比例 1:1，同样适用 */
      try { return '<span class="bp-em-img" style="background-image:url(' + Sprites.dataURL(key) + ')"></span>'; } catch (e) { /* 退回 emoji */ }
    }
    return fallback;
  }
  function iconizeText(text, size) {
    const r = splitFloatEmoji(text);
    if (!r.icon || !window.Icons) return text;
    return Icons.html(r.icon, size || 15) + (r.text ? " " + r.text : "");
  }
  /* 覆盖层：流星拖尾 + 落点冲击环（叠在 3D 画面上，位置与战场同坐标） */
  function drawEggFx() {
    for (const f of eggFx) {
      if (f.kind !== 'meteor' && f.kind !== 'fire') continue;
      const fire = f.kind === 'fire';
      const k = Math.max(0, Math.min(1, f.t / f.life)), a = 1 - k;
      ctx.save(); ctx.globalAlpha = a;
      const sx = f.x + (fire ? 60 : 160) * (1 - k), sy = f.y - (fire ? 360 : 340) * (1 - k);
      const gr = ctx.createLinearGradient(sx, sy, f.x, f.y);
      if (fire) { gr.addColorStop(0, "rgba(255,180,90,0)"); gr.addColorStop(1, "rgba(255,90,30,0.95)"); }
      else { gr.addColorStop(0, "rgba(255,230,150,0)"); gr.addColorStop(1, "rgba(255,170,60,0.95)"); }
      ctx.strokeStyle = gr; ctx.lineWidth = 6 + 8 * (1 - k); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(f.x, f.y); ctx.stroke();
      ctx.strokeStyle = fire ? "rgba(255,140,60," + (0.85 * a).toFixed(3) + ")" : "rgba(255,220,120," + (0.85 * a).toFixed(3) + ")"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, 12 + 46 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = fire ? "rgba(255,120,50," + (0.5 * a).toFixed(3) + ")" : "rgba(255,200,90," + (0.5 * a).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(f.x, f.y, 8 + 22 * (1 - k), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  /* 覆盖层：时之沙漏 —— 蓝灰去饱和罩 + 倒转钟面/沙粒（叠在战场之上、HUD 之下） */
  function drawSandglassOverlay() {
    if (!sandglass || gameOver) return;
    const age = sandglass.age;
    const fadeIn = Math.min(1, age / 0.25);
    const fadeOut = Math.max(0, Math.min(1, sandglass.t / 0.45));
    const a = fadeIn * fadeOut;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(64,96,138," + (0.26 * a).toFixed(3) + ")";
    ctx.fillRect(-30, -30, W + 60, H + 60);
    /* 四周蓝灰暗角，突出"时间凝滞" */
    const vg = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.25, W / 2, H * 0.45, Math.max(W, H) * 0.72);
    vg.addColorStop(0, "rgba(40,60,90,0)");
    vg.addColorStop(1, "rgba(16,28,52," + (0.46 * a).toFixed(3) + ")");
    ctx.fillStyle = vg; ctx.fillRect(-30, -30, W + 60, H + 60);
    /* 中央大钟面：指针倒着转 + 剩余时间弧 */
    const cx = W / 2, cy = H * 0.30, R0 = 46;
    ctx.globalAlpha = 0.85 * a;
    ctx.translate(cx, cy);
    ctx.fillStyle = "rgba(18,32,56,0.55)";
    ctx.beginPath(); ctx.arc(0, 0, R0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(190,225,255,0.85)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, R0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const ang = i * Math.PI / 6;
      ctx.strokeStyle = "rgba(210,235,255,0.8)"; ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * (R0 - 8), Math.sin(ang) * (R0 - 8));
      ctx.lineTo(Math.cos(ang) * (R0 - 2), Math.sin(ang) * (R0 - 2));
      ctx.stroke();
    }
    /* 剩余时间弧（顺时针消耗，像沙漏见底） */
    const frac = Math.max(0, Math.min(1, sandglass.t / Math.max(0.01, sandglass.max)));
    ctx.strokeStyle = "rgba(160,220,255,0.95)"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, 0, R0 + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
    /* 倒转的指针 */
    const hAng = -age * 2.6, mAng = -age * 7.8;
    ctx.strokeStyle = "rgba(230,245,255,0.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(hAng) * R0 * 0.45, Math.sin(hAng) * R0 * 0.45); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(mAng) * R0 * 0.72, Math.sin(mAng) * R0 * 0.72); ctx.stroke();
    ctx.fillStyle = "rgba(200,235,255,0.95)";
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    /* 倒着绕圈飞的小沙粒/⏳ */
    ctx.font = "bold 18px \"Microsoft YaHei\", sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 - age * (1.4 + (i % 3) * 0.25);
      const rr = 96 + (i % 4) * 26 + Math.sin(age * 3 + i) * 6;
      const px = cx + Math.cos(ang) * rr * (W > H ? 1.35 : 0.9), py = cy + Math.sin(ang) * rr * 0.72;
      ctx.globalAlpha = (0.35 + 0.4 * ((i % 5) / 5)) * a;
      ctx.fillStyle = "rgba(190,230,255,0.95)";
      if (i % 3 === 0) ctx.fillText("⏳", px, py);
      else { ctx.beginPath(); ctx.arc(px, py, 2.6 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  /* 覆盖层：龙神降临时的金色天光 */
  function drawDragonGodOverlay() {
    if (!dragon || !dragon.god || gameOver) return;
    const kIn = Math.max(0, Math.min(1, dragon.age / 0.8));
    const kOut = Math.max(0, Math.min(1, dragon.t / 1.2));
    const a = kIn * kOut;
    ctx.save();
    const g = ctx.createRadialGradient(W / 2, H * 0.2, 60, W / 2, H * 0.3, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(255,214,110," + (0.16 * a).toFixed(3) + ")");
    g.addColorStop(0.55, "rgba(255,170,50," + (0.07 * a).toFixed(3) + ")");
    g.addColorStop(1, "rgba(255,150,40,0)");
    ctx.fillStyle = g; ctx.fillRect(-30, -30, W + 60, H + 60);
    ctx.restore();
  }
  /* 覆盖层：借龙屠魔处决演出（金龙叼起 Boss 甩上天再砸落；3D 场景同步有 3D 光效） */
  function drawExecOverlay() {
    if (!dragonExec || gameOver) return;
    const ex = dragonExec, p = Math.max(0, Math.min(1, ex.t / ex.max));
    const boss = ex.boss;
    const bx = ex.x, by = ex.y;
    ctx.save();
    if (p < 0.47) {
      const q = p / 0.47;
      const bx2 = bx + Math.sin(q * Math.PI) * 14, by2 = by - Math.sin(q * Math.PI * 0.5) * 150;
      const sc = 1 + q * 0.35;
      /* 抓取的金色龙爪/龙影 */
      const dx = bx2 - 76, dy = by2 - 52;
      ctx.save(); ctx.globalAlpha = 0.92; ctx.translate(dx, dy); ctx.rotate(-0.35 - q * 0.5);
      Sprites.draw(ctx, 'boss_ancient', 0, 0, 112);
      ctx.restore();
      if (boss) {
        ctx.globalAlpha = 0.95;
        ctx.save(); ctx.translate(bx2, by2); ctx.scale(sc, sc);
        Sprites.draw(ctx, boss.sprite || 'boss_evil', 0, 0, GEO.bossSize || 92);
        ctx.restore();
      }
      ctx.globalAlpha = 0.8; ctx.strokeStyle = "rgba(255,214,110,0.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(bx2, by2, 30 + q * 46, 0, Math.PI * 2); ctx.stroke();
    } else {
      const q = Math.min(1, (p - 0.47) / 0.33);
      /* 砸落：冲击环 + 金色爆闪 */
      const r = 40 + q * 120;
      const g = ctx.createRadialGradient(bx, by, 4, bx, by, r);
      g.addColorStop(0, "rgba(255,246,210," + (0.85 * (1 - q)).toFixed(3) + ")");
      g.addColorStop(0.45, "rgba(255,196,80," + (0.5 * (1 - q)).toFixed(3) + ")");
      g.addColorStop(1, "rgba(255,160,40,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,226,140," + (0.85 * (1 - q)).toFixed(3) + ")"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(bx, by, 24 + q * 110, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,240,190," + (0.5 * (1 - q)).toFixed(3) + ")";
      ctx.beginPath(); ctx.ellipse(bx, by + 14, 46 + q * 60, 16 + q * 14, 0, 0, Math.PI * 2); ctx.fill();
      if (boss) {
        ctx.save(); ctx.globalAlpha = 0.4 * (1 - q); ctx.translate(bx, by + 6 * q); ctx.scale(1 - 0.25 * q, Math.max(0.12, 1 - 0.75 * q));
        Sprites.draw(ctx, boss.sprite || 'boss_evil', 0, 0, GEO.bossSize || 92);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /* 雷劫·天罚覆盖层：压暗云层 + 闪白（雷柱/落点在 3D 场景里由 Game3D 画） */
  function drawThunderOverlay() {
    if (gameOver) return;
    if (!thunderStorm && eggFlash <= 0 && !thunderFx.length) return;
    ctx.save();
    if (thunderStorm) {
      const dark = thunderStorm.left > 0
        ? Math.min(1, thunderStorm.age / 0.32) * 0.4
        : Math.max(0, Math.min(1, thunderStorm.next / 0.5)) * 0.4;
      if (dark > 0.01) { ctx.fillStyle = "rgba(8,14,34," + dark.toFixed(3) + ")"; ctx.fillRect(-30, -30, W + 60, H + 60); }
    }
    if (eggFlash > 0.01) {
      ctx.fillStyle = "rgba(255,250,232," + Math.min(0.85, eggFlash * 0.72).toFixed(3) + ")";
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    ctx.restore();
  }
  function drawFloatTexts() {
    for (const ft of floatTexts) {
      const p = ft.t / ft.life, a = 1 - p, s = 1 + 0.3 * Math.sin(p * Math.PI);
      const y = ft.y - ft.t * 40;
      const fs = Math.round(16 * s);
      const { icon, text } = splitFloatEmoji(ft.text);
      const im = icon && window.Icons ? Icons.img(icon) : null;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = "bold " + fs + "px \"Microsoft YaHei\", sans-serif";
      ctx.textBaseline = "middle";
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 6;
      ctx.fillStyle = ft.color;
      if (im && im.complete && im.naturalWidth) {
        const iw = Math.round(fs * 1.1), gap = text ? Math.round(fs * 0.3) : 0;
        const tw = text ? ctx.measureText(text).width : 0;
        let x = ft.x - (iw + gap + tw) / 2;
        ctx.drawImage(im, x, y - iw / 2, iw, iw);
        if (text) { ctx.textAlign = "left"; ctx.fillText(text, x + iw + gap, y); }
      } else {
        ctx.textAlign = "center";
        ctx.fillText(ft.text, ft.x, y);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* 右上角：城防。原来画成"红心 + 连续血条"，一眼看就是角色生命值，
     跟"城防/城墙"的说法打架。改成城堡图标 + 分段砖块，读起来是城墙耐久。 */
  function drawHealthBar() {
    const ratio = Math.max(0, Math.min(1, mage.hp / mage.maxHp));
    const label = Math.ceil(mage.hp) + "/" + mage.maxHp;
    const cells = 8, gap = 3, cellH = 14, iconSize = 18;
    const barW = 104;
    ctx.font = "bold 15px \"Microsoft YaHei\", sans-serif";
    const tw = ctx.measureText(label).width;
    const totalW = iconSize + 6 + tw + 10 + barW;
    /* 右上角最右边留给帧率角标（见 drawFpsBadge），城防条整体左移让位 */
    const fpsGap = running ? fpsBadgeWidth() + 10 : 0;
    const x = W - totalW - 14 - fpsGap, y = 22;
    const col = ratio > 0.5 ? "#58d68d" : ratio > 0.25 ? "#ffd166" : "#ff5c5c";

    // 城堡图标
    const im = window.Icons ? Icons.img("castle") : null;
    if (im && im.complete && im.naturalWidth) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 4;
      ctx.drawImage(im, x, y - iconSize / 2, iconSize, iconSize);
      ctx.restore();
    }
    // 数值
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 4;
    ctx.fillStyle = "#fff";
    ctx.fillText(label, x + iconSize + 6, y);
    ctx.restore();

    // 分段砖块
    const bx = x + iconSize + 6 + tw + 10;
    const cw = (barW - gap * (cells - 1)) / cells;
    const filled = Math.ceil(cells * ratio);
    for (let i = 0; i < cells; i++) {
      const cx = bx + i * (cw + gap);
      ctx.fillStyle = i < filled ? col : "rgba(0,0,0,0.42)";
      ctx.fillRect(cx, y - cellH / 2, cw, cellH);
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, y - cellH / 2 + 0.5, cw - 1, cellH - 1);
    }
  }


  function drawBuffIcons() {
    const buffs = [];
    if (mage.dmgMult && mage.dmgMult > 1) buffs.push({ emoji: "⚔️", value: "x" + mage.dmgMult.toFixed(2), color: "#ff6b6b" });
    if (mage.projectiles && mage.projectiles > 1) buffs.push({ emoji: "🎯", value: "" + mage.projectiles, color: "#4ecdc4" });
    if (buffs.length === 0) return;
    const iconSize = 28, gap = 4, startX = W - 12;
    const y = 48;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i < buffs.length; i++) {
      const b = buffs[i];
      const x = startX - i * (iconSize + gap);
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(x - iconSize, y, iconSize, iconSize);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - iconSize, y, iconSize, iconSize);
      ctx.font = "14px \"Microsoft YaHei\", sans-serif";
      ctx.fillStyle = "#fff";
      ctx.fillText(b.emoji, x - 2, y + iconSize / 2 - 2);
      ctx.font = "bold 10px \"Microsoft YaHei\", sans-serif";
      ctx.fillStyle = b.color;
      ctx.fillText(b.value, x - 2, y + iconSize - 4);
    }
  }

  function update(dt) {
    /* 镜头抖动衰减要跑在暂停/过关选卡/结算的早退之前：否则 shake 冻结在最后一帧的值，
       渲染每帧仍按它做随机偏移，界面就会一直抖个不停 */
    if (shake > 0) shake = Math.max(0, shake - dt * 26);
    if (paused || gameOver || pendingRewards) return;
    if (ROOM_MODE && Rooms.isBlocked()) return;   /* 地图/商店/奇遇/营地开着的时候，战场整个停住 */
    /* 连对速度星的有效用时：只在题目处于场上、没被暂停/地图/奖励/宝箱弹窗挡住时累计（时停里照常答题，算有效） */
    if (mage.question && !chestQuestionOpen && !chestRoomWaiting()) qActiveMs += dt * 1000;
    /* 时之沙漏（时停）与借龙屠魔处决演出期间：怪物/出怪/幕计时全部冻结，玩家照常答题射击 */
    const frozen = !!sandglass || !!dragonExec;
    if (!frozen) { elapsed += dt; actElapsed += dt; }
    const plan = actPlan();

    /* ---- 自动提交：位数够了、手一停（0.2 秒）就替她交卷，交完自动发射，没有发射按钮 ---- */
    if (inputBuf && mage.question && !hasSubmitted && inputDirty && !battleAnswerBlocked()) {
      /* 竖式题：位数按"当前要答的那一行"算，不是最终积——否则部分积位数少就永远不自动提交 */
      const q = mage.question;
      const curAnswer = (q.isColumn && q.steps) ? q.steps[q.stepIdx].answer : q.answer;
      const answerStr = String(curAnswer);
      const inputLen = inputBuf.replace(/[^0-9.]/g, '').length;
      const answerLen = answerStr.replace(/[^0-9.]/g, '').length;
      if (inputLen >= answerLen) {
        autoSubmitTimer += dt;
        if (autoSubmitTimer >= autoSubmitDelay()) {
          submitAnswer(inputBuf); autoSubmitTimer = 0;
        }
      } else {
        autoSubmitTimer = 0;
      }
    } else {
      autoSubmitTimer = 0;
    }

    /* 房间制：出怪、房间结束、掉卡、往前走一步都在 rooms.js 里 */
    if (!frozen) Rooms.update(dt);

    /* ---- 上膛队列：冷却一到立刻放，答对得快也不浪费 ---- */
    if (shotQueue.length && mage.cooldown <= 0) {
      const s = shotQueue.shift();
      const t = (s.tgt && s.tgt.alive) ? s.tgt : findNearestEnemy();
      if (t) mageFire(t, s.diffMult); else shotQueue.unshift(s);
    }
    if (lockedTarget && !lockedTarget.alive) lockedTarget = null;

    if (!frozen) for (const e of enemies) {
      if (!e.alive) continue;
      /* 进场动画期间不赶路、不触发技能；动画结束（introT 到 introDur）下一帧照常走。
         注意子弹仍可打进来（damageEnemy 不在这里），所以提前打掉 Boss 也没问题。 */
      if (e.introDur > 0 && e.introT < e.introDur) {
        e.introT = Math.min(e.introDur, e.introT + dt);
        continue;
      }
      moveEnemy(e, dt);
      if (e.ability === 'dash') { e.dashTimer -= dt; if (e.dashActive > 0) { e.dashActive -= dt; if (e.dashActive <= 0) e.speed = baseSpeedOf(e); } else if (e.dashTimer <= 0) { e.dashActive = 1.2; e.speed = baseSpeedOf(e) * 2.0; e.dashTimer = 5 + Math.random() * 4; floatTexts.push({ x: e.x, y: e.y - 30, text: "\u{1F4A8}\u51b2\u523a!", color: "#ff6b6b", life: 0.6, t: 0 }); } }
      if (e.ability === 'regen') { e.regenAccum += dt; if (e.regenAccum >= 1) { e.regenAccum = 0; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02); } }
      if (e.ability === 'blink') { e.blinkTimer -= dt; if (e.blinkTimer <= 0) { e.blinkTimer = 7 + Math.random() * 5; const p = PATHS[e.lane || 0]; if (p) { e.pathPos = Math.min(p.len - 1, e.pathPos + 70 + Math.random() * 50); const pt = Ent.pointAt(p.pts, e.pathPos); e.x = pt.x; e.y = pt.y; } floatTexts.push({ x: e.x, y: e.y - 30, text: "\u{1F4A6}\u77ac\u79fb!", color: "#a0ffa0", life: 0.5, t: 0 }); } }
      if (e.ability === 'rage' && !e.rageTriggered && e.hp / e.maxHp < 0.3) { e.rageTriggered = true; e.speed = baseSpeedOf(e) * 1.6; floatTexts.push({ x: e.x, y: e.y - 40, text: "\u{1F525}\u72c2\u66b4!", color: "#ff4400", life: 1, t: 0 }); }
      /* L4 词缀「狂怒」：半血后加速 40%（和自带 rage / ultimate 的 Boss 互斥） */
      if (e.affix === 'fury' && !e.rageTriggered && e.hp / e.maxHp < 0.5) { e.rageTriggered = true; e.speed = baseSpeedOf(e); floatTexts.push({ x: e.x, y: e.y - 40, text: "\u{1F4A2} \u72c2\u6012!", color: "#ff6b3d", life: 0.9, t: 0 }); }
      /* Boss 自带 summon 或词缀「召唤」：周期召援军（词缀援军从本幕普通怪池抽，不附带随机技能） */
      if (e.ability === 'summon' || e.affix === 'call') {
        const def = ENEMY_TYPES[e.type] || {};
        const callOnly = e.affix === 'call' && e.ability !== 'summon';
        e.summonTimer -= dt;
        if (e.summonTimer <= 0) {
          let sm;
          if (callOnly) {
            const pool = Ent.POOLS[Math.min(Math.max(1, e.actN || act), Ent.POOLS.length) - 1] || Ent.POOLS[0];
            const kind = pool[Math.floor(Math.random() * pool.length)];
            sm = { kind: kind, look: null, n: 2, every: 9, cap: 3, text: "\u{1F300} " + ((ENEMY_TYPES[kind] || {}).name || "援军") + "援军!" };
          } else {
            sm = def.summon || { kind: 'goblin', look: null, n: 2, every: 8, cap: 3, text: '召唤援军！' };
          }
          e.summonTimer = sm.every || 8;
          const minions = enemies.filter(x => x.alive && x.summonedBy === e).length;
          const room = (sm.cap || 3) - minions;
          if (room > 0) {
            const n = Math.min(sm.n || 2, room);
            for (let k = 0; k < n; k++) {
              const m = addEnemy(sm.kind, { lane: e.lane, pathPos: Math.max(0, e.pathPos - 10 - k * 7), look: sm.look, noSkill: true });
              m.summonedBy = e;
            }
            floatTexts.push({ x: e.x, y: e.y - 50, text: sm.text || '召唤援军！', color: '#c08cff', life: 1.0, t: 0 });
          }
        }
      }
      /* L4 词缀「再生」：Boss 每 11 秒回 1 格（有次数上限：armor 1 次 / 其他 2 次，相当于最多多 1 发） */
      if (e.affix === 'regen' && e.isBoss && e.bossGrids !== undefined && e.affixHeals > 0) {
        e.affixTimer -= dt;
        if (e.affixTimer <= 0) {
          e.affixTimer = 11;
          if (e.bossGrids < e.bossMaxGrids) {
            e.bossGrids += 1; e.affixHeals -= 1;
            e.hp = Math.round(e.maxHp * (e.bossGrids / e.bossMaxGrids));
            floatTexts.push({ x: e.x, y: e.y - 46, text: "\u{1F49A} \u518D\u751F!", color: "#58d68d", life: 0.8, t: 0 });
          }
        }
      }
      if (e.ability === 'ultimate' && !e.ultimateTriggered && e.hp / e.maxHp < 0.5) { e.ultimateTriggered = true; e.speed = baseSpeedOf(e) * 1.35; floatTexts.push({ x: e.x, y: e.y - 40, text: "\u{1F432} \u9F99\u5A01!", color: "#ffb347", life: 1.1, t: 0 }); }
      /* 只有"漏到城下"会扣城防（答错不扣） */
      if (e.atEnd || Math.hypot(e.x - mage.x, e.y - mage.y) < GEO.hitR) {
        e.alive = false; if (!mage.keepCombo) { combo = 0; updateMageStats(); } totalLeaks++; actLeaks++;
        if (e.isBoss) { actBossKilled = true; actBossLeaked = true; }   // 它是冲进城才"结束"的，别报成打倒了
        const dmg = ROOM_MODE ? Rooms.leakDamage(!!e.isBoss, !!e.miniBoss) : (e.isBoss ? BOSS_LEAK_DMG : LEAK_DMG);
        if (typeof ChestEffects !== 'undefined' && ChestEffects.isShielded && ChestEffects.isShielded()) {
          floatTexts.push({ x: mage.x, y: mage.y - 60, text: "🛡️ 护盾抵挡!", color: "#8ecae6", life: 1, t: 0 });
        } else if (mage.iceShield && mage.iceShieldActive) {
          mage.iceShieldActive = false; mage.iceShieldTimer = 25;
          floatTexts.push({ x: mage.x, y: mage.y - 60, text: "❄️冰盾抵挡!", color: "#2288bb", life: 1, t: 0 });
          Sfx.burstRing(mage.x, mage.y - 30, "#3399cc", 30);
        } else if (skillBlockLeak(e)) {
          /* 星尘技能：冰甲 / 冰晶护盾 / 生命之树护盾 抵挡一次漏怪（浮字在 skillBlockLeak 里） */
        } else {
          mage.hp = Math.max(0, mage.hp - dmg);
          shake = Math.max(shake, 7);
          floatTexts.push({ x: e.x, y: e.y - 20, text: "漏怪! 城防 -" + dmg, color: "#ff5c5c", life: 1.2, t: 0 });
        }
        SFX.leak(); MathGen.leak();
        skillOnLeak(e);   /* 星尘技能：荆棘还手 */
        if (mage.hp <= 0) {
          /* "复活币"卡：城防归零时回到一半，每局一次 */
          if (mage.revive) { mage.revive = false; mage.hp = Math.round(mage.maxHp * 0.5); floatTexts.push({ x: mage.x, y: mage.y - 70, text: "💫 复活币！城防回到一半", color: "#ffd166", life: 2.2, t: 0 }); SFX.act(); }
          /* 星尘技能：凤凰涅槃 / 生命之树（排在复活币之后，避免一局救两次） */
          else if (skillOnLethal()) { /* 已回城防，不结束 */ }
          else { endGame(false); return; }
        }
      }
    }
    for (const b of bullets) { if (!b.done) moveBullet(b, dt); }
    mage.cooldown = Math.max(0, mage.cooldown - dt); if (mage.flashTimer > 0) mage.flashTimer -= dt;
    if (mage.iceShield) {
      if (mage.iceShieldActive) {
        // shield is ready, waiting to block
      } else {
        mage.iceShieldTimer -= dt;
        if (mage.iceShieldTimer <= 0) {
          mage.iceShieldActive = true;
          floatTexts.push({ x: mage.x, y: mage.y - 60, text: "❄️冰盾就绪!", color: "#2288bb", life: 1, t: 0 });
          Sfx.burstRing(mage.x, mage.y - 30, "#2288bb", 25);
        }
      }
    }
    for (const ft of floatTexts) ft.t += dt;
    for (const arc of lightningArcs) arc.t += dt;
    for (const e of enemies) { if (e.hitFlash > 0) e.hitFlash -= dt; if (e.freezeT > 0) e.freezeT -= dt; }   /* freezeT：星尘技能的冻结剩余秒数 */
    if (chargeFlash > 0) chargeFlash = Math.max(0, chargeFlash - dt * 1.6);

    // 宝箱效果更新
    if (typeof ChestEffects !== 'undefined') {
      ChestEffects.updateEffects(dt, mage, enemies, floatTexts);
    }

    /* 彩蛋：龙临 / 流星雨（暂停、选卡、商店/奇遇界面时 update 早退，计时自动冻结） */
    updateEggs(dt);
    updateSkill(dt);   /* 星尘技能：余烬 / 炎爆 / 烈焰风暴 / 熔甲 / 极寒新星 / 绝对零度 / 月华 / 荆棘 / 护盾计时 */

    enemies = enemies.filter(e => e.alive);
    bullets = bullets.filter(b => !b.done);
    floatTexts = floatTexts.filter(ft => ft.t < ft.life);
    lightningArcs = lightningArcs.filter(a => a.t < a.life);
    Sfx.updateParts(dt); updateHUD();
  }

  /* ===== 幕间：修城墙 + 三选一，然后进下一幕 ===== */
  function nextAct() {
    const done = act;
    if (done >= ACTS.length) { endGame(true); return; }
    act = done + 1;
    actElapsed = 0; actBossDone = false; actBossKilled = false; actBossLeaked = false; actBossKind = null; spawnTimer = 0.1;
    const before = mage.hp;
    mage.hp = Math.min(mage.maxHp, mage.hp + ACT_REPAIR);
    const plan = actPlan();
    /* 幕末清场：留下没走完的怪会打断节奏，这里放它们回去（不算漏怪） */
    for (const e of enemies) { if (e.alive && !e.isBoss) e.alive = false; }
    enemies = enemies.filter(e => e.alive);
    bullets.length = 0; shotQueue.length = 0;
    score += 200 * done;
    floatTexts.push({ x: W / 2, y: H * 0.36, text: "🏰 第" + done + "幕守住! 城防 +" + (mage.hp - before), color: "#58d68d", life: 2.2, t: 0 });
    floatTexts.push({ x: W / 2, y: H * 0.44, text: plan.name, color: "#ffd166", life: 2.6, t: 0 });
    SFX.act();
    saveAnswerCheckpoint();
    tryDropReward(mage.x, mage.y - 60, true);   // 幕间三选一（面板会把游戏暂停到选完）
  }

  /* 房间制的"进下一幕"：跟 nextAct 一样修城墙、清场、加分，只是不掉卡（卡由 rooms.js 掉）。
     回多少血由 rooms.js 的 TUNE.幕间回血 给（12-07：原来白回 70，等于每幕免费续命，取舍就没意义了） */
  function enterActRoomMode(n, repair) {
    const done = n - 1;
    act = n; actElapsed = 0; actBossDone = false; actBossKilled = false; actBossLeaked = false; actBossKind = null; spawnTimer = 0.1; legacySpawned = 0;
    /* 新一幕重置整幕类彩蛋的计数（铁壁/素手行者/城墙探头） */
    actLeaks = 0; actUsedCharge = false; actEggChecked = false; castlePeekArmed = false;
    const before = mage.hp;
    mage.hp = Math.min(mage.maxHp, mage.hp + (repair == null ? ACT_REPAIR : repair));
    for (const e of enemies) { if (e.alive) e.alive = false; }
    enemies = []; bullets.length = 0; shotQueue.length = 0;
    score += 200 * done;
    floatTexts.push({ x: W / 2, y: H * 0.36, text: "🏰 第" + done + "幕守住! 城防 +" + (mage.hp - before), color: "#58d68d", life: 2.2, t: 0 });
    floatTexts.push({ x: W / 2, y: H * 0.44, text: actPlan().name, color: "#ffd166", life: 2.6, t: 0 });
    /* 铁壁彩蛋：上一幕零漏怪 → 本幕城墙镀金：上限 +2 格并回满 2 格 */
    if (pendingIronwall) {
      pendingIronwall = false;
      const add = (eggCfg() || {}).铁壁加格 || 2;
      mage.maxHp += add;
      mage.hp = Math.min(mage.maxHp, mage.hp + add);
      ironWall = true;
      floatTexts.push({ x: W / 2, y: H * 0.52, text: "🛡️ 铁壁生效！城墙镀金：城防上限 +" + add + " 并回满 " + add + " 格", color: "#ffe08a", life: 2.6, t: 0 });
      Sfx.burstRing(mage.x, mage.y - 30, "#ffd166", 64);
      Sfx.burstSpark(mage.x, mage.y - 30, "#ffe08a", 14, 120);
    }
    skillOnActStart(n);   /* 星尘技能：每幕开场效果（芽生 / 影步 / 火墙 / 藤蔓 / 树根 / 夜幕 / 护盾） */
    SFX.act();
    saveAnswerCheckpoint();
  }

  function drawRewardUI() {
    if (!pendingRewards) return;
    const choices = pendingRewards.choices, n = choices.length;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, W, H);
    const panelW = Math.min(W - 32, 240 * n + 30), panelH = 330;
    const px = (W - panelW) / 2, py = (H - panelH) / 2;
    ctx.fillStyle = "rgba(20,30,60,0.95)";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.beginPath();
    roundRect(ctx, px, py, panelW, panelH, 20);
    ctx.fill();
    ctx.stroke();
    ctx.font = "bold 30px \"Microsoft YaHei\", sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let rwTitle = pendingRewards.title || (pendingRewards.big ? "第" + act + "幕开始前，挑一个" : "选择奖励");
    if (pendingRewards.picks > 1) rwTitle += " · 挑 " + pendingRewards.picks + " 张（还剩 " + (pendingRewards.picks - pendingRewards.taken) + " 张）";
    ctx.fillText(rwTitle, W / 2, py + 38);
    const gap = 16, btnW = (panelW - gap * (n + 1)) / n, btnH = 200, btnY = py + 68;
    for (let i = 0; i < n; i++) {
      const reward = choices[i];
      const bx = px + gap + i * (btnW + gap);
      ctx.fillStyle = "rgba(88,214,141,0.22)";
      ctx.strokeStyle = reward.desc ? "#ffd166" : "#58d68d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      roundRect(ctx, bx, btnY, btnW, btnH, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = Math.round(btnW * 0.26) + "px sans-serif";
      ctx.fillStyle = "#fff";
      ctx.fillText(reward.emoji, bx + btnW / 2, btnY + 44);
      ctx.font = "bold " + Math.min(21, Math.round(btnW * 0.13)) + "px \"Microsoft YaHei\", sans-serif";
      ctx.fillStyle = "#fff";
      ctx.fillText(reward.name, bx + btnW / 2, btnY + 86);
      if (reward.desc) {
        ctx.font = "12px \"Microsoft YaHei\", sans-serif";
        ctx.fillStyle = "#ffd166";
        const d = String(reward.desc);
        if (d.length > 11) { ctx.fillText(d.slice(0, 11), bx + btnW / 2, btnY + 112); ctx.fillText(d.slice(11), bx + btnW / 2, btnY + 129); }
        else ctx.fillText(d, bx + btnW / 2, btnY + 118);
      }
      ctx.font = "bold 22px \"Microsoft YaHei\", sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText("[" + (i + 1) + "]", bx + btnW / 2, btnY + btnH - 26);
      reward._bounds = { x: bx, y: btnY, w: btnW, h: btnH };
    }
    ctx.restore();
  }

  /* 左上角一条"战况带"：第几幕、Boss 还要多久、上膛/蓄力几发 */
  function drawActRibbon() {
    const bits = [];
    let sub = "";
    if (ROOM_MODE) {
      const info = Rooms.ribbon();
      bits.push(...info.bits); sub = info.sub;
    } else {
      const plan = actPlan();
      const secs = Math.max(0, plan.time - actElapsed);
      const toBoss = Math.max(0, Ent.BOSS_AT - actElapsed);
      bits.push("🚩 第" + act + "/" + ACTS.length + "幕");
      bits.push(actBossDone ? (actBossKilled ? (actBossLeaked ? "⚠️ Boss 冲进城了" : "✅ Boss 已倒") : "⚔️ Boss 战中") : ("⏳ Boss " + Math.ceil(toBoss) + "s"));
      sub = "本幕还剩 " + Math.floor(secs / 60) + ":" + String(Math.floor(secs % 60)).padStart(2, "0");
    }
    if (shotQueue.length) bits.push("🔫 上膛 " + shotQueue.length);
    if (mage.charged) bits.push("⚡ 蓄力 " + mage.charged);
    if (dragon) bits.push(dragon.god ? "🐉 龙神 " + Math.max(0, Math.ceil(dragon.t)) + "s" : "🐉 龙临 " + Math.max(0, Math.ceil(dragon.t)) + "s");
    if (meteorRain) bits.push("🌠 流星雨 " + meteorRain.left);
    if (thunderStorm && thunderStorm.left > 0) bits.push("⚡ 天罚 " + thunderStorm.left);
    if (sandglass) bits.push("⏳ 时停 " + Math.max(0, sandglass.t).toFixed(1) + "s");
    if (fireRain && fireRain.left > 0) bits.push("🔥 火雨 " + fireRain.left);
    if (ironWall) bits.push("🛡️ 铁壁");
    if (barehandGlow) bits.push("✋ 素手行者");
    /* 星尘技能的持续状态：让"生效中"看得见 */
    if (SK.storm) bits.push("🌪️ 烈焰风暴 " + Math.max(0, Math.ceil(SK.storm.t)) + "s");
    if (SK.zeroT > 0) bits.push("🧊 绝对零度 " + SK.zeroT.toFixed(1) + "s");
    if (SK.myriadT > 0) bits.push("🌑 万影归宗 " + Math.ceil(SK.myriadT) + "s");
    if (SK.treeShieldT > 0) bits.push("🌲 树盾 " + Math.ceil(SK.treeShieldT) + "s");
    if (skillKey() === 'ice_winter' && SK.winterAct === act) bits.push("🥶 永冬");
    /* 连对阶梯：当前连对 / 下一档 + 当前平均星对应的品质（金★★★/银★★/铜★） */
    if (ROOM_MODE && Rooms.streakRewardInfo) {
      const si = Rooms.streakRewardInfo(answerStreak, answerStreak ? streakStars / answerStreak : 0);
      if (si && (answerStreak > 0 || eggBattleOn())) bits.push("🎯 连对 " + si.streak + "→" + si.next + " " + (si.quality === "金" ? "★★★" : si.quality === "银" ? "★★" : "★"));
    }
    ctx.save();
    ctx.font = "bold 15px \"Microsoft YaHei\", sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    let x = 14, y = 26;
    for (const b of bits) {
      const w = ctx.measureText(b).width + 16;
      ctx.fillStyle = "rgba(10,18,38,0.62)";
      ctx.beginPath(); roundRect(ctx, x, y - 13, w, 26, 13); ctx.fill();
      ctx.strokeStyle = b.indexOf("Boss") >= 0 ? "#4a7aff" : "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = b.indexOf("✅") >= 0 ? "#58d68d" : (b.indexOf("⚔️") >= 0 || b.indexOf("龙临") >= 0 || b.indexOf("龙神") >= 0 || b.indexOf("流星雨") >= 0 || b.indexOf("天罚") >= 0 || b.indexOf("时停") >= 0 || b.indexOf("铁壁") >= 0 || b.indexOf("素手") >= 0 || b.indexOf("火雨") >= 0 || b.indexOf("连对") >= 0) ? "#ffd166" : "#eaf2ff";
      ctx.fillText(b, x + 8, y + 1);
      x += w + 8;
    }
    ctx.font = "12px \"Microsoft YaHei\", sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(sub, 16, y + 30);
    ctx.restore();
  }

  /* ---- 3D 战斗视图控制 ---- */
  function view3dState() {
    return {
      enemies, bullets, mage, elapsed, act, combo, tier: curTier(), shake, runSeed,
      chestOnMap: (chestOnMap && !chestQuestionOpen) ? chestOnMap : null,
      chestQuestionOpen, pendingRewards: !!pendingRewards, running, gameOver,
      mageSprite: MAGE.sprite,
      eggDragon: dragon ? { t: dragon.t, max: dragon.max, age: dragon.age, fireCount: dragon.fireCount, lastTarget: dragon.lastTarget, god: !!dragon.god } : null,
      eggMeteor: eggMeteorLast,
      eggThunder: eggThunderLast,
      eggFire: eggFireLast,
      eggSandglass: sandglass ? { t: sandglass.t, max: sandglass.max, age: sandglass.age } : null,
      eggIronwall: ironWall,
      eggBarehand: barehandGlow,
      eggPeek: (castlePeekArmed && eggBattleOn()) ? 1 : null,
      eggGolem: eggGolem ? { id: eggGolem.id, p: Math.min(1, eggGolem.t / eggGolem.max), x: eggGolem.x, y: eggGolem.y } : null,
      eggExec: dragonExec ? { id: dragonExec.id, p: Math.min(1, dragonExec.t / dragonExec.max), x: dragonExec.x, y: dragonExec.y } : null,
    };
  }
  function init3D() {
    view3dError = null;
    const gl = $("gl3d");
    if (!window.Game3D || !Game3D.isSupported()) {
      view3dActive = false;
      view3dError = "当前浏览器不支持 3D 画面（WebGL 不可用）";
      document.body.classList.remove("view3d");
      if (gl) gl.style.display = "none";
      render();
      return false;
    }
    document.body.classList.add("view3d");
    if (gl) gl.style.display = "block";
    layoutStage();
    if (!Game3D.init({ mageSprite: MAGE.sprite }) || !Game3D.setEnabled(true)) {
      view3dActive = false;
      view3dError = "3D 场景初始化失败";
      document.body.classList.remove("view3d");
      if (gl) gl.style.display = "none";
      render();
      return false;
    }
    view3dActive = true;
    Game3D.update(view3dState(), 0.016);
    layoutStage();
    render();
    return true;
  }

  function draw3DError() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#101a2e";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#eaf2ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 26px \"Microsoft YaHei\", sans-serif";
    ctx.fillText("3D 画面无法启动", W / 2, H / 2 - 20);
    ctx.font = "16px \"Microsoft YaHei\", sans-serif";
    ctx.fillStyle = "#a8b8d8";
    ctx.fillText(view3dError || "请使用支持 WebGL 的浏览器打开", W / 2, H / 2 + 22);
  }

  function render() {
    /* 挑卡的时候画布会压一层暗幕；窗口比 16:10 宽时两边那圈草地在画布外面，
       得跟着一起压暗，不然会出现两条亮边（12-07 截图量出来的） */
    if (document.body) {
      document.body.classList.toggle("reward-open", !!pendingRewards);
      document.body.classList.toggle("chest-open", !!(chestQuestion && chestQuestionOpen));
      document.body.classList.toggle("room-chest", chestRoomWaiting());
    }
    /* 战场/怪物/弹道/宝箱由 Game3D 画在 #gl3d 上，
       这一层画布只保留 HUD 与弹窗（血条/增益/幕条/挑卡/宝箱题）。 */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!view3dActive) { draw3DError(); return; }
    drawHealthBar(); drawBuffIcons(); drawSkillBadge(); drawActRibbon(); drawFpsBadge();
    drawThunderOverlay();        /* 雷劫：压暗云层 + 闪白（雷柱/落点在 3D 场景里画），HUD 与浮字仍压在最上 */
    drawDragonGodOverlay();      /* 龙神：金色天光罩 */
    drawSandglassOverlay();      /* 时之沙漏：蓝灰去饱和 + 倒转钟面 */
    drawExecOverlay();           /* 借龙屠魔：叠加的抓取/砸落演出 */
    drawFloatTexts();   /* 12-19：浮字（本局特性提示、Boss 词缀警告、召唤/狂怒/再生等技能反馈） */
    drawEggFx();        /* 彩蛋：流星/火雨拖尾/落点（叠在 3D 画面上，与 3D 同坐标） */
    drawRewardUI();
    if (chestQuestion && chestQuestionOpen) drawChestQuestionUI();
  }

  function resetRestartGuard() {
    if (restartUnlockTimer) clearTimeout(restartUnlockTimer);
    restartUnlockTimer = 0;
    restartPointerArmed = false;
    const button = $("btn-restart");
    button.disabled = true;
    button.textContent = RESTART_LABEL;
  }

  function lockRestartButton() {
    resetRestartGuard();
    const button = $("btn-restart");
    button.textContent = "⏳ 请稍候…";
    restartUnlockTimer = setTimeout(() => {
      restartUnlockTimer = 0;
      if (!gameOver || running) return;
      button.disabled = false;
      button.textContent = RESTART_LABEL;
    }, RESTART_GUARD_MS);
  }

  function loop(ts) {
    if (!running) { animId = 0; fpsWinT = 0; fpsWinN = 0; return; }
    const dt = Math.min(0.1, (ts - lastTime) / 1000);
    lastTime = ts;
    fpsTick(ts);
    update(dt);
    if (window.Game3D) {
      try { Game3D.update(view3dState(), dt); }
      catch (err) {
        /* 3D 层异常只记录并提示，不静默退回 2D */
        console.warn("[3D] update failed:", err);
        if (view3dActive) { view3dActive = false; view3dError = "3D 渲染出错，请刷新重试"; }
      }
    }
    render();
    /* 手机端两个按钮只在战斗房里露出来：地图/营地/结算时藏起来，免得压在地图面板上 */
    if (TOUCH_UI_ON) {
      const r = ROOM_MODE ? Rooms.state().room : null;
      const inBattle = !!(r && r.state === "run" && r.spec && r.spec.战斗);
      if (skipTimerBtnEl) skipTimerBtnEl.classList.toggle("hidden", !inBattle);
      if (directFireBtnEl) directFireBtnEl.classList.toggle("hidden", !inBattle);
    }
    updateSwapButton(false);
    animId = running ? requestAnimationFrame(loop) : 0;
  }

  /* ---- 进度存档：点暂停时写一份快照，刷新后可以选择继续或新开 ---- */
  function readSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); return (s && s.v === 1) ? s : null; } catch (e) { return null; }
  }
  function hasSavedProgress() { return !!readSave(); }
  function clearProgress() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 无所谓 */ } }
  function saveProgress() {
    if (!running || gameOver) return false;
    const snap = {
      v: 1, ts: Date.now(), user: currentUser,
      act: act, score: score, combo: combo, maxCombo: maxCombo, kills: kills,
      level: level, currentXP: currentXP, xpToNextLevel: xpToNextLevel,
      elapsed: elapsed, actElapsed: actElapsed,
      totalLeaks: totalLeaks, totalAnswers: totalAnswers, correctAnswers: correctAnswers,
      answerStreak: answerStreak, streakStars: streakStars, eggDragonRun: eggRun.dragon, eggMeteorRun: eggRun.meteor, eggThunderRun: eggRun.thunder, dragonLeft: dragon ? dragon.t : 0,
      thunderLeft: thunderStorm ? thunderStorm.left : 0, thunderNext: thunderStorm ? thunderStorm.next : 0,
      eggRun: { sandglass: eggRun.sandglass, dragongod: eggRun.dragongod, ironwall: eggRun.ironwall, dragonboss: eggRun.dragonboss, castlepeek: eggRun.castlepeek, barehand: eggRun.barehand },
      sandglassLeft: sandglass ? sandglass.t : 0, dragonGod: !!(dragon && dragon.god),
      ironWall: ironWall, pendingIronwall: pendingIronwall, barehandGlow: barehandGlow,
      actLeaks: actLeaks, actUsedCharge: actUsedCharge, actEggChecked: actEggChecked,
      sandglassExt: sandglass ? sandglass.ext : 0,
      mage: {
        hp: mage.hp, maxHp: mage.maxHp, dmgMult: mage.dmgMult, fireRate: mage.fireRate,
        projectiles: mage.projectiles, projSizeMult: mage.projSizeMult, projCapBonus: mage.projCapBonus,
        splashBonus: mage.splashBonus, chainBonus: mage.chainBonus, queueMax: mage.queueMax,
        goldBonus: mage.goldBonus, bossBonus: mage.bossBonus, xpMult: mage.xpMult,
        killHeal: mage.killHeal, slowAura: mage.slowAura, atkTier: mage.atkTier,
        keepCombo: mage.keepCombo, firstShot: mage.firstShot, revive: mage.revive,
        charged: mage.charged, druidHeal: mage.druidHeal, shadowPower: mage.shadowPower,
      },
      runSeed: runSeed, bossPick: bossPick.slice(), miniPick: miniPick.slice(), bossAffix: bossAffix.slice(), runMod: runModKey,
      weather: weatherKey,
      rooms: (ROOM_MODE && Rooms.snapshot) ? Rooms.snapshot() : null,
      questionSwapUsed: questionSwapUsed,
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snap)); return true; } catch (e) { return false; }
  }
  function resumeProgress() {
    const snap = readSave();
    if (!snap) { startGame(); return false; }
    if (snap.user) setCurrentUser(snap.user);
    startGame();
    if (snap.runSeed) runSeed = snap.runSeed >>> 0;
    if (Array.isArray(snap.bossPick) && snap.bossPick.length === ACTS.length) {
      bossPick = snap.bossPick.map((k, i) => (ENEMY_TYPES[k] ? k : bossPick[i]));
    }
    if (Array.isArray(snap.miniPick) && snap.miniPick.length === ACTS.length) {
      miniPick = snap.miniPick.map((k, i) => (ENEMY_TYPES[k] ? k : miniPick[i]));
    }
    if (Array.isArray(snap.bossAffix) && snap.bossAffix.length === ACTS.length) {
      const out = [];
      snap.bossAffix.forEach((k, i) => {
        let v = (k && Ent.BOSS_AFFIXES && Ent.BOSS_AFFIXES[k] && (!Ent.affixFits || Ent.affixFits(k, bossPick[i]))) ? k : null;
        if (!v && Ent.affixRoll) v = Ent.affixRoll(i + 1, bossPick[i], out);
        out.push(v);
      });
      bossAffix = out;
    } else if (Array.isArray(snap.bossPick)) {
      /* 旧存档没有词缀：按恢复后的 Boss 重抽一套，避免和场景/阵容错位 */
      bossAffix = [];
      bossPick.forEach((k, i) => bossAffix.push(Ent.affixRoll ? Ent.affixRoll(i + 1, k, bossAffix.slice()) : null));
    }
    if (typeof snap.runMod === 'string' && Ent.RUN_MODS && Ent.RUN_MODS.some(m => m.key === snap.runMod)) runModKey = snap.runMod;
    if (typeof snap.weather === 'string' && Ent.WEATHERS && Ent.WEATHERS.some(w => w.key === snap.weather)) weatherKey = snap.weather;
    act = Math.max(1, snap.act || 1);
    score = snap.score || 0; combo = snap.combo || 0; maxCombo = snap.maxCombo || 0;
    kills = snap.kills || 0; level = snap.level || 1;
    currentXP = snap.currentXP || 0; xpToNextLevel = snap.xpToNextLevel || 80;
    elapsed = snap.elapsed || 0; actElapsed = snap.actElapsed || 0;
    totalLeaks = snap.totalLeaks || 0; totalAnswers = snap.totalAnswers || 0; correctAnswers = snap.correctAnswers || 0;
    answerStreak = Math.max(0, snap.answerStreak || 0);
    streakStars = answerStreak ? Math.max(0, Math.round(snap.streakStars || 0)) : 0;
    const er = snap.eggRun || {};
    eggRun = { dragon: snap.eggDragonRun || 0, meteor: snap.eggMeteorRun || 0, thunder: snap.eggThunderRun || 0,
      sandglass: er.sandglass || 0, dragongod: er.dragongod || 0, ironwall: er.ironwall || 0,
      dragonboss: er.dragonboss || 0, castlepeek: er.castlepeek || 0, barehand: er.barehand || 0 };
    dragon = null; meteorRain = null; thunderStorm = null; thunderFx = []; eggFx = []; eggMeteorLast = null; eggThunderLast = null; eggFlash = 0;
    sandglass = null; fireRain = null; eggFireLast = null; dragonExec = null; eggGolem = null;
    ironWall = !!snap.ironWall; pendingIronwall = !!snap.pendingIronwall; barehandGlow = !!snap.barehandGlow;
    actLeaks = snap.actLeaks || 0; actUsedCharge = !!snap.actUsedCharge; actEggChecked = !!snap.actEggChecked; castlePeekArmed = false;
    const rc = eggCfg();
    const godMode = !!snap.dragonGod && rc && (snap.dragonLeft || 0) > 0 && eggRun.dragongod > 0;
    if (rc && (snap.dragonLeft || 0) > 0) dragon = { t: snap.dragonLeft, max: godMode ? (rc.龙神时长 || 25) : (rc.龙临时长 || 20), age: 0, breath: 0.7, bossBreath: 0.9, fires: [], fireCount: 0, lastTarget: null, god: godMode };
    if (rc && (snap.sandglassLeft || 0) > 0) sandglass = { t: snap.sandglassLeft, max: rc.时停时长 || 5, age: 0, ext: snap.sandglassExt || 0, extMax: Math.max(1, Math.round((rc.时停加时上限 || 3) / (rc.时停答题加时 || 0.5))) };
    if (rc && (snap.thunderLeft || 0) > 0) thunderStorm = { t: 0, age: 0.3, left: snap.thunderLeft, next: snap.thunderNext || 0.2 };
    if (snap.mage) for (const k in snap.mage) { if (k in mage) mage[k] = snap.mage[k]; }
    if (ROOM_MODE && snap.rooms && Rooms.restore) Rooms.restore(snap.rooms);
    questionSwapUsed = !!snap.questionSwapUsed;
    swapUiSig = "";
    updateHUD(); updateInputDisplay(); updateSwapButton(true);
    floatTexts.push({ x: W / 2, y: H * 0.3, text: "💾 已恢复上次进度", color: "#7ee0a0", life: 2.2, t: 0 });
    return true;
  }

  /* 每局随机（12-19）：场景种子 + 三幕 Boss 预抽；开局一次抽好、整局不变（读档由存档恢复） */
  function rollRun() {
    runSeed = (Math.random() * 0x7fffffff) >>> 0;
    bossPick = ACTS.map(a => {
      const pool = (a.bossPool && a.bossPool.length) ? a.bossPool : [a.boss];
      return pool[Math.floor(Math.random() * pool.length)];
    });
    /* L4：三幕 Boss 各抽 1 个词缀（尽量不重复；和 Boss 自带技能冲突的词缀会被 affixRoll 过滤） */
    bossAffix = [];
    bossPick.forEach((k, i) => {
      bossAffix.push(Ent.affixRoll ? Ent.affixRoll(i + 1, k, bossAffix.slice()) : null);
    });
    miniPick = ACTS.map(a => {
      const pool = (a.miniPool && a.miniPool.length) ? a.miniPool : [null];
      return pool[Math.floor(Math.random() * pool.length)];
    });
    runModKey = Ent.rollRunMod ? Ent.rollRunMod() : 'none';
    weatherKey = Ent.rollWeather ? Ent.rollWeather() : 'clear';
    runModAnnounced = false;   /* 本局特性提示在首场战斗出第一只怪时弹（营地/地图页看不到画布浮字） */
  }

  function startGame() {
    if (running) return;
    resetRestartGuard();
    if (animId) cancelAnimationFrame(animId);
    animId = 0;
    enemies = []; bullets = []; floatTexts = []; lightningArcs = []; score = 0; combo = 0; maxCombo = 0; kills = 0; totalLeaks = 0; totalAnswers = 0; correctAnswers = 0; elapsed = 0; spawnTimer = 0.1; level = 1; currentXP = 0; xpToNextLevel = 80; inputBuf = ""; gameOver = false; paused = false; pendingRewards = null; answerLog = [];
    answerStreak = 0;
    questionSwapUsed = false; swapUiSig = "";
    streakStars = 0; qHadWrong = false; qActiveMs = 0; qLastStars = 0; lastStreakReward = null;
    eggRun = { dragon: 0, meteor: 0, thunder: 0, sandglass: 0, dragongod: 0, ironwall: 0, dragonboss: 0, castlepeek: 0, barehand: 0 };
    dragon = null; meteorRain = null; thunderStorm = null; thunderFx = []; eggFx = []; eggMeteorLast = null; eggThunderLast = null; eggFlash = 0;
    sandglass = null; fireRain = null; eggFireLast = null; dragonExec = null; eggGolem = null;
    ironWall = false; pendingIronwall = false; barehandGlow = false;
    actLeaks = 0; actUsedCharge = false; actEggChecked = false; castlePeekArmed = false;
    act = 1; actElapsed = 0; actBossDone = false; actBossKilled = false; actBossLeaked = false; actBossKind = null; won = false; recentCorrectTs = [];
    rollRun();   /* 每局重新抽：场景种子 + 三幕 Boss / 小王 / 词缀 + 群落特性 */
    shotQueue.length = 0; lockedTarget = null; autoTarget = null; wrongTries = 0; shake = 0; chargeFlash = 0; lastKeyRealTime = Date.now();
    MathGen.reset(); initMage(); mage.dmgMult = 1; mage.fireRate = MAGE.baseFireRate;
    skillBeginRun();   /* 星尘技能：每局重新解析 meta.skillEquip[当前法师]、清零计数器（含年轮 +10 上限） */
    // 重置宝箱题状态
    chestQuestion = null; chestOnMap = null; chestSelectedIndex = -1; chestFeedbackTimer = 0; chestQuestionOpen = false; killsSinceLastChest = 0;
    chestHover = null; chestPressed = null; chestAnsweredAt = 0; chestPanelHAnim = 0;
    { const stageEl = $("stage"); if (stageEl) stageEl.style.cursor = ""; }
    if (typeof ChestEffects !== 'undefined') ChestEffects.resetEffects(mage);
    bpBuffSig = "~"; bpBossSig = "~"; bpWeakSig = "~"; layoutBattlePanel();
    if (ROOM_MODE) Rooms.beginRun();   /* 房间制：一开局先出营地，再出地图 */
    updateHUD(); updateInputDisplay(); updateSwapButton(true); $("overlay").classList.add("hidden"); $("game-area").classList.remove("hidden"); $("tips").classList.remove("hidden"); running = true; lastTime = performance.now(); animId = requestAnimationFrame(loop);
  }

  function endGame(win) {
    gameOver = true;
    clearProgress();   /* 这局已经结束，别让刷新后还能"恢复"一个已经结算的局面 */
    won = !!win;
    running = false;
    if (animId) cancelAnimationFrame(animId);
    animId = 0;
    lockRestartButton();
    submitAnswerLog();
    showOverlay(!!win, ROOM_MODE ? Rooms.onRunEnd(!!win) : null);
  }

  function showOverlay(win, extra) {
    const acc = totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;
    const starN = win ? 3 : score >= 2000 ? 2 : score >= 1000 ? 1 : 0;
    $("result-stars").innerHTML = window.Icons
      ? [0, 1, 2].map(i => '<span class="result-star' + (i < starN ? '' : ' off') + '">' +
          Icons.html("star", 34) + '</span>').join("")
      : (win ? "⭐⭐⭐" : score >= 2000 ? "⭐⭐" : score >= 1000 ? "⭐" : "☆");
    $("overlay-title").innerHTML = iconizeText(win ? "🏰 三幕全守住！" : "💀 城防耗尽", 22);
    $("result-title").innerHTML = iconizeText(win
      ? "🎆 通关！你把 " + kills + " 只怪挡在了城外"
      : (score >= 2000 ? "🏆 数学大师!" : score >= 1000 ? "🎖 数学高手!" : score >= 400 ? "👍 不错的表现!" : "💪 继续加油!"), 20);
    updateUserScore(currentUser, score);
    const ub = getUserBestScore(currentUser);
    $("result-newrecord").classList[score >= ub && score > 0 ? "remove" : "add"]("hidden");
    const mm = Math.floor(elapsed / 60), ss = Math.floor(elapsed % 60);
    $("overlay-body").innerHTML = "玩家: <b>" + USER_EMOJIS[currentUser] + " " + currentUser + "</b><br>打到: <b>第" + (won ? ACTS.length : act) + "幕</b> · 时长 <b>" + mm + ":" + String(ss).padStart(2, "0") + "</b><br>击杀: <b>" + kills + "</b> · 漏怪: <b>" + totalLeaks + "</b><br>最高连击: <b>" + maxCombo + "</b><br>正确率: <b>" + acc + "%</b><br>个人最高: <b>" + ub + "</b>";
    $("result-stats").innerHTML = "<div class=\"stat-item score-highlight\"><div class=\"stat-label\">\u672c\u5c40\u5f97\u5206</div><div class=\"stat-value\">" + score + "</div></div>";
    const scores = getUserScores(), lb = USERS.map(u => ({ name: u, emoji: USER_EMOJIS[u], best: (scores[u] && scores[u].best) || 0, isCurrent: u === currentUser })).sort((a, b) => b.best - a.best);
    const re = ["\ud83e\udd47", "\ud83e\udd48", "\ud83e\udd49"], rc = ["gold", "silver", "bronze"];
    let lh = "";
    lb.forEach((e, i) => { const rcl = i < 3 ? rc[i] : "", ccl = e.isCurrent ? " current-user" : ""; lh += "<div class=\"leaderboard-entry" + ccl + "\"><span class=\"leaderboard-rank " + rcl + "\">" + (i < 3 ? re[i] : (i + 1)) + "</span><span class=\"leaderboard-name\">" + e.emoji + " " + e.name + (e.isCurrent ? " \u2b50" : "") + "</span><span class=\"leaderboard-score\">" + e.best + "</span></div>"; });
    $("leaderboard-list").innerHTML = lh;
    const report = MathGen.errorReport();
    if (report.length) { $("result-message").textContent = "\u8584\u5f31\u9898\u578b: " + report.slice(0, 3).map(r => r.name + "(" + r.wrong + "\u9519)").join("\u3001"); $("result-message").className = acc >= 70 ? "positive" : "encourage"; }
    else { $("result-message").textContent = "\u8868\u73b0\u5b8c\u7f8e!"; $("result-message").className = "positive"; }
    /* \u623f\u95f4\u5236\uff1a\u7ed3\u7b97\u9875\u591a\u4e24\u884c\u2014\u2014\u8fd9\u5c40\u8d5a\u4e86\u591a\u5c11\u661f\u5c18\u3001\u89e3\u9501\u4e86\u4ec0\u4e48 */
    const dustEl = $("result-dust"), unEl = $("result-unlocks");
    if (dustEl) {
      if (extra) { dustEl.innerHTML = "\u2728 \u661f\u5c18 +" + extra.dust + "\uff08\u4e00\u5171 " + extra.dustTotal + "\uff09" + (extra.upgLine ? "<br>" + extra.upgLine : ""); dustEl.classList.remove("hidden"); }
      else dustEl.classList.add("hidden");
    }
    if (unEl) {
      if (extra && extra.unlocks && extra.unlocks.length) { unEl.innerHTML = extra.unlocks.map(u => "\ud83c\udf89 " + u).join("<br>"); unEl.classList.remove("hidden"); }
      else unEl.classList.add("hidden");
    }
    $("overlay").classList.remove("hidden");
    $("game-area").classList.add("hidden");
    $("tips").classList.add("hidden");
    /* 会话框（一期）：结算页底部一句收束（老人 / 旁白） */
    if (window.SceneStory) SceneStory.onSettle(!!win);
  }

  /* ===== 战况栏（横屏右侧余量里的信息条；纯显示，不参与计分与任何判定） ===== */
  const BP_NORMALS = [
    { key: 'rabbit', tip: '会冲刺' },
    { key: 'turtle', tip: '会回血' },
    { key: 'goblin', tip: '带护盾' },
    { key: 'ghost', tip: '死后分裂' },
    { key: 'slime', tip: '会瞬移' },
  ];
  let battlePanel = null, bpRows = {}, bpPaintAt = 0;
  let bpBuffSig = '', bpBossSig = '', bpWeakSig = '';

  function buildBattlePanel() {
    const layout = $("game-layout");
    if (!layout || battlePanel) return;
    const p = document.createElement("aside");
    p.id = "battle-panel";
    p.innerHTML =
      '<section class="bp-card"><h4>' + iconizeText("📊 本局战况", 15) + '</h4><div class="bp-grid">' +
        '<div><i>命中率</i><b id="bp-acc">—</b></div>' +
        '<div><i>答对/作答</i><b id="bp-qa">0/0</b></div>' +
        '<div><i>击杀</i><b id="bp-kills">0</b></div>' +
        '<div><i>最高连击</i><b id="bp-combo">0</b></div>' +
        '<div class="bp-wide"><i>生命</i><b id="bp-hp">—</b></div>' +
        '<div class="bp-wide"><i>本局特性</i><b id="bp-mod">—</b></div>' +
      '</div></section>' +
      '<section class="bp-card"><h4>' + iconizeText("✨ 当前增益", 15) + '</h4><div id="bp-buffs" class="bp-chips">' +
        '<span class="bp-none">暂无 · 答对宝箱题和升级奖励可获得</span></div></section>' +
      '<section class="bp-card"><h4>' + iconizeText("📖 怪物图鉴", 15) + '</h4><div id="bp-book" class="bp-list"></div></section>' +
      '<section class="bp-card"><h4>' + iconizeText("🎯 薄弱题型", 15) + '</h4><div id="bp-weak" class="bp-list">' +
        '<span class="bp-none">还没有错题，继续保持 👍</span></div></section>';
    layout.appendChild(p);
    battlePanel = p;
    /* 战况栏改成浮层，默认收起，点右下角 📊 才出来（不再占一列挤画布） */
    p.classList.add("hidden");
    const book = $("bp-book");
    BP_NORMALS.forEach((o) => {
      const t = ENEMY_TYPES[o.key];
      if (!t) return;
      const row = document.createElement("div");
      row.className = "bp-row zero";
      row.innerHTML = '<span class="bp-em">' + bpSprite(t.sprite, t.emoji) + '</span>' +
        '<span class="bp-nm">' + t.name + '</span>' +
        '<span class="bp-tp">' + o.tip + '</span>' +
        '<b class="bp-cn">×0</b>';
      book.appendChild(row);
      bpRows[o.key] = row;
    });
    const boss = document.createElement("div");
    boss.className = "bp-row zero";
    boss.innerHTML = '<span class="bp-em">' + bpSprite('boss_golem', "👑") + '</span><span class="bp-nm" id="bp-boss-nm">首领</span>' +
      '<span class="bp-tp" id="bp-boss">尚未出现</span>';
    book.appendChild(boss);
    layoutBattlePanel();
  }

  // 战况栏是"锦上添花"：只有让出它之后战场仍有 MIN_CANVAS_W 宽才显示，否则整条收起
  // （1280 宽的笔记本上，收起战况栏能让画布从 612×459 变成 925×694，接近两倍）
  const BP_W = 260, MIN_CANVAS_W = 760;
  function layoutBattlePanel() {
    if (!battlePanel) return;
    /* 浮层，宽度固定，位置由 CSS 管；显示与否只听 📊 按钮 */
    battlePanel.style.width = BP_W + "px";
  }

  function battleChips() {
    const chips = [];
    if ((mage.dmgMult || 1) > 1) chips.push("⚔️ 攻击 ×" + mage.dmgMult.toFixed(2));
    if ((mage.projectiles || 1) > 1) chips.push("🎯 " + mage.projectiles + " 发弹幕");
    if (mage.fireRate && mage.fireRate < MAGE.baseFireRate) chips.push("⚡ 射速加快");
    if (mage.fireSplash) chips.push("🔥 击杀溅射");
    if (mage.iceShield) chips.push("❄️ " + (mage.iceShieldActive ? "冰盾就绪" : "冰盾 " + Math.max(0, Math.ceil(mage.iceShieldTimer)) + "s"));
    if (mage.druidHeal) chips.push("🌿 击杀回血");
    if (mage.shadowPower) chips.push("🌑 暗影之力");
    if (SK.def && SK.key) chips.push(SK.def.emoji + " 星尘技能：" + SK.def.name);
    const ce = (typeof ChestEffects !== "undefined" && ChestEffects.activeEffects) ? ChestEffects.activeEffects : null;
    if (ce) {
      if (ce.freeze.active) chips.push("🧊 全场定身 " + Math.max(0, Math.ceil(ce.freeze.timer)) + "s");
      if (ce.slowmo.active) chips.push("🐌 时间减速 " + Math.max(0, Math.ceil(ce.slowmo.timer)) + "s");
      if (ce.expBoost.active) chips.push("📈 双倍经验 " + Math.max(0, Math.ceil(ce.expBoost.timer)) + "s");
      if (ce.dmgBoost.active) chips.push("💥 伤害爆发 ×" + (ce.dmgBoost.mult || 1) + " " + Math.max(0, Math.ceil(ce.dmgBoost.timer)) + "s");
      if (ce.multiShot.active) chips.push("🔱 额外弹幕 剩 " + (ce.multiShot.uses || ce.multiShot.count || 0) + " 次");
      if (ce.shield.active) chips.push("🛡️ 城墙护盾 " + Math.max(0, Math.ceil(ce.shield.timer)) + "s");
      if (ce.goldBoost.active) chips.push("💰 金币×2 " + Math.max(0, Math.ceil(ce.goldBoost.timer)) + "s");
      if (ce.rapidFire.active) chips.push("⚡ 射速提升 " + Math.max(0, Math.ceil(ce.rapidFire.timer)) + "s");
    }
    return chips;
  }

  function updateBattlePanel() {
    if (!battlePanel || battlePanel.classList.contains("hidden")) return;
    const now = performance.now();
    if (now - bpPaintAt < 220) return;
    bpPaintAt = now;

    const acc = totalAnswers > 0 ? correctAnswers / totalAnswers : -1;
    const accEl = $("bp-acc");
    accEl.textContent = acc < 0 ? "—" : Math.round(acc * 100) + "%";
    accEl.className = acc < 0 ? "" : acc >= 0.8 ? "good" : acc >= 0.5 ? "mid" : "bad";
    $("bp-qa").textContent = correctAnswers + "/" + totalAnswers;
    $("bp-kills").textContent = kills;
    $("bp-combo").textContent = maxCombo;
    $("bp-hp").textContent = Math.max(0, Math.round(mage.hp)) + "/" + mage.maxHp;
    {
      const mod = runModInfo();
      const modEl = $("bp-mod");
      if (modEl) modEl.textContent = mod.icon + " " + mod.name;
    }

    const chips = battleChips();
    const sig = chips.join("|");
    if (sig !== bpBuffSig) {
      bpBuffSig = sig;
      $("bp-buffs").innerHTML = chips.length
        ? chips.map((c) => '<span class="bp-chip">' + iconizeText(c, 14) + '</span>').join("")
        : '<span class="bp-none">暂无 · 答对宝箱题和升级奖励可获得</span>';
    }

    const live = {};
    let bossE = null, miniE = null;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (e.isBoss) { if (!bossE) bossE = e; }
      else if (e.miniBoss) { if (!miniE) miniE = e; }
      else live[e.type] = (live[e.type] || 0) + 1;
    }
    for (const k in bpRows) {
      const n = live[k] || 0, cn = bpRows[k].querySelector(".bp-cn");
      const txt = "×" + n;
      if (cn.textContent !== txt) cn.textContent = txt;
      bpRows[k].classList.toggle("zero", n === 0);
    }
    /* 没有终局 Boss 时这一行显示幕中小王；两者都没有才是"尚未出现" */
    const bossOrMini = bossE || miniE;
    const affixName = bossE && bossE.affix && Ent.BOSS_AFFIXES && Ent.BOSS_AFFIXES[bossE.affix] ? Ent.BOSS_AFFIXES[bossE.affix].name + "·" : "";
    const bp = bossE ? affixName + (((ENEMY_TYPES[bossE.type] || {}).name) || "首领") + " 剩 " +
      Math.max(0, Math.ceil(bossE.hp / bossE.maxHp * 100)) + "%"
      : miniE ? "小王·" + (((ENEMY_TYPES[miniE.type] || {}).name) || "头目") + " 剩 " +
      Math.max(0, Math.ceil(miniE.hp / miniE.maxHp * 100)) + "%" : "尚未出现";
    if (bp !== bpBossSig) {
      bpBossSig = bp; $("bp-boss").textContent = bp;
      const nmEl = $("bp-boss-nm"); if (nmEl) nmEl.textContent = (miniE && !bossE) ? "小王" : "首领";
    }
    const bossRow = $("bp-boss").parentElement;
    bossRow.classList.toggle("zero", !bossOrMini);
    bossRow.classList.toggle("boss-live", !!bossOrMini);

    const rep = (typeof MathGen !== "undefined" && MathGen.errorReport)
      ? MathGen.errorReport().filter((r) => r.wrong > 0).slice(0, 3) : [];
    const wkey = rep.map((r) => r.type + r.wrong + "/" + r.right).join("|");
    if (wkey !== bpWeakSig) {
      bpWeakSig = wkey;
      $("bp-weak").innerHTML = rep.length
        ? rep.map((r) => '<div class="bp-row"><span class="bp-em">' + (window.Icons ? Icons.html("alert", 14) : "⚠️") + '</span><span class="bp-nm">' + r.name +
            '</span><span class="bp-tp">错 ' + r.wrong + ' / 对 ' + r.right + '</span></div>').join("")
        : '<span class="bp-none">还没有错题，继续保持 👍</span>';
    }
  }

  buildBattlePanel();
  window.addEventListener("resize", layoutBattlePanel);

  /* 12-07 他拍板：横屏右栏整条删掉，题目/答案/数据/按钮浮在战场上。
     画布按 16:10 铺满窗口（地图本身 1280×800，最多放大到 1.5 倍，再大像素素材会糊），
     浮层跟着画布的实际位置和大小走，字号按"1em = 16 个画布像素"算，所以里面的 CSS 全用 em，放大缩小都跟着走。 */
  function layoutStage() {
    const box = $("canvas-box"), ov = $("hud-overlay");
    if (!box || !ov) return;
    const k = Math.min(box.clientWidth / W, box.clientHeight / H, 1.5);
    const cw = Math.max(320, Math.floor(W * k)), ch = Math.round(cw * H / W);
    canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
    const r = canvas.getBoundingClientRect(), b = box.getBoundingClientRect();
    const bw = parseFloat(getComputedStyle(canvas).borderLeftWidth) || 0;   /* 去掉 2px 边框，对齐画出来的地图 */
    const w = Math.max(1, r.width - bw * 2), h = Math.max(1, r.height - bw * 2);
    ov.style.left = (r.left - b.left + bw) + "px";
    ov.style.top = (r.top - b.top + bw) + "px";
    ov.style.width = w + "px";
    ov.style.height = h + "px";
    ov.style.fontSize = (w / W * 16) + "px";
    /* 3D 画布与 HUD 画布同位置同尺寸，垫在 #stage 下面 */
    const gl = $("gl3d");
    if (gl) {
      gl.style.left = (r.left - b.left) + "px";
      gl.style.top = (r.top - b.top) + "px";
      gl.style.width = r.width + "px";
      gl.style.height = r.height + "px";
      if (view3dActive && window.Game3D) Game3D.resize();
    }
    /* 页面底色是跟战场同一片草地（css/desktop.css），把画布的实际位置告诉它，渐变才能对齐 */
    document.documentElement.style.setProperty("--map-top", r.top + "px");
    document.documentElement.style.setProperty("--map-h", r.height + "px");
    fitQuestion();
  }
  layoutStage();
  window.addEventListener("resize", layoutStage);
  document.addEventListener("fullscreenchange", layoutStage);
  {
    const bpBtn = $("btn-battle");
    if (bpBtn && battlePanel) bpBtn.addEventListener("click", () => battlePanel.classList.toggle("hidden"));
  }

  /* HUD 每帧都会调，图标是 innerHTML 拼的，所以只在内容变了才重写 */
  const hudLast = Object.create(null);
  function hudSet(id, html) {
    if (hudLast[id] === html) return;
    const el = $(id);
    if (!el) return;
    hudLast[id] = html;
    el.innerHTML = html;
  }
  function ic(name, size) { return (window.Icons ? Icons.html(name, size) : ""); }
  function updateHUD() {
    const m = Math.floor(elapsed / 60), s = Math.floor(elapsed % 60);
    hudSet("stat-time", ic("clock", 15) + " " + m + ":" + String(s).padStart(2, "0"));
    hudSet("stat-score", ic("trophy", 15) + " " + score);
    hudSet("stat-combo", ic("fire", 15) + " " + combo);
    hudSet("stat-kills", ic("skull", 15) + " " + kills);
    hudSet("stat-level", ic("star", 15) + " Lv." + level + " (" + currentXP + "/" + xpToNextLevel + ")");
    hudSet("stat-gold", ic("coins", 15) + " " + (ROOM_MODE ? Rooms.gold() : 0));
    hudSet("stat-act", ic("flag", 15) + " 第" + act + "/" + ACTS.length + "幕");
    hudSet("stat-hp", ic("castle", 15) + " " + Math.ceil(mage.hp) + "/" + mage.maxHp);
    updateBattlePanel();
  }

  function updateInputDisplay() { $("answer-display").textContent = inputBuf || "_"; }
  function inputBounce() {
    const el = $("answer-display");
    if (!el) return;
    el.classList.remove("bounce"); void el.offsetWidth; el.classList.add("bounce");
  }
  function appendInput(ch) {
    if (gameOver || paused || battleAnswerBlocked() || inputBuf.length >= 10) return;
    /* 小数点只让按一次：乱按会打出 "33.32.4963" 这种没法算的串 */
    if (ch === "." && inputBuf.indexOf(".") >= 0) {
      if (!dotHintShown) {
        dotHintShown = true;
        floatTexts.push({ x: mage.x, y: mage.y - 96, text: "一个小数点就够啦", color: "#fbbf24", life: 1.1, t: 0 });
      }
      return;
    }
    if (firstInputTime === 0) firstInputTime = Date.now();
    else inputModifications++;
    inputBuf += ch; inputDirty = true; SFX.keyClick(); updateInputDisplay(); inputBounce();
    autoSubmitTimer = 0; lastKeyRealTime = Date.now();
  }
  function backspaceInput() { if (gameOver || paused || battleAnswerBlocked()) return; inputModifications++; inputBuf = inputBuf.slice(0, -1); inputDirty = true; SFX.keyClick(); updateInputDisplay(); inputBounce(); autoSubmitTimer = 0; lastKeyRealTime = Date.now(); }
  function clearInput() { if (gameOver || paused || battleAnswerBlocked()) return; inputModifications++; inputBuf = ""; inputDirty = true; SFX.keyClick(); updateInputDisplay(); autoSubmitTimer = 0; lastKeyRealTime = Date.now(); }
  function submitInput() { if (gameOver || paused || battleAnswerBlocked() || !inputBuf || hasSubmitted) return; lastKeyRealTime = Date.now(); submitAnswer(inputBuf); }

  const kp = $("keypad");
  if (kp) kp.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k; if (k === "back") backspaceInput(); else if (k === ".") appendInput("."); else appendInput(k); });

  /* 手机端：横屏版把数字键盘删掉了，没有实体键盘根本没法答题。
     检测到触摸设备就显示"直接发射"按钮，点一下按当前目标开火（倍率按 1 算，
     答题仍然是伤害更高的玩法）。桌面端不显示，行为完全不变。 */
  const IS_TOUCH_DEVICE = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || (navigator.maxTouchPoints || 0) > 0;
  let TOUCH_UI_ON = false;            /* 触摸横屏：底部两个按钮的显隐由主循环按战斗状态控制 */
  let skipTimerBtnEl = null, directFireBtnEl = null;
  const directFireBtn = $("btn-direct-fire");
  let directFireReadyAt = 0;
  function directFire() {
    if (!running || gameOver || paused || pendingRewards || battleAnswerBlocked()) return;
    if (ROOM_MODE && Rooms.isBlocked()) return;
    const now = performance.now();
    if (now < directFireReadyAt) return;   /* 防连点：600ms 一发，和最低射速差不多 */
    directFireReadyAt = now + 600;
    if (directFireBtn) { directFireBtn.classList.add("cooling"); setTimeout(() => directFireBtn.classList.remove("cooling"), 600); }
    const tgt = pickTarget();
    if (tgt) { requestShot(tgt, 1); SFX.keyClick(); }
    else {
      /* 场上没怪：跟答对一样变成蓄力，不白点 */
      mage.charged = Math.min(3, (mage.charged || 0) + 1); chargeFlash = 1;
      floatTexts.push({ x: mage.x, y: mage.y - 92, text: "⚡ 蓄力 " + mage.charged + " 发，等下一只", color: "#ffd166", life: 1.2, t: 0 });
      Sfx.burstGlow(mage.x, mage.y - 30, "#ffd166", 6, 45);
    }
    /* 手机端：点"直接发射"= 放弃当前题、立刻换一道新题（竖式题不论走到第几行都整题换掉）。
       上面的发射/蓄力逻辑不变；这里只清理输入状态并换题。 */
    inputBuf = ""; wrongTries = 0; updateInputDisplay();
    const qb = $("question-display"); if (qb) qb.classList.remove("urgent");
    const kb = $("keypad"); if (kb) kb.classList.remove("hot");
    autoSubmitTimer = 0;
    generateNewQuestion();
  }
  if (IS_TOUCH_DEVICE && directFireBtn) {
    TOUCH_UI_ON = true; directFireBtnEl = directFireBtn;
    document.body.classList.add("touch");
    directFireBtn.innerHTML = ic("fire", 18) + " 直接发射";
    directFireBtn.classList.remove("hidden");
    directFireBtn.addEventListener("click", (e) => { e.preventDefault(); directFire(); });
  }
  /* 手机端"跳过本关"：只有触摸横屏显示；不在战斗房里点它只提示，不乱跳流程 */
  const skipTimerBtn = $("btn-skip-timer");
  if (IS_TOUCH_DEVICE && skipTimerBtn) {
    skipTimerBtnEl = skipTimerBtn;
    skipTimerBtn.classList.remove("hidden");
    skipTimerBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (gameOver || paused) return;
      const ok = ROOM_MODE && Rooms.skipRoomTimer();
      if (ok) { SFX.keyClick(); }
      else { floatTexts.push({ x: mage.x, y: mage.y - 92, text: "当前不在战斗里", color: "#ff9f9f", life: 1.2, t: 0 }); }
    });
  }
  document.addEventListener("keydown", (e) => {
    if (gameOver) return;
    /* 宝箱题弹窗打开时接管键盘：1-4 / A-D 选答案，答完 Enter/Space/Esc 关闭 */
    if (chestQuestion && chestQuestionOpen) {
      const k = e.key;
      let pick = -1;
      if (k >= "1" && k <= "4") pick = k.charCodeAt(0) - 49;
      else if (k.length === 1 && /^[a-dA-D]$/.test(k)) pick = k.toUpperCase().charCodeAt(0) - 65;
      if (pick >= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat && chestSelectedIndex < 0) { SFX.keyClick(); handleChestAnswer(pick); }
        return;
      }
      if (k === "Enter" || k === " " || k === "Escape") {
        if (chestSelectedIndex >= 0) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat && chestCanClose()) { SFX.keyClick(); closeChestQuestion(); }
          return;
        }
        if (k === " " && currentUser === "Paxx") {
          /* 保留 Paxx 空格作弊：直接答对（在这里处理掉，底层不再响应） */
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) {
            const ci = chestQuestion.options.indexOf(chestQuestion.answer);
            if (ci >= 0) handleChestAnswer(ci);
          }
          return;
        }
      }
      /* 弹窗期间其它按键也不落到普通答题输入 / 地图快捷键 */
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    /* 宝箱房里（或宝箱题打开时，已在上面 return）：战斗题不出现也不作答 */
    if (battleAnswerBlocked()) return;
    /* 界面（地图/商店/奇遇/营地）开着的时候，数字键是"选第几个"，不能当成输入答案 */
    if (ROOM_MODE && Rooms.isBlocked()) return;
    if (pendingRewards) {
      /* 这一下按键只能"选卡"：别让它同时被 rooms.js 当成"地图选第 1 个" */
      if (e.key === "1") { e.preventDefault(); if (ROOM_MODE) Rooms.swallow(e); applyReward(0); return; }
      if (e.key === "2") { e.preventDefault(); if (ROOM_MODE) Rooms.swallow(e); applyReward(1); return; }
      if (e.key === "3") { e.preventDefault(); if (ROOM_MODE) Rooms.swallow(e); applyReward(2); return; }
    }
    if (e.key >= "0" && e.key <= "9") appendInput(e.key); else if (e.key === ".") appendInput("."); else if (e.key === "-" || e.key === "Backspace") backspaceInput(); else if (e.key === "Escape") clearInput(); else if (e.key === "Enter") submitInput();
  });
  /* 画布点击/悬停坐标换算：扣掉 2px 边框，避免点怪、点选项偏一点点 */
  const canvasPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const bw = parseFloat(getComputedStyle(canvas).borderLeftWidth) || 0;
    const scaleX = W / Math.max(1, rect.width - bw * 2), scaleY = H / Math.max(1, rect.height - bw * 2);
    return { cx: (e.clientX - rect.left - bw) * scaleX, cy: (e.clientY - rect.top - bw) * scaleY };
  };

  canvas.addEventListener("click", (e) => {
    if (gameOver) return;
    const { cx, cy } = canvasPos(e);

    // 地图上的宝箱点击处理（3D 视图用投影坐标命中 3D 宝箱）
    if (chestOnMap && !chestQuestionOpen) {
      if (window.Game3D && Game3D.hitChest(cx, cy)) {
        SFX.keyClick();
        openChestQuestion();
        return;
      }
    }

    // 宝箱题点击处理
    if (chestQuestion && chestQuestionOpen) {
      const hit = chestHitTest(cx, cy);
      if (hit === 'close') {
        if (chestCanClose()) { SFX.keyClick(); closeChestQuestion(); }
        return;
      }
      if (chestSelectedIndex < 0) {
        if (hit && hit.indexOf('opt') === 0) {
          SFX.keyClick();
          handleChestAnswer(parseInt(hit.slice(3), 10));
          return;
        }
        if (hit === 'hint') {
          SFX.keyClick();
          chestQuestion._showHint = !chestQuestion._showHint;
          return;
        }
      }
      return;
    }


    // 奖励选择点击处理
    if (!pendingRewards) return;
    for (let i = 0; i < pendingRewards.choices.length; i++) {
      const r = pendingRewards.choices[i];
      if (r._bounds && cx >= r._bounds.x && cx <= r._bounds.x + r._bounds.w && cy >= r._bounds.y && cy <= r._bounds.y + r._bounds.h) {
        applyReward(i);
        break;
      }
    }
  });
  /* 宝箱题：鼠标悬停高亮 + 手型光标 + 按下反馈 */
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (!(chestQuestion && chestQuestionOpen)) {
      if (chestHover) { chestHover = null; canvas.style.cursor = ""; }
      return;
    }
    const { cx, cy } = canvasPos(e);
    const hit = chestHitTest(cx, cy);
    chestHover = hit;
    canvas.style.cursor = hit ? "pointer" : "default";
  });
  const clearChestPress = () => { if (chestPressed) chestPressed = null; };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    if (!(chestQuestion && chestQuestionOpen)) return;
    const { cx, cy } = canvasPos(e);
    chestPressed = chestHitTest(cx, cy);
  });
  canvas.addEventListener("pointerup", clearChestPress);
  canvas.addEventListener("pointercancel", clearChestPress);
  canvas.addEventListener("pointerleave", () => {
    clearChestPress();
    if (chestHover) { chestHover = null; canvas.style.cursor = ""; }
  });

  const restartButton = $("btn-restart");
  restartButton.addEventListener("pointerdown", () => {
    restartPointerArmed = gameOver && !running && !restartButton.disabled;
  });
  restartButton.addEventListener("pointercancel", () => { restartPointerArmed = false; });
  restartButton.addEventListener("pointerleave", () => { restartPointerArmed = false; });
  restartButton.addEventListener("click", event => {
    const keyboardActivation = event.detail === 0;
    const canRestart = gameOver && !running && !restartButton.disabled
      && (keyboardActivation || restartPointerArmed);
    restartPointerArmed = false;
    if (!canRestart) return;
    restartButton.disabled = true;
    startGame();
  });
  const swapBtn = $("btn-swap");
  if (swapBtn) swapBtn.addEventListener("click", (e) => {
    e.preventDefault();
    swapBattleQuestion();
  });
  $("btn-hint").addEventListener("click", () => {
    if (battleAnswerBlocked()) return;
    const popup = $("hint-popup");
    if (popup.classList.contains("hidden") && mage.question && mage.question.hint) {
      popup.textContent = "💡 " + mage.question.hint;
      popup.classList.remove("hidden");
    } else {
      popup.classList.add("hidden");
    }
  });
  
  // 用户名输入确认
  $("username-confirm").addEventListener("click", () => {
    const input = $("username-input");
    const username = input.value.trim();
    if (!username) {
      input.style.borderColor = '#f44336';
      input.placeholder = '用户名不能为空';
      return;
    }
    if (!isValidUsername(username)) {
      input.style.borderColor = '#f44336';
      input.value = '';
      input.placeholder = '仅限中英文、数字、下划线，最长20字';
      return;
    }
    setCurrentUser(username);
    hideUsernameScreen();
    if (hasSavedProgress()) { showResumeScreen(); return; }
    beginGame(false);
  });

  /* 开局入口：有存档时先让玩家选"继续 / 新开" */
  function beginGame(resume) {
    if (gameStarted) return;
    gameStarted = true;
    Sprites.preloadMages().then(() => { if (resume) resumeProgress(); else startGame(); });
  }
  function showResumeScreen() {
    const sc = $("resume-screen");
    if (!sc) { beginGame(false); return; }
    const snap = readSave(), info = $("resume-info");
    if (info && snap) {
      const mm = Math.floor((snap.elapsed || 0) / 60), ss = Math.floor((snap.elapsed || 0) % 60);
      info.innerHTML = "玩家 <b>" + (snap.user || currentUser) + "</b> · 第 <b>" + (snap.act || 1) + "</b> 幕 · 得分 <b>" + (snap.score || 0) + "</b> · 时长 " + mm + ":" + String(ss).padStart(2, "0");
    }
    sc.classList.remove("hidden");
  }
  function hideResumeScreen() { const sc = $("resume-screen"); if (sc) sc.classList.add("hidden"); }
  const resumeContinueBtn = $("resume-continue"), resumeNewBtn = $("resume-new");
  if (resumeContinueBtn) resumeContinueBtn.addEventListener("click", () => { hideResumeScreen(); beginGame(true); });
  if (resumeNewBtn) resumeNewBtn.addEventListener("click", () => { clearProgress(); hideResumeScreen(); beginGame(false); });
  
  // 用户名输入框回车确认
  $("username-input").addEventListener("keypress", (e) => {
    if (e.key === 'Enter') {
      $("username-confirm").click();
    }
  });
  
  // 点击页面其他地方时关闭用户菜单
  document.addEventListener("click", (e) => {
    const menu = $("user-menu");
    const wrapper = $("user-menu-wrapper");
    if (menu && !menu.classList.contains("hidden")) {
      if (!wrapper.contains(e.target)) {
        hideUserMenu();
      }
    }
  });
  
  $("btn-pause").addEventListener("click", () => {
    if (gameOver) return;
    paused = !paused;
    $("btn-pause").innerHTML = ic(paused ? "play" : "pause", 16);
    if (paused) {
      const ok = saveProgress();
      floatTexts.push({ x: W / 2, y: H * 0.3, text: ok ? "💾 进度已保存，刷新后可继续" : "进度保存失败", color: ok ? "#7ee0a0" : "#ff9f9f", life: 2.2, t: 0 });
    } else lastTime = performance.now();
  });
  if (window.Icons) Icons.ready();
  /* 静态 HTML 上的图标：<el data-icon="fire">文字</el>，只处理一次 */
  document.querySelectorAll("[data-icon]").forEach((el) => {
    if (el.dataset.iconDone || !window.Icons) return;
    const name = el.dataset.icon;
    if (!Icons.has(name)) return;
    const size = Number(el.dataset.iconSize) || 16;
    const label = el.textContent.trim();
    el.innerHTML = Icons.html(name, size) + (label ? " " + label : "");
    el.dataset.iconDone = "1";
  });
  /* 静态按钮的图标在启动时注入（单文件包里不能直接写 <img src="assets/...">） */
  $("btn-pause").innerHTML = ic("pause", 16);
  $("btn-mute").innerHTML = ic(Sfx.isMute() ? "mute" : "music", 16);
  if ($("btn-hint")) $("btn-hint").innerHTML = ic("question", 16);
  $("btn-mute").addEventListener("click", () => { const m = !Sfx.isMute(); Sfx.setMute(m); $("btn-mute").innerHTML = ic(m ? "mute" : "music", 16); });

  // 作弊功能：Paxx 用户按空格键直接答对
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || currentUser !== "Paxx") return;
    e.preventDefault();
    // 宝箱题作弊
    if (chestQuestion && chestQuestionOpen && chestSelectedIndex < 0) {
      const correctIdx = chestQuestion.options.indexOf(chestQuestion.answer);
      if (correctIdx >= 0) handleChestAnswer(correctIdx);
      return;
    }
    // 普通题作弊
    if (mage.question) {
      hasSubmitted = false;
      submitAnswer(String(mage.question.answer));
    }
  });

  /* 房间制：把 main.js 的"手"交给 rooms.js（出怪、掉卡、进下一幕、结束都在这边） */
  if (ROOM_MODE) {
    Rooms.setHost({
      mage: () => mage,
      actCount: () => ACTS.length,
      actName: (n) => ACTS[Math.min(n, ACTS.length) - 1].name,
      actPlan: (n) => ACTS[Math.min(n, ACTS.length) - 1],
      spawnEnemy: (plan) => spawnEnemy(plan),
      spawnBoss: () => spawnActBoss(),
      spawnMiniBoss: (a) => spawnActMiniBoss(a),
      placeChest: (x, y) => spawnChestOnMap(x, y),
      /* 连对奖励的宝箱：战斗中随机落一个；地图上已有宝箱就返回 false（Rooms 会折算成金币） */
      spawnChest: () => { if (chestOnMap) return false; spawnChestOnMap(); return true; },
      dropReward: (o) => tryDropReward(mage.x, mage.y - 60, !!(o && o.big), o),
      herInterval: (plan) => herInterval(plan),
      aliveCount: () => enemies.filter(e => e.alive).length,
      mobCount: () => enemies.filter(e => e.alive && !e.isBoss).length,
      bossResolved: () => actBossDone && actBossKilled,
      bossLeaked: () => actBossLeaked,
      bossKind: () => actBossKind,   /* 会话框故事：Boss 残影按本局实际抽到的 Boss 取 */
      eggBossEnter: () => eggBossEnter(),
      eggActCleared: () => eggActCleared(),
      floatText: (text, color) => floatTexts.push({ x: W / 2, y: H * 0.36, text: text, color: color || "#ffd166", life: 2.2, t: 0 }),
      setSpeedMult: (k) => { SPEED_MULT = k; },
      enterAct: (n) => enterActRoomMode(n, Rooms.TUNE.幕间回血),
      endGame: (win) => endGame(win),
      kills: () => kills,
      /* 挑了临场强化的代价：这一路的连击归零（伤害倍率跟着掉回起点），下一间房重新攒 */
      resetCombo: () => { combo = 0; updateMageStats(); },
      now: () => elapsed,
      /* 调试"跳过本关"用：把场上怪清掉、Boss 标记成已解决，让 rooms.js 的结束判定立刻成立。
         不计击杀/金币，避免把调试数据混进真实结算。 */
      forceFinishRoom: () => {
        for (const e of enemies) e.alive = false;
        if (!actBossDone) { actBossDone = true; }
        actBossKilled = true;
      },
      sfx: (name) => { if (SFX && typeof SFX[name] === "function") SFX[name](); },
    });
    /* 会话框（一期）：把本局种子交给 SceneStory，它按同一算法还原本局季节 */
    if (window.SceneStory && SceneStory.setHost) SceneStory.setHost({ runSeed: () => runSeed, weather: () => weatherKey });
    Rooms.init();
  }

  // 初始化：检查是否有保存的用户名
  let gameStarted = false;
  if (typeof MathGen !== 'undefined' && MathGen.setUser) MathGen.setUser(currentUser);  // 首屏就用对应用户的权重表
  if (currentUser) {
    updateUserDisplay();
    hideUsernameScreen();
    Sprites.preloadMages().then(() => startGame());
    gameStarted = true;
  } else {
    showUsernameScreen();
  }

  // ========== URL 参数预览系统 ==========
  // 支持 ?chest=A 或 ?chest=random 直接打开宝箱题界面
  const urlParams = new URLSearchParams(window.location.search);
  const chestParam = urlParams.get('chest');
  if (chestParam && typeof ChestGen !== 'undefined') {
    // 延迟初始化，确保所有模块加载完成
    setTimeout(() => {
      // 生成宝箱题
      if (chestParam === 'random') {
        chestQuestion = ChestGen.generate();
      } else {
        const typeMap = {
          'A': ChestGen.generateA, 'B': ChestGen.generateB, 'C': ChestGen.generateC,
          'E': ChestGen.generateE, 'F': ChestGen.generateF, 'H': ChestGen.generateH,
          'I': ChestGen.generateI, 'J': ChestGen.generateJ,
          'K': ChestGen.generateK, 'L': ChestGen.generateL, 'M': ChestGen.generateM, 'N': ChestGen.generateN,
          'O': ChestGen.generateO, 'P': ChestGen.generateP, 'Q': ChestGen.generateQ, 'R': ChestGen.generateR,
          'S1': ChestGen.generateS1, 'S2': ChestGen.generateS2, 'S3': ChestGen.generateS3, 'S4': ChestGen.generateS4,
          'S5': ChestGen.generateS5, 'S6': ChestGen.generateS6, 'S7': ChestGen.generateS7, 'S8': ChestGen.generateS8,
          'C1': ChestGen.generateC1, 'C2': ChestGen.generateC2, 'C3': ChestGen.generateC3, 'C4': ChestGen.generateC4,
          'C5': ChestGen.generateC5, 'C6': ChestGen.generateC6, 'C7': ChestGen.generateC7, 'C8': ChestGen.generateC8,
        };
        const gen = typeMap[chestParam.toUpperCase()];
        if (gen) chestQuestion = gen();
      }

      if (chestQuestion) {
        chestQuestionOpen = true;
        chestQuestion._showHint = false;
        chestSelectedIndex = -1;
        chestFeedbackTimer = 0;
        chestAnsweredAt = 0;
        chestPanelHAnim = 0;
        chestHover = null;
        chestPressed = null;
        chestOpenRealTime = Date.now();  // 记录打开时间
        paused = true;
        // 隐藏用户名界面，显示游戏区域
        hideUsernameScreen();
        $("game-area").classList.remove("hidden");
        $("tips").classList.remove("hidden");
        running = true;
        lastTime = performance.now();
        animId = requestAnimationFrame(loop);
      }
    }, 500);
  }

  /* 3D 版本唯一入口：启动即初始化 3D 场景 */
  init3D();

  /* 开发调试（只在 ?debug=1 时挂到 window）：查看场上怪/Boss 状态、手动出怪、重掷本局随机。
     无头测试脚本用来验证 Boss 池与技能；正常游玩不加载、不暴露。 */
  if (urlParams.get("debug") === "1") {
    window.MGDebug = {
      state: () => ({
        act, runSeed, bossPick: bossPick.slice(), miniPick: miniPick.slice(), bossAffix: bossAffix.slice(), runMod: runModKey, weather: weatherKey, view3d: view3dActive, paused, actBossDone, actBossKilled, rewardOpen: !!pendingRewards, chest: !!chestOnMap,
        questionSwapUsed, roomState: (ROOM_MODE && Rooms.state().room) ? Rooms.state().room.state : null, roomType: (ROOM_MODE && Rooms.state().room) ? Rooms.state().room.type : null,
        kills, score, combo, hp: Math.ceil(mage.hp), maxHp: mage.maxHp, gold: ROOM_MODE ? Rooms.gold() : 0,
        charged: mage.charged || 0, shotDmg: shotDamage(),
        herN: recentCorrectTs.length, herGap: Math.round(herInterval(actPlan()) * 100) / 100, elapsed: Math.round(elapsed * 10) / 10,
        skill: SK.def ? { id: SK.def.id, key: SK.key, wallLeft: SK.wallLeft, vinesLeft: SK.vinesLeft, wardLeft: SK.wardLeft, strikeNext: SK.strikeNext, tongueNext: SK.tongueNext, snowballNext: SK.snowballNext, cloneReady: SK.cloneReady, embers: SK.embers.length, storm: SK.storm ? Math.round(SK.storm.t * 100) / 100 : null, zeroT: Math.round(SK.zeroT * 100) / 100, myriadT: Math.round(SK.myriadT * 100) / 100, treeShieldT: Math.round(SK.treeShieldT * 100) / 100, rootsAct: SK.rootsAct, rootsUntil: Math.round(SK.rootsUntil * 10) / 10, winterAct: SK.winterAct, nightAct: SK.nightAct, moonAct: SK.moonAct, novaAct: SK.novaAct, stormAct: SK.stormAct, phoenixUsed: SK.phoenixUsed, treeUsed: SK.treeUsed, winterUsed: SK.winterUsed, zeroUsed: SK.zeroUsed, myriadUsed: SK.myriadUsed } : null,
        streakReward: (ROOM_MODE && Rooms.streakRewardInfo) ? Object.assign({ stars: streakStars, last: lastStreakReward }, Rooms.streakRewardInfo(answerStreak, answerStreak ? streakStars / answerStreak : 0)) : null,
        qStat: { hadWrong: qHadWrong, activeMs: Math.round(qActiveMs), stars: qLastStars, expectedSec: Math.round((questionExpectedSec(mage.question) || 0) * 100) / 100,
          type: mage.question ? mage.question.type : null, text: mage.question ? mage.question.text : null, isColumn: !!(mage.question && mage.question.isColumn), stepIdx: mage.question ? (mage.question.stepIdx || 0) : 0, steps: mage.question && mage.question.steps ? mage.question.steps.length : 1 },
        eggs: { streak: answerStreak,
          dragon: dragon ? { t: Math.round(dragon.t * 100) / 100, max: dragon.max, fires: dragon.fireCount, god: !!dragon.god } : null,
          meteor: meteorRain ? { left: meteorRain.left } : null,
          thunder: thunderStorm ? { left: thunderStorm.left, next: Math.round(thunderStorm.next * 100) / 100, age: Math.round(thunderStorm.age * 100) / 100 } : null,
          sandglass: sandglass ? { t: Math.round(sandglass.t * 100) / 100, max: sandglass.max, age: Math.round(sandglass.age * 100) / 100, ext: sandglass.ext } : null,
          fireRain: fireRain ? { left: fireRain.left } : null,
          exec: dragonExec ? { t: Math.round(dragonExec.t * 100) / 100, hit: dragonExec.hit } : null,
          golem: eggGolem ? { t: Math.round(eggGolem.t * 100) / 100 } : null,
          ironWall: ironWall, pendingIronwall: pendingIronwall, barehandGlow: barehandGlow, actLeaks: actLeaks, actUsedCharge: actUsedCharge, peek: castlePeekArmed,
          flash: Math.round(eggFlash * 100) / 100,
          run: { dragon: eggRun.dragon, meteor: eggRun.meteor, thunder: eggRun.thunder, sandglass: eggRun.sandglass, dragongod: eggRun.dragongod, ironwall: eggRun.ironwall, dragonboss: eggRun.dragonboss, castlepeek: eggRun.castlepeek, barehand: eggRun.barehand } },
        eggMeta: (ROOM_MODE && Rooms.eggs) ? Rooms.eggs() : null,
        wave: (ROOM_MODE && Rooms.state().room) ? { spawned: Rooms.state().room.spawned || 0, total: (Rooms.state().plan || {}).total || 0, cap: (Rooms.state().plan || {}).cap || 0, timer: Math.round((Rooms.state().room.spawn || 0) * 100) / 100 } : null,
        enemies: enemies.filter(e => e.alive).map(e => ({
          type: e.type, name: e.name, isBoss: e.isBoss, miniBoss: !!e.miniBoss, elite: e.elite, lane: e.lane,
          hp: Math.round(e.hp), maxHp: Math.round(e.maxHp),
          pathPos: Math.round(e.pathPos), bossGrids: e.bossGrids, bossMaxGrids: e.bossMaxGrids,
          ability: e.ability, shieldHp: e.shieldHp, look: e.look, summonedBy: !!e.summonedBy,
          affix: e.affix || null, affixName: e.affixName || null, affixHeals: e.affixHeals || 0,
          speed: Math.round(e.speed * 100) / 100, freezeT: Math.round((e.freezeT || 0) * 100) / 100, x: Math.round(e.x), y: Math.round(e.y),
          introT: Math.round((e.introT || 0) * 100) / 100, introDur: e.introDur || 0, introStyle: e.introStyle || null,
        })),
      }),
      spawn: (kind, o) => { const e = addEnemy(kind, o || {}); return { type: e.type, isBoss: e.isBoss }; },
      hitBoss: (n) => { let k = 0; for (const e of enemies) if (e.alive && e.isBoss) { for (let i = 0; i < (n || 1); i++) damageEnemy(e, 99999); k++; } return k; },
      answer: () => { if (mage.question) { const q = mage.question; const a = (q && q.isColumn && q.steps) ? q.steps[q.stepIdx].answer : q.answer; hasSubmitted = false; submitAnswer(String(a)); return true; } return false; },
      pickReward: (i) => { if (pendingRewards) applyReward(i == null ? 0 : i); return !pendingRewards; },
      roll: () => { rollRun(); return { runSeed, bossPick: bossPick.slice(), miniPick: miniPick.slice(), bossAffix: bossAffix.slice(), runMod: runModKey, weather: weatherKey }; },
      setMod: (k) => { runModKey = (Ent.runModOf ? Ent.runModOf(k).key : k); return runModKey; },
      spawnBoss: () => { spawnActBoss(); return true; },
      spawnMini: (a) => spawnActMiniBoss(a),
      killMini: () => { let k = 0; for (const e of enemies) if (e.alive && e.miniBoss) { damageEnemy(e, 999999); k++; } return k; },
      clear: () => { enemies.length = 0; bullets.length = 0; floatTexts.length = 0; pendingRewards = null; return true; },
      /* 性能探针用：冻结玩法更新（暂停刷怪/答题），3D 层仍照常渲染同一批敌人，前后对比才可比 */
      setPaused: (v) => { paused = !!v; if (!paused) lastTime = performance.now(); return paused; },
      gotoAct: (n) => { enterActRoomMode(n, 0); Rooms.state().act = n; Rooms.state().step = 0; return act; },
      setStreak: (n) => { answerStreak = Math.max(0, Math.round(n) || 0); return answerStreak; },
      setStreakStars: (n) => { streakStars = Math.max(0, Math.round(n) || 0); return streakStars; },
      setQuestionTime: (ms) => { qActiveMs = Math.max(0, +ms || 0); return qActiveMs; },
      swapQuestion: () => swapBattleQuestion(),
      questionSwapUsed: () => questionSwapUsed,
      answerText: (s) => { if (!mage.question) return false; hasSubmitted = false; submitAnswer(String(s)); return true; },
      save: () => saveProgress(),
      setHp: (n) => { mage.hp = Math.max(1, Math.min(mage.maxHp, Math.round(n) || 1)); return mage.hp; },
      setGoldSpent: (n) => { if (ROOM_MODE && Rooms.state()) Rooms.state().goldSpentAct = Math.max(0, Math.round(n) || 0); return ROOM_MODE ? Rooms.spentAct() : 0; },
      spawnChest: () => { spawnChestOnMap(); return true; },
      setFlag: (k, v) => { const ok = { actUsedCharge: (x) => actUsedCharge = !!x, actLeaks: (x) => actLeaks = Math.max(0, Math.round(x) || 0), dragonGod: (x) => { if (dragon) dragon.god = !!x; }, barehand: (x) => barehandGlow = !!x, ironwall: (x) => ironWall = !!x, peek: (x) => castlePeekArmed = !!x, bossRevived: (x) => { const b = enemies.filter(e => e.alive && e.isBoss)[0]; if (b) b.revived = !!x; }, golem: (x) => { eggGolem = x ? { id: ++eggGolemSeq, t: 0, max: 2.4, x: mage.x, y: mage.y } : null; } }; return ok[k] ? (ok[k](v), true) : false; },
      execBoss: () => { const b = enemies.filter(e => e.alive && e.isBoss)[0]; return b ? startDragonExec(b) : false; },
      setBossGrids: (n) => { const b = enemies.filter(e => e.alive && e.isBoss)[0]; if (!b) return null; b.bossGrids = Math.max(1, Math.round(n) || 1); b.hp = Math.round(b.maxHp * (b.bossGrids / Math.max(1, b.bossMaxGrids))); b.shieldHp = 0; return b.bossGrids; },
      setEggTimer: (k, v) => { if (k === 'dragon' && dragon) dragon.t = +v; else if (k === 'sandglass' && sandglass) sandglass.t = +v; else if (k === 'exec' && dragonExec) dragonExec.t = +v; else if (k === 'golem' && eggGolem) eggGolem.t = +v; else return false; return true; },
      world: () => (window.Game3D && Game3D.getWorldInfo) ? Game3D.getWorldInfo() : null,
    };
  }
})();
