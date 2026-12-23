/* ===== dialog.js —— 会话框（12-20 一期） =====
 * 画面下沿的会话框：说话人名牌 + 逐字正文 + 自动推进；点框加速/翻行，右上角"跳过"；
 * 逐字时按回车键立即显示整行（框内右下角有说明；已显全时回车不拦截，战斗里照常交卷）。
 * 一期脚本由 js/content-story.js 提供（旁白景语 + 老人/守灯法师短句）；框本身不答题、不给奖励、不计分。
 * 用法：Dialog.show(lines, { dock: null | 'screen' | 'overlay' })，lines = [{ who, text, name?, badge? }]。
 *   dock=null      战斗/宝箱房：浮在画布下沿（题目条与右侧数据之间），不动 #room-screen；
 *   dock='screen'  商店/奇遇/地图开头：挂进 #room-screen 底部，给 #room-box 让出高度；
 *   dock='overlay' 结算页：挂进 #overlay 底部，结算框自动上移。
 * 说明：选项/标记/回看等字段只为后续剧情预留，本文件暂不处理（见《守卫者-会话框方案.md》）。
 */
(function () {
  'use strict';

  const PREF_KEY = 'mathguard_dialog_v1';
  /* 语速倍率：小学生读得慢，正常档已放慢（约 11 字/秒逐字 + 按长度留足阅读停留） */
  const SPEED = { fast: 0.65, normal: 1, slow: 1.55 };
  const SPEED_ORDER = ['normal', 'fast', 'slow'];
  const SPEED_LABEL = { normal: '正常', fast: '快', slow: '慢' };
  /* 说话人表：以后加人只加一行；line.name / line.badge 可覆盖（给镇民、Boss 用）
     12-20 故事接入：oldmage 白胡子老法师 / fox 小狐狸 / axing 阿杏 / mother 母亲 */
  const SPEAKERS = {
    narrator: { name: '', badge: '', cls: 'narrator' },
    elder: { name: '老人', badge: '🪶', cls: 'elder' },
    self: { name: '守灯法师', badge: '🔮', cls: 'self' },
    oldmage: { name: '老法师', badge: '🧙', cls: 'oldmage' },
    fox: { name: '小狐狸', badge: '🦊', cls: 'fox' },
    axing: { name: '阿杏', badge: '🏮', cls: 'axing' },
    mother: { name: '母亲', badge: '🕯️', cls: 'mother' },
    npc: { name: '', badge: '🧍', cls: 'npc' },
    /* 12-22 新街坊：每局随机一位"同行者"，商店里偶尔搭话，幕间小故事里露面 */
    boatman: { name: '船夫', badge: '🛶', cls: 'boatman' },
    watchman: { name: '守夜人', badge: '🏮', cls: 'watchman' },
    baker: { name: '面包师', badge: '🥖', cls: 'baker' },
    weaver: { name: '织桥姑娘', badge: '🧵', cls: 'weaver' },
  };

  let el = null, nameEl = null, nmEl = null, badgeEl = null, textEl = null, skipEl = null;
  let optsEl = null;              // 选项条（line.options 出现时才有；选完即收）
  let cur = null;                 // { lines, i, full, n, optsShown, onPick }
  let charTimer = null, holdTimer = null, cleanTimer = null;
  let prefs = loadPref();

  function $(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; }
  function loadPref() {
    try {
      const o = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (o && typeof o === 'object') return { on: o.on !== false, speed: SPEED[o.speed] ? o.speed : 'normal' };
    } catch (e) { /* 读不到就用默认 */ }
    return { on: true, speed: 'normal' };
  }
  function savePref() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* 存不下不影响玩 */ } }
  function spd() { return SPEED[prefs.speed] || 1; }
  function charMs() { return Math.max(16, Math.round(88 * spd())); }
  /* 一行全显出来之后停多久再自动翻：按字数算（短句 ~1.8s，30 字 ~3.7s，50 字 ~5.6s，正常档） */
  function holdMs(len) { return Math.max(900, Math.round((900 + 95 * Math.min(60, len || 0)) * spd())); }
  /* 标点处多顿一下，给眼睛换气的时间（句号/感叹/问号/省略号停得久一点） */
  function punctPause(ch) {
    if (!ch) return 0;
    if ('，、；：,;:'.indexOf(ch) >= 0) return Math.round(charMs() * 1.2);
    if ('。！？…'.indexOf(ch) >= 0) return Math.round(charMs() * 2.2);
    return 0;
  }

  /* ---------- DOM ---------- */
  function build() {
    if (el) return true;
    const box = $('canvas-box');
    if (!box) return false;
    el = document.createElement('div');
    el.id = 'dialog';
    el.className = 'dlg';
    el.setAttribute('role', 'note');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<div class="dlg-name off"><span class="dlg-badge"></span><span class="dlg-nm"></span></div>' +
      '<div class="dlg-text"></div>' +
      '<div class="dlg-hint"><kbd>回车键</kbd>立即显示整行</div>' +
      '<span class="dlg-tri" aria-hidden="true">▸</span>' +
      '<button type="button" class="dlg-skip" title="跳过这一段">跳过 ▸▸</button>';
    box.appendChild(el);
    nameEl = el.querySelector('.dlg-name');
    nmEl = el.querySelector('.dlg-nm');
    badgeEl = el.querySelector('.dlg-badge');
    textEl = el.querySelector('.dlg-text');
    skipEl = el.querySelector('.dlg-skip');
    el.addEventListener('click', onClick);
    skipEl.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); hide(); });
    /* 回车键：逐字中按一下立即显全（捕获阶段拦住，别让 main.js 当成交卷） */
    document.addEventListener('keydown', onKeyEnter, true);
    window.addEventListener('resize', () => { if (el && el.classList.contains('on') && el.classList.contains('dlg-float')) layoutFloat(); });
    return true;
  }

  /* 浮动模式（战斗/宝箱）：12-20 题目条加宽到城堡脚（右沿约 47% 画布宽）后，题目条右边到右侧数据条之间
     只剩 ~270px，放不下两行景语；改成贴在题目条正上方、与题目条同宽同左沿（右沿正好停在城堡左脚前）。
     上方若还有开局提示条 / 连击强化面板 / 提示气泡，就继续叠在它们上面，互不遮挡。 */
  function layoutFloat() {
    if (!el) return;
    const box = $('canvas-box'), st = $('stage');
    if (!box || !st) return;
    const b = box.getBoundingClientRect(), r = st.getBoundingClientRect();
    if (!r.width) return;
    const gap = Math.max(6, r.width * 0.008);
    const q = $('q-bar');
    if (q && q.offsetWidth) {
      const qr = q.getBoundingClientRect();
      let top = qr.top;
      for (const e2 of [$('tips'), $('buff-pick'), $('hint-popup')]) {
        if (!e2 || !e2.offsetHeight) continue;
        const cs = getComputedStyle(e2);
        if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;
        const tr = e2.getBoundingClientRect();
        if (tr.top < top) top = tr.top;
      }
      el.style.left = (qr.left - b.left) + 'px';
      el.style.width = qr.width + 'px';
      el.style.bottom = (b.bottom - top + gap) + 'px';
      el.style.fontSize = Math.max(15, Math.round(r.width * 0.0132)) + 'px';
      return;
    }
    /* 没有题目条（宝箱房等）：还用原来的下沿中间带（题目条右沿~数据条左沿） */
    let x0 = r.left + r.width * 0.342, x1 = r.left + r.width * 0.687;
    const hs = $('hud-stack');
    if (hs && hs.offsetWidth) x1 = hs.getBoundingClientRect().left - gap;
    if (x1 - x0 < r.width * 0.16) x1 = x0 + r.width * 0.16;   /* 极端窄窗口兜底，别压成一条 */
    el.style.left = (x0 - b.left) + 'px';
    el.style.width = (x1 - x0) + 'px';
    el.style.bottom = ((b.bottom - r.bottom) + r.height * 0.010) + 'px';
    el.style.fontSize = Math.max(15, Math.round(r.width * 0.0132)) + 'px';
  }
  /* 数据条里的数字会随时间变长/折行，浮动时每半秒对一次位（收起/离开浮动模式自动停） */
  let floatSync = null;
  function startFloatSync() {
    if (floatSync) { clearInterval(floatSync); floatSync = null; }
    floatSync = setInterval(() => {
      if (!el || !el.classList.contains('on') || !el.classList.contains('dlg-float')) { clearInterval(floatSync); floatSync = null; return; }
      layoutFloat();
    }, 500);
  }

  /* ---------- 计时器 ---------- */
  function clearTimers() {
    if (charTimer) { clearTimeout(charTimer); charTimer = null; }
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
  }
  function clearDock() {
    const rs = $('room-screen'), ov = $('overlay');
    if (rs) rs.classList.remove('dlg-dock');
    if (ov) ov.classList.remove('dlg-dock');
  }
  function restoreEl() {
    hideOptions();
    clearDock();
    const box = $('canvas-box');
    if (box && el && el.parentNode !== box) box.appendChild(el);
    if (el) { el.className = 'dlg'; el.removeAttribute('data-who'); el.style.cssText = ''; }
  }

  /* ---------- 播放 ---------- */
  function show(lines, opts) {
    if (!prefs.on || !lines || !lines.length) return false;
    if (!build()) return false;
    clearTimers();
    if (cleanTimer) { clearTimeout(cleanTimer); cleanTimer = null; }
    const dock = opts && opts.dock;
    const rs = $('room-screen'), ov = $('overlay'), box = $('canvas-box');
    clearDock();
    el.removeAttribute('data-who');
    el.style.cssText = '';
    hideOptions();
    if (dock === 'screen' && rs) {
      rs.appendChild(el); rs.classList.add('dlg-dock');
      el.className = 'dlg dlg-dock';
    } else if (dock === 'overlay' && ov) {
      ov.appendChild(el); ov.classList.add('dlg-dock');
      el.className = 'dlg dlg-dock';
    } else {
      if (box && el.parentNode !== box) box.appendChild(el);
      el.className = 'dlg dlg-float';
      layoutFloat();
      startFloatSync();
    }
    cur = { lines: lines.filter(l => l && l.text), i: -1, full: '', n: 0, optsShown: false, onPick: (opts && opts.onPick) || null };
    if (!cur.lines.length) { cur = null; restoreEl(); return false; }
    el.classList.add('on');
    renderLine();
    return true;
  }

  function renderLine() {
    hideOptions();
    cur.i++;
    if (cur.i >= cur.lines.length) { finish(); return; }
    const ln = cur.lines[cur.i];
    const base = SPEAKERS[ln.who] || SPEAKERS.narrator;
    const name = ln.name || base.name;
    const badge = ln.badge || base.badge;
    el.setAttribute('data-who', base.cls || 'narrator');
    if (name) {
      nameEl.classList.remove('off');
      nmEl.textContent = name;
      badgeEl.textContent = badge || '·';
    } else {
      nameEl.classList.add('off');
    }
    cur.full = String(ln.text);
    cur.n = 0;
    textEl.textContent = '';
    el.classList.remove('ready');
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    typeStep();
  }

  function typeStep() {
    if (!cur) return;
    cur.n++;
    textEl.textContent = cur.full.slice(0, cur.n);
    if (cur.n >= cur.full.length) { finishLine(); return; }
    const ch = cur.full.charAt(cur.n - 1);
    charTimer = setTimeout(typeStep, charMs() + punctPause(ch));
  }

  function finishLine() {
    if (charTimer) { clearTimeout(charTimer); charTimer = null; }
    if (!cur) return;
    cur.n = cur.full.length;
    textEl.textContent = cur.full;
    el.classList.add('ready');
    const ln = cur.lines[cur.i];
    if (ln && ln.options && ln.options.length) { showOptions(ln.options); return; }   /* 等孩子自己选，不自动翻行 */
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = setTimeout(nextLine, holdMs(cur.full.length));
  }

  /* ---------- 选项（故事里的两处轻选择）：只改一句回复，不改数值 ---------- */
  function showOptions(list) {
    hideOptions();
    if (!cur) return;
    cur.optsShown = true;
    if (el) el.classList.add('has-opts');
    optsEl = document.createElement('div');
    optsEl.className = 'dlg-opts';
    list.forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dlg-opt';
      b.setAttribute('data-opt', String(i));
      b.textContent = o.label || ('选项' + (i + 1));
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        chooseOption(i);
      });
      optsEl.appendChild(b);
    });
    el.appendChild(optsEl);
  }
  function hideOptions() {
    if (optsEl && optsEl.parentNode) optsEl.parentNode.removeChild(optsEl);
    optsEl = null;
    if (cur) cur.optsShown = false;
    if (el) el.classList.remove('has-opts');
  }
  function chooseOption(idx) {
    if (!cur || !cur.optsShown) return;
    const ln = cur.lines[cur.i];
    const list = (ln && ln.options) || [];
    const opt = list[idx];
    if (!opt) return;
    hideOptions();
    const ins = (opt.lines || []).filter(l => l && l.text);
    cur.lines.splice(cur.i + 1, 0, ...ins);
    if (cur.onPick) { try { cur.onPick(ln, idx, opt); } catch (e) { /* 回调出错不影响继续播 */ } }
    nextLine();
  }

  function nextLine() {
    clearTimers();
    if (!cur) return;
    renderLine();
  }

  function finish() {
    hideOptions();
    cur = null;
    clearTimers();
    el.classList.remove('ready', 'on');
    if (cleanTimer) clearTimeout(cleanTimer);
    cleanTimer = setTimeout(() => { cleanTimer = null; if (!cur) restoreEl(); }, 240);
  }

  function hide() {
    hideOptions();
    clearTimers();
    if (cleanTimer) { clearTimeout(cleanTimer); cleanTimer = null; }
    cur = null;
    if (el) { el.classList.remove('ready', 'on'); restoreEl(); }
  }

  function onClick(e) {
    if (!cur || cur.optsShown) return;
    e.preventDefault();
    e.stopPropagation();
    if (cur.n < cur.full.length) {
      /* 正在打字：一下显全，停一会儿再走 */
      if (charTimer) { clearTimeout(charTimer); charTimer = null; }
      finishLine();
    } else {
      nextLine();
    }
  }

  /* 回车键：只在"正在逐字"时立即显示整行，和点框一下的效果一样。
     已显全 / 有选项 / 光标在输入框里时不拦截，回车照常交给页面（战斗交卷、小考验交卷等）。 */
  function onKeyEnter(e) {
    if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!cur || !el || !el.classList.contains('on') || cur.optsShown) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (cur.n >= cur.full.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    if (charTimer) { clearTimeout(charTimer); charTimer = null; }
    finishLine();
  }

  /* ---------- 菜单两项（开关 / 速度） ---------- */
  function refreshMenu() {
    const t = $('menu-dialog'), s = $('menu-dialog-speed');
    if (t) t.textContent = '会话框：' + (prefs.on ? '开' : '关');
    if (s) s.textContent = '会话框速度：' + (SPEED_LABEL[prefs.speed] || '正常');
  }
  function closeMenu() {
    const m = $('user-menu');
    if (m) m.classList.add('hidden');
  }
  function bindMenu() {
    const t = $('menu-dialog'), s = $('menu-dialog-speed');
    if (t) t.addEventListener('click', (e) => {
      e.stopPropagation();
      prefs.on = !prefs.on; savePref(); refreshMenu();
      if (!prefs.on) hide();
      closeMenu();
    });
    if (s) s.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = SPEED_ORDER.indexOf(prefs.speed);
      prefs.speed = SPEED_ORDER[(i + 1) % SPEED_ORDER.length];
      savePref(); refreshMenu();
      closeMenu();
    });
    refreshMenu();
  }

  /* 脚本在 body 末尾加载，DOM 已就绪；仍等 DOMContentLoaded 兜底一次 */
  function boot() { build(); bindMenu(); }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  window.Dialog = {
    init: boot,
    show: show,
    hide: hide,
    isOn: () => prefs.on,
    pref: () => ({ on: prefs.on, speed: prefs.speed }),
    setOn: (v) => { prefs.on = !!v; savePref(); refreshMenu(); if (!prefs.on) hide(); },
    setSpeed: (s) => { if (SPEED[s]) { prefs.speed = s; savePref(); refreshMenu(); } },
    isVisible: () => !!(el && el.classList.contains('on') && cur),
    current: () => (cur ? { i: cur.i, n: cur.n, full: cur.full } : null),
    _layoutFloat: layoutFloat,
  };
})();
