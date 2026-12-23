/* 3d/mistcrown-kit.js —— 从「雾冠镇 · 微境编年史」抽出的程序化 3D 素材库（个人学习/自用）
 * 原站无开源声明，仅供本机个人项目使用，不要再分发。抽取方式：按函数区段原样搬运，
 * 只补一层 THREE 别名（原包把 three.js 压缩成了短名）与统一出口 window.MistKit。
 * 内容：
 *   - ah 网格器 + V_ 笔触贴图 + yo 摆臂姿态（所有生物/人物共用）
 *   - ch 异兽：dragon / bird / stag / wolf / golem（可换色、换体型、按种子变体）
 *   - 追加的小怪（同 ah 体系手绘风）：goblin / slime / ghost / rabbit / turtle
 *   - yu 人物：23 种职业外观（骑士/法师/游侠/工匠/农夫/商人…）
 *   - k_ 建筑：house / farm / smith / tavern / market / mill / chapel / tower / keep / ruin
 *   - M_/x_ 植被：pine / oak / birch / apple / bush（带 1024² 手绘图集）
 */
(function () {
  'use strict';
  const THREE = window.THREE;
  if (!THREE) { console.warn('[MistKit] THREE missing'); return; }
  /* ---- 原包里的 three.js 压缩别名 → 真实类名 ---- */
  const Re = THREE.BufferGeometry, ne = THREE.Float32BufferAttribute, He = THREE.Mesh,
    hr = THREE.MeshStandardMaterial, ka = THREE.MeshBasicMaterial, Ei = THREE.Group,
    uu = THREE.CanvasTexture, Lo = THREE.DataTexture, it = THREE.Vector3, Ft = THREE.Color,
    jp = THREE.MathUtils;
  const je = THREE.DoubleSide, uo = THREE.RepeatWrapping, yn = THREE.LinearFilter,
    yi = THREE.LinearMipmapLinearFilter, hn = THREE.SRGBColorSpace;
  /* ===== [1] 应用工具：种子随机 / 角度常量 ===== */
const Or = Math.PI * 2,
  Xs = (n = 0, t = 0, e = 0) => new it(n, t, e),
  v_ = (n) => Math.max(0, Math.min(n, 1)),
  $s = (n, t, e) => jp.smoothstep(e, n, t);
function aa(n) {
  let t = 2166136261;
  for (const e of String(n)) t = Math.imul(t ^ e.charCodeAt(0), 16777619);
  return t >>> 0;
}
function xu(n) {
  let t = n >>> 0;
  return () => {
    t = (t + 1831565813) | 0;
    let e = Math.imul(t ^ (t >>> 15), t | 1);
    return ((e ^= e + Math.imul(e ^ (e >>> 7), e | 61)), ((e ^ (e >>> 14)) >>> 0) / 4294967296);
  };
}
  /* ===== [2] 植被：x_ 图集 + M_ 几何 ===== */
function x_(n) {
  const t = document.createElement('canvas');
  t.width = t.height = 1024;
  const e = t.getContext('2d'),
    i = xu(n),
    r = (f) => {
      const u = Math.min(255, Math.floor(f));
      return 'rgb(' + u + ',' + u + ',' + u + ')';
    };
  function s(f, u, g, _, p, m) {
    (e.beginPath(), (e.strokeStyle = m), (e.lineWidth = p), e.moveTo(f, u), e.lineTo(g, _), e.stroke());
  }
  function o(f, u, g, _, p, m) {
    (e.beginPath(), (e.fillStyle = m), e.ellipse(f, u, g, _, p, 0, Or), e.fill());
  }
  function a(f) {
    const u = [],
      g = f === 2,
      _ = g ? 40 : 56;
    for (let p = 0; p < _; p++) {
      const m = p * 2.4,
        S = Math.sqrt(i()) * 104;
      u.push([128 + Math.cos(m) * S * (g ? 0.79 : 1), 130 + Math.sin(m) * S, 1 - S / 104 + i() * 0.76]);
    }
    u.sort((p, m) => p[2] - m[2]);
    for (const [p, m, S] of u) {
      const y = (f === 1 ? 12 : 15) + i() * 12,
        x = 146 + S * 59 - (m - 128) * 0.35;
      for (let E = 0; E < 32; E++) {
        const w = i() * Or,
          T = Math.sqrt(i()) * y,
          A = T * Math.cos(w),
          v = T * Math.sin(w) * (g ? 1.4 : 1),
          M = r(x - v * 1.34 + i() * 109 - 35);
        o(p + A, m + v, 2 + i() * 6, 1.1 + i() * 3, g ? 1.1 + i() * 0.96 : w, M);
      }
    }
  }
  function c(f) {
    s(128, 250, 128, 14, 3, r(171));
    for (const u of [-1, 1])
      for (let g = 0; g < 14; g++) {
        const _ = 246 - 15 * g - i() * 11,
          p = u * (0.6 + 0.4 * i()) * (15 + 100 * Math.sin(0.35 + _ * 0.0086)) * (0.26 + (0.74 * _) / 220),
          m = -(_ * 0.23 + i() * 19);
        s(128, _, 128 + p, _ + m, f ? 1.7 : 3.2, r(183));
        const S = i() * 107 + 146;
        for (let y = 0; y < 10; y++) {
          const x = y / 10,
            E = 128 + p * x,
            w = _ + m * x,
            T = u * (6 + i() * 10),
            A = -i() * (1 - x) * 35 - 6;
          if (f) {
            y % 3 === 0 && s(E, w, E + T, w + A, 1.1, r(210));
            continue;
          }
          s(E, w, E + T, w + A, 3.1, r(S - 30 + x * 48));
          for (let v = 0; v < 7; v++) {
            const M = v / 7,
              L = E + T * M,
              P = w + A * M;
            s(L, P, L + u * (i() * 20 - 8), P - i() * 14, 1 + i() * 1.7, r(S + M * 34 + i() * 54 - 21));
          }
        }
      }
  }
  function l(f, u, g, _, p, m) {
    const S = f + Math.cos(g) * _,
      y = u + Math.sin(g) * _;
    if ((s(f, u, S, y, p, r(168 + i() * 85)), m > 0))
      for (const x of [-1, 1]) l(S, y, g + x * (0.16 + i() * 0.78), _ * (0.62 + i() * 0.21), p * 0.81, m - 1);
  }
  function d(f) {
    ((e.fillStyle = r(196)), e.fillRect(0, 0, 256, 256));
    for (let u = 0; u < 950; u++) {
      const g = i() * 256,
        _ = i() * 256;
      s(g, _, g + i() * 9 - 4.5, _ + i() * 64, i() * 7 + 0.32, r(128 + i() * 122));
    }
    if (f)
      for (let u = 0; u < 95; u++) {
        const g = i() * 256,
          _ = i() * 256;
        s(g, _, g + i() * 48, _ + i() * 5 - 2, i() * 4 + 0.5, r(32 + i() * 99));
      }
  }
  e.lineCap = 'round';
  for (let f = 0; f < 16; f++)
    (e.save(),
      e.translate((f % 4) * 256, Math.floor(f / 4) * 256),
      e.beginPath(),
      e.rect(3, 3, 250, 250),
      e.clip(),
      f === 6 || f === 7
        ? d(f === 7)
        : f % 8 === 3 || f % 8 === 4
          ? c(f > 7)
          : f > 7
            ? (l(128, 251, -1.55, 65, 6.4, 6), l(128, 209, -2.23, 44, 4.7, 5), l(128, 198, -0.93, 43, 3.9, 5))
            : a(f),
      e.restore());
  const h = new uu(t);
  return ((h.anisotropy = 2), (h.colorSpace = hn), h);
}
function M_(n, t) {
  const e = xu(t),
    i = n === 'pine',
    r = n === 'birch',
    s = n === 'apple',
    o = n === 'bush',
    a = [],
    c = [],
    l = [],
    d = [],
    h = [],
    f = [],
    u = (E) => Xs(Math.cos(E), 0, Math.sin(E)),
    g = new Ft(r ? 14868422 : i ? 7755580 : 8808265);
  function _(E, w, T, A, v, M, L) {
    (a.push(E.x, E.y, E.z), c.push(w.x, w.y, w.z), l.push(T.r, T.g, T.b));
    const P = L < 0 ? 0.042 : 0.013;
    (d.push(((A % 4) + P + v * (1 - P * 2)) / 4, 1 - (Math.floor(A / 4) + 1 - P - M * (1 - P * 2)) / 4),
      h.push(L));
  }
  function p(E, w, T, A, v) {
    const M = a.length / 3,
      L = w.clone().sub(E).normalize(),
      P = Xs(1, 0, 0).cross(L).normalize(),
      C = L.clone().cross(P);
    for (let U = 0; U <= v; U++) {
      const I = P.clone()
        .multiplyScalar(Math.cos((U * Or) / v))
        .addScaledVector(C, Math.sin((U * Or) / v));
      if (
        (_(E.clone().addScaledVector(I, T), I, g, r ? 7 : 6, U / v, 0, -1),
        _(w.clone().addScaledVector(I, A), I, g, r ? 7 : 6, U / v, 1, -1),
        U < v)
      ) {
        const D = M + U * 2;
        f.push(D, D + 2, D + 1, D + 2, D + 3, D + 1);
      }
    }
  }
  function m(E, w, T, A, v, M, L = e()) {
    const P = a.length / 3;
    for (const [C, U] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const I = w
          .clone()
          .multiplyScalar(C - 0.5)
          .addScaledVector(T, U - 0.5),
        D = E.clone()
          .addScaledVector(w, C - 0.5)
          .addScaledVector(T, U),
        X = M.clone().addScaledVector(I.normalize(), 0.68).normalize(),
        G = v * (U ? 1.21 : 0.61);
      _(D, X, new Ft(G, G, G), A, C, U, L);
    }
    f.push(P, P + 1, P + 2, P, P + 2, P + 3);
  }
  const S = u(e() * Or).multiplyScalar(i ? 0.025 : 0.075),
    y = (E) => Xs(0, E, 0).addScaledVector(S, E);
  if (!o) {
    const E = i ? 0.022 : r ? 0.017 : 0.037;
    (p(y(-0.068), y(0.105), E * 1.66, E, 5),
      p(y(0.105), y(0.49), E, E * 0.63, 5),
      p(y(0.49), y(i ? 0.97 : 0.86), E * 0.63, 0.003, 4));
  }
  if (i) {
    const E = 0.19 + e() * 0.077,
      w = 0.13 + e() * 0.13;
    for (let T = 0; T < 52; T++) {
      const A = T / 52,
        v = T * 2.39996 + e() * 0.41,
        M = w + A * (0.945 - w),
        L = E * (1.17 - A) * (0.76 + e() * 0.46),
        P = u(v).multiplyScalar(L);
      P.y = (A * 0.76 - 0.75 + e() * 0.77) * 0.18;
      const C = u(v + Math.PI * 0.5).multiplyScalar(L * 1.27 + 0.072);
      C.y = (e() - 0.5) * 0.31 * (1.3 - A);
      const U = u(v)
        .setY(0.52 + A * 0.81)
        .normalize();
      m(y(M), C, P, e() < 0.5 ? 3 : 4, 0.8 + e() * 0.35 + A * 0.39, U);
    }
    for (let T = 0; T < 13; T++) {
      const A = (T + 0.5) / 13,
        v = T * 2.4,
        M = u(v)
          .multiplyScalar((1 - A) * E * 0.81)
          .setY(0.16);
      m(
        y(w + (0.77 - w) * A),
        u(v + 1.571).multiplyScalar(0.24 - 0.11 * A),
        M,
        4,
        0.89,
        u(v).setY(0.67).normalize(),
      );
    }
    for (let T = 0; T < 3; T++)
      m(y(0.805), u(T * 1.047).multiplyScalar(0.119), Xs(0, 0.2, 0), 4, 1.08, Xs(0, 1, 0));
  } else {
    const E = o ? 5 : r ? 8 : 10,
      w = o ? 0.56 : r ? 0.133 : s ? 0.3 : 0.269;
    for (let T = 0; T < E; T++) {
      const A = T / (E - 1),
        v = T * 2.4 + e() * 0.62,
        M = w * (0.8 + e() * 0.41) * Math.sqrt(1 - A * A),
        L = (o ? 0.37 : r ? 0.415 : 0.49) + A * (o ? 0.29 : r ? 0.456 : 0.32),
        P = y(L).addScaledVector(u(v), M),
        C = (o ? 0.37 : r ? 0.155 : s ? 0.246 : 0.217) * (0.85 + 0.31 * e()),
        U = P.clone().addScaledVector(u(v), -M * 0.23);
      ((U.y -= C * 0.48), o || p(y(L - 0.21), U, (r ? 0.009 : 0.016) * (1 - A * 0.6), 0.004, 3));
      const I = u(v)
          .setY(A * 1.7 + 0.11)
          .normalize(),
        D = o ? 3 : 4;
      for (let X = 0; X < D; X++) {
        const G = v + (X * Or) / D + e() * 0.52,
          nt = P.clone().addScaledVector(u(G), C * (0.42 + e() * 0.49));
        nt.y += C * (X === 0 ? 1 : 0.11 + e() * 0.77);
        const k = u(G + 1.571).multiplyScalar(C * (1.42 + e() * 0.57));
        k.y = (e() - 0.5) * C * 1.4;
        const et = U.clone().addScaledVector(u(G), -C * 0.27);
        et.y -= C * 0.29;
        const ft = I.clone().addScaledVector(u(G), 0.56).normalize();
        m(et, k, nt.clone().sub(et), r ? 2 : Math.floor(e() * 2), 0.67 + e() * 0.31 + A * 0.31, ft);
      }
    }
  }
  const x = new Re();
  for (const [E, w, T] of [
    ['position', a, 3],
    ['normal', c, 3],
    ['uv', d, 2],
    ['color', l, 3],
    ['rank', h, 1],
  ])
    x.setAttribute(E, new ne(w, T));
  return (x.setIndex(f), x.computeBoundingSphere(), x);
}
const Ic = {
  pine: [8296030, 5406037, 6647625, 4218196],
  oak: [10203980, 6915392, 14383405, 7815714],
  birch: [11716953, 9021510, 16037434, 9527861],
  apple: [9808469, 7836728, 12223022, 8079402],
  bush: [10399309, 7440953, 12149798, 7033137],
};
for (const n of Object.values(Ic)) for (let t = 0; t < n.length; t++) n[t] = new Ft(n[t]);
const b_ = new Ft(8676150);
  /* ===== [3] 建筑：配色 / 贴图 O_ / 材质 / k_（含残骸态） ===== */
const Le = Math.PI,
  ls = Le * 2,
  dn = Math.sin,
  $n = Math.cos,
  Kt = 0,
  Sr = 1,
  an = 2,
  Qt = 3,
  Ui = 4,
  nn = 4470579,
  Ni = 15972186,
  Er = 16767871,
  qs = 11413044,
  Tr = 1843236,
  ci = 15851450,
  Zf = 4216440,
  vn = 13090217,
  la = [4347765, 3494513, 4477026, 4019284, 5594473],
  Cl = [11358776, 13068102, 10698020, 11554102, 11093548, 13332801, 9586483, 9845803],
  U_ = [15850928, 16115151, 15131084, 16773080, 14269061, 15124388, 14539460],
  N_ = [6503209, 4534053, 5520178, 4862505, 7950128],
  F_ = [3494730, 4478832, 7553072, 6634533, 5333576, 8135970];
function rh(n) {
  let t = 2166136261;
  for (const e of String(n)) t = Math.imul(t ^ e.charCodeAt(0), 16777619);
  return () => ((t ^= t << 13), (t ^= t >>> 17), (t ^= t << 5), (t >>> 0) / 4294967296);
}
function O_() {
  const e = rh('kiln'),
    i = new Uint8Array(2048 * 2048 * 4);
  function r(c, l, d) {
    const h = (l * 2048 + c) * 4;
    ((i[h] = i[h + 1] = i[h + 2] = Math.min(255, Math.max(0, d | 0))), (i[h + 3] = 255));
  }
  for (let c = 0; c < 2; c++) {
    const l = c ? 10 : 13;
    for (let d = 0; d * l < 1024; d++) {
      let h = c ? (d % 2) * -7 : -((e() * 21) | 0);
      for (; h < 1024;) {
        const f = c ? 14 : 14 + ((e() * 25) | 0),
          u = (c ? 216 : 223) + e() * 30;
        for (let g = 0; g < l && d * l + g < 1024; g++)
          for (let _ = 0; _ < f; _++) {
            if (h + _ < 0 || h + _ >= 1024) continue;
            let p = 0;
            (c
              ? ((p = g === 0 ? -60 : g === 1 ? 23 : -g * 3),
                (_ === 0 || (g === 1 && _ === f - 1)) && (p -= 29))
              : ((g === 0 || _ === 0) && (p -= 47),
                (g === l - 1 || _ === 1) && (p += 16),
                (g === 1 || _ === f - 1) && (p -= 14)),
              r(h + _ + 1024 * c, d * l + g, u + p + e() * 21 - 10));
          }
        h += f;
      }
    }
  }
  const s = Float32Array.from({ length: 1040 }, () => e() * 34 - 17),
    o = Float32Array.from({ length: 1024 * 1024 }, () => e() * 29 - 14);
  for (let c = 0; c < 1024; c++) {
    const l = Math.round(5 + dn(c * 0.043) + 3 * dn(c * 0.011));
    for (let d = 0; d < 1024; d++) {
      let h = o[c * 1024 + d];
      const f = o[(c >> 3) * 1024 + (d >> 3)] * 0.39 + o[(c >> 5) * 1024 + (d >> 5)] * 0.28;
      (r(d, c + 1024, 244 + h + f), r(d + 1024, c + 1024, 229 + h + s[d + l] - (d % 17 === 0 ? 55 : 0)));
    }
  }
  const a = new Lo(i, 2048, 2048);
  return (
    (a.generateMipmaps = !0),
    (a.minFilter = yi),
    (a.magFilter = yn),
    (a.anisotropy = 4),
    (a.colorSpace = hn),
    (a.needsUpdate = !0),
    a
  );
}
let or,
  xo,
  Qs = 0;
const sh = { value: 0 };
function Ll(n) {
  sh.value = Math.min(1, Math.max(0, n));
}
function oh(n) {
  ((Qs = Math.min(1, Math.max(0, n))),
    xo && xo.color.setRGB(1.08 + 3.6 * Qs, 0.86 + 1.92 * Qs, 0.72 + 0.62 * Qs));
}
function z_() {
  or ||
    ((or = new hr({ roughness: 0.88, map: O_(), vertexColors: !0, side: je })),
    (or.onBeforeCompile = (n) => {
      ((n.uniforms.snowDepth = sh),
        (n.vertexShader =
          `varying float snowSlope;
` +
          n.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
        float roof = step(0.50, uv.x) * (1.0-step(0.5, uv.y));
        snowSlope = max(roof * abs(normal.y), max(0.0, normal.y-0.68)*2.2);
      `,
          )),
        (n.fragmentShader =
          `uniform float snowDepth; varying float snowSlope;
` +
          n.fragmentShader.replace(
            '#include <color_fragment>',
            `
        float tileTint=diffuseColor.r;
        #include <color_fragment>
        float deposit = snowDepth * snowSlope;
        float coat = smoothstep(0.11, 0.60, deposit + 0.42*(tileTint-0.84));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.77,0.846,0.94)*(0.77+0.23*tileTint),coat);
      `,
          )));
    }),
    (xo = new ka({ vertexColors: !0, side: je })),
    (or.userData.shared = xo.userData.shared = !0),
    oh(Qs));
}
function Pl() {
  return { p: [], c: [], uv: [] };
}
function Dl(n, t, e) {
  if (!t.p.length) return;
  const i = new Re();
  (i.setAttribute('position', new ne(t.p, 3)),
    i.setAttribute('color', new ne(t.c, 3)),
    i.setAttribute('uv', new ne(t.uv, 2)),
    e === or && i.computeVertexNormals());
  const r = new He(i, e);
  ((r.castShadow = r.receiveShadow = e === or), n.add(r));
}
const Il = new Map();
function B_(n) {
  return (Il.has(n) || Il.set(n, new Ft(n)), Il.get(n));
}
function Kf(n, t) {
  return Math.hypot(n[0] - t[0], n[1] - t[1], n[2] - t[2]);
}
function k_(n) {
  z_();
  const t = new Ei(),
    e = Pl(),
    i = rh(n.seed + '-' + n.id + '-' + n.type);
  t.name = n.name || n.type;
  const r = ($, K) => $ + (K - $) * i(),
    s = ($) => $[Math.floor(i() * $.length)],
    o = ($) => i() < $,
    a = [-1, 1],
    c = n.w || 2.4,
    l = n.d || 2.1,
    d = Math.max(1, Math.min(3, n.level || 1)),
    h = n.hp ?? 100,
    f = Math.min(1, 0.28 + h * 0.009),
    u = s(N_),
    g = s(U_),
    _ = s(F_),
    p = s([vn, 14340282, 13549485, 14141615, 13023653, 12694951]),
    m = s(o(0.67) ? Cl : la);
  let S = Pl(),
    y = 0,
    x = 0,
    E = 0,
    w = 1,
    T = 0;
  function A($, K, q, R, b) {
    const O = y,
      W = x,
      Z = E,
      H = w,
      tt = T;
    ((y += $ * w + q * T),
      (x += K),
      (E += q * w - $ * T),
      (w = H * $n(R) - tt * dn(R)),
      (T = tt * $n(R) + H * dn(R)),
      b(),
      (y = O),
      (x = W),
      (E = Z),
      (w = H),
      (T = tt));
  }
  function v($, K, q) {
    for (const R of a)
      (A(0, 0, (R * K) / 2, R === 1 ? 0 : Le, () => q($, R)),
        A((R * $) / 2, 0, 0, (R * Le) / 2, () => q(K, R * 2)));
  }
  const M = 1 / 28;
  function L($, K, q, R, b, O = an, W = 1, Z = W) {
    const H = O === Ui ? e : S,
      tt = B_(b),
      j = 0.032 + (O % 2) * 0.5,
      vt = 0.032 + (O >= 2 ? 0.5 : 0),
      bt = M * Math.min(12, Kf($, K)),
      ut = M * Math.min(12, Kf($, R || q)),
      st = O === Ui ? 1 : f;
    function Y(lt, ht, Tt, F) {
      (H.p.push(y + lt[0] * w + lt[2] * T, x + lt[1], E + lt[2] * w - lt[0] * T), H.uv.push(j + ht, vt + Tt));
      const at = F * st;
      H.c.push(at * tt.r, at * tt.g, at * tt.b);
    }
    (Y($, 0, 0, W),
      Y(K, bt, 0, W),
      Y(q, R ? bt : bt / 2, ut, Z),
      R && (Y($, 0, 0, W), Y(q, bt, ut, Z), Y(R, 0, ut, Z)));
  }
  function P($, K, q, R, b, O, W = an, Z = 1, H = Z) {
    const tt = $ - R / 2,
      j = $ + R / 2;
    L([tt, K, q], [j, K, q], [j, K + b, q], [tt, K + b, q], O, W, Z, H);
  }
  function C($, K, q, R, b, O, W, Z = an, H = 1, tt = H, j = !0) {
    const vt = $ - R / 2,
      bt = $ + R / 2,
      ut = q - O / 2,
      st = q + O / 2,
      Y = K + b,
      lt = [vt, K, st],
      ht = [bt, K, st],
      Tt = [bt, K, ut],
      F = [vt, K, ut],
      at = [vt, Y, st],
      xt = [bt, Y, st],
      St = [bt, Y, ut],
      yt = [vt, Y, ut];
    (L(lt, ht, xt, at, W, Z, H, tt),
      L(ht, Tt, St, xt, W, Z, H, tt),
      L(Tt, F, yt, St, W, Z, H, tt),
      L(F, lt, at, yt, W, Z, H, tt),
      j && L(at, xt, St, yt, W, Z, tt));
  }
  function U($, K, q, R, b, O, W, Z = Qt) {
    const H = Math.atan2(R - K, q - $),
      tt = (-dn(H) * O) / 2,
      j = ($n(H) * O) / 2;
    L([$ - tt, K - j, b], [q - tt, R - j, b], [q + tt, R + j, b], [$ + tt, K + j, b], W, Z);
  }
  function I($, K, q, R, b, O, W = Kt, Z = 1, H = Z, tt = !1) {
    const j = ls / b,
      vt = (bt, ut, st) => [ut * dn((bt - 0.5) * j), st, ut * $n((bt - 0.5) * j)];
    for (let bt = 0; bt < b; bt++) {
      const ut = vt(bt, q, $),
        st = vt(bt + 1, q, $),
        Y = vt(bt + 1, R, $ + K),
        lt = vt(bt, R, $ + K);
      (L(ut, st, Y, R ? lt : null, O, W, Z, H), tt && L(lt, Y, [0, $ + K, 0], null, O, W, H));
    }
  }
  function D($, K, q, R, b, O = 16, W = an) {
    const Z = (H) => [$ + $n((ls * H) / O) * R, K + dn((ls * H) / O) * R, q];
    for (let H = 0; H < O; H++) L(Z(H), Z(H + 1), [$, K, q], null, b, W);
  }
  function X($, K, q, R, b = !1, O = !1, W = u, Z = !0) {
    const H = b ? Math.min(R * 0.34, q * 0.56) : 0,
      tt = $ - q / 2,
      j = $ + q / 2,
      vt = Z && o(0.59) && h > 24 ? s([16763495, 16768411, 16164679, 15308353]) : Tr,
      bt = vt === Tr ? an : Ui,
      ut = R - H;
    if (
      (P($, K - 0.026, 0.008, q + 0.09, ut + 0.062, W, Qt),
      P($, K, 0.015, q, ut, vt, bt, 1.33, 0.56),
      b &&
        (L([tt - 0.045, K + ut, 0.011], [j + 0.045, K + ut, 0.011], [$, K + R + 0.064, 0.011], null, W),
        L([tt, K + ut, 0.016], [j, K + ut, 0.016], [$, K + R, 0.016], null, vt, bt, 0.56, 0.38)),
      P($, K, 0.02, 0.022, R, W),
      P($, K + ut * 0.68, 0.022, q, 0.022, W),
      O)
    )
      for (const st of a) {
        P($ + st * q * 0.84, K, 0.019, q * 0.38, ut, _, Qt, 0.66, 1.06);
        for (const Y of [0.18, 0.8]) P($ + st * q * 0.84, K + ut * Y, 0.022, q * 0.38, 0.017, nn);
      }
    if (b && R > 0.71)
      for (const st of a)
        (U($ + st * (q * 0.5 + 0.037), K + ut, $, K + R + 0.046, 0.027, 0.07, vn, Kt),
          C($ + st * (q * 0.5 + 0.037), K, 0.018, 0.051, ut, 0.055, vn, Kt, 0.68, 1));
    q > 0.23 && C($, K - 0.045, 0.032, q + 0.125, 0.045, 0.103, W, Qt);
  }
  function G($, K, q, R = u) {
    const b = q - K / 2;
    for (let O = 0; O < 3; O++) {
      const W = K / 2 + [0.095, 0.035, 0][O],
        Z = [0.009, 0.018, 0.028][O],
        H = [R, Tr, _][O];
      P($, 0, Z, W * 2, b, H, Qt, 0.54, 1);
      for (let tt = 0; tt < 9; tt++) {
        const j = (vt) => [$ + $n((vt * Le) / 9) * W, b + dn((vt * Le) / 9) * W, Z];
        L(j(tt), j(tt + 1), [$, b, Z], null, H, an, 0.63, 0.99);
      }
    }
    for (const O of [0.2, 0.67]) P($, q * O, 0.041, K, 0.034, nn);
    (P($, 0, 0.042, 0.014, b + K / 2, nn),
      P($ + K * 0.23, q * 0.48, 0.045, 0.036, 0.048, Ni),
      C($, 0.006, 0.092, K + 0.19, 0.073, 0.28, vn, Kt, 0.65));
  }
  function nt($, K, q, R, b, O = g, W = 0.15, Z = 0, H = 0) {
    const tt = $ / 2 + W,
      j = K / 2 + W,
      vt = q + R,
      bt = j * (1 - H),
      ut = q - 0.045;
    for (const st of a) {
      const Y = st * j;
      (L([st * tt, ut, Y], [st * tt, ut, -Y], [Z, vt, -st * bt], [Z, vt, st * bt], b, Sr, 0.93, 1.08),
        C(st * (tt - 0.023), ut - 0.082, 0, 0.08, 0.087, j * 2, u, Qt, 0.6, 0.84),
        A(0, 0, Y, st === 1 ? 0 : Le, () => {
          if (H) L([-tt, ut, 0], [tt, ut, 0], [Z * st, vt, bt - j], null, b, Sr, 0.9, 1.05);
          else {
            L([-$ / 2, q - 0.075, -W], [$ / 2, q - 0.075, -W], [Z * st, vt, -W], null, O, an, 0.93, 0.62);
            for (const lt of a)
              (L(
                [lt * tt, ut - 0.028, 0],
                [Z * st, vt - 0.028, 0],
                [Z * st, vt - 0.028, -W],
                [lt * tt, ut - 0.028, -W],
                u,
                Qt,
                0.65,
              ),
                U(lt * tt, ut - 0.027, Z * st, vt, 0.003, Math.min(0.09, $ * 0.055), u));
          }
        }));
    }
    C(Z, vt - 0.036, 0, 0.09, 0.087, 2 * bt + 0.056, b, Qt, 1.03, 1.16);
  }
  function k($, K, q, R, b, O = !1) {
    const W = O ? nn : s([p, 11958363, 10906957]);
    (C($, K, q, b, R, b, W, Kt, 0.54, 1),
      C($, K + R - 0.092, q, b * 1.21, 0.085, b * 1.21, W, Kt, 0.68, 0.85),
      C($, K + R, q, b * 0.73, 0.012, b * 0.73, Tr));
    const Z = o(0.48) && !O;
    Z &&
      (C($, K + R, q, b * 0.55, 0.12, b * 0.55, 7882032, Kt),
      C($, K + R + 0.12, q, b * 0.41, 0.004, b * 0.41, Tr));
    const H = new it(y + $ * w + q * T, x + K + R + (Z ? 0.123 : 0.01), E + q * w - $ * T);
    (!t.userData.chimney || H.y > t.userData.chimney.y) && (t.userData.chimney = H);
  }
  function et($, K, q, R, b) {
    for (let O = 0; O < 8; O++) {
      const W = $ + r(-R * 0.5, R * 0.5),
        Z = b * r(0.15, 1),
        H = [W, K, q + O * 0.002],
        tt = r(0.04, 0.095),
        j = s([5662515, 8094508, 5068834, 4414508]);
      (L([W - tt, K, q], [W + tt, K, q], [W + 0.03, K - Z, q + r(0, 0.06)], null, j, an, 0.68, 0.97),
        o(0.6) &&
          L(
            H,
            [W - 0.036, K + 0.038, q + 0.04],
            [W + 0.043, K + 0.019, q + 0.035],
            null,
            s([ci, 15622976, 15642151]),
          ));
    }
  }
  function ft($, K, q, R, b, O, W, Z) {
    A($, K, q, R, () => {
      (C(0, 0, -W * 0.5, b, O * 0.58, W, g, an, 0.6, 0.81, !1),
        X(0, 0.065, b * 0.52, O * 0.38),
        A(0, 0, -W * 0.5, 0, () => nt(b, W, 0.56 * O, 0.46 * O, Z, g, 0.045)));
    });
  }
  function z($, K, q, R, b) {
    for (const O of a)
      A(0, q, (O * K) / 2, O === 1 ? 0 : Le, () => {
        (P(0, -0.078, 0.027, $ + 0.05, 0.099, u, Qt),
          P(b * O, 0, 0.018, 0.077, R * 0.91, u, Qt),
          P(0, 0.49 * R, 0.015, $ * 0.5, 0.063, u, Qt));
        for (const W of a) {
          const Z = W * $ * 0.235;
          (U(Z, 0, b * O, R * 0.46, 0.014, 0.065, u), P(Z, 0, 0.012, 0.056, R * 0.46, u, Qt));
        }
        $ > 1.2 && R > 0.69 && X(b * O * 0.5, 0.058, $ * 0.142, Math.min(0.45 * R, 0.41), !0);
      });
  }
  function rt($, K, q, R, b = !0) {
    const O = b ? 7 : 1;
    for (let W = 0; W < O; W++) {
      const Z = -$ / 2 + (W * $) / O,
        H = Z + $ / O,
        tt = W % 2 ? ci : R;
      (L([Z, K - 0.27, q], [H, K - 0.27, q], [H, K, 0], [Z, K, 0], tt, an, 1, 0.67),
        P((Z + H) / 2, K - 0.373, q, $ / O, 0.104, tt),
        L([Z, K - 0.37, q], [H, K - 0.37, q], [(Z + H) / 2, K - 0.44, q], null, tt));
    }
    for (const W of a) C(W * $ * 0.47, -0.05, q - 0.055, 0.055, K - 0.195, 0.055, u, Qt);
  }
  function J($, K, q) {
    A($, 0, K, 0, () => {
      (I(0, q * 1.16, q * 0.87, q, 8, 10449219, Qt, 0.61, 0.93),
        I(q * 1.16, q * 1.06, q, q * 0.89, 8, 10056772, Qt, 0.93, 0.76, !0));
      for (const R of [0.41, 1.71]) I(R * q, 0.16 * q, 0.98 * q, 0.98 * q, 8, nn);
    });
  }
  function V($, K) {
    (C($, K, 0.131, 0.028, 0.038, 0.262, nn),
      C($, K - 0.071, 0.202, 0.027, 0.078, 0.027, nn),
      A($, K - 0.263, 0.202, 0, () => {
        (I(0, 0.034, 0.044, 0.071, 5, nn),
          I(0.034, 0.137, 0.066, 0.069, 5, 16759623, Ui, 1.94, 1.31),
          I(0.171, 0.068, 0.104, 0.017, 5, 5586998, Qt));
      }));
  }
  function Q($, K) {
    (C(0, K, 0.176, $, 0.085, 0.366, u, Qt, 0.48, 0.93), C(0, K + 0.366, 0.346, $, 0.046, 0.049, u, Qt));
    const q = Math.ceil($ / 0.131);
    for (let R = 0; R <= q; R++) {
      const b = $ * (R / q - 0.5);
      P(b, K + 0.083, 0.347, 0.038, 0.286, u, Qt, 0.75, 1);
    }
    for (const R of a)
      (C($ * 0.493 * R, K, 0.341, 0.061, 0.418, 0.061, u, Qt, 0.61, 0.94),
        C($ * 0.498 * R, K + 0.365, 0.18, 0.045, 0.048, 0.352, u, Qt),
        A(R * $ * 0.391, K, 0, Le / 2, () => {
          U(0, -0.261, -0.311, 0.003, 0, 0.082, u);
        }));
    et(0, K + 0.401, 0.382, 0.507, 0.39);
  }
  function dt($, K, q) {
    const R = q === 'farm',
      b = q === 'smith',
      O = q === 'tavern',
      W = Math.min(3, (R ? 1 : O ? 2 : b ? 1 : o(0.48) ? 2 : 1) + d - 1),
      Z = r(0.88, 1.09),
      H = W * Z + 0.15,
      tt = R || o(0.37),
      j = O || o(0.76),
      vt = r(0.42, 0.71) * (tt ? K : $),
      bt = !O && o(0.22) ? r(0.41, 0.77) : 0,
      ut = r(-0.088, 0.088),
      st = j ? u : p,
      Y = R ? s(Cl) : b ? s(la) : m;
    (C(0, -0.69, 0, $ + 0.031, 0.91, K + 0.031, p, Kt, 0.27, 0.82),
      C(0, 0.19, 0, $, H - 0.19, K, g, j ? an : Kt, 0.55, 0.96, !1),
      v($, K, (F, at) => {
        const xt = at === 1,
          St = Math.max(1, Math.floor(F / 0.75)),
          yt = F / St;
        if (j)
          for (let pt = 0; pt < St; pt++) {
            const At = F * 0.5 - pt * yt;
            pt === 0
              ? C(At, 0.19, 0, 0.088, H - 0.19, 0.09, u, Qt, 0.7, 0.96)
              : W > 1 && P(At, Z, 0.012, 0.06, H - Z, u, Qt);
          }
        P(0, H - 0.155, 0.024, F, 0.164, st, Qt, 0.82, 0.42);
        for (let pt = 0; pt < W; pt++) {
          const At = pt * Z;
          if (pt && (C(0, At, 0.024, F + 0.064, 0.084, 0.086, st, Qt, 0.66, 0.83), j))
            for (const Pt of a)
              U(Pt * F * 0.483, At + 0.025, Pt * (F * 0.5 - yt * 0.289), At + Z * 0.99, 0.007, 0.067, st);
          for (let Pt = 0; Pt < St; Pt++) {
            const Yt = yt * (Pt + 0.5) - F / 2;
            if (xt && pt === 0 && Pt === Math.floor(St / 2)) G(Yt, Math.min(yt * 0.59, 0.49), Z * 0.87, st);
            else if (pt || xt || o(0.56)) {
              const zt = r(0.29, 0.39) * yt;
              (X(Yt, At + 0.314, zt, Z * 0.446, !j, o(0.47), u),
                (xt || at === 2) &&
                  pt &&
                  o(0.25) &&
                  (C(Yt, At + 0.192, 0.095, zt + 0.17, 0.108, 0.148, u, Qt),
                  et(Yt, At + 0.31, 0.178, zt + 0.13, 0.19)));
            }
          }
        }
      }));
    const lt = tt ? Le / 2 : 0,
      ht = tt ? K : $,
      Tt = tt ? $ : K;
    (A(0, 0, 0, lt, () => {
      if (
        (nt(ht, Tt, H, vt, Y, j ? g : p, r(0.118, 0.194), ut, bt),
        bt || z(ht, Tt, H, vt, ut),
        !bt && (O || o(0.44)))
      ) {
        const xt = Tt > 2.6 ? 2 : 1;
        for (let St = 0; St < xt; St++) {
          const yt = (St - (xt - 1) / 2) * Tt * 0.38,
            pt = tt ? -1 : s(a);
          ft(pt * ht * 0.431, H + 0.153, yt, (pt * Le) / 2, 0.48, Math.min(vt * 0.66, 0.78), ht * 0.32, Y);
        }
      }
      const F = ht * r(0.138, 0.31) * (tt ? 1 : s(a)),
        at = -Tt * r(0.11, 0.31);
      (!R || o(0.48)) && k(F, H - 0.17, at, vt * r(0.91, 1.27) + 0.2, b ? 0.394 : r(0.19, 0.26), b);
    }),
      A(0, 0, K / 2, 0, () => {
        (O || b || R || o(0.12)
          ? (rt($ * 0.83, Z + 0.197, 0.49, O ? qs : b ? 6637879 : R ? 13086585 : _, O || R),
            J(-$ * 0.25, 0.231, 0.129))
          : W > 1 && o(0.282) && Q($ * r(0.553, 0.868), Z),
          O &&
            (C(-$ * 0.46, Z + 0.54, 0.264, 0.058, 0.066, 0.58, nn),
            C(-$ * 0.46, Z + 0.17, 0.54, 0.067, 0.346, 0.315, u, Qt),
            D(-$ * 0.46, Z + 0.36, 0.702, 0.089, Ni, 8)),
          b && k($ * 0.34, -0.092, 0.075, H + 0.62, 0.42, !0),
          R && J($ * 0.28, 0.23, 0.15),
          (O || (!b && o(0.42))) && V($ * 0.46, 0.889));
      }),
      o(0.453) &&
        A($ * 0.458, 0, K * 0.5, 0, () => {
          const F = Math.ceil(H * 2.36);
          for (let at = 0; at < F; at++) et(-0.016, 0.399 + at * 0.367, 0.072, r(0.138, 0.342), 0.579);
        }));
  }
  function gt($, K) {
    const q = 1.42 + 0.29 * d;
    (C(0, -0.58, 0, $, 0.724, K, p, Kt, 0.38, 0.94), C(0, 0.14, 0, $ * 0.934, 0.484, K * 0.91, u, Qt));
    for (const b of a)
      for (let O = -1; O <= 1; O++) C($ * O * 0.437, 0.13, b * K * 0.437, 0.096, q - 0.095, 0.096, u, Qt);
    C(0, q - 0.16, 0, $, 0.17, K, u, Qt, 0.41, 0.84);
    const R = s(Cl);
    (A(0, 0, 0, Le / 2, () => nt(K, $, q, K * 0.401, R, u, 0.156, 0, 0.55)),
      I(q + K * 0.354, 0.427, 0.061, 0.044, 7, Ni));
    for (const b of a)
      A(0, 0, b * K * 0.46, b === 1 ? 0 : Le, () => {
        rt($ * 0.96, q - 0.08, 0.61, b === 1 ? qs : _);
        for (let O = -2; O <= 2; O++) {
          C($ * O * 0.171, 0.61, 0.005, $ * 0.161, 0.109, 0.338, 11700576, Qt);
          const W = s([13649958, 8489773, 15115559, 12288567, 11627047]);
          for (let Z = 0; Z < 8; Z++)
            A($ * O * 0.171 + r(-0.134, 0.134), 0.702, r(-0.099, 0.082), i(), () => {
              const H = r(0.05, 0.088);
              (I(0, H, 0.073, 0.043, 5, W, an, 0.52, 1.13), I(H, 0.034, 0.043, 0, 5, W, an, 0.93, 1.35));
            });
        }
      });
    J(0.52 * $, 0.133, 0.136);
  }
  function Mt($, K) {
    const q = 0.38 * Math.min($, K),
      R = Math.max(2.18, 2.97 * q) + 0.18 * d;
    (I(-0.632, 0.853, q * 1.22, q * 1.22, 12, p, Kt, 0.39, 0.81, !0),
      I(0.22, R - 0.22, q * 1.145, q * 0.717, 12, g, Kt, 0.65, 1, !0),
      I(R - 0.23, 0.187, q * 0.85, q * 0.88, 12, u, Qt),
      I(R - 0.047, 0.193, q * 0.88, q * 0.88, 12, 8081718, Qt),
      I(R + 0.144, q * 1.037, q * 1.09, 0.074, 12, m, Sr, 0.81, 1, !0),
      A(0, 0, q * 1.066, 0, () => G(0, 0.43, 0.87)));
    const b = R * 0.842;
    for (let H = 1; H < 6; H++) {
      const tt = (H * Le) / 3;
      A(q * 0.914 * dn(tt), R * 0.447, q * 0.914 * $n(tt), tt, () => X(0, 0, 0.164, 0.41));
    }
    const O = new Ei(),
      W = S;
    (C(0, R - 0.134, 0.861 * q, 0.188, 0.186, 1.11 * q, u, Qt), (S = Pl()));
    for (let H = 0; H < 4; H++) {
      let vt = function (ut, st, Y, lt, ht, Tt, F) {
        L(j(ut, st, ht), j(ut + Y, st, ht), j(ut + Y, st + lt, ht), j(ut, st + lt, ht), Tt, F);
      };
      var Z = vt;
      const tt = (H * Le) / 2,
        j = (ut, st, Y) => [$n(tt) * ut - dn(tt) * st, dn(tt) * ut + $n(tt) * st, Y],
        bt = b * 0.198;
      (vt(-0.038, 0, 0.076, b, 0.031, u, Qt),
        vt(-bt, b * 0.291, bt, b * 0.67, 0, ci, an),
        vt(-bt, b * 0.28, 0.033, b * 0.699, 0.021, u, Qt));
      for (let ut = 0; ut <= 9; ut++)
        vt(-bt - 0.031, b * (0.28 + 0.076 * ut), bt + 0.11, 0.026, 0.016, u, Qt);
    }
    (D(0, 0, 0.047, 0.106, Ni, 10),
      Dl(O, S, or),
      (S = W),
      O.position.set(0, R - 0.041, q * 1.337),
      (O.rotation.z = i() * Le),
      t.add(O),
      (t.userData.sails = O));
  }
  function Rt($, K = 1, q = qs) {
    (I($, 0.97 * K, 0.025 * K, 0.016 * K, 6, Ni, Qt),
      I($ + 0.97 * K, 0.101 * K, 0.043 * K, 0, 6, Er),
      A(0, $, 0, -0.29, () => {
        const R = (b, O) => [
          b * 0.199 * K,
          K * (0.904 + 0.051 * dn(b * 1.6) - 0.013 * b - O * (0.337 - 0.042 * b)),
          0.093 * K * dn(b * 1.38),
        ];
        for (let b = 0; b < 6; b++)
          (L(R(b, 1), R(b + 1, 1), R(b + 1, 0), R(b, 0), q, an, 0.8, 1.19),
            L(R(b, 0.985), R(b + 1, 0.985), R(b + 1, 0.88), R(b, 0.88), Er));
      }));
  }
  function Ut($, K, q, R, b = 0, O = 16) {
    (I($ - 0.11, 0.106, K * 0.87, K, O, nn, Qt, 0.58, 0.8),
      I($ - 0.016, 0.039, K, K * 1.012, O, Ni, an, 0.75, 1.03),
      I($ + 0.023, 0.123 * q, K, 0.77 * K, O, R, Sr, 0.93, 1.09),
      I($ + 0.123 * q, 0.232 * q, 0.784 * K, 0.544 * K, O, R, Sr, 0.78, 1),
      I($ + 0.355 * q, 0.025, 0.555 * K, 0.555 * K, O, Ni),
      I($ + 0.355 * q + 0.022, 0.616 * q, 0.55 * K, 0.043 * K, O, R, Sr, 0.84, 1.23));
    for (let Z = 0; Z < 8; Z++) {
      const H = (Le * Z) / 4 - Le / O;
      A(0, 0, 0, H, () => {
        L(
          [-0.014, $ + q * 0.359, 0.556 * K],
          [0.014, $ + q * 0.359, 0.556 * K],
          [0, $ + q * 0.97, 0.047 * K],
          null,
          8950178,
          Qt,
        );
      });
    }
    const W = Math.max(0.052, 0.089 * K);
    (I($ + q * 0.966, 0.092, W * 0.41, W, 8, Ni),
      I($ + q * 0.966 + 0.092, 0.087, W, 0.013, 8, Er),
      b ? Rt($ + q * 0.966 + 0.151, b) : I($ + q * 0.966 + 0.124, 0.272, 0.028, 0, 6, Er));
  }
  function B($, K, q, R, b, O, W = 0, Z = 0) {
    A($, Z, K, 0, () => {
      const H = q >= 0.54 ? 16 : 12,
        tt = s([15984075, 15260866, 14537144]);
      (I(-0.7, 0.962, q * 1.148, q * 1.091, H, p, Kt, 0.25, 0.83, !0),
        I(0.259, R - 0.264, q, q, H, tt, Kt, 0.66, 0.97),
        I(R * 0.61, 0.071, q * 1.037, q * 1.059, H, vn, Kt),
        I(R - 0.342, 0.177, q, q * 1.141, H, vn, Kt, 0.49, 0.86),
        I(R - 0.165, 0.176, q * 1.141, q * 1.141, H, tt, Kt, 0.91, 0.73, !0));
      const j = q < 0.54 ? 4 : 8;
      for (let vt = 0; vt < j; vt++) {
        const bt = (ls * vt) / j;
        A(0, 0, 0, bt, () => {
          const ut = q * $n(Le / H);
          A(0, 0, ut, 0, () => {
            if (
              (X(0, R - 0.436 - Math.min(q, 0.98), Math.min(0.274, q * 0.339), Math.min(q, 0.98), !0, !1, nn),
              vt % 2 === 0 && R > 3 && (X(0, R * 0.403, 0.133, 0.452, !0, !1, nn, !1), q > 0.735 && o(0.39)))
            ) {
              const st = R * 0.607,
                Y = Math.min(1.14, R * 0.237);
              (P(0, st - Y, 0.049, 0.336, Y, qs),
                L([-0.17, st - Y, 0.049], [0, st - Y - 0.197, 0.049], [0.17, st - Y, 0.049], null, qs),
                P(0, st - Y * 0.66, 0.056, 0.074, 0.337, Er),
                P(0, st - Y * 0.47, 0.056, 0.217, 0.063, Er));
            }
            C(0, R - 0.391, 0.038, 0.118, 0.205, 0.134, vn, Kt, 0.44, 0.77);
          });
        });
      }
      if (b > 0) Ut(R + 0.042, q * 1.29, b, O, W, H);
      else {
        for (let vt = 0; vt < H / 2; vt++)
          A(0, 0, 0, (ls * vt) / (H / 2), () => {
            C(0, R, q * 0.979, q * 0.358, 0.252, 0.196, p, Kt);
          });
        W && Rt(R, W);
      }
    });
  }
  function $t($, K, q) {
    (D($, K, 0.043, q * 1.159, p, 24, Kt),
      D($, K, 0.052, q, nn, 24),
      D($, K, 0.061, q * 0.9, 16760175, 20, Ui),
      D($, K, 0.068, q * 0.578, 8630210, 12, Ui));
    for (let R = 0; R < 10; R++) {
      const b = (ls * R) / 10;
      U($, K, $ + q * $n(b), K + q * dn(b), 0.073, q * 0.064, nn);
    }
    D($, K, 0.079, q * 0.244, Ni, 9, Ui);
  }
  function Bt($, K, q, R, b, O = !1) {
    (C(0, -0.581, 0, $ + 0.28, 0.888, K + 0.28, p, Kt, 0.26, 0.77),
      C(0, 0.302, 0, $, q - 0.303, K, ci, Kt, 0.72, 1.03, !1),
      C(0, q - 0.27, 0, $ + 0.17, 0.226, K + 0.17, p, Kt, 0.74, 0.49, !1),
      v($, K, (W, Z) => {
        const H = Math.max(3, Math.floor(W / 0.777) | 1),
          tt = W / H;
        for (let j = 0; j <= H; j++) {
          const vt = -W / 2 + j * tt;
          if (
            (C(vt, 0.166, 0.031, 0.163, q - 0.303, 0.231, p, Kt, 0.69, 1),
            C(vt, 0.133, 0.087, 0.207, q * 0.352, 0.262, vn, Kt, 0.61, 0.83),
            j === H)
          )
            continue;
          const bt = vt + tt / 2;
          (Z === 1 && j === (H - 1) / 2
            ? G(bt, 0.64, 1.385, p)
            : X(bt, 0.632, Math.min(0.346, tt * 0.448), Math.min(1.249, q * 0.46), !0, !1, nn),
            q > 3.84 && X(bt, q - 1.669, Math.min(0.277, tt * 0.393), 1.122, !0, !1, nn));
        }
      }),
      nt($, K, q, R, b, ci, 0.177),
      A(0, 0, K / 2, 0, () => $t(0, q + R * 0.274, Math.min(0.479, $ * 0.173))));
    for (const W of a) {
      const Z = K > 3.3 ? 3 : 2;
      for (let H = 0; H < Z; H++)
        ft(W * $ * 0.434, q + 0.111, (H - (Z - 1) / 2) * K * 0.259, (W * Le) / 2, 0.449, 0.833, $ * 0.224, b);
      A(0, 0, W * K * 0.501, 0, () => I(q + R - 0.03, 0.332, 0.053, 0.009, 7, Er));
    }
    O &&
      A(0, 0, -K * 0.5, 0, () => {
        (I(-0.52, q * 0.893 + 0.52, $ * 0.379, $ * 0.379, 10, ci, Kt, 0.45, 1),
          I(q * 0.89, q * 0.275, $ * 0.404, 0, 10, b, Sr));
      });
  }
  function Ot() {
    const $ = s([3427177, 3495541, 3755621, 4413558]),
      K = s(la),
      q = c * 0.831,
      R = l * 0.769;
    (C(0, -1.423, 0, q + 0.203, 1.674, R + 0.203, p, Kt, 0.19, 0.78),
      C(0, 0.181, 0, q + 0.311, 0.159, R + 0.311, ci, Kt, 0.63, 0.93),
      v(q, R, (b, O) => {
        const W = Math.ceil(b / 0.52);
        (C(0, 0.223, 0, b, 1.505, 0.338, p, Kt, 0.66, 1),
          C(0, 1.584, 0, b, 0.161, 0.479, ci, Kt, 0.56, 0.98));
        for (let Z = 0; Z < W; Z++) {
          let H = ((Z + 0.5) / W - 0.5) * b;
          (C(H, 1.742, 0, 0.281, 0.249, 0.372, ci, Kt, 0.83, 1),
            Z % 2
              ? C(H, 0.031, 0.142, 0.166, 1.5, 0.244, p, Kt, 0.5, 0.86)
              : P(H, 0.917, 0.181, 0.061, 0.302, Tr));
        }
      }),
      A(-0.061 * q, 0, -0.051 * R, 0, () => Bt(q * 0.466, R * 0.562, 5.44, 2.761, $)),
      A(0.024 * q, 0, -0.267 * R, Le / 2, () => Bt(R * 0.321, q * 0.653, 4.073, 1.62, K)),
      B(-q * 0.161, -R * 0.16, 1.129, 8.225 + d * 0.21, 4.1 + r(-0.18, 0.33), $, 1.437),
      B(q * 0.238, -R * 0.221, 0.84, 6.746, 3.32, K, 1.04),
      B(-q * 0.285, R * 0.141, 0.677, 5.137, 2.91, $),
      B(q * 0.171, R * 0.158, 0.611, 5.753, 2.98, $),
      B(-q * 0.363, -R * 0.244, 0.59, 6.44, 2.691, K));
    for (const b of a)
      (B(q * 0.494 * b, -R * 0.478, 0.748, r(3.41, 4.45), r(2.35, 3.02), $),
        B(q * 0.494 * b, R * 0.478, 0.752, r(2.69, 3.35), r(2.14, 2.59), K, 0.692));
    A(0, 0, R / 2, 0, () => {
      (C(0, -0.39, 0.017, 1.753, 3.231, 1.198, ci, Kt, 0.63, 1),
        A(0, 0, 0.623, 0, () => {
          G(0, 0.931, 1.62, vn);
          for (let b = -2; b <= 2; b++) P(b * 0.155, 0.125, 0.05, 0.031, 1.24, nn);
          $t(0, 2.182, 0.271);
        }),
        nt(1.753, 1.19, 2.84, 1.14, K, ci, 0.105));
      for (const b of a) B(b * 0.918, 0.115, 0.427, 3.556, 2.033, $);
    });
  }
  function Lt($, K) {
    (Bt($ * 0.784, K * 0.821, 2.61 + 0.21 * d, $ * 0.71, Zf, !0),
      B(-$ * 0.319, K * 0.304, $ * 0.195, 3.714 + d * 0.31, 2.637, Zf, 0.661));
  }
  function ge($, K) {
    (C(0, -0.722, 0, $ * 0.913, 0.876, K * 0.83, 9671805, Kt, 0.44, 0.81),
      C(0, 0.152, 0, $ * 0.847, 0.149, K * 0.792, vn, Kt, 0.64, 0.82));
    const R = 5;
    for (const b of a)
      for (let O = 0; O < R; O++) {
        const W = b === 1 && O < 2 ? 2.691 : r(0.211, 2.43);
        A(b * $ * 0.312, 0.302, (O - 2) * K * 0.161, 0, () => {
          (C(0, 0, 0, 0.58, 0.238, 0.58, vn, Kt),
            I(0.238, W, 0.233, 0.18, 8, 9671805, Kt, 0.55, 1),
            C(0, W + 0.238, 0, 0.483, 0.173, 0.483, vn, Kt),
            O % 2 === 1 && et(0, W + 0.41, 0.273, 0.47, 0.73));
        });
      }
    A(0, 0.3, -K * 0.289, 0, () => {
      const b = $ * 0.19;
      for (const O of a) C(O * (b + 0.161), 0, 0, 0.357, 2.33, 0.59, p, Kt, 0.63, 0.94);
      for (let O = 0; O < 13; O++) {
        const W = (O * Le) / 13,
          Z = ((O + 1) * Le) / 13,
          H = (j, vt, bt) => [vt * $n(j), 2.311 + vt * dn(j), bt],
          tt = s([9671805, vn, p]);
        for (const j of a)
          L(
            H(W, b, j * 0.271),
            H(W, b + 0.33, j * 0.271),
            H(Z, b + 0.33, j * 0.271),
            H(Z, b, j * 0.271),
            tt,
            Kt,
          );
        for (const j of [b, b + 0.33])
          L(H(W, j, -0.271), H(W, j, 0.271), H(Z, j, 0.271), H(Z, j, -0.271), tt, Kt);
      }
    });
    for (let b = 0; b < 24; b++)
      A(r(-$ * 0.43, $ * 0.43), 0.21, r(-K * 0.35, K * 0.39), r(0, Le), () => {
        C(0, 0, 0, r(0.24, 0.49), r(0.11, 0.274), r(0.157, 0.316), s([p, 9671805]), Kt);
      });
    (I(0.31, 0.254, 0.664, 0.64, 8, vn, Kt, 0.66, 0.86, !0),
      I(0.562, 0.638, 0.166, 0.417, 6, 5610683, Ui, 0.21, 0.98),
      I(1.2, 0.83, 0.417, 0, 6, 8182503, Ui, 0.88, 1.12));
  }
  function Dt() {
    (C(0, -0.672, 0, c, 0.866, l, p, Kt),
      v(c, l, ($) => {
        for (let K = 0; K < 8; K++) C((K / 8 - 0.431) * $, 0.154, 0, $ * 0.124, r(0.169, 0.811), 0.14, p, Kt);
      }),
      k(-c * 0.264, 0.177, -l * 0.257, 1.649, 0.258, !0));
    for (let $ = 0; $ < 26; $++)
      A(r(-0.42, 0.42) * c, 0.177, r(-0.4, 0.4) * l, i() * Le, () => {
        C(0, 0, 0, 0.28, r(0.12, 0.26), r(0.17, 0.59), s([p, u, m, Tr]), Kt);
      });
  }
  if (h <= 20 && n.type !== 'ruin' && n.type !== 'keep') Dt();
  else
    switch (n.type) {
      case 'keep':
        Ot();
        break;
      case 'ruin':
        ge(c, l);
        break;
      case 'tower':
        B(0, 0, Math.min(c, l) * 0.369, 3.197 + d * 0.623, r(1.86, 2.79), s(la), 0.86);
        break;
      case 'market':
        gt(c, l);
        break;
      case 'chapel':
        Lt(c, l);
        break;
      case 'mill':
        Mt(c, l);
        break;
      default:
        dt(c, l, n.type);
    }
  return (Dl(t, S, or), Dl(t, e, xo), t);
}
  /* ===== [4] 网格器共用工具 ===== */
const { PI: Un, sin: ce, cos: En, max: Bn, min: Vr, abs: _s } = Math,
  Kn = 2 * Un,
  Da = (n) => Vr(1, Bn(0, n)),
  oo = (n, t, e) => n + (t - n) * e,
  Rs = (n, t, e) => [oo(n[0], t[0], e), oo(n[1], t[1], e), oo(n[2], t[2], e)],
  Mo = (n) => (n instanceof Ft ? n : new Ft(n)),
  Ai = (n, t, e) => Mo(n).clone().lerp(Mo(t), e),
  ao = (n, t) => Mo(n).clone().multiplyScalar(t),
  hi = 14660711,
  Ye = 10051634,
  ze = 15851443,
  Cr = 2104354,
  $e = 5386786,
  Fi = 8689306,
  Ia = (n) => {
    let t = 2166136261;
    for (const e of n) t = Math.imul(t ^ e.codePointAt(0), 16777619);
    return () => (
      (t = (Math.imul(t ^ (t >>> 15), 739982445) + 2654435769) | 0),
      ((t ^ (t >>> 16)) >>> 0) / 4294967296
    );
  },
  Ir = (n, t) => t[Math.floor(n() * t.length)],
  Jf = (n) => new it(n[0], n[1], n[2]);
  /* ===== [5] 笔触贴图 V_ + ah 网格器 + yo 摆动姿态 + 法术色 G_ ===== */
function H_() {
  const n = Ia('burnished pewter'),
    t = new Uint8Array(16384 * 4);
  for (let i = 0; i < 16384; i++) {
    const r = ((i % 128) * Kn) / 128,
      s = ((i >> 7) * Kn) / 128,
      o = En(19 * r + 7 * s + 2 * ce(r * 7 - s * 6)),
      a = ce(7 * r + 8 * s + ce(9 * s - r) * 2) * ce(5 * r - 4 * s),
      c = Vr(255, 192 + (n() - 0.45) * 54 + 23 * a + 14 * o + 27 * ce(5 * r + 2.6 * ce(7 * s)));
    t.set([c, c, Vr(255, c + 3), 255], i * 4);
  }
  const e = new Lo(t, 128, 128);
  return (
    (e.wrapS = e.wrapT = uo),
    (e.generateMipmaps = !0),
    (e.magFilter = yn),
    (e.minFilter = yi),
    (e.needsUpdate = !0),
    e
  );
}
const V_ = H_();
class ah {
  constructor() {
    ((this.positions = []),
      (this.uvs = []),
      (this.colors = []),
      (this.indices = []),
      (this.targets = [[], []]),
      (this.pose = null),
      /* 分段骨骼（可选）：split=true 时记录每个顶点所属部件名 part，finish 拆成多 Mesh 挂在枢轴 Group 下 */
      (this.part = 'torso'),
      (this.labels = []),
      (this.split = !1));
  }
  point(t, e, i, r, s = 1) {
    const o = Mo(r);
    ((s *= 1.23 + 0.105 * ce(t * 193 + e * 117 + i * 73)),
      this.uvs.push(t + 0.66 * i, e - 0.82 * i + 0.079 * t),
      this.colors.push(o.r * s, o.g * s, o.b * s));
    for (let a = 0; a < 2; a++)
      this.pose ? this.targets[a].push(...this.pose(t, e, i, a ? 1 : -1)) : this.targets[a].push(t, e, i);
    if (this.split) this.labels.push(this.part);
    return this.positions.push(t, e, i) / 3 - 1;
  }
  loft(t, e, i = 7, r = [1, 0, 0], s = null) {
    const o = this.positions.length / 3,
      a = t.map(Jf);
    let c = Jf(r);
    for (let d = 0; d < t.length; d++) {
      const h = t[d],
        f = a[d],
        u = a[Vr(d + 1, t.length - 1)]
          .clone()
          .sub(a[Bn(d - 1, 0)])
          .normalize();
      (c.addScaledVector(u, -c.dot(u)),
        c.lengthSq() < 1e-4 && (c = new it(0, 0, 1).cross(u)),
        c.lengthSq() < 1e-4 && (c = new it(0, 1, 0).cross(u)),
        c.normalize());
      const g = u.clone().cross(c),
        _ = h[5] ?? e;
      for (let p = 0; p < i; p++) {
        const m = (p * Kn) / i,
          S = c.y * En(m) + g.y * ce(m),
          y = s && S < -0.28 ? Ai(_, s, Da((-S - 0.28) * 1.4)) : _,
          x = f
            .clone()
            .addScaledVector(c, En(m) * h[3])
            .addScaledVector(g, ce(m) * (h[4] ?? h[3])),
          E = this.point(x.x, x.y, x.z, y, 1 + 0.18 * S);
        if (d > 0) {
          const w = E + 1 - (p + 1 === i ? i : 0);
          this.indices.push(E - i, w - i, E, E, w - i, w);
        }
      }
    }
    const l = o + i * (t.length - 1);
    for (let d = 1; d < i - 1; d++) this.indices.push(o, o + d + 1, o + d, l, l + d, l + d + 1);
  }
  blob(t, e, i, r, s, o, a, c = 7) {
    this.loft(
      [-0.94, -0.52, 0.38, 0.94].map((l) => {
        const d = Math.sqrt(1 - l * l);
        return [t, e + s * l, i, r * d, o * d];
      }),
      a,
      c,
    );
  }
  rod(t, e, i, r, s = i, o = 5) {
    this.loft(
      [
        [...t, i],
        [...e, s],
      ],
      r,
      o,
    );
  }
  fabric(t, e, i) {
    for (let r = 0; r <= t; r++)
      for (let s = 0; s <= e; s++) {
        const o = this.point(...i(r / t, s / e)),
          a = e + 1;
        r && s && this.indices.push(o - a - 1, o - a, o, o - a - 1, o, o - 1);
      }
  }
  /* 分段骨骼版输出：按 label 把合并几何拆成 head（含帽/须）/ torso（含袍/腰带/肩饰）/ armL / armR（含袖/手）/
     staff（杖+杖头宝石）/ cape（披风）/ legL / legR（左右腿+靴，髋为轴可各自前后摆）各自一个 Mesh，挂在枢轴 Group 下。
     坐标仍是原型局部坐标（未缩放），几何相对自身枢轴平移；枢轴（肩/颈/髋/握点）是刚体转动中心。
     层级：root(scale) → sway(待机呼吸) → { legL, legR, torso → { head, armL, armR → { staff }, cape } }。 */
  finishSplit(t, e, i) {
    const DEF = {
      legL: [-0.102, 0.88, 0, 'sway', [0, 0, 0]],
      legR: [0.102, 0.88, 0, 'sway', [0, 0, 0]],
      torso: [0, 0.95, 0, 'sway', [0, 0, 0]],
      head: [0, 1.49, 0, 'torso', [0, 0.95, 0]],
      armL: [-0.21, 1.43, 0.02, 'torso', [0, 0.95, 0]],
      armR: [0.21, 1.43, 0.02, 'torso', [0, 0.95, 0]],
      cape: [0, 1.45, -0.12, 'torso', [0, 0.95, 0]],
      staff: [0.27, 1.07, 0.24, 'armR', [0.21, 1.43, 0.02]],
    };
    const pv = (k) => DEF[k].slice(0, 3);
    const P = this.positions, U = this.uvs, Cc = this.colors, T0 = this.targets[0], T1 = this.targets[1];
    const root = new Ei(), sway = new Ei();
    root.name = e; sway.name = 'sway'; root.add(sway);
    const groups = { sway }, rig = { sway, parts: {} }, meshes = [];
    for (const k of ['legL', 'legR', 'torso', 'head', 'armL', 'armR', 'cape', 'staff']) {
      const d = DEF[k], p = d.slice(0, 3), par = d[3], q = d[4];
      const ind = [];
      for (let n = 0; n < this.indices.length; n += 3) {
        const a = this.indices[n], b = this.indices[n + 1], c = this.indices[n + 2];
        if (this.labels[a] === k && this.labels[b] === k && this.labels[c] === k) ind.push(a, b, c);
      }
      const grp = new Ei(); grp.name = k;
      grp.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (ind.length) {
        const map = new Map(), pos = [], uv = [], col = [], a0 = [], a1 = [], ix = [];
        for (const vi of ind) {
          let ni = map.get(vi);
          if (ni === undefined) {
            ni = pos.length / 3; map.set(vi, ni);
            pos.push(P[vi * 3] - p[0], P[vi * 3 + 1] - p[1], P[vi * 3 + 2] - p[2]);
            uv.push(U[vi * 2], U[vi * 2 + 1]);
            col.push(Cc[vi * 3], Cc[vi * 3 + 1], Cc[vi * 3 + 2]);
            a0.push(T0[vi * 3] - p[0], T0[vi * 3 + 1] - p[1], T0[vi * 3 + 2] - p[2]);
            a1.push(T1[vi * 3] - p[0], T1[vi * 3 + 1] - p[1], T1[vi * 3 + 2] - p[2]);
          }
          ix.push(ni);
        }
        const geo = new Re();
        geo.setIndex(ix);
        geo.setAttribute('color', new ne(col, 3));
        geo.setAttribute('uv', new ne(uv, 2));
        const tps = [], tns = [];
        for (const h of [a0, a1, pos]) {
          geo.setAttribute('position', new ne(h, 3));
          geo.deleteAttribute('normal');
          geo.computeVertexNormals();
          tps.push(geo.attributes.position); tns.push(geo.attributes.normal);
        }
        geo.morphAttributes.position = tps.slice(0, 2);
        geo.morphAttributes.normal = tns.slice(0, 2);
        geo.computeBoundingSphere();
        const mm = new He(geo, new hr({ vertexColors: !0, roughness: 0.72, metalness: 0.085, side: je, map: V_ }));
        mm.castShadow = mm.receiveShadow = !0; mm.name = k + '_m';
        grp.add(mm); meshes.push(mm);
      }
      (groups[par] || sway).add(grp);
      groups[k] = grp; rig[k] = grp; rig.parts[k] = grp;
    }
    /* 待机动画（同原型）：hero 呼吸 = 两个 morph target 反相 + 整体前后/侧向轻摆；各部件 rotation 留给外部（施法）。 */
    root.userData.animate = (h, f = !1) => {
      const u = 6.6 * h + i, g = 0.66 + 0.34 * ce(u * 0.29), _ = ce(u + 0.16 * ce(u)) * g;
      for (const m of meshes) { m.morphTargetInfluences[0] = Bn(0, -_); m.morphTargetInfluences[1] = Bn(0, _); }
      sway.position.y = -_ * 0.085;
      sway.rotation.z = 0.072 * ce(u * 0.37);
      sway.rotation.x = 0.046 * En(u * 0.55);
      sway.scale.y = 1 + 0.004 * ce(2.3 * h + i);
    };
    rig.kind = 'split'; rig.meshes = meshes; rig.phase = i;
    rig.gem = [0.311, 1.958, 0.281];   // 法杖宝石中心（未缩放局部坐标）
    root.userData.rig = rig;
    root.scale.setScalar(t);
    return root;
  }
  finish(t, e, i, r = 0) {
    if (this.split) return this.finishSplit(t, e, i);
    const s = new Re();
    (s.setIndex(this.indices),
      s.setAttribute('color', new ne(this.colors, 3)),
      s.setAttribute('uv', new ne(this.uvs, 2)));
    const o = [],
      a = [];
    for (const h of [...this.targets, this.positions])
      (s.setAttribute('position', new ne(h, 3)),
        s.deleteAttribute('normal'),
        s.computeVertexNormals(),
        o.push(s.attributes.position),
        a.push(s.attributes.normal));
    ((s.morphAttributes.position = o.slice(0, 2)),
      (s.morphAttributes.normal = a.slice(0, 2)),
      s.computeBoundingSphere());
    const c = new He(s, new hr({ vertexColors: !0, roughness: 0.72, metalness: 0.085, side: je, map: V_ }));
    c.castShadow = c.receiveShadow = !0;
    const l = new Ei();
    ((l.name = c.name = e), l.add(c), l.scale.setScalar(t));
    const d = r || 6.6 + i * 0.48;
    return (
      (l.userData.animate = (h, f = !1) => {
        const u = d * h + i,
          g = r ? 0.66 + 0.34 * ce(u * 0.29) : f ? 1 : 0.036,
          _ = ce(r ? u + 0.16 * ce(u) : u) * g;
        ((c.morphTargetInfluences[0] = Bn(0, -_)),
          (c.morphTargetInfluences[1] = Bn(0, _)),
          (c.position.y = r ? -_ * 0.085 : 0.021 * (1 - _ * _) * g),
          (c.rotation.z = r ? 0.072 * ce(u * 0.37) : _ * 0.017),
          (c.rotation.x = r ? 0.046 * En(u * 0.55) : 0),
          (c.scale.y = 1 + 0.004 * ce(2.3 * h + i)));
      }),
      l
    );
  }
}
function yo(n, t, e, i, r = 0.1) {
  return (s, o, a, c) => {
    const l = c * n * i,
      d = o - t,
      h = a - e,
      f = Bn(0, c * n) * Bn(0, -d - t * 0.43);
    return [s, t + d * En(l) - h * ce(l) + f * r, e + d * ce(l) + h * En(l) - f * r];
  };
}
const G_ = {
  星火术: 16741168,
  霜环术: 8580351,
  风语术: 10480841,
  藤蔓术: 9760323,
  雷鸣术: 13079807,
  回春术: 4718485,
  萤灯术: 16373069,
  驭潮术: 4894719,
};
  /* ===== [6] 人物 yu 与异兽 ch（含部件 lh/W_/X_/$_/q_/Y_） ===== */
function yu(n) {
  const t = Ia(n.id + '|' + n.name),
    e = new ah(),
    i = n.role || '',
    r = !!n.hero,
    s = /骑士|守卫|巡夜/.test(i),
    o = /法师|术师/.test(i),
    a = o || /修士|抄写员|药师/.test(i),
    c = /游侠|守林|驯兽/.test(i),
    l = /铁匠|石匠|矿工|木匠/.test(i),
    d = /农夫|牧人|磨坊|渔夫/.test(i),
    h = /诗人/.test(i),
    f = r || o || s || c,
    u = Ir(t, [10038566, 1857896, 9325362, 3233344, 5849451, 12093239, 7554364, 3496564]),
    g = o ? Ir(t, [3420768, 5189739, 1786200]) : c ? 3691319 : s ? 9645349 : u,
    _ = Ai(g, Cr, 0.6),
    p = f || i === '商人' ? hi : ze,
    m = Ir(t, [$e, 3422267, 4469047, 6180670]),
    S = Ir(t, [15580046, 12815205, 14262900, 11236687, 14920832, 9395520]),
    y = n.age > 58 ? 13288108 : Ir(t, [4597788, 3351846, 7813151, 13077826, 3286300, 7686189]),
    x = ao(G_[n.magic] || 6410239, 3.4),
    E = 0.9 + t() * 0.21 + (l ? 0.09 : 0),
    w = a || (!r && !s && !l && t() < 0.28),
    T = w ? 0.25 : 0.735 + 0.07 * t(),
    A = s ? Fi : l ? 13284757 : g,
    v = 0.184 * E;
  if (n.rig) e.split = !0;
  for (const P of [-1, 1]) {
    e.part = P < 0 ? 'legL' : 'legR';
    const C = P * 0.102;
    ((e.pose = yo(P, 0.88, 0, w ? 0.21 : 0.36)),
      e.loft(
        [
          [C, 0.17, 0, 0.059],
          [C, 0.34, -0.016, 0.078],
          [C, 0.49, 0.022, 0.071],
          [C, 0.72, 0, 0.102],
          [C, 0.9, 0, 0.093],
        ],
        m,
      ),
      e.loft(
        [
          [C, 0.045, 0.04, 0.075, 0.1],
          [C, 0.16, 0, 0.065],
          [C, 0.315, -0.012, 0.081],
          [C, 0.342, -0.011, 0.091, 0.09, Ye],
        ],
        $e,
      ),
      e.blob(C, 0.068, 0.079, 0.08, 0.069, 0.14, 3745053),
      e.rod([C, 0.05, -0.052], [C, 0.049, 0.18], 0.054, Cr, 0.045));
  }
  e.pose = null;
  e.part = 'torso';
  const M = w ? 0.305 : 0.24;
  if (
    (e.loft(
      [
        [0, T, -0.025, M, 0.86 * M, _],
        [0, T + 0.035, -0.021, M, 0.86 * M, p],
        [0, T + 0.061, -0.02, M * 0.985, 0.84 * M],
        [0, 1.048, 0, v, 0.133],
      ],
      g,
      10,
    ),
    e.loft(
      [
        [0, 0.986, 0, v, 0.14],
        [0, 1.17, 0, v * 1.02, 0.149],
        [0, 1.37, 0, v * 1.22, 0.16],
        [0, 1.46, -0.012, v * 1.07, 0.128],
        [0, 1.49, 0, 0.095, 0.086],
      ],
      A,
      10,
    ),
    e.rod([0, 1.44, 0], [0, 1.59, 0], 0.083, S),
    (l || /酿酒|织工/.test(i)) &&
      e.fabric(3, 4, (P, C) => {
        const U = (C * 2 - 1) * (0.115 + P * 0.063);
        return [U, 1.36 - P * 0.68, 0.179 + 0.03 * P - U * U * 2, l ? 6305831 : ze];
      }),
    (c || r || /商人|药师/.test(i)) && e.rod([-0.165, 1.425, 0.097], [0.164, 1.01, 0.122], 0.033, $e),
    e.loft(
      [
        [0, 1.004, 0.011, v + 0.021, 0.174],
        [0, 1.081, 0.011, v + 0.02, 0.169],
      ],
      $e,
      10,
    ),
    e.blob(0, 1.045, 0.186, 0.055, 0.045, 0.016, p, 5),
    e.blob(-v, 0.95, 0.067, 0.078, 0.095, 0.076, Ye),
    e.blob(-v, 0.986, 0.092, 0.082, 0.046, 0.069, $e),
    i === '磨坊主' || i === '渔夫')
  ) {
    const P = i === '磨坊主';
    e.loft(
      [
        [0, 0.865, -0.211, 0.127, 0.11],
        [0, 0.938, -0.214, 0.226, 0.168],
        [0, 1.244, -0.209, 0.213, 0.169],
        [0, 1.356, -0.203, P ? 0.067 : 0.188, 0.121, $e],
        [0, 1.409, -0.202, P ? 0.127 : 0.189, 0.117],
      ],
      P ? 12296820 : Ye,
      10,
    );
    for (const C of [-1, 1])
      e.loft(
        [
          [C * 0.134, 1.206, -0.281, 0.029],
          [C * 0.143, 1.483, 0, 0.029],
          [C * 0.131, 1.37, 0.118, 0.027],
          [C * 0.151, 1.032, 0.113, 0.025],
        ],
        $e,
      );
    if (!P)
      for (let C = 0; C < 3; C++)
        e.loft(
          [
            [-0.211, 1.368, -0.212, 0.019],
            [-0.097 + C * 0.092, 1.402, -0.229, 0.043],
            [-0.126 + C * 0.083, 1.511, -0.217, 0.007],
          ],
          Fi,
        );
  }
  if (i === '药师' || i === '商人')
    for (let P = 0; P < 3; P++) {
      const C = 0.057 + P * 0.058;
      e.loft(
        [
          [C, 0.893, 0.167, 0.019],
          [C, 0.923, 0.169, 0.031],
          [C, 0.994, 0.17, 0.032],
          [C, 1.006, 0.17, 0.016, 0.016, Ye],
          [C, 1.031, 0.17, 0.016, 0.016, $e],
        ],
        [4622202, 11953203, 6186900][P],
        6,
      );
    }
  if (i === '铁匠' || i === '木匠' || i === '石匠') {
    for (let P = -1; P < 2; P++)
      e.rod([0.091 + P * 0.038, 0.917, 0.174], [0.095 + P * 0.043, 1.159, 0.178], 0.014, Ye, 0.019);
    e.rod([0.024, 0.996, 0.172], [0.154, 0.996, 0.172], 0.032, $e);
  }
  if (f || a || h) {
    e.part = 'cape';
    const P = s ? 10100764 : h ? 10766122 : Ai(g, Cr, 0.23);
    e.pose = (U, I, D, X) => [U + X * 0.042 * (1.46 - I), I, D + X * U * 0.19 * (1.46 - I)];
    const C = (U, I, D = 0) => {
      const X = I * 2 - 1;
      return [
        X * (0.206 + U * 0.187),
        1.449 - U * (r ? 1.206 : 0.984) + 0.1 * U * X * X,
        -0.191 - U * 0.113 - U * U * 0.105 + X * X * 0.121 + ce(24 * I) * (0.015 + 0.029 * U) - D,
      ];
    };
    if ((e.fabric(8, 12, (U, I) => [...C(U, I), P, 0.88 + 0.18 * En(I * 24)]), r || o)) {
      for (const U of [0.897, 0.974])
        e.loft(
          Array.from({ length: 13 }, (I, D) => [...C(U, D / 12, 0.009), U > 0.924 ? 0.012 : 0.006]),
          p,
          4,
        );
      for (const U of [-1, 1])
        (e.loft(
          Array.from({ length: 9 }, (I, D) => [...C(D / 8, 0.5 + U * 0.482, 0.007), 0.008]),
          p,
          4,
        ),
          e.loft(
            [
              [...C(0.176, 0.5, 0.017), 0.008],
              [...C(0.362, 0.5 + U * 0.219, 0.019), 0.014],
              [...C(0.587, 0.5, 0.019), 0.009],
            ],
            p,
            5,
          ),
          e.rod(C(0.376, 0.5, 0.018), C(0.238, 0.5 + U * 0.227, 0.028), 0.019, p, 0.004));
      e.blob(...C(0.363, 0.5, 0.027), 0.038, 0.063, 0.027, n.magic ? x : p);
    }
    ((e.pose = null),
      (e.part = 'torso'),
      e.loft(
        [
          [0, 1.395, -0.023, 0.242, 0.164],
          [0, 1.444, 0, 0.22, 0.154],
          [0, 1.492, 0, 0.13, 0.105],
        ],
        P,
        10,
      ),
      e.blob(0.103, 1.449, 0.103, 0.042, 0.04, 0.025, n.magic ? x : hi));
  }
  e.part = 'head';
  (e.loft(
    [
      [0, 1.504, 0.051, 0.053, 0.06],
      [0, 1.563, 0.032, 0.098, 0.102],
      [0, 1.666, 0.015, 0.119, 0.118],
      [0, 1.732, 0, 0.103, 0.104],
      [0, 1.774, 0, 0.054],
    ],
    S,
    10,
  ),
    e.rod([0, 1.646, 0.111], [0, 1.591, 0.146], 0.016, S, 0.023));
  for (const P of [-1, 1])
    (e.blob(P * 0.111, 1.599, 0.012, 0.023, 0.036, 0.022, S, 5),
      e.blob(P * 0.044, 1.631, 0.122, 0.017, 0.01, 0.008, Cr, 5));
  e.blob(0, 1.693, -0.007, 0.137, 0.127, 0.145, y);
  for (const P of [-1, 1])
    (e.loft(
      [
        [P * 0.066, 1.784, 0.042, 0.052],
        [P * 0.113, 1.676, 0.043, 0.038],
        [P * 0.097, 1.591, 0.057, 0.006],
      ],
      y,
      5,
    ),
      e.rod([P * 0.019, 1.653, 0.12], [P * 0.073, 1.657, 0.107], 0.009, y, 0.005));
  if (
    (t() < 0.38 && n.age > 22 && !s
      ? e.loft(
          [
            [0, 1.571, 0.081, 0.101, 0.059],
            [0, 1.513, 0.093, 0.079, 0.064],
            [0, 1.446 - t() * 0.082, 0.132, 0.023, 0.019],
          ],
          y,
        )
      : t() < 0.5 &&
        e.loft(
          [
            [0, 1.699, -0.114, 0.093],
            [0, 1.513, -0.142, 0.067],
            [0.047, 1.29, -0.187, 0.022],
          ],
          y,
        ),
    s)
  )
    (e.loft(
      [
        [0, 1.637, 0.004, 0.155, 0.162, Ye],
        [0, 1.681, 0, 0.15, 0.159],
        [0, 1.765, 0, 0.127, 0.134],
        [0, 1.836, -0.012, 0.018],
      ],
      Fi,
      10,
    ),
      e.rod([0, 1.737, 0.14], [0, 1.577, 0.154], 0.014, p),
      r &&
        e.loft(
          [
            [0, 1.787, 0, 0.04],
            [0, 1.927, -0.09, 0.072, 0.085],
            [0.025, 1.887, -0.238, 0.049],
            [0.031, 1.764, -0.3, 0.002],
          ],
          g,
        ));
  else if (o || d) {
    const P = d ? 13938538 : g;
    e.loft(
      [
        [0, 1.701, 0, 0.265, 0.247, p],
        [0, 1.731, 0, 0.219, 0.207],
        [0, 1.746, 0, 0.139, 0.14],
        [0, 1.803, 0, 0.13, 0.13, _],
        o ? [0.044, 1.981, -0.032, 0.064] : [0, 1.867, 0, 0.112],
        o ? [0.146, 1.993, -0.128, 0.003] : [0, 1.883, 0, 0.082],
      ],
      P,
      10,
    );
  } else
    c || i === '修士'
      ? e.loft(
          [
            [0, 1.45, -0.077, 0.164, 0.132],
            [0, 1.63, -0.062, 0.156, 0.14],
            [0, 1.738, -0.031, 0.148, 0.156],
            [0, 1.842, -0.076, 0.059],
            [0, 1.84, -0.192, 0.004],
          ],
          g,
          9,
        )
      : (h || i === '商人' || t() < 0.32) &&
        (e.loft(
          [
            [0, 1.7, 0, 0.146, 0.15, p],
            [0.021, 1.747, 0, 0.186, 0.156],
            [0.046, 1.797, -0.022, 0.129, 0.127],
            [0.046, 1.818, 0, 0.076],
          ],
          g,
          9,
        ),
        h &&
          e.loft(
            [
              [0.108, 1.758, 0, 0.009],
              [0.195, 1.875, -0.043, 0.024, 0.046],
              [0.213, 2.003, -0.089, 0.002],
            ],
            ze,
          ));
  const L = /抄写员|修士|商人|矿工|药师|织工|酿酒师/.test(i);
  for (const P of [-1, 1]) {
    e.part = P < 0 ? 'armL' : 'armR';
    const C = P * (v + 0.043),
      U = P === 1 ? o || c || l || s || d || h || n.magic : s || h || L,
      I = [P * (h ? 0.118 : 0.285), U ? 1.063 : 0.931, U ? 0.253 : 0.113];
    if (
      ((e.pose = yo(-P, 1.36, 0, U ? 0.079 : 0.32, 0.02)),
      e.loft(
        [
          [C * 0.87, 1.422, 0, 0.073],
          [C, 1.346, 0, 0.097],
          [C * 1.17, 1.159, 0.012, 0.077],
          [...Rs([C * 1.17, 1.159, 0.012], I, 0.79), 0.064, 0.064, s ? $e : p],
        ],
        A,
      ),
      (r || s) &&
        e.loft(
          [
            [C, 1.311, 0.004, 0.119, 0.126, hi],
            [C, 1.397, 0, 0.124, 0.139],
            [C * 0.977, 1.478, 0, 0.085, 0.088],
          ],
          s ? Fi : _,
        ),
      e.blob(...I, 0.054, 0.068, 0.054, s ? $e : S),
      P < 0 && (i === '巡夜人' || i === '矿工'))
    ) {
      (e.loft(
        [
          [-0.285, 0.719, 0.253, 0.079, 0.079, $e],
          [-0.285, 0.764, 0.253, 0.098, 0.098, Ye],
          [-0.285, 0.797, 0.253, 0.078, 0.078, ao(16755788, 2.85)],
          [-0.285, 0.899, 0.253, 0.078, 0.078, ao(16762717, 3.34)],
          [-0.285, 0.92, 0.253, 0.102, 0.102, Ye],
          [-0.285, 0.975, 0.253, 0.01, 0.01, $e],
        ],
        Ye,
        6,
      ),
        e.rod([-0.285, 0.972, 0.253], I, 0.013, Ye));
      for (let D = 0; D < 6; D++) {
        const X = -0.285 + 0.079 * En((Kn * D) / 6),
          G = 0.253 + 0.079 * ce((Kn * D) / 6);
        e.rod([X, 0.765, G], [X, 0.925, G], 0.007, $e, 0.007, 4);
      }
    } else if (P < 0 && s)
      (e.fabric(6, 8, (D, X) => {
        const G = X * 2 - 1;
        return [
          -0.306 + G * 0.23 * (1 - D * D * 0.76),
          1.38 - 0.604 * D + 0.045 * G * G * D,
          0.285 - 0.146 * G * G,
          _s(G) === 1 || D === 0 || D === 1 ? hi : g,
        ];
      }),
        e.rod([-0.306, 1.338, 0.29], [-0.306, 0.85, 0.29], 0.016, ze),
        e.rod([-0.454, 1.183, 0.242], [-0.306, 1.183, 0.291], 0.017, ze),
        e.rod([-0.158, 1.183, 0.242], [-0.306, 1.183, 0.291], 0.017, ze),
        e.blob(-0.306, 1.18, 0.31, 0.061, 0.061, 0.028, hi));
    else if (P < 0 && /抄写员|修士|商人/.test(i)) {
      for (let D = 0; D < 2; D++)
        e.loft(
          [
            [-0.24, 1.106 + D * 0.079, 0.271, 0.151, 0.101, $e],
            [-0.24, 1.12 + D * 0.079, 0.271, 0.141, 0.094, ze],
            [-0.24, 1.154 + D * 0.079, 0.271, 0.141, 0.094, ze],
            [-0.24, 1.169 + D * 0.079, 0.271, 0.151, 0.101, $e],
          ],
          ze,
          8,
        );
      (e.rod([-0.24, 1.111, 0.367], [-0.24, 1.249, 0.367], 0.014, Ye),
        i === '抄写员' &&
          e.loft(
            [
              [-0.339, 1.172, 0.28, 0.007],
              [-0.432, 1.366, 0.246, 0.026, 0.055],
              [-0.46, 1.55, 0.228, 0.002],
            ],
            ze,
          ));
    } else if (P < 0 && i === '药师')
      for (let D = -2; D < 3; D++) {
        const X = [-0.287 + D * 0.061, 1.417 - 0.043 * _s(D), 0.259 + 0.046 * En(D * 2)];
        (e.rod([-0.291, 0.976, 0.259], X, 0.009, 3626803, 0.006),
          e.blob(...X, 0.045, 0.047, 0.042, D % 2 === 0 ? 11635148 : ze, 6));
      }
    else if (P < 0 && i === '织工') {
      e.rod([-0.285, 0.949, 0.253], [-0.285, 1.406, 0.253], 0.022, Ye);
      for (let D = 0; D < 6; D++)
        e.blob(-0.285, 1.135 + D * 0.036, 0.253, 0.086, 0.035, 0.085, D % 2 ? 11884870 : ze, 8);
    } else
      P < 0 &&
        i === '酿酒师' &&
        e.loft(
          [
            [-0.284, 1.126, 0.242, 0.114, 0.114, Cr],
            [-0.284, 1.152, 0.242, 0.126, 0.126, Fi],
            [-0.284, 1.19, 0.242, 0.138],
            [-0.284, 1.324, 0.242, 0.131],
            [-0.284, 1.346, 0.242, 0.127, 0.127, Fi],
            [-0.284, 1.36, 0.242, 0.114],
          ],
          Ye,
          10,
        );
    if (!(P < 0)) {
      if (h)
        (e.blob(-0.068, 1.085, 0.26, 0.173, 0.18, 0.083, Ye, 10),
          e.blob(-0.068, 1.085, 0.34, 0.052, 0.052, 0.008, Cr),
          e.rod([-0.031, 1.102, 0.288], [0.366, 1.553, 0.285], 0.035, $e),
          e.rod([-0.163, 0.973, 0.342], [0.366, 1.553, 0.323], 0.009, ze));
      else if (c) {
        (e.loft(
          [
            [0.284, 0.524, 0.135, 0.009],
            [0.317, 0.783, 0.305, 0.019],
            [0.294, 1.076, 0.268, 0.024],
            [0.327, 1.361, 0.302, 0.018],
            [0.283, 1.623, 0.116, 0.008],
          ],
          Ye,
        ),
          e.rod([0.284, 0.524, 0.135], [0.283, 1.623, 0.116], 0.004, ze));
        for (let D = 0; D < 3; D++)
          e.rod([0.059, 0.896, -0.211], [0.188 + D * 0.047, 1.681, -0.227], 0.014, $e, 0.023);
      } else if (o || n.magic || d || s || l) {
        const D = o || n.magic ? 1.842 : s ? 1.998 : l ? 1.346 : 1.596,
          X = [0.311, D, 0.281];
        if (((o || n.magic) && (e.part = 'staff'), e.rod([0.248, l ? 0.812 : 0.162, 0.218], X, 0.019, $e, 0.024), o || n.magic)) {
          for (const G of [-1, 1])
            e.loft(
              [
                [...X, 0.035],
                [0.311 + G * 0.075, D + 0.098, 0.285, 0.026],
                [0.311 + G * 0.05, D + 0.175, 0.277, 0.004],
              ],
              hi,
            );
          e.loft(
            [
              [0.311, D + 0.028, 0.281, 0.003],
              [0.311, D + 0.116, 0.281, 0.054],
              [0.311, D + 0.238, 0.281, 0.003],
            ],
            x,
            5,
          );
        } else if (l) e.rod([0.306, D, 0.176], [0.306, D, 0.41], 0.082, Fi, i === '矿工' ? 0.006 : 0.069, 4);
        else if (s)
          e.loft(
            [
              [...X, 0.012],
              [0.31, D + 0.071, 0.282, 0.057, 0.021],
              [0.32, D + 0.275, 0.29, 0.002],
            ],
            Fi,
            4,
          );
        else if (i === '渔夫')
          (e.loft(
            [
              [...X, 0.018],
              [0.357, 1.884, 0.413, 0.013],
              [0.368, 1.975, 0.624, 0.009],
              [0.409, 1.988, 0.798, 0.003],
            ],
            Ye,
          ),
            e.rod([0.409, 1.988, 0.798], [0.409, 0.731, 0.798], 0.003, ze),
            e.blob(0.409, 0.727, 0.798, 0.019, 0.038, 0.019, g));
        else if (i === '农夫') {
          e.rod([0.219, D, 0.28], [0.406, D, 0.28], 0.016, Ye);
          for (let G = -1; G < 2; G++)
            e.rod([0.31 + G * 0.086, D, 0.28], [0.31 + G * 0.086, D + 0.226, 0.288], 0.013, Fi, 0.005);
        } else
          e.loft(
            [
              [...X, 0.024],
              [0.329, D + 0.081, 0.267, 0.025],
              [0.409, D + 0.086, 0.238, 0.02],
              [0.439, D + 0.038, 0.229, 0.011],
            ],
            Ye,
          );
      }
      e.part = 'armR';
    }
  }
  return e.finish((r ? 0.445 : 0.36) * (0.96 + 0.07 * t()) * (n.age < 16 ? 0.83 : 1), n.name, t() * Kn);
}
function lh(n, t, e, i) {
  return (r, s, o, a) => {
    const c = Bn(0, n * r - t),
      l = s - e,
      d = Da(c / i),
      h = a * (0.33 + 0.43 * d) * Da(11 * d);
    return [n * (t + c * En(h) - l * ce(h)), e + l * En(h) + c * ce(h) - 0.11 * o * d * a, o + 0.056 * a * d];
  };
}
function W_(n, t, e) {
  const { dark: i, body: r, light: s, edge: o, gem: a, variety: c, sweep: l, pattern: d } = e;
  n.pose = lh(t, 0.31, 1.18, 4.45);
  const h = [0.32 * t, 1.155, 0.37],
    f = [1.255 * t, 1.646, 0.507],
    u = [t * 2.077, 1.92, 1.16 + 0.4 * c],
    g = [
      [4.718 * t, 1.648, -0.042],
      [4.347 * t, 1.353, -1.133],
      [3.647 * t, 1.184, -1.813],
      [2.775 * t, 1.177, -2.186],
      [1.766 * t, 1.105, -2.233],
      [0.853 * t, 1.161, -1.911],
      [0.236 * t, 1.017, -1.482],
      [0.333 * t, 1.093, -0.512],
      h,
      f,
    ];
  for (let p = 0; p < 6; p++) {
    const m = 1 - p / 6;
    ((g[p][2] += (l - 0.5) * m * 1.45),
      (g[p][1] += (c - 0.5) * m * 0.68),
      (g[p][0] += t * 0.132 * ce((p * Un) / 5) * (l - 0.5)));
  }
  const _ = (p, m) => {
    const S = Rs(u, g[p], m),
      y = ce(Un * m);
    return (
      (S[0] += t * y * (p < 5 ? 0.155 : -0.047)),
      (S[1] += y * (p < 6 ? 0.231 : 0.1)),
      (S[2] += y * (p < 4 ? 0.323 - p * 0.066 : 0.027)),
      S
    );
  };
  for (let p = 0; p < g.length - 1; p++) {
    const m = (S, y) => {
      const x = p < 6 ? 0.122 + 0.034 * c : 0,
        E = (0.005 + 0.995 * S) * (1 - x * ce(Un * y) * S * S),
        w = Rs(_(p, E), _(p + 1, E), y);
      return ((w[1] += ce(Un * y) * E * (0.128 - 0.192 * S * S)), w);
    };
    if (
      (n.fabric(12, 8, (S, y) => {
        const x = ce(Un * y),
          E = S === 1 ? i : S > 0.904 ? o : Ai(i, s, 0.044 + S * x * 0.744);
        return [...m(S, y), E, 0.88 + 0.23 * En(12 * Un * y + S * 4)];
      }),
      p < 6)
    ) {
      for (let S = 1; S < 4; S++) {
        const y = S / 4;
        n.loft(
          [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.984].map((x) => {
            const [E, w, T] = m(x, y * (0.62 + 0.38 * x));
            return [E, w + 0.011, T, 0.006 + x * 0.002];
          }),
          Ai(i, o, 0.17),
          3,
        );
      }
      if (d === 0 || p % 2 !== d % 2) {
        const S = [a, s, i, i, o, i];
        n.fabric(5, 12, (y, x) => {
          const E = [0.014, 0.184, 0.371, 0.683, 0.844, 1][Math.round(y * 5)],
            [w, T, A] = m(
              0.73 - 0.059 * ce(p * 1.273) + (0.108 + d * 0.027) * E * En(Kn * x),
              0.5 + (0.177 - d * 0.024) * E * ce(Kn * x),
            );
          return [w, T + 0.021 + 0.018 * (1 - y), A, S[Math.round(y * 5)]];
        });
      }
    }
    if (
      (n.loft(
        Array.from({ length: 9 }, (S, y) => {
          const x = y / 8;
          return [
            ..._(p, x),
            (0.052 - 0.039 * x) * (p === 0 ? 1.66 : 1),
            void 0,
            y === 8 ? o : p === 0 ? i : r,
          ];
        }),
        i,
        6,
      ),
      p < 6)
    ) {
      const [S, y, x] = g[p];
      n.loft(
        [
          [S, y, x, 0.027],
          [S + 0.066 * t, y - 0.016, x - 0.061, 0.021],
          [S + 0.079 * t, y + 0.021, x - 0.15, 0.002],
        ],
        o,
        5,
      );
    }
  }
  (n.loft(
    [
      [...h, 0.165],
      [0.678 * t, 1.314, 0.395, 0.138],
      [...f, 0.107],
      [1.723 * t, 1.754, 0.921, 0.097],
      [...u, 0.109],
    ],
    r,
    9,
    [0, 1, 0],
    s,
  ),
    n.blob(...u, 0.139, 0.119, 0.142, i));
  for (let p = 0; p < 3; p++) {
    const [m, S, y] = u;
    n.loft(
      [
        [m + p * 0.042 * t, S, y, 0.069 - p * 0.012],
        [m + (0.046 + p * 0.09) * t, S + 0.144, y + 0.134, 0.039],
        [m + (0.04 + p * 0.122) * t, S + 0.177, y + 0.294 - p * 0.031, 0.001],
      ],
      o,
    );
  }
  for (let p = 0; p < 8; p++) {
    const [m, S, y] = _(0, 0.078 + p * 0.081);
    n.rod([m, S + 0.029, y], [m + 0.09 * t, S + 0.092, y + 0.088], 0.036, o, 0.001);
  }
  n.pose = null;
}
function X_(n, t) {
  const { body: e, dark: i, light: r, edge: s, gem: o, rng: a, variety: c, crest: l } = t,
    d = (a() > 0.5 ? 1 : -1) * (0.46 + 0.43 * a()),
    h = (u, g, _, p) => {
      const m = Da((-_ - 1.275) / 2.57);
      return [u + p * 0.584 * m * m, g + p * 0.243 * ce(Un * m), _];
    };
  n.pose = h;
  const f = [
    [d * 0.92, 1.647, -3.873, 0.022],
    [d * 1.17, 1.352, -3.511, 0.063],
    [d * 1.09, 1.128, -3.225, 0.087],
    [d * 0.826, 1.025, -2.855, 0.114],
    [d * 0.43, 0.998, -2.45, 0.134],
    [d * 0.095, 0.948, -2.092, 0.167],
    [-d * 0.124, 0.934, -1.652, 0.195],
    [-d * 0.146, 0.918, -1.306, 0.251, 0.229],
    [-d * 0.105, 0.906, -0.95, 0.343, 0.302],
    [0, 0.888, -0.582, 0.407, 0.364],
    [0, 0.883, -0.2, 0.449, 0.425],
    [0, 0.95, 0.243, 0.478, 0.49],
    [0, 1.017, 0.529, 0.387, 0.422],
    [0, 1.16, 0.802, 0.292, 0.329],
    [0.007, 1.342, 1.074, 0.246, 0.267],
    [0.02, 1.47, 1.391, 0.208, 0.223],
    [0.01, 1.502, 1.675, 0.177, 0.192],
    [0, 1.479, 1.91, 0.175, 0.183],
  ];
  if (
    (n.loft(f, e, 16, [1, 0, 0], Ai(r, ze, 0.42)),
    n.loft(
      [
        [d * 1.09, 1.513, -3.668, 0.024],
        [d * 0.948, 1.682, -3.905, 0.142, 0.061],
        [d * 0.573, 1.842, -4.188, 0.001],
      ],
      s,
    ),
    l > 0.5)
  )
    for (const u of [-1, 1])
      n.loft(
        [
          [d * 1.012, 1.499, -3.721, 0.036],
          [d * 0.911 + u * 0.179, 1.677, -3.807, 0.089, 0.101],
          [d * 0.891 + u * 0.269, 1.873, -4.038, 0.002],
        ],
        r,
      );
  for (let u = 0; u < f.length - 1; u++)
    for (let g = 0; g < 1; g += 0.5) {
      const _ = f[u],
        p = f[u + 1],
        [m, S, y] = Rs(_, p, g),
        x = oo(_[3], p[3], g),
        E = oo(_[4] ?? _[3], p[4] ?? p[3], g),
        w =
          (0.094 + 0.134 * ce(((u + g) / 17) * Un) + (u > 12 ? 0.161 : 0)) *
          (g === 0 ? 1 : 0.66) *
          (0.727 + 0.618 * l);
      n.loft(
        [
          [m, S + E * 0.819, y, 0.033 + 0.097 * x, 0.058 + 0.143 * x],
          [m, S + E + 0.47 * w, y - 0.077, 0.034, 0.072],
          [m, S + E + w, y - w * 0.86, 0.001],
        ],
        g === 0 ? s : i,
        6,
      );
      for (const T of [-1, 1])
        n.loft(
          [
            [m + T * 0.411 * x, S + 0.679 * E, y, 0.027, 0.079],
            [m + T * 0.576 * x, S + 0.826 * E, y - 0.079, 0.057, 0.081],
            [m + T * 0.722 * x, S + 0.77 * E, y - 0.183, 0.001],
          ],
          g === 0 ? r : e,
          5,
        );
    }
  for (const u of [-1, 1])
    for (const g of [!1, !0]) {
      const _ = g ? -0.783 : 0.502,
        p = (g ? 0.273 : 0.346) * u,
        m = [u * (g ? 0.499 : 0.544), g ? 0.263 : 0.311, g ? -1.473 : 0.286],
        S = [p * 1.685, g ? 0.482 : 0.62, _ + (g ? 0.162 : -0.257)],
        y = [p * 1.726, g ? 0.387 : 0.397, _ + (g ? -0.362 : -0.143)];
      (n.loft(
        [
          [p, 0.946, _, 0.214],
          [p * 1.339, 0.748, _, 0.182],
          [...S, 0.135],
          [...y, 0.087],
          [...m, 0.076],
        ],
        e,
        9,
        [1, 0, 0],
        r,
      ),
        n.blob(...m, 0.144, 0.085, 0.118, i));
      for (let x = -1; x < 2; x++) {
        const [E, w, T] = m,
          A = g ? -1 : 1;
        n.loft(
          [
            [E + x * 0.062, w, T, 0.051],
            [E + x * 0.098, w - 0.021, T + 0.127 * A, 0.036],
            [E + x * 0.12, w - 0.094, T + 0.149 * A, 0.023],
            [E + x * 0.109, w - 0.138, T + 0.113 * A, 0.002],
          ],
          s,
          5,
        );
      }
    }
  ((n.pose = null),
    n.loft(
      [
        [0, 1.512, 1.747, 0.159, 0.151],
        [0, 1.509, 1.977, 0.267, 0.216],
        [0, 1.49, 2.157, 0.223, 0.183],
        [0, 1.445, 2.289, 0.173, 0.137],
        [0, 1.415, 2.519, 0.144, 0.1],
        [0, 1.421, 2.626, 0.117, 0.067],
      ],
      e,
      12,
      [1, 0, 0],
      r,
    ),
    n.loft(
      [
        [0, 1.352, 1.907, 0.199, 0.112],
        [0, 1.311, 2.179, 0.176, 0.085],
        [0, 1.224, 2.418, 0.14, 0.057],
        [0, 1.213, 2.558, 0.092, 0.039],
      ],
      r,
      9,
      [1, 0, 0],
      ze,
    ));
  for (const u of [-1, 1]) {
    (n.blob(u * 0.211, 1.539, 2.167, 0.072, 0.053, 0.087, i),
      n.blob(u * 0.246, 1.554, 2.194, 0.042, 0.032, 0.072, o),
      n.loft(
        [
          [u * 0.108, 1.593, 2.309, 0.024],
          [u * 0.226, 1.629, 2.142, 0.052],
          [u * 0.306, 1.686, 1.967, 0.009],
        ],
        s,
      ),
      n.blob(0.093 * u, 1.476, 2.548, 0.029, 0.017, 0.044, Cr));
    for (let _ = 0; _ < 4; _++) {
      const p = 2.282 + _ * 0.078;
      n.rod(
        [u * (0.142 - _ * 0.008), 1.364, p],
        [u * (0.149 - _ * 0.008), 1.304 - (_ === 3 ? 0.068 : 0), p - 0.024],
        0.021,
        ze,
        0.001,
      );
    }
    const g = 0.4 + 1.22 * c;
    n.loft(
      [
        [u * 0.127, 1.659, 2.066, 0.102],
        [u * 0.237, 1.793, 1.881, 0.092],
        [u * 0.336, 1.851, 1.69, 0.068],
        [u * 0.395, 1.88, 1.474, 0.042],
        [u * 0.42, 1.866 + 0.181 * g, 1.268, 0.001],
      ],
      s,
      9,
    );
    for (let _ = 0; _ < 3 + Math.floor(l * 3); _++) {
      const p = 1.614 - _ * 0.076;
      n.loft(
        [
          [0.183 * u, p, 2.028, 0.064],
          [0.314 * u, p + 0.036, 1.875, 0.059],
          [u * (0.503 - _ * 0.037), p + 0.186 - _ * 0.106, 1.577, 0.001],
        ],
        _ % 2 === 0 ? r : i,
        6,
      );
    }
    W_(n, u, t);
  }
  n.rod([0, 1.613, 2.294], [0, 1.817, 2.222], 0.064, s, 0.001);
}
function $_(n, t) {
  const { body: e, light: i, dark: r, edge: s, gem: o, rng: a, variety: c } = t,
    l = (h, f, u, g) => {
      const [_, p, m] = Rs(h, f, 0.59),
        S = [h[2] - f[2], 0, f[0] - h[0]];
      (n.loft(
        [
          [...h, u * 0.247, 0.016],
          [_, p + 0.057, m, u, 0.028],
          [...Rs(h, f, 0.901), u * 0.747, 0.017, i],
          [...f, 0.007, 0.005, s],
        ],
        g,
        6,
        S,
      ),
        n.rod(h, [_, p + 0.083, m], 0.009, r, 0.003, 3));
    };
  (n.loft(
    [
      [0, 0.572, -0.695, 0.084, 0.09],
      [0, 0.503, -0.408, 0.186, 0.17],
      [0, 0.534, 0.012, 0.269, 0.236],
      [0, 0.581, 0.295, 0.233, 0.261],
      [0, 0.62, 0.53, 0.135, 0.142],
    ],
    e,
    14,
    [1, 0, 0],
    ze,
  ),
    n.blob(0, 0.701, 0.558, 0.186, 0.186, 0.228, i, 10),
    n.loft(
      [
        [0, 0.685, 0.666, 0.118, 0.089],
        [0, 0.653, 0.833, 0.084, 0.078],
        [0, 0.598, 0.916, 0.045, 0.053],
        [0, 0.523, 0.89, 0.002],
      ],
      hi,
      8,
    ));
  const d = 0.347 + 0.154 * c;
  n.pose = (h, f, u, g) => [h, f + 0.122 * g * (-u - 0.445), u];
  for (let h = -4; h < 5; h++) {
    const f = t.longTail ? 0.856 * Bn(0, 1 - _s(h) * 0.33) : 0.21 * t.sweep;
    l([0.019 * h, 0.557, -0.475], [d * h * 0.25, 0.548 + 0.03 * _s(h), -1.608 + _s(h) * 0.094 - f], 0.098, e);
  }
  for (const h of [-1, 1]) {
    ((n.pose = null),
      n.blob(h * 0.132, 0.731, 0.667, 0.053, 0.039, 0.067, r),
      n.blob(h * 0.159, 0.735, 0.685, 0.034, 0.023, 0.045, o),
      n.rod([h * 0.113, 0.792, 0.736], [h * 0.221, 0.779, 0.464], 0.033, s, 0.009));
    for (let u = 0; u < 2 + Math.floor(t.crest * 4); u++)
      l([0.052 * h, 0.834, 0.523], [h * (0.092 + u * 0.056), 1.012 - u * 0.062, 0.136 - u * 0.084], 0.054, i);
    n.rod([0.109 * h, 0.381, -0.036], [0.128 * h, 0.213, -0.379], 0.038, hi, 0.024);
    for (let u = -1; u <= 1; u++)
      n.loft(
        [
          [0.128 * h, 0.214, -0.369, 0.022],
          [h * 0.135 + 0.034 * u, 0.148, -0.371, 0.016],
          [h * 0.138 + 0.044 * u, 0.139, -0.322, 0.006],
        ],
        hi,
        5,
      );
    n.pose = lh(h, 0.164, 0.611, 2.04);
    const f = [1.184 * h, 0.843, 0.363];
    n.fabric(6, 12, (u, g) => [
      h * (0.143 + 1.12 * g),
      0.574 + 0.24 * g + 0.142 * ce(Un * u),
      0.269 + 0.08 * g - 0.778 * u,
      u < 0.334 ? e : r,
      0.91 + 0.12 * En(Un * 12 * g),
    ]);
    for (let u = 0; u < 10; u++) {
      const g = u / 9;
      l(
        [h * (0.265 + g * 0.934), 0.592 + g * 0.188, 0.045],
        [h * (0.413 + g * 1.24), 0.568 + g * 0.124, -0.812 - 0.045 * ce(Un * g)],
        0.126,
        r,
      );
    }
    for (let u = 0; u < 9; u++) {
      const g = u / 8;
      l(
        [h * (0.927 + 0.237 * g), 0.757 + 0.078 * g, 0.024 + 0.276 * g],
        [h * (1.614 + (0.612 + 0.39 * t.sweep) * ce(g * 1.412)), 0.654 + g * 0.221, -0.798 + g * 0.902],
        0.144,
        u % 2 ? e : r,
      );
    }
    n.loft(
      [
        [0.129 * h, 0.601, 0.139, 0.161, 0.158],
        [0.604 * h, 0.741, 0.109, 0.102, 0.177],
        [...f, 0.081, 0.128],
        [h * 1.996, 0.876, 0.146, 0.008],
      ],
      i,
      9,
      [0, 1, 0],
    );
    for (let u = 0; u < 16; u++) {
      const g = u / 15;
      (l(
        [h * (0.154 + 1.07 * g), 0.712 + 0.221 * g, 0.199 + 0.154 * g],
        [h * (0.292 + g * 1.58), 0.674 + g * 0.229, -0.422 + g * g * 0.182],
        0.114,
        u % 2 ? e : r,
      ),
        l(
          [h * (0.158 + 1.004 * g), 0.766 + 0.182 * g, 0.27 + 0.114 * g],
          [h * (0.226 + g * 1.436), 0.759 + g * 0.215, -0.077 + g * g * 0.138],
          0.093,
          u % 2 ? i : e,
        ));
    }
  }
  for (let h = 0; h < 4; h++)
    ((n.pose = null), l([0, 0.665, 0.397], [a() * 0.084, 0.819 - 0.025 * h, -0.017 - h * 0.085], 0.081, s));
}
function q_(n, t, e) {
  const { body: i, dark: r, light: s, edge: o, gem: a, rng: c, variety: l } = t,
    d = e ? 1.021 : 0.76;
  n.loft(
    [
      [0, d, -0.729, 0.073, 0.112],
      [0, d, -0.578, 0.228, 0.236],
      [0, d, -0.363, 0.227, 0.237],
      [0, d, -0.056, 0.192, 0.228],
      [0, d - 0.018, 0.214, 0.244, 0.294],
      [0, d + 0.01, 0.452, 0.262, 0.32],
      [0, d + 0.065, 0.624, 0.164, 0.217],
    ],
    i,
    12,
    [1, 0, 0],
    s,
  );
  for (const u of [-1, 1]) {
    for (const _ of [!1, !0]) {
      const p = _ ? -0.516 : 0.405,
        m = (_ ? 0.144 : 0.156) * u;
      ((n.pose = yo(u * (_ ? -1 : 1), d * 0.847, p, e ? 0.287 : 0.413, 0.134)),
        n.loft(
          [
            [m, d + 0.128, p, 0.087],
            [m, d - 0.013, p, 0.129, 0.188],
            [m, d * 0.797, p + 0.023, 0.106, 0.123],
            [m, d * 0.585, p + (_ ? 0.138 : -0.045), 0.063, 0.073],
            [m, d * 0.367, p - (_ ? 0.119 : 0.023), 0.045],
            [m, 0.162, p - (_ ? 0.114 : 0.02), 0.032, 0.046, r],
            [m, 0.089, p - (_ ? 0.092 : 0), 0.037],
          ],
          i,
          8,
        ));
      const S = p - (_ ? 0.061 : -0.048);
      if (e)
        (n.loft(
          [
            [m, 0.117, S - 0.024, 0.047],
            [m, 0.052, S, 0.062, 0.077],
            [m, 0.004, S + 0.016, 0.058, 0.082],
          ],
          r,
        ),
          n.rod([m, 0.174, S - 0.049], [m, 0.137, S - 0.072], 0.023, o, 0.013));
      else {
        n.blob(m, 0.076, S, 0.088, 0.077, 0.124, r);
        for (let y = -1; y < 2; y++) n.blob(m + y * 0.048, 0.04, S + 0.08, 0.032, 0.039, 0.059, s, 5);
      }
    }
    n.pose = null;
    const g = e ? 19 : 9;
    for (let _ = 0; _ < g; _++) {
      const p = c() * 0.713 - 0.556,
        m = c() * 0.156 + 0.024,
        y = (0.211 - p * 0.05 - (p > -0.258 ? 0.018 : 0)) * Math.sqrt(1 - (m * m) / 0.065);
      n.blob(u * y, d + m, p, 0.019, 0.018, 0.029, _ % 3 === 0 ? o : s, 5);
    }
  }
  const h = e ? 1.546 : 1.079,
    f = e ? 0.797 : 0.849;
  (n.loft(
    [
      [0, d - 0.065, 0.364, 0.212, 0.226],
      [0, d + 0.11, 0.516, 0.229, 0.233],
      [0, h - 0.144, f - 0.184, e ? 0.113 : 0.195, 0.162],
      [0, h - 0.054, f - 0.019, 0.126],
    ],
    i,
    10,
    [1, 0, 0],
    s,
  ),
    n.loft(
      [
        [0, h, f - 0.192, 0.087],
        [0, h, f - 0.086, 0.157, 0.161],
        [0, h, f + 0.078, 0.154, 0.143],
        [0, h - 0.061, f + 0.178, 0.097, 0.094],
        [0, h - 0.108, f + 0.339, 0.064, 0.058],
      ],
      i,
      10,
      [1, 0, 0],
      s,
    ),
    n.blob(0, h - 0.094, f + 0.339, 0.068, 0.052, 0.053, r),
    n.loft(
      [
        [0, h - 0.132, f + 0.043, 0.077],
        [0, h - 0.153, f + 0.193, 0.072, 0.028],
        [0, h - 0.172, f + 0.307, 0.056, 0.01],
      ],
      s,
    ));
  for (const u of [-1, 1])
    if (
      (n.blob(0.124 * u, h + 0.009, f + 0.129, 0.044, 0.032, 0.04, r),
      n.blob(0.15 * u, h + 0.011, f + 0.148, 0.026, 0.02, 0.023, a),
      n.rod([u * 0.079, h + 0.057, f + 0.166], [u * 0.164, h + 0.063, f + 0.055], 0.023, o, 0.016),
      n.loft(
        [
          [u * 0.103, h + 0.066, f - 0.096, 0.044],
          [u * (e ? 0.227 : 0.146), h + 0.149, f - 0.105, 0.071, 0.038],
          [u * (e ? 0.344 : 0.189), h + (e ? 0.218 : 0.296), f - 0.143, 0.006],
        ],
        i,
      ),
      n.loft(
        [
          [u * 0.113, h + 0.087, f - 0.066, 0.028],
          [u * (e ? 0.223 : 0.146), h + 0.149, f - 0.072, 0.042, 0.015],
          [u * (e ? 0.314 : 0.179), h + (e ? 0.206 : 0.259), f - 0.113, 0.003],
        ],
        s,
        5,
      ),
      e)
    ) {
      const g = 0.4 + 0.16 * l,
        _ = 0.58 + 0.263 * l,
        p = (y) => [
          u * (0.089 + g * ce(y * 2.119)),
          h + 0.089 + _ * (0.687 * y + 0.313 * y * y * y),
          f - 0.063 - 0.261 * ce(Un * y),
        ],
        m = Array.from({ length: 10 }, (y, x) => [
          ...p(x / 9),
          0.048 - (0.046 * x) / 9,
          void 0,
          x < 3 ? Ye : o,
        ]);
      n.loft(m, o, 8);
      const S = 3 + Math.floor(3 * t.crest);
      for (let y = 0; y < S; y++) {
        const x = 0.172 + (0.716 * y) / S,
          [E, w, T] = p(x),
          A = y % 2 ? 1 : -1;
        if (
          (n.loft(
            [
              [E, w, T, 0.033],
              [E + 0.074 * A * u, w + 0.112, T + 0.127, 0.024],
              [E + 0.194 * A * u, w + 0.223, T + 0.171, 0.016],
              [E + 0.176 * A * u, w + 0.336 + 0.048 * l, T + 0.147, 0.001],
            ],
            o,
          ),
          y % 2 === 0 &&
            (n.rod([E, w, T], [E, w - 0.088, T], 0.005, hi),
            n.loft(
              [
                [E, w - 0.068, T, 0.003],
                [E, w - 0.133, T, 0.037],
                [E, w - 0.205, T, 0.002],
              ],
              a,
              5,
            )),
          t.pattern === 1)
        )
          for (const v of [-1, 1])
            n.loft(
              [
                [E + 0.069 * A * u, w + 0.112, T + 0.124, 0.007],
                [E + 0.086 * A * u + 0.049 * v, w + 0.135, T + 0.158, 0.029, 0.017],
                [E + 0.11 * A * u + 0.113 * v, w + 0.183, T + 0.151, 0.001],
              ],
              7968851,
              5,
            );
      }
    } else {
      for (let g = 0; g < 8; g++) {
        const _ = g / 7,
          p = (0.15 + _ * 0.097) * u,
          m = h + 0.064 - _ * 0.396,
          S = f - 0.093 - _ * 0.122;
        n.loft(
          [
            [0.091 * u, m, S + 0.064, 0.054],
            [p, m, S - 0.058, 0.086],
            [p + u * 0.083, m - 0.143, S - 0.29, 0.001],
          ],
          g % 3 === 0 ? s : r,
        );
      }
      n.rod([0.075 * u, h - 0.104, f + 0.231], [0.061 * u, h - 0.213, f + 0.219], 0.018, ze, 0.001);
    }
  if (!e) {
    const u = 7 + Math.floor(t.crest * 8);
    for (let g = 0; g < u; g++) {
      const _ = g / (u - 1),
        p = 0.591 - 1.14 * _,
        m = d + 0.226 + 0.17 * (1 - _) ** 3;
      n.loft(
        [
          [0, m - 0.073, p, 0.102, 0.123],
          [0, m + 0.028, p - 0.057, 0.059, 0.103],
          [0, m + 0.093 + 0.203 * (1 - _) * l, p - 0.129 - 0.113 * t.sweep, 0.003],
        ],
        g % 3 === 0 ? o : r,
      );
    }
  }
  ((n.pose = (u, g, _, p) => [u - p * 0.317 * Bn(0, -_ - 0.61), g - p * 0.122 * Bn(0, -_ - 0.61), _]),
    e
      ? n.loft(
          [
            [0, d + 0.057, -0.641, 0.056],
            [0, d + 0.105, -0.761, 0.102],
            [0, d + 0.217, -0.845, 0.003],
          ],
          s,
        )
      : n.loft(
          [
            [0, d + 0.061, -0.647, 0.093],
            [0.063, d + 0.014, -0.82, 0.122],
            [0.154, d - 0.207, -1.024, 0.146],
            [0.201, d - 0.31, -1.256, 0.137],
            [0.191, d - 0.248, -1.453, 0.089, 0.094, s],
            [0.116, d - 0.127, -1.592, 0.001],
          ],
          i,
          10,
          [1, 0, 0],
          s,
        ));
}
function Y_(n, t) {
  const { body: e, dark: i, light: r, edge: s, gem: o, rng: a, variety: c } = t,
    l = (f, u, g, _, p, m, S) => {
      const y = 0.78 + a() * 0.27,
        x = 0.82 + a() * 0.248;
      n.loft(
        [
          [f, u - p, g, _ * 0.717, m * 0.698, i],
          [f, u - 0.647 * p, g, _ * y, m * x],
          [f + _ * 0.081, u + 0.423 * p, g - 0.051 * m, _ * x, m * y],
          [f - 0.062 * _, u + p, g - 0.089 * m, _ * 0.647, m * 0.763, Ai(S, r, 0.344)],
        ],
        S,
        6,
        [0.86, 0, -0.5],
      );
    },
    d = Ai(e, 7173946, 0.751);
  (l(0, 0.943, 0, 0.393, 0.216, 0.315, i),
    l(0, 1.203, 0, 0.348, 0.154, 0.292, e),
    l(0, 1.383, 0, 0.417, 0.163, 0.379, e),
    l(0, 1.587, 0, 0.576, 0.223, 0.384, e),
    l(0, 1.827, 0.186, 0.24, 0.244, 0.243, i),
    l(0, 2.024, 0.083, 0.306, 0.142, 0.263, e));
  for (const f of [-1, 1]) {
    (n.rod([0.036 * f, 1.902, 0.392], [f * 0.168, 1.953, 0.349], 0.023, o, 0.028),
      n.rod([0, 1.281, 0.329], [f * 0.177, 1.516, 0.347], 0.028, s),
      n.rod([0, 1.746, 0.337], [f * 0.177, 1.516, 0.347], 0.028, s));
    for (let u = 0; u < 3; u++) {
      const g = f * (0.307 + 0.115 * u),
        _ = 1.608 + 0.062 * u,
        p = 0.272 - 0.033 * u;
      n.rod([g, _, p], [g + f * 0.031, _ - 0.214, p - 0.04], 0.021, o, 0.009);
    }
    ((n.pose = yo(f, 0.936, 0, 0.274)),
      l(f * 0.233, 0.787, 0.028, 0.189, 0.273, 0.214, e),
      l(f * 0.256, 0.569, 0.012, 0.158, 0.128, 0.149, i),
      l(f * 0.256, 0.385, 0, 0.218, 0.227, 0.252, e),
      l(f * 0.288, 0.116, 0.074, 0.253, 0.127, 0.331, i));
    for (let u = -1; u < 2; u++) l(f * 0.293 + 0.104 * u, 0.092, 0.317, 0.087, 0.081, 0.073, e);
    ((n.pose = yo(-f, 1.579, 0, 0.33)),
      l(f * 0.61, 1.613, 0, 0.302, 0.298, 0.329, e),
      l(f * 0.697, 1.313, -0.016, 0.202, 0.221, 0.213, i),
      l(f * 0.786, 1.04, 0.048, 0.247, 0.264, 0.249, e),
      l(f * 0.824, 0.74, 0.163, 0.198, 0.211, 0.219, i));
    for (let u = -1; u < 2; u++) l(f * 0.837 + u * 0.097, 0.609, 0.258, 0.079, 0.127, 0.091, e);
    for (let u = 0; u < 14; u++) {
      const g = (0.461 + a() * 0.314) * f,
        _ = 1.846 + a() * 0.047,
        p = (a() - 0.5) * 0.312;
      (l(g, _, p, 0.071, 0.054, 0.09, d),
        u % 3 === 0 &&
          n.loft(
            [
              [g, _, p, 0.037],
              [g + 0.063 * f, _ + 0.141, p - 0.026, 0.061],
              [g + 0.103 * f, _ + 0.222 + a() * 0.289, p - 0.065, 0.001],
            ],
            u === 0 ? o : s,
            5,
          ));
    }
    for (let u = 0; u < 3; u++) {
      const g = (0.528 + 0.069 * u) * f;
      n.loft(
        [
          [g, 1.865, 0.127, 0.02],
          [g + 0.04 * f, 1.792, 0.207, 0.016],
          [g + 0.057 * f, 1.611, 0.299, 0.013],
          [g + 0.042 * f, 1.29 + a() * 0.332, 0.257, 0.007],
        ],
        d,
        4,
      );
    }
  }
  ((n.pose = null),
    n.loft(
      [
        [0, 1.298, 0.358, 0.004],
        [0, 1.529, 0.381, 0.098, 0.08],
        [0, 1.709, 0.344, 0.003],
      ],
      o,
      6,
    ));
  const h = Math.floor(t.crest * 3) + 1;
  for (let f = -h; f <= h; f++) {
    const u = f / h;
    n.loft(
      [
        [u * 0.134, 2.079, 0.074, 0.043],
        [u * 0.169, 2.197, 0.038, 0.069],
        [u * 0.23, 2.29 + 0.128 * c - _s(u) * 0.118, 0.009, 0.001],
      ],
      s,
      5,
    );
  }
}
function ch(n) {
  const t = Ia(n.id + '|' + n.name),
    e = Ia(n.species + '/' + n.kind),
    i = new ah(),
    r = Mo(n.color || 4291207).getHSL({}),
    s = new Ft().setHSL(
      r.h + (t() - 0.5) * 0.026,
      Vr(0.83, r.s + 0.084),
      Vr(0.632, Bn(0.299, r.l * (0.917 + 0.157 * t()))),
    ),
    o = {
      body: s,
      dark: ao(s, 0.32),
      light: Ai(s, ze, 0.337),
      edge: Ai(s, Ir(e, [hi, ze, 15191736, 11460325]), 0.845),
      gem: ao(Ir(e, [16700522, 9043967, 12251391, 16746565]), 3.23),
      rng: t,
      variety: e(),
      sweep: e(),
      crest: e(),
      pattern: Math.floor(e() * 3),
      longTail: /长尾/.test(n.species),
    },
    a = n.size || 1;
  switch (n.kind) {
    case 'dragon':
      return (X_(i, o), i.finish(0.652 + 0.31 * a, n.name, t() * Kn, 2.67));
    case 'bird':
      return ($_(i, o), i.finish(0.551 + 0.415 * a, n.name, t() * Kn, 4.21));
    case 'golem':
      return (Y_(i, o), i.finish(a, n.name, t() * Kn));
    default:
      return (q_(i, o, n.kind === 'stag'), i.finish(0.222 + 0.687 * a, n.name, t() * Kn));
  }
}

  /* ===== [7] 追加小怪：沿用 ah 网格器与手绘明暗，补足小怪造型 ===== */
  function hex(c) { return new Ft(c); }
  const EYE_DARK = hex(0x1c1814), EYE_WARM = hex(0xffe066), EYE_COOL = hex(0xdff3ff), WHITE = hex(0xffffff);

  /* 哥布林：矮壮绿皮、大耳朵、木棒 */
  function buildGoblin(seedRng) {
    const e = new ah();
    const skin = hex(0x6f9a4e), skinD = hex(0x4c6f36), cloth = hex(0x7a5a3a), wood = hex(0x6b4a2c);
    const r = seedRng();
    e.blob(0, 0.46, 0.0, 0.23, 0.27, 0.2, skin);                 // 躯干
    e.blob(0, 0.28, 0.0, 0.24, 0.1, 0.2, cloth);                 // 腰布
    e.blob(0, 0.78, 0.03, 0.22, 0.2, 0.2, skin);                 // 头
    e.blob(0, 0.8, 0.15, 0.14, 0.09, 0.1, skin);                 // 口鼻
    for (const s of [-1, 1]) {
      e.loft([[s * 0.16, 0.84, 0.0, 0.075], [s * 0.33, 0.92, -0.02, 0.04], [s * 0.43, 1.0, -0.04, 0.008]], skinD, 5);
      e.blob(s * 0.085, 0.84, 0.17, 0.045, 0.045, 0.035, EYE_DARK);
      e.blob(s * 0.085, 0.852, 0.2, 0.02, 0.02, 0.015, EYE_WARM);
      e.blob(s * 0.12, 0.2, 0.02, 0.075, 0.19, 0.075, skinD);     // 腿
      e.blob(s * 0.295, 0.52, 0.06, 0.07, 0.17, 0.07, skin);      // 手臂
      e.loft([[s * 0.02, 0.7, 0.17, 0.018], [s * 0.05, 0.75, 0.2, 0.008]], WHITE, 4); // 小獠牙
    }
    e.rod([0.3, 0.42, 0.12], [0.42, 0.95, 0.24], 0.035, wood, 0.026);
    e.blob(0.43, 0.99, 0.25, 0.07, 0.09, 0.07, wood);
    e.blob(0, 0.66, 0.215, 0.09, 0.028, 0.03, EYE_DARK);          // 嘴
    return { geo: e, scale: 1.42 + r * 0.06, freq: 7.4 };
  }
  /* 史莱姆：半透明感的绿胶团 */
  function buildSlime(seedRng) {
    const e = new ah();
    const body = hex(0x6fcf7a), dark = hex(0x3f8f55), hi = hex(0xbdf5b0);
    const r = seedRng();
    e.blob(0, 0.3, 0, 0.37, 0.28, 0.34, body);
    e.blob(0, 0.1, 0, 0.43, 0.09, 0.39, dark);
    e.blob(r * 0.1 - 0.05, 0.46, -0.06, 0.16, 0.07, 0.12, hi);
    for (const s of [-1, 1]) {
      e.blob(s * 0.125, 0.38, 0.26, 0.062, 0.075, 0.05, EYE_DARK);
      e.blob(s * 0.11, 0.405, 0.3, 0.022, 0.026, 0.02, WHITE);
    }
    e.blob(0, 0.27, 0.3, 0.08, 0.03, 0.03, dark);
    return { geo: e, scale: 1.18 + r * 0.08, freq: 3.6 };
  }
  /* 幽灵：淡蓝浮空魂体 */
  function buildGhost(seedRng) {
    const e = new ah();
    const body = hex(0xbcd6f2), dark = hex(0x8fb0da), eye = hex(0x2a3550);
    const r = seedRng();
    e.blob(0, 0.62, 0, 0.25, 0.28, 0.22, body);
    e.loft([[0, 0.52, 0, 0.25], [0, 0.34, 0.02, 0.21], [-0.05, 0.18, 0.04, 0.15], [0.04, 0.0, 0.06, 0.06], [0.0, -0.08, 0.05, 0.005]], dark, 8);
    for (const s of [-1, 1]) {
      e.blob(s * 0.09, 0.68, 0.2, 0.055, 0.075, 0.04, eye);
      e.blob(s * 0.09, 0.7, 0.225, 0.02, 0.025, 0.015, EYE_COOL);
      e.loft([[s * 0.21, 0.64, 0, 0.07], [s * 0.36, 0.56, 0.04, 0.03], [s * 0.44, 0.48, 0.06, 0.005]], body, 5);
    }
    e.blob(0, 0.55, 0.215, 0.05, 0.035, 0.025, eye);
    return { geo: e, scale: 1.38 + r * 0.08, freq: 4.6 };
  }
  /* 疾行兔：奶白小兔，长耳 */
  function buildRabbit(seedRng) {
    const e = new ah();
    const fur = hex(0xeee7d8), furD = hex(0xd6cdbc), pink = hex(0xe3a0a0), eye = hex(0x2c211a);
    const r = seedRng();
    e.blob(0, 0.3, -0.02, 0.25, 0.23, 0.28, fur);
    e.blob(0, 0.56, 0.16, 0.17, 0.16, 0.17, fur);
    e.blob(0, 0.06, -0.3, 0.085, 0.085, 0.08, fur);
    for (const s of [-1, 1]) {
      e.loft([[s * 0.075, 0.68, 0.13, 0.05], [s * 0.1, 0.84, 0.1, 0.045], [s * 0.115, 1.0, 0.06, 0.02], [s * 0.12, 1.08, 0.04, 0.004]], fur, 6);
      e.loft([[s * 0.075, 0.7, 0.15, 0.028], [s * 0.105, 0.9, 0.09, 0.012]], pink, 4);
      e.blob(s * 0.085, 0.6, 0.3, 0.035, 0.045, 0.03, eye);
      e.blob(s * 0.085, 0.612, 0.32, 0.013, 0.017, 0.01, WHITE);
      e.blob(s * 0.14, 0.14, 0.1, 0.09, 0.09, 0.12, furD);       // 前爪
      e.blob(s * 0.15, 0.16, -0.2, 0.1, 0.13, 0.13, furD);       // 后腿
    }
    e.blob(0, 0.52, 0.33, 0.03, 0.025, 0.02, pink);
    return { geo: e, scale: 1.62 + r * 0.1, freq: 8.6 };
  }
  /* 厚甲龟：青绿龟身 + 棕褐甲壳 */
  function buildTurtle(seedRng) {
    const e = new ah();
    const skin = hex(0x6fa05a), skinD = hex(0x4f7c44), shell = hex(0xb59a62), shellD = hex(0x8a7145), eye = hex(0x1e2a1c);
    const r = seedRng();
    e.blob(0, 0.26, 0, 0.34, 0.17, 0.4, skin);
    e.blob(0, 0.42, -0.02, 0.36, 0.2, 0.4, shell);
    e.blob(0, 0.48, -0.04, 0.25, 0.13, 0.29, shellD);
    e.blob(0, 0.36, 0.42, 0.13, 0.13, 0.15, skin);
    for (const s of [-1, 1]) {
      e.blob(s * 0.085, 0.41, 0.54, 0.035, 0.045, 0.03, eye);
      e.blob(s * 0.085, 0.42, 0.56, 0.013, 0.017, 0.01, WHITE);
      e.loft([[s * 0.24, 0.12, 0.24, 0.075], [s * 0.36, 0.08, 0.3, 0.09]], skinD, 6);
      e.loft([[s * 0.24, 0.12, -0.22, 0.08], [s * 0.36, 0.08, -0.3, 0.095]], skinD, 6);
    }
    e.blob(0, 0.31, 0.55, 0.05, 0.025, 0.02, skinD);
    return { geo: e, scale: 1.32 + r * 0.08, freq: 3.0 };
  }
  const CUSTOM = { goblin: buildGoblin, slime: buildSlime, ghost: buildGhost, rabbit: buildRabbit, turtle: buildTurtle };

  /* ===== [8] 统一出口 ===== */
  function rngFrom(str) { return Ia(String(str)); }
  function creature(kind, opts) {
    opts = opts || {};
    const r = rngFrom((opts.seed || '') + '|' + kind + '|' + (opts.variant || 0));
    if (CUSTOM[kind]) {
      const m = CUSTOM[kind](r);
      const g = m.geo.finish(m.scale, 'mc_' + kind, r() * 6.283, m.freq);
      g.userData.kind = kind; g.userData.baseScale = m.scale;
      return g;
    }
    const seedStr = (opts.seed || kind);
    const g = ch({
      id: opts.seed || 'kit',
      name: opts.name || (seedStr + '#' + (opts.variant || 0)),
      species: opts.species || opts.name || kind,
      kind: kind,
      color: opts.color || 4291207,
      size: opts.size || 1,
    });
    g.userData.kind = kind;
    return g;
  }
  function person(opts) {
    opts = opts || {};
    const g = yu({
      id: opts.id || 'p', name: opts.name || '旅人', role: opts.role || '农夫', hero: !!opts.hero,
      age: opts.age == null ? 30 : opts.age, magic: opts.magic || '', rig: !!opts.rig,
    });
    return g;
  }
  function building(opts) {
    opts = opts || {};
    const g = k_({
      seed: opts.seed == null ? 1 : opts.seed, id: opts.id || 'b', type: opts.type || 'house',
      name: opts.name || '', w: opts.w, d: opts.d, level: opts.level || 1,
      hp: opts.hp == null ? 100 : opts.hp, x: 0, z: 0, rot: 0,
    });
    return g;
  }
  /* 植被：返回 { geometry, material }，geometry 带顶点色+UV+rank，material 用到 x_ 图集 */
  let _vegMatCache = null, _vegTexSeed = 7;
  function vegMaterial() {
    if (_vegMatCache) return _vegMatCache;
    const tex = x_(_vegTexSeed);
    _vegMatCache = new hr({ map: tex, alphaTest: 0.35, side: je, vertexColors: true, roughness: 0.86, metalness: 0.02 });
    _vegMatCache.__veg = true;
    _vegMatCache.userData.shared = true;
    return _vegMatCache;
  }
  const SEASON = { spring: 0, summer: 1, autumn: 2, winter: 3 };
  function foliage(kind, seed, opts) {
    opts = opts || {};
    const geo = M_(kind, seed >>> 0);
    const cols = Ic[kind] || Ic.oak;
    const si = opts.season == null ? 1 : (typeof opts.season === 'string' ? SEASON[opts.season] : opts.season);
    const c = cols[((si % 4) + 4) % 4].clone();
    if (opts.tint) c.multiply(new Ft(opts.tint));
    const attr = geo.getAttribute('color');
    if (attr) {
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, attr.getX(i) * c.r, attr.getY(i) * c.g, attr.getZ(i) * c.b);
      attr.needsUpdate = true;
    }
    return { geometry: geo, material: vegMaterial() };
  }
  /* 动画：直接驱动 userData.animate(t, moving) */
  function animate(obj, t, moving) {
    if (obj && obj.userData && obj.userData.animate) obj.userData.animate(t, !!moving);
  }
  function dispose(root) {
    if (!root) return;
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material && !o.material.userData.shared && !o.material.__veg) o.material.dispose();
    });
  }
  window.MistKit = {
    version: '1.0',
    spellColors: G_, season: SEASON,
    creature, person, building, foliage, animate, dispose,
    creatureKinds: ['dragon', 'bird', 'stag', 'wolf', 'golem', 'goblin', 'slime', 'ghost', 'rabbit', 'turtle'],
    buildingTypes: ['house', 'farm', 'smith', 'tavern', 'market', 'mill', 'chapel', 'tower', 'keep', 'ruin'],
    setSnow: (v) => Ll(v),
    setNight: (v) => oh(v),
  };
})();
