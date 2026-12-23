/* ===== icons.js —— 像素图标 =====
 * 图标是 assets/icons/<name>.png（24×24 逻辑像素，按 4 倍输出，边缘硬）。
 * 单文件包由 serve.js 转成 dataURL 注入 window.__MATH_GUARDIAN_ICONS__；
 * 开发时直接走 assets/icons/<name>.png。
 *
 *   Icons.html('fire', 18)    → '<img class="ico" ...>'（拼进 innerHTML）
 *   Icons.img('fire')         → 预加载的 Image（canvas 用）
 *   Icons.dataURL('fire')     → dataURL 或相对路径
 */
(function () {
  const embedded = window.__MATH_GUARDIAN_ICONS__ || Object.create(null);
  try { delete window.__MATH_GUARDIAN_ICONS__; } catch (e) { /* 只读属性就算了 */ }
  const cache = Object.create(null);

  function dataURL(name) {
    return embedded[name] || ('assets/icons/' + name + '.png');
  }
  function img(name) {
    if (cache[name]) return cache[name];
    const im = new Image();
    im.src = dataURL(name);
    cache[name] = im;
    return im;
  }
  function html(name, size, cls) {
    const s = size || 18;
    return '<img class="ico' + (cls ? ' ' + cls : '') + '" src="' + dataURL(name) +
      '" width="' + s + '" height="' + s + '" alt="" draggable="false">';
  }
  /* 预加载全部内嵌图标，返回 Promise（canvas 里要画图标时先等一下） */
  function ready() {
    return Promise.all(Object.keys(embedded).map(k => new Promise(resolve => {
      const im = img(k);
      if (im.complete) resolve(); else { im.onload = resolve; im.onerror = resolve; }
    })));
  }

  window.Icons = { dataURL, img, html, ready, has: (n) => !!dataURL(n) };
})();
