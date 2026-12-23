/* ===== sfx.js —— WebAudio 音效 + 增强粒子特效 ===== */
(function () {
  let ctx = null, muted = false;
  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slide) {
    if (muted) return;
    try {
      const a = ac(), o = a.createOscillator(), g = a.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.12, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
      o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + dur);
    } catch (e) { /* 忽略音频错误 */ }
  }
  /* ===== CC0 采样音效（Kenney Audio Packs，来自 HKUDS/Game-Anything 仓库，CC0 1.0）=====
   * 全部为短音效（0.1~0.8 秒），放在 assets/sfx/，来源与许可见 assets/sfx/Kenney-License.txt
   * 播放失败（文件缺失/被浏览器拦截）时自动回落到原来的合成音。 */
  const SAMPLE_SRC = {
    click:   'assets/sfx/click.ogg',         // 界面点击
    confirm: 'assets/sfx/confirm.ogg',       // 答对确认
    error:   'assets/sfx/error.ogg',         // 答错
    drop:    'assets/sfx/drop.ogg',          // 金币/掉落
    laser:   'assets/sfx/laser_retro.ogg',   // 箭矢发射
    kill:    'assets/sfx/impact_metal.ogg',  // 击杀
    boss:    'assets/sfx/impact_bell.ogg',   // Boss 击杀 / 重击
    boom:    'assets/sfx/impact_glass.ogg',  // 爆裂
    act:     'assets/sfx/two_tone.ogg',      // 开局 / 过关
    leak:    'assets/sfx/low_down.ogg',      // 漏怪
  };
  const samplePool = {};
  /* 预加载：避免第一次播放有延迟 */
  for (const k in SAMPLE_SRC) {
    const src = SAMPLE_SRC[k];
    if (samplePool[src]) continue;
    try {
      const a = new Audio();
      a.preload = 'auto';
      a.src = src;
      samplePool[src] = a;
    } catch (e) { /* 忽略加载错误，播放时再兜底 */ }
  }
  /* 播放采样音效：克隆节点以支持重叠播放；返回是否已交给播放器 */
  function playSample(key, vol, rate) {
    if (muted) return false;
    try {
      const src = SAMPLE_SRC[key];
      const base = samplePool[src];
      if (!base) return false;
      const a = base.cloneNode(true);
      a.volume = Math.max(0, Math.min(1, vol == null ? 0.3 : vol));
      a.playbackRate = rate || 1;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { return false; }
  }

  const SFX = {
    /* 开枪：连击越高（箭种越高级）音调越高、越亮 */
    shot:   (tier) => {
      const t = tier || 0;
      if (playSample('laser', 0.13 + Math.min(4, t) * 0.025, 0.94 + Math.min(4, t) * 0.08)) return;
      tone(620 + t * 130, 0.07 + t * 0.012, t >= 2 ? 'sawtooth' : 'square', 0.07 + t * 0.012, -280 - t * 60);
      if (t >= 3) setTimeout(() => tone(1240 + t * 120, 0.06, 'triangle', 0.06, -500), 40);
    },
    /* 倒一只：音高跟着连击往上爬，越连越爽 */
    kill:   (combo, isBoss) => {
      if (isBoss) {
        if (playSample('boss', 0.4, 0.9)) return;
        tone(120, 0.5, 'sawtooth', 0.2, -60); setTimeout(() => tone(330, 0.3, 'triangle', 0.16, 220), 130); return;
      }
      const step = Math.min(12, Math.floor((combo || 0) / 3));
      if (playSample('kill', 0.24, 1 + step * 0.04)) return;
      tone(660 + step * 70, 0.07, 'sine', 0.11);
      setTimeout(() => tone(990 + step * 85, 0.09, 'sine', 0.1), 60);
    },
    charge: () => tone(300, 0.1, 'triangle', 0.08, 420),
    act:    () => {
      if (playSample('act', 0.32, 1)) return;
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.17, 'triangle', 0.13), i * 110));
    },
    boom:   () => {
      if (playSample('boom', 0.34, 1)) return;
      tone(150, 0.22, 'sawtooth', 0.14, -80); tone(90, 0.3, 'triangle', 0.16, -40);
    },
    correct:() => {
      if (playSample('confirm', 0.28, 1)) return;
      tone(660, 0.09, 'sine', 0.12); setTimeout(() => tone(880, 0.12, 'sine', 0.12), 90);
    },
    wrong:  () => {
      if (playSample('error', 0.3, 1)) return;
      tone(220, 0.16, 'triangle', 0.1, -40);
    },
    coin:   () => {
      if (playSample('drop', 0.24, 1.1)) return;
      tone(1200, 0.06, 'sine', 0.09); setTimeout(() => tone(1600, 0.08, 'sine', 0.09), 60);
    },
    leak:   () => {
      if (playSample('leak', 0.38, 1)) return;
      tone(120, 0.5, 'sawtooth', 0.16, -60);
    },
    keyClick:() => {
      if (playSample('click', 0.18, 1)) return;
      tone(1000, 0.03, 'sine', 0.06, -400);
    },
  };

  /* ========== 增强粒子系统 ========== */
  const parts = [];

  function makeParticle(type, x, y, vx, vy, life, r, color, opts) {
    parts.push({
      type, x, y, vx, vy,
      life, t: 0,
      r, maxR: r,
      color,
      gravity: opts?.gravity ?? 200,
      drag: opts?.drag ?? 0,
      glow: opts?.glow ?? false,
      startAlpha: opts?.startAlpha ?? 1,
      shape: opts?.shape ?? 'circle',
    });
  }

  /* 基础爆裂 (圆形粒子) */
  function burst(x, y, color, n, speed) {
    for (let i = 0; i < (n || 14); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (speed || 130) * (0.35 + Math.random() * 0.85);
      makeParticle('circle', x, y,
        Math.cos(a) * v, Math.sin(a) * v - 40,
        0.5 + Math.random() * 0.4,
        2 + Math.random() * 3,
        color
      );
    }
  }

  /* 火花爆裂 (带拖尾的短线粒子) */
  function burstSpark(x, y, color, n, speed) {
    for (let i = 0; i < (n || 10); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (speed || 150) * (0.5 + Math.random() * 0.7);
      makeParticle('spark', x, y,
        Math.cos(a) * v, Math.sin(a) * v,
        0.3 + Math.random() * 0.3,
        1.5 + Math.random() * 2,
        color,
        { gravity: 80, drag: 3, glow: true }
      );
    }
  }

  /* 扩散光环 */
  function burstRing(x, y, color, maxR) {
    makeParticle('ring', x, y, 0, 0, 0.45, 4, color, {
      gravity: 0, drag: 0, glow: true, startAlpha: 0.8,
    });
    parts[parts.length - 1].maxR = maxR || 60;
  }

  /* 发光粒子 (缓慢上升, 带光晕) */
  function burstGlow(x, y, color, n, speed) {
    for (let i = 0; i < (n || 8); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (speed || 50) * (0.3 + Math.random() * 0.7);
      makeParticle('glow', x, y,
        Math.cos(a) * v, Math.sin(a) * v - 25,
        0.7 + Math.random() * 0.5,
        3 + Math.random() * 4,
        color,
        { gravity: -30, drag: 1.5, glow: true }
      );
    }
  }

  /* 拖尾火花 (用于子弹轨迹) */
  function sparkTrail(x, y, color) {
    makeParticle('spark', x + (Math.random() - 0.5) * 4, y + (Math.random() - 0.5) * 4,
      (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15 + 10,
      0.15 + Math.random() * 0.15,
      1 + Math.random() * 1.5,
      color,
      { gravity: 0, drag: 4, glow: true }
    );
  }

  /* 死亡爆炸特效: 光环 + 火花 + 粒子 */
  function deathExplosion(x, y, color, sz) {
    burstRing(x, y, color, sz || 50);
    burstSpark(x, y, color, 12, 160);
    burst(x, y, '#fff', 5, 80);
    burstGlow(x, y, color, 4, 40);
  }

  /* 炮口闪光 */
  function muzzleFlash(x, y, color) {
    burstRing(x, y, color, 22);
    burstSpark(x, y, color, 5, 70);
    burstGlow(x, y, '#fff', 2, 25);
  }

  /* 连击火花 (从屏幕边缘飞入) */
  function comboSpark(W, H, combo) {
    const n = Math.min(5, Math.floor(combo / 3));
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5;
      const x = side ? (Math.random() < 0.5 ? 0 : W) : Math.random() * W;
      const y = side ? Math.random() * H * 0.6 : (Math.random() < 0.5 ? 0 : H * 0.5);
      const vx = (W / 2 - x) * (0.4 + Math.random() * 0.4);
      const vy = (H / 2 - y) * (0.4 + Math.random() * 0.4);
      makeParticle('glow', x, y, vx, vy,
        0.5 + Math.random() * 0.3,
    3 + Math.random() * 3,
        '#ffd166',
        { gravity: 0, drag: 1.8, glow: true }
      );
    }
  }

  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t > p.life) { parts.splice(i, 1); continue; }

      if (p.drag > 0) {
        p.vx *= (1 - p.drag * dt);
        p.vy *= (1 - p.drag * dt);
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.type === 'spark') {
        /* 每帧额外拖 2 个拖尾粒子 */
        if (Math.random() < 0.4) {
          makeParticle('circle', p.x, p.y, 0, 0,
            0.12, p.r * 0.5, p.color,
            { gravity: 0, drag: 0, startAlpha: 0.4 }
          );
        }
      }
    }
  }

  function drawParts(c) {
    for (const p of parts) {
      const progress = p.t / p.life;
      const alpha = p.startAlpha * (1 - progress);
      c.globalAlpha = alpha;

      if (p.glow) {
        c.save();
        c.shadowColor = p.color;
        c.shadowBlur = p.r * 3;
      }

      switch (p.type) {
        case 'circle':
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.r * (1 - progress * 0.5), 0, Math.PI * 2);
          c.fill();
          break;

        case 'spark': {
          const len = Math.min(12, Math.sqrt(p.vx * p.vx + p.vy * p.vy) * 0.04);
          const angle = Math.atan2(p.vy, p.vx);
          c.save();
          c.translate(p.x, p.y);
          c.rotate(angle);
          c.fillStyle = p.color;
          c.beginPath();
          c.ellipse(0, 0, len + p.r, p.r * 0.5, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
          break;
        }

        case 'ring': {
          const r = p.maxR * progress;
          c.strokeStyle = p.color;
          c.lineWidth = Math.max(0.5, 4 * (1 - progress));
          c.beginPath();
          c.arc(p.x, p.y, r, 0, Math.PI * 2);
          c.stroke();
          /* 内圈白环 */
          c.strokeStyle = '#fff';
          c.lineWidth = Math.max(0.3, 1.5 * (1 - progress));
          c.beginPath();
          c.arc(p.x, p.y, r * 0.75, 0, Math.PI * 2);
          c.stroke();
          break;
        }

        case 'glow':
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.r * (1 - progress * 0.3), 0, Math.PI * 2);
          c.fill();
          break;
      }

      if (p.glow) c.restore();
    }
    c.globalAlpha = 1;
  }

  window.Sfx = {
    SFX, setMute(v) { muted = v; }, isMute: () => muted,
    burst, burstSpark, burstRing, burstGlow,
    sparkTrail, deathExplosion, muzzleFlash, comboSpark,
    updateParts, drawParts,
  };
  window.SFX = SFX;
})();
