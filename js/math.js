/* ===== math.js —— 出题引擎 + 固定三档难度 =====
 * 三档: 简单(30%,1x) / 中等(45%,2x) / 难题(25%,3x)
 * 12-08 调整：原来 50/30/20，简单题占比太高、节奏太拖，压到 30% 把中高难度顶上来。
 * 投射物倍数由难度决定,不再有升降档逻辑。
 * 对外接口:
 *   MathGen.generate()          生成一道题 {text, answer, type, decimal, difficulty, multiplier}
 *                               竖式题额外带 {isColumn:true, steps:[{text,answer}], stepIdx}
 *                               steps 是同时摆出的多行算式，每答对一行 requestShot 发一发
 *   MathGen.correct()/wrong()   答题反馈,统计错题
 *   MathGen.errorReport()       各题型错误统计(家长报告)
 *
 * 12-18 调整：对常错题型提频。两份依据叠加——
 *   1) 固定薄弱清单 WEAK_BOOST：来自 beta 用户 1490 题历史统计的正确率分档；
 *   2) 本局错题库 errStats：沿用原有"答错越多、出现越多"的自适应。
 * 两者相乘，但有上限，避免薄弱题把其它题型完全挤掉。
 */
(function () {
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[ri(0, arr.length - 1)];
  const gcd = (a, b) => { while (b) { [a, b] = [b, a % b]; } return a; };
  const lcm = (a, b) => a * b / gcd(a, b);
  const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const isTwoDecimal = n => Math.abs(n * 100 - Math.round(n * 100)) < 1e-9;
  const fmt2 = n => n.toFixed(2);
  const round1 = n => Math.round((n + Number.EPSILON) * 10) / 10;
  const ceilDiv = (a, b) => Math.ceil(a / b - 1e-9);
  const floorDiv = (a, b) => Math.floor(a / b + 1e-9);
  /* 分数题只能填数字，因此统一用“结果填小数”的形式。
     这些分数的值都能化成有限小数，运算后再过滤，保证答案最多两位小数。 */
  const FRACTIONS = [
    { n: 1, d: 2, v: 1 / 2 }, { n: 1, d: 4, v: 1 / 4 }, { n: 3, d: 4, v: 3 / 4 },
    { n: 1, d: 5, v: 1 / 5 }, { n: 2, d: 5, v: 2 / 5 }, { n: 3, d: 5, v: 3 / 5 },
    { n: 4, d: 5, v: 4 / 5 }, { n: 1, d: 10, v: 1 / 10 }, { n: 3, d: 10, v: 3 / 10 },
    { n: 7, d: 10, v: 7 / 10 }, { n: 1, d: 20, v: 1 / 20 }, { n: 3, d: 20, v: 3 / 20 },
    { n: 7, d: 20, v: 7 / 20 },
  ];
  const FRACTION_OPS = {
    add: { sign: '+', calc: (a, b) => a + b, fallback: [FRACTIONS[0], FRACTIONS[1]] },
    sub: { sign: '−', calc: (a, b) => a - b, fallback: [FRACTIONS[2], FRACTIONS[1]] },
    mul: { sign: '×', calc: (a, b) => a * b, fallback: [FRACTIONS[0], FRACTIONS[4]] },
    div: { sign: '÷', calc: (a, b) => a / b, fallback: [FRACTIONS[2], FRACTIONS[0]] },
  };
  function fractionCalc(kind) {
    const op = FRACTION_OPS[kind];
    for (let i = 0; i < 80; i++) {
      const a = pick(FRACTIONS), b = pick(FRACTIONS);
      if (kind === 'sub' && a.v <= b.v) continue;
      const value = op.calc(a.v, b.v);
      if (!isTwoDecimal(value)) continue;
      return {
        text: `${a.n}/${a.d} ${op.sign} ${b.n}/${b.d} = ?（填小数）`,
        answer: round2(value), decimal: 2,
      };
    }
    const [a, b] = op.fallback;
    return {
      text: `${a.n}/${a.d} ${op.sign} ${b.n}/${b.d} = ?（填小数）`,
      answer: round2(op.calc(a.v, b.v)), decimal: 2,
    };
  }
  let uid = 0;

  const DIFFICULTIES = {
    easy: {
      name: '简单', multiplier: 1,
      templates: [
        { type: 'add20', make() { const a = ri(2, 15), b = ri(2, 20 - a); return { text: `${a} + ${b}`, answer: a + b }; } },
        { type: 'sub20', make() { const a = ri(6, 20), b = ri(2, a - 2); return { text: `${a} − ${b}`, answer: a - b }; } },
        { type: 'mulTab', make() { const a = ri(2, 9), b = ri(2, 9); return { text: `${a} × ${b}`, answer: a * b }; } },
        { type: 'divTab', make() { const b = ri(2, 9), q = ri(2, 9); return { text: `${b * q} ÷ ${b}`, answer: q }; } },
        { type: 'add100', make() { const a = ri(15, 60), b = ri(11, 99 - a); return { text: `${a} + ${b}`, answer: a + b }; } },
        { type: 'sub100', make() { const a = ri(30, 99), b = ri(11, a - 5); return { text: `${a} − ${b}`, answer: a - b }; } },
        { type: 'decMul10', make() { const a = ri(1, 9), b = ri(1, 9); return { text: `${a}.${b} × 10`, answer: parseFloat(`${a}${b}`) }; } },
        { type: 'decMul100', make() { const a = ri(1, 9), b = ri(1, 9); return { text: `${a}.${b} × 100`, answer: parseFloat(`${a}${b}0`) }; } },
        { type: 'decDiv10', make() { const a = ri(1, 9), b = ri(1, 9); return { text: `${a}.${b} ÷ 10`, answer: parseFloat(`0.${a}${b}`) }; } },
        { type: 'decDiv100', make() { const a = ri(1, 9), b = ri(1, 9); return { text: `${a}.${b} ÷ 100`, answer: parseFloat(`0.0${a}${b}`) }; } },
        { type: 'div2x1', make() { const b = ri(2, 9), q = ri(11, 40); return { text: `${b * q} ÷ ${b}`, answer: q }; } },
        { type: 'mul3x1', make() { const a = ri(101, 499), b = ri(2, 9); return { text: `${a} × ${b}`, answer: a * b }; } },
        { type: 'decAdd2', make() { const a = ri(1, 9), b = ri(1, 99), c = ri(1, 9), d = ri(1, 99); return { text: `${a}.${String(b).padStart(2, '0')} + ${c}.${String(d).padStart(2, '0')}`, answer: round2((a * 100 + b + c * 100 + d) / 100), decimal: 2 }; } },
        { type: 'decSub2', make() { const a = ri(2, 99), b = ri(0, 99), c = ri(1, a - 1), d = ri(0, 99); return { text: `${a}.${String(b).padStart(2, '0')} − ${c}.${String(d).padStart(2, '0')}`, answer: round2((a * 100 + b - c * 100 - d) / 100), decimal: 2 }; } },
        { type: 'gcd', make() { const a = ri(2, 36), b = ri(2, 36); return { text: `${a} 和 ${b} 的最大公因数是？`, answer: gcd(a, b), hint: '先分解质因数，再取公有的部分' }; } },
        { type: 'avg3', make() { const a = ri(3, 40); return { text: `${a - 1}、${a}、${a + 1} 的平均数是？`, answer: a, hint: '总数 ÷ 个数' }; } },
        { type: 'squareArea', make() { const s = ri(2, 20); return { text: `正方形边长 ${s} 厘米，面积是？`, answer: s * s, hint: '正方形面积 = 边长 × 边长' }; } },
        { type: 'rectArea', make() { const a = ri(3, 30), b = ri(2, 20); return { text: `长方形长 ${a} 厘米、宽 ${b} 厘米，面积是？`, answer: a * b, hint: '长方形面积 = 长 × 宽' }; } },
        { type: 'unitConvert', make() {
          const kind = ri(1, 5);
          if (kind === 1) { const a = round1(ri(11, 99) / 10); return { text: `${a} 平方千米 = ？公顷`, answer: round2(a * 100), hint: '1 平方千米 = 100 公顷' }; }
          if (kind === 2) { const n = ri(12, 90); return { text: `${n} 平方厘米 = ？平方分米`, answer: round2(n / 100), decimal: 2, hint: '1 平方分米 = 100 平方厘米' }; }
          if (kind === 3) { const m = ri(3, 20), d = ri(1, 9) * 10; return { text: `${m} 平方米 ${d} 平方分米 = ？平方米`, answer: round2(m + d / 100), decimal: 2, hint: '1 平方米 = 100 平方分米' }; }
          if (kind === 4) { const h = round1(ri(11, 59) / 10); return { text: `${h} 时 = ？分`, answer: round2(h * 60), hint: '1 时 = 60 分' }; }
          const h = ri(1, 4), m = pick([6, 12, 15, 18, 24, 30, 36, 42, 45, 48, 54]);
          return { text: `${h} 时 ${m} 分 = ？时`, answer: round2(h + m / 60), decimal: 2, hint: '1 时 = 60 分' };
        } },
      ],
    },
    medium: {
      name: '中等', multiplier: 2,
      templates: [
        { type: 'mul2x1', make() { const a = ri(11, 25), b = ri(2, 9); return { text: `${a} × ${b}`, answer: a * b }; } },
        { type: 'div1', make() { const b = ri(2, 9), q = ri(2, 12); return { text: `${b * q} ÷ ${b}`, answer: q }; } },
        { type: 'add3num', make() { const a = ri(2, 20), b = ri(2, 20), c = ri(2, 30); return { text: `${a} + ${b} + ${c}`, answer: a + b + c }; } },
        { type: 'sub3num', make() { const a = ri(40, 90), b = ri(5, 20), c = ri(3, a - b - 2); return { text: `${a} − ${b} − ${c}`, answer: a - b - c }; } },
        { type: 'mulAdd', make() { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 20); return { text: `${a} × ${b} + ${c}`, answer: a * b + c }; } },
        { type: 'mulSub', make() { const a = ri(3, 9), b = ri(2, 9), c = ri(1, a * b - 1); return { text: `${a} × ${b} − ${c}`, answer: a * b - c }; } },
        { type: 'divAdd', make() { const b = ri(2, 9), q = ri(2, 9), c = ri(2, 15); return { text: `${b * q} ÷ ${b} + ${c}`, answer: q + c }; } },
        { type: 'addSub3', make() { const a = ri(20, 60), b = ri(5, 25), c = ri(2, a + b - 5); return { text: `${a} + ${b} − ${c}`, answer: a + b - c }; } },
        { type: 'bracket', make() { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9); return { text: `${c} × (${a} + ${b})`, answer: c * (a + b) }; } },
        { type: 'mix3num', make() { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9); return { text: `${a} × ${b} + ${c}`, answer: a * b + c }; } },
        { type: 'mixDivMul', make() { const b = ri(2, 9), q = ri(2, 9), c = ri(2, 8); return { text: `${b * q} ÷ ${b} × ${c}`, answer: q * c }; } },
        { type: 'near100', make() { const a = ri(12, 65); return { text: `${a} + 99`, answer: a + 99 }; } },
        { type: 'reverse', make() { const b = ri(2, 9), q = ri(3, 12); return { text: `□ ÷ ${b} = ${q}`, answer: b * q }; } },
        { type: 'reverse2', make() { const a = ri(2, 9), q = ri(3, 12); return { text: `□ × ${a} = ${a * q}`, answer: q }; } },
        { type: 'decAdd1', make() { const a = ri(1, 20), b = ri(1, 9), c = ri(1, 20), d = ri(1, 9); const sum = (a * 10 + b) + (c * 10 + d); return { text: `${a}.${b} + ${c}.${d}`, answer: sum / 10, decimal: 1 }; } },
        { type: 'decSub1', make() { const a = ri(10, 30), b = ri(1, 9), c = ri(1, a - 1), d = ri(1, 9); const diff = (a * 10 + b) - (c * 10 + d); if (diff < 0) { return this.make(); } return { text: `${a}.${b} − ${c}.${d}`, answer: diff / 10, decimal: 1 }; } },
        { type: 'decMulInt', make() { const a = ri(1, 9), b = ri(1, 9), c = ri(2, 9); return { text: `${a}.${b} × ${c}`, answer: parseFloat(((a * 10 + b) * c / 10).toFixed(1)) }; } },
        { type: 'decDivInt', make() { const c = ri(2, 9), q = ri(1, 9), r = ri(0, 9); const dividend = c * (q * 10 + r); if (dividend > 99) return this.make(); const a = Math.floor(dividend / 10), b = dividend % 10; return { text: `${a}.${b} ÷ ${c}`, answer: parseFloat(`${q}.${r}`) }; } },
        { type: 'mul2x2', make() { const a = ri(11, 99), b = ri(11, 99); return { text: `${a} × ${b}`, answer: a * b }; } },
        { type: 'div3x1', make() { const b = ri(2, 9), q = ri(100, Math.floor(999 / b)); return { text: `${b * q} ÷ ${b}`, answer: q }; } },
        { type: 'decDiv2', make() { const c = ri(2, 9), q = ri(1, 99); return { text: `${fmt2(c * q / 100)} ÷ ${c}`, answer: round2(q / 100), decimal: 2 }; } },
        { type: 'eq1', make() { const x = ri(1, 50), a = ri(2, 30); return { text: `x + ${a} = ${x + a}`, answer: x, hint: '等式两边同时减去 ' + a }; } },
        { type: 'eq2', make() { const a = ri(2, 30), x = ri(a + 1, 80); return { text: `x − ${a} = ${x - a}`, answer: x, hint: '等式两边同时加上 ' + a }; } },
        { type: 'eq3', make() { const a = ri(2, 9), x = ri(2, 50); return { text: `${a}x = ${a * x}`, answer: x, hint: '等式两边同时除以 ' + a }; } },
        { type: 'eq4', make() { const a = ri(2, 9), b = ri(2, 50); return { text: `x ÷ ${a} = ${b}`, answer: a * b, hint: '等式两边同时乘 ' + a }; } },
        { type: 'equivFrac', make() { const f = pick(FRACTIONS), k = ri(2, 9); return { text: `${f.n}/${f.d} = ( )/${f.d * k}`, answer: f.n * k, hint: '分子和分母同时乘 ' + k }; } },
        { type: 'triArea', make() { let b = ri(2, 24); const h = ri(2, 20); if ((b * h) % 2) b++; return { text: `三角形底 ${b} 厘米、高 ${h} 厘米，面积是？`, answer: b * h / 2, hint: '三角形面积 = 底 × 高 ÷ 2' }; } },
        { type: 'paraArea', make() { const b = ri(3, 30), h = ri(2, 20); return { text: `平行四边形底 ${b} 厘米、高 ${h} 厘米，面积是？`, answer: b * h, hint: '平行四边形面积 = 底 × 高' }; } },
        { type: 'fracAddDec', make() { return fractionCalc('add'); } },
        { type: 'fracMulDec', make() { return fractionCalc('mul'); } },
        { type: 'decMulInt2', make() {
          const a = round2(ri(101, 999) / 100), b = ri(11, 48);
          return { text: `${a} × ${b}`, answer: round2(a * b), decimal: 2 };
        } },
        { type: 'trapArea', make() {
          const a = ri(2, 12), b = ri(a + 1, 20); let h = ri(2, 12);
          if (((a + b) * h) % 2) h += 1;
          return { text: `梯形上底 ${a} 厘米、下底 ${b} 厘米、高 ${h} 厘米，面积是？`, answer: (a + b) * h / 2, hint: '梯形面积 = (上底 + 下底) × 高 ÷ 2' };
        } },
        { type: 'triAreaRev', make() {
          const b = ri(3, 12); let h = ri(2, 16);
          if ((b * h) % 2) h += 1;
          return { text: `三角形面积 ${b * h / 2} 平方厘米、底 ${b} 厘米，高是？`, answer: h, hint: '高 = 面积 × 2 ÷ 底' };
        } },
        { type: 'paraAreaRev', make() {
          const b = ri(3, 12), h = ri(2, 12);
          return { text: `平行四边形面积 ${b * h} 平方厘米、底 ${b} 厘米，高是？`, answer: h, hint: '高 = 面积 ÷ 底' };
        } },
        { type: 'treePlant', make() {
          const kind = ri(1, 4), d = pick([4, 5, 8, 10, 12, 15, 20, 25, 30]), k = ri(4, 18), L = d * k;
          if (kind === 1) return { text: `公路长 ${L} 米，每隔 ${d} 米设一个垃圾桶（两端都设），共需几个？`, answer: k + 1, hint: '两端都栽：棵数 = 间隔数 + 1' };
          if (kind === 2) return { text: `圆形花坛周长 ${L} 米，每隔 ${d} 米栽一棵树，共栽几棵？`, answer: k, hint: '封闭路线：棵数 = 间隔数' };
          if (kind === 3) { const n = ri(4, 9), t = ri(2, 9); return { text: `一根木头锯成 ${n} 段，每锯一次要 ${t} 分钟，锯完一共要几分钟？`, answer: (n - 1) * t, hint: '锯的次数 = 段数 − 1' }; }
          return { text: `大桥长 ${L} 米，每隔 ${d} 米装一盏路灯（两端都装），两侧共装几盏？`, answer: 2 * (k + 1), hint: '先算一侧，再乘 2' };
        } },
        { type: 'ceilFloorDiv', make() {
          const kind = ri(1, 3);
          if (kind === 1) {
            const total = round2(ri(12, 60) / 10), per = round2(ri(4, 15) / 10);
            if (Math.abs(total / per - Math.round(total / per)) < 1e-9) return this.make();
            return { text: `${total} 千克蜂蜜，每瓶最多装 ${per} 千克，至少需要几个瓶子？`, answer: ceilDiv(total, per), hint: '剩下的也要一个瓶子：进一法' };
          }
          if (kind === 2) {
            const total = ri(200, 900), per = ri(12, 40);
            if (total % per === 0) return this.make();
            return { text: `${total} 克糖，每个糖人要用 ${per} 克，最多能捏几个？`, answer: floorDiv(total, per), hint: '不够一个的舍去：去尾法' };
          }
          const total = round2(ri(500, 3000) / 100), cap = round2(ri(15, 60) / 10);
          if (Math.abs(total / cap - Math.round(total / cap)) < 1e-9) return this.make();
          return { text: `${total} 吨物资，每辆货车载重 ${cap} 吨，至少需要几辆车？`, answer: ceilDiv(total, cap), hint: '全部运完用进一法' };
        } },
        { type: 'loopDigit', make() {
          const b = pick([7, 11, 13]), a = ri(1, b - 1), n = ri(8, 20);
          let rem = a % b, digit = 0; const first = [];
          for (let i = 1; i <= Math.max(n, 6); i++) {
            rem *= 10; const dg = Math.floor(rem / b); rem %= b;
            if (i <= 6) first.push(dg);
            if (i === n) digit = dg;
          }
          return { text: `${a} ÷ ${b} 的商是循环小数 0.${first.join('')}…，小数点后第 ${n} 个数字是？`, answer: digit, hint: '先找循环节，再按周期推算' };
        } },
        { type: 'decApprox', make() {
          if (ri(1, 2) === 1) {
            const div = round1(ri(12, 49) / 10), a = round2(ri(50, 999) / 100);
            return { text: `${a} ÷ ${div} ≈ ？（保留两位小数）`, answer: round2(a / div), decimal: 2, hint: '除到小数点后第三位，再四舍五入' };
          }
          const a = round2(ri(105, 999) / 100), b = pick([0.3, 0.5, 0.7, 0.8, 0.9, 1.2, 1.6, 2.4]);
          return { text: `${a} × ${b} 的积精确到百分位是？`, answer: round2(a * b), decimal: 2, hint: '先算出积，再四舍五入到百分位' };
        } },
        { type: 'eqMerge', make() {
          const fmt = v => v === 1 ? '' : `${v}`;
          if (ri(1, 2) === 1) {
            const cs = [1, 2, 3, 4, 5, 0.5, 1.5, 2.5];
            const a = pick(cs), b = pick(cs), x = ri(2, 10);
            const s = round1(a + b), c = round2(s * x);
            return { text: `${fmt(a)}x + ${fmt(b)}x = ${c}`, answer: x, hint: '先合并同类项，再把系数除过去' };
          }
          const a = pick([2, 3, 4, 5, 6, 2.5, 3.5]);
          let b = pick([1, 1.5, 2, 2.5, 0.5]); if (b >= a) b = 0.5;
          const x = ri(2, 10), s = round1(a - b), c = round2(s * x);
          return { text: `${fmt(a)}x − ${fmt(b)}x = ${c}`, answer: x, hint: '先合并同类项，再把系数除过去' };
        } },
      ],
    },
    hard: {
      name: '难题', multiplier: 3,
      templates: [
        { type: 'bracket3', make() { const a = ri(2, 8), b = ri(2, 8), c = ri(2, 6); return { text: `(${a} + ${b}) × ${c}`, answer: (a + b) * c }; } },
        { type: 'smart25', make() { const k = ri(2, 4); return { text: `${k} × 25`, answer: k * 25, hint: '×25 = ×100÷4' }; } },
        { type: 'smart99', make() { const a = ri(2, 9); return { text: `${a} × 99`, answer: a * 99, hint: '×99 = ×100−本身' }; } },
        { type: 'chain3', make() { const a = ri(2, 6), b = ri(2, 6), c = ri(2, 6); return { text: `${a} × ${b} × ${c}`, answer: a * b * c }; } },
        { type: 'mix3step', make() { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9), d = ri(2, 9); return { text: `${a} × ${b} + ${c} × ${d}`, answer: a * b + c * d }; } },
        { type: 'reverse3', make() { const a = ri(2, 6), b = ri(2, 6), c = ri(2, 9); return { text: `□ − ${a} × ${b} = ${c}`, answer: a * b + c }; } },
        { type: 'decMoney', make() { const a = ri(1, 9), b = ri(10, 99), c = ri(1, 5), d = ri(10, 50);
          return { text: `${a}.${b} + ${c}.${d}`, answer: parseFloat(((a * 100 + b) + (c * 100 + d)) / 100).toFixed(2) * 1, decimal: 2 }; } },
        { type: 'near98', make() { const a = ri(20, 80); return { text: `${a} + 98`, answer: a + 98, hint: '+98 = +100−2' }; } },
        { type: 'sub99', make() { const a = ri(110, 199); return { text: `${a} − 99`, answer: a - 99, hint: '−99 = −100+1' }; } },
        { type: 'mul101', make() { const a = ri(11, 50); return { text: `${a} × 101`, answer: a * 101, hint: '×101 = ×100+本身' }; } },
        { type: 'mul11', make() { const a = ri(12, 45); const s = Math.floor(a/10)+a%10; return { text: `${a} × 11`, answer: a * 11, hint: '两头一拉，中间相加' }; } },
        { type: 'mul5', make() { const a = ri(12, 60); return { text: `${a} × 5`, answer: a * 5, hint: '×5 = ×10÷2' }; } },
        { type: 'mul15', make() { const a = ri(10, 30); return { text: `${a} × 15`, answer: a * 15, hint: '×15 = ×10+×5' }; } },
        { type: 'smart25x4', make() { const k = ri(4, 12); return { text: `25 × ${k}`, answer: 25 * k, hint: '25×4=100，拆分计算' }; } },
        { type: 'distAdd', make() { const c = ri(2, 9), a = ri(10, 40), b = ri(10, 40); return { text: `${a}×${c} + ${b}×${c}`, answer: (a+b)*c, hint: '提取公因数：(a+b)×c' }; } },
        { type: 'distSub', make() { const c = ri(2, 9), a = ri(20, 50), b = ri(10, a-5); return { text: `${a}×${c} − ${b}×${c}`, answer: (a-b)*c, hint: '提取公因数：(a−b)×c' }; } },
        { type: 'chainSub', make() { const a = ri(150, 300), b = ri(20, 60), c = ri(20, 60); return { text: `${a} − ${b} − ${c}`, answer: a - b - c, hint: '连减 = 减去两数之和' }; } },
        { type: 'chainDiv', make() { const c = ri(2, 6), d = ri(2, 6), q = ri(5, 20); const a = c * d * q; return { text: `${a} ÷ ${c} ÷ ${d}`, answer: q, hint: '连除 = 除以两数之积' }; } },
        { type: 'div25', make() { const q = ri(4, 20); return { text: `${q*25} ÷ 25`, answer: q, hint: '÷25 = ×4÷100' }; } },
        { type: 'div5', make() { const q = ri(10, 50); return { text: `${q*5} ÷ 5`, answer: q, hint: '÷5 = ×2÷10' }; } },
        { type: 'decDivDec', make() { const a = ri(1, 9), b = ri(1, 9), c = ri(1, 9); const dividend = (a * 10 + b), divisor = c; const q = dividend / divisor; if (!Number.isInteger(q)) return this.make(); return { text: `${a}.${b} ÷ 0.${c}`, answer: q }; } },
        { type: 'decMul2', make() { const a = ri(1, 9), b = ri(1, 9), c = ri(1, 9), d = ri(1, 9); return { text: `${a}.${b} × ${c}.${d}`, answer: parseFloat(((a * 10 + b) * (c * 10 + d) / 100).toFixed(2)) }; } },
        { type: 'decMix', make() { const a = ri(1, 9), b = ri(1, 9), c = ri(2, 9), d = ri(1, 9); return { text: `${a}.${b} × ${c} + ${d}`, answer: parseFloat(((a * 10 + b) * c / 10 + d).toFixed(1)) }; } },
        { type: 'eq5', make() { const a = ri(2, 9), x = ri(1, 40), b = ri(1, 30); return { text: `${a}x + ${b} = ${a * x + b}`, answer: x, hint: '先减去 ' + b + '，再除以 ' + a }; } },
        { type: 'eq6', make() { const a = ri(2, 9), x = ri(2, 40), b = ri(1, Math.min(30, a * x - 1)); return { text: `${a}x − ${b} = ${a * x - b}`, answer: x, hint: '先加上 ' + b + '，再除以 ' + a }; } },
        { type: 'eq7', make() { let b = 2, c = 10, a = 5, x = 15; for (let i = 0; i < 80; i++) { const nb = ri(2, 9), nc = ri(2, 20), na = ri(1, 20), nx = nb * nc - na; if (nx > 0) { b = nb; c = nc; a = na; x = nx; break; } } return { text: `(x + ${a}) ÷ ${b} = ${c}`, answer: x, hint: '先乘 ' + b + '，再减去 ' + a }; } },
        { type: 'eq8', make() { const a = ri(2, 9), b = ri(1, 15), x = ri(1, 30); return { text: `${a}(x + ${b}) = ${a * (x + b)}`, answer: x, hint: '先除以 ' + a + '，再减去 ' + b }; } },
        { type: 'fracSubDec', make() { return fractionCalc('sub'); } },
        { type: 'fracDivDec', make() { return fractionCalc('div'); } },
        { type: 'chickenRabbit', make() { const h = ri(5, 30), r = ri(1, h - 1), c = h - r; return { text: `鸡兔同笼，共 ${h} 个头、${2 * c + 4 * r} 条腿。兔有多少只？`, answer: r, hint: '兔比鸡多 2 条腿' }; } },
        { type: 'cuboidVol', make() { const l = ri(2, 9), w = ri(2, 8), h = ri(2, 6); return { text: `长方体长 ${l}、宽 ${w}、高 ${h} 厘米，体积是？`, answer: l * w * h, hint: '长方体体积 = 长 × 宽 × 高' }; } },
        { type: 'cuboidArea', make() { const l = ri(2, 9), w = ri(2, 8), h = ri(2, 6); return { text: `长方体长 ${l}、宽 ${w}、高 ${h} 厘米，表面积是？`, answer: 2 * (l * w + l * h + w * h), hint: '表面积 = 2×(长×宽+长×高+宽×高)' }; } },
        { type: 'primeFactor', make() { const p = pick([2, 3, 5, 7, 11, 13, 17, 19]); const q = pick([3, 5, 7, 11, 13, 17, 19, 23, 29, 31]); const a = Math.min(p, q), b = Math.max(p, q); return { text: `${a === b ? a * a : a * b} 的最小质因数是？`, answer: a, hint: '从 2 开始试除' }; } },
        { type: 'lcm', make() { const a = ri(2, 24), b = ri(2, 24); return { text: `${a} 和 ${b} 的最小公倍数是？`, answer: lcm(a, b), hint: '先分解质因数，再取每个质数的最高次幂' }; } },
        { type: 'tieredFee', make() {
          if (ri(1, 2) === 1) {
            const basePrice = pick([8, 10, 12]), extra = pick([1.5, 2, 2.5]);
            const n = ri(2, 10), dist = round1(3 + n + ri(1, 9) / 10);
            return { text: `出租车 3 千米内 ${basePrice} 元，超过部分每千米 ${extra} 元（不足 1 千米按 1 千米算），行驶 ${dist} 千米应付多少元？`, answer: round2(basePrice + (n + 1) * extra), hint: '先算超出几千米（向上取整），再分段计价' };
          }
          const first = pick([10, 12, 15]), extra = pick([2, 3, 4]);
          const n = ri(1, 12), w = round1(1 + n + ri(1, 9) / 10);
          return { text: `快递首重 1 千克 ${first} 元，续重每千克 ${extra} 元（不足 1 千克按 1 千克算），寄 ${w} 千克应付多少元？`, answer: round2(first + (n + 1) * extra), hint: '续重千克数 = 向上取整后的总重 − 1' };
        } },
      ],
    },
  };

  const DIFF_ORDER = ['easy', 'medium', 'hard'];

  /* ===== 竖式题：按位对齐的乘法竖式，3 个待填结果（两个部分积+最终积）= 像 3 道题，每填对一个发一发 =====
   * 只做多位乘法——只有它才有真正的"中间行"（部分积），加减法/一位乘是一行出结果，套不上。
   * 以 917×26 为例，竖式：
   *      917
   *   ×   26
   *   ─────
   *     5502   (917×6)
   *    18340   (917×20，末尾补0即错位)
   *   ─────
   *    23842   (结果)
   * 真实试卷写法：第二部分积写 a×十位(不补0)，在竖式里左移一位体现 ×10，
   * 所以第二行只有 len(a×十位) 个待填位，比"补0写法"少一个问号。 */
  const COLUMN_RATE = 0.18;   // 混入比例：约 18% 的题是竖式题
  function makeColumnQuestion() {
    const threeDigits = Math.random() < 0.45;          // 三位×两位 / 两位×两位
    const a = threeDigits ? ri(102, 989) : ri(11, 98); // 避开整十整百，保证有进退位
    const bt = ri(1, 9), bo = ri(1, 9);                 // 乘数十位、个位分别取 1-9，杜绝 ×0 空步
    const b = bt * 10 + bo;
    const p1 = a * bo;                                  // 第一部分积（×个位，末位对个位）
    const p2 = a * bt;                                  // 第二部分积（×十位，竖式里左移一位体现×10，不补0）
    const total = a * b;
    const W = Math.max(String(a).length, String(b).length, String(total).length);
    const type = threeDigits ? 'columnMul3' : 'columnMul2';
    return {
      type,
      text: `${a} × ${b}`,
      answer: total,
      steps: [
        { text: `${a} × ${bo} = ?`, answer: p1 },
        { text: `${a} × ${bt} = ?`, answer: p2 },
        { text: `${p1} + ${p2 * 10} = ?`, answer: total },
      ],
      /* column 只存排版数据，渲染层据此画竖式；待填的三个值就是 steps[i].answer */
      column: { W, a, b, p1, p2, total },
    };
  }

  const TYPE_NAME = {
    add20: '20以内加法', sub20: '20以内减法', mulTab: '表内乘法', divTab: '表内除法',
    add100: '百以内加法', sub100: '百以内减法', mul2x1: '两位数乘一位', div1: '一位除法',
    add3num: '三数连加', sub3num: '三数连减', mulAdd: '乘加混合', mulSub: '乘减混合',
    divAdd: '除加混合', addSub3: '加减三数混合',
    bracket: '带括号乘法', bracket3: '括号两步混合', mix3num: '三数混合运算',
    mixDivMul: '除乘混合', near100: '加99巧算', smart25: '×25巧算', smart99: '×99巧算',
    chain3: '三数连乘', mix3step: '两步乘加',
    reverse: '逆算(除)', reverse2: '逆算(乘)', reverse3: '两步逆算',
    decMoney: '小数加减',
    near98: '加98巧算', sub99: '减99巧算', mul101: '×101巧算', mul11: '×11巧算',
    mul5: '×5巧算', mul15: '×15巧算', smart25x4: '25×4巧算',
    distAdd: '分配律(加)', distSub: '分配律(减)', chainSub: '连减巧算',
    chainDiv: '连除巧算', div25: '÷25巧算', div5: '÷5巧算',
    decMul10: '小数×10', decMul100: '小数×100', decDiv10: '÷10小数', decDiv100: '÷100小数',
    decAdd1: '一位小数加法', decSub1: '一位小数减法', decMulInt: '小数乘整数', decDivInt: '小数除以整数',
    decDivDec: '小数除以小数', decMul2: '小数乘小数', decMix: '小数乘加混合',
    columnMul2: '竖式乘法(两位×两位)', columnMul3: '竖式乘法(三位×两位)',
    div2x1: '多位数除以一位', mul3x1: '三位数乘一位', decAdd2: '两位小数加法', decSub2: '两位小数减法',
    gcd: '最大公因数', avg3: '平均数', squareArea: '正方形面积', rectArea: '长方形面积',
    mul2x2: '两位数乘两位数', div3x1: '三位数除以一位', decDiv2: '两位小数除法',
    eq1: '一步方程(加)', eq2: '一步方程(减)', eq3: '一步方程(乘)', eq4: '一步方程(除)',
    equivFrac: '等值分数', triArea: '三角形面积', paraArea: '平行四边形面积',
    fracAddDec: '分数加法', fracMulDec: '分数乘法',
    eq5: '两步方程(加)', eq6: '两步方程(减)', eq7: '两步方程(除)', eq8: '两步方程(括号)',
    fracSubDec: '分数减法', fracDivDec: '分数除法', chickenRabbit: '鸡兔同笼',
    cuboidVol: '长方体体积', cuboidArea: '长方体表面积', primeFactor: '最小质因数', lcm: '最小公倍数',
    unitConvert: '单位换算', trapArea: '梯形面积', triAreaRev: '三角形求高', paraAreaRev: '平行四边形求高',
    treePlant: '植树问题', tieredFee: '分段计费', ceilFloorDiv: '进一法与去尾法', loopDigit: '循环小数第n位',
    decApprox: '小数近似数', eqMerge: '合并同类项方程', decMulInt2: '小数乘两位数',
  };

  const errStats = {};
  let totalCorrect = 0, totalWrong = 0;

  /* 常错题型提频：薄弱清单由服务端从 data 按用户重算后注入（window.__MATH_GUARDIAN_WEAK_BOOSTS__）。
     下面是静态兜底表（仅静态站/无注入时用），依据 beta 1490 题历史正确率，12-18。 */
  const FALLBACK_BOOST = {
    mix3step: 2.4, bracket3: 2.4, decSub1: 2.4, chainSub: 2.4, mix3num: 2.4, decMoney: 2.4,
    sub3num: 1.9, sub100: 1.9, distAdd: 1.9, near98: 1.9, sub99: 1.9, decMul100: 1.9, mulAdd: 1.9,
    decDivInt: 1.5, near100: 1.5, mul15: 1.5, decMulInt: 1.5, div5: 1.5, decAdd1: 1.5,
    div25: 1.5, bracket: 1.5, chain3: 1.5, add3num: 1.5,
  };
  const WEAK_BOOST_CAP = 4;    /* 固定清单与本局错题库叠加后的单题型权重上限 */
  const STREAK_DECAY = 0.6;    /* 每连续答对一次，固定清单超出 1 的部分乘这个系数 */
  const STREAK_MAX = 4;        /* 连续答对 4 次后固定清单基本衰减到 1（回到普通权重） */

  /* 注入表结构：{ users: { <用户名>: {type: weight} }, global: {type: weight} } */
  const INJECTED = (typeof window !== 'undefined' && window.__MATH_GUARDIAN_WEAK_BOOSTS__) || null;
  let activeBoost = (INJECTED && INJECTED.global) || FALLBACK_BOOST;  // 当前生效的固定清单
  let boostScope = 'global';                                         // 诊断用：当前用的是谁的表
  const streak = {};   // 本局连续答对次数，key=题型，答错清零

  /* 切换用户：优先用该用户的历史表，没有则用全局表，最后兜底静态表 */
  function setUser(user) {
    if (INJECTED && user && INJECTED.users && INJECTED.users[user]) {
      activeBoost = INJECTED.users[user]; boostScope = 'user:' + user;
    } else if (INJECTED && INJECTED.global && Object.keys(INJECTED.global).length) {
      activeBoost = INJECTED.global; boostScope = 'global';
    } else {
      activeBoost = FALLBACK_BOOST; boostScope = 'fallback';
    }
    for (const k in streak) delete streak[k];   // 换人清掉本局连对记录
  }

  function pickDifficulty() {
    const r = Math.random() * 100;
    if (r < 30) return 'easy';
    if (r < 75) return 'medium';
    return 'hard';
  }

  function generate() {
    /* 竖式题：按 COLUMN_RATE 混入，难度按位数给（两位×两位=中等2x，三位×两位=难题3x） */
    if (Math.random() < COLUMN_RATE) {
      const col = makeColumnQuestion();
      const three = col.type === 'columnMul3';
      return {
        id: ++uid, type: col.type, text: col.text, answer: col.answer,
        steps: col.steps, stepIdx: 0, isColumn: true, column: col.column,
        decimal: 0, note: null, hint: null,
        difficulty: three ? 'hard' : 'medium',
        difficultyName: three ? '难题' : '中等',
        multiplier: three ? 3 : 2,
      };
    }
    const diffKey = pickDifficulty();
    const diff = DIFFICULTIES[diffKey];
    const pool = diff.templates;
    /* 权重 = 固定薄弱清单 × 本局错题库自适应，封顶。
       固定清单随"连续答对次数"衰减：答对越多，提频越弱，连对 STREAK_MAX 次后回到 1x。
       一旦答错，连对清零、固定清单恢复满额，并叠加本局错题库提频。 */
    const weights = pool.map(p => {
      const base = activeBoost[p.type] || 1;
      const st = Math.min(streak[p.type] || 0, STREAK_MAX);
      const weak = 1 + (base - 1) * Math.pow(STREAK_DECAY, st);  // 连对消解固定清单
      const wrong = (errStats[p.type] && errStats[p.type].wrong) || 0;
      const dynamic = 1 + Math.min(3, wrong) * 0.8;              // 本局答错自适应，最高 3.4x
      return Math.min(WEAK_BOOST_CAP, weak * dynamic);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total, tpl = pool[0];
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { tpl = pool[i]; break; } }
    const q = tpl.make();
    const label = /[=?？]/.test(q.text) ? q.text : q.text + ' = ?';
    return {
      id: ++uid, type: tpl.type, text: label, answer: q.answer,
      decimal: q.decimal || 0, note: q.note || null, hint: q.hint || null,
      difficulty: diffKey, difficultyName: diff.name, multiplier: diff.multiplier,
    };
  }

  const approx = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9;

  /* 按题型核对“题干 ↔ 答案”，不只检查答案是不是数字。
     新增的五年级题型在这里都有对应的代数/几何验算，防止随机参数改坏公式。 */
  function verifyMath(q) {
    const t = q.text;
    let m;
    switch (q.type) {
      case 'eq1': m = t.match(/^x \+ (\d+) = (\d+)$/); return !!m && q.answer === +m[2] - +m[1];
      case 'eq2': m = t.match(/^x − (\d+) = (\d+)$/); return !!m && q.answer === +m[2] + +m[1];
      case 'eq3': m = t.match(/^(\d+)x = (\d+)$/); return !!m && q.answer === +m[2] / +m[1];
      case 'eq4': m = t.match(/^x ÷ (\d+) = (\d+)$/); return !!m && q.answer === +m[1] * +m[2];
      case 'eq5': m = t.match(/^(\d+)x \+ (\d+) = (\d+)$/); return !!m && q.answer === (+m[3] - +m[2]) / +m[1];
      case 'eq6': m = t.match(/^(\d+)x − (\d+) = (\d+)$/); return !!m && q.answer === (+m[3] + +m[2]) / +m[1];
      case 'eq7': m = t.match(/^\(x \+ (\d+)\) ÷ (\d+) = (\d+)$/); return !!m && q.answer === +m[2] * +m[3] - +m[1];
      case 'eq8': m = t.match(/^(\d+)\(x \+ (\d+)\) = (\d+)$/); return !!m && q.answer === +m[3] / +m[1] - +m[2];
      case 'equivFrac': m = t.match(/^(\d+)\/(\d+) = \( \)\/(\d+)$/); return !!m && q.answer === +m[1] * +m[3] / +m[2];
      case 'fracAddDec': case 'fracSubDec': case 'fracMulDec': case 'fracDivDec': {
        m = t.match(/^(\d+)\/(\d+) ([+−×÷]) (\d+)\/(\d+) = \?（填小数）$/);
        if (!m) return false;
        const a = +m[1] / +m[2], b = +m[4] / +m[5];
        const ops = { '+': (x, y) => x + y, '−': (x, y) => x - y, '×': (x, y) => x * y, '÷': (x, y) => x / y };
        return approx(q.answer, round2(ops[m[3]](a, b)));
      }
      case 'decAdd2': m = t.match(/^(\d+\.\d{2}) \+ (\d+\.\d{2}) = \?$/); return !!m && approx(q.answer, round2(+m[1] + +m[2]));
      case 'decSub2': m = t.match(/^(\d+\.\d{2}) − (\d+\.\d{2}) = \?$/); return !!m && approx(q.answer, round2(+m[1] - +m[2]));
      case 'decDiv2': m = t.match(/^(\d+\.\d{2}) ÷ (\d+) = \?$/); return !!m && approx(q.answer, round2(+m[1] / +m[2]));
      case 'mul3x1': m = t.match(/^(\d+) × (\d+) = \?$/); return !!m && q.answer === +m[1] * +m[2];
      case 'div2x1': m = t.match(/^(\d+) ÷ (\d+) = \?$/); return !!m && q.answer === +m[1] / +m[2];
      case 'mul2x2': m = t.match(/^(\d+) × (\d+) = \?$/); return !!m && q.answer === +m[1] * +m[2];
      case 'div3x1': m = t.match(/^(\d+) ÷ (\d+) = \?$/); return !!m && q.answer === +m[1] / +m[2];
      case 'gcd': m = t.match(/^(\d+) 和 (\d+) 的最大公因数是？$/); return !!m && q.answer === gcd(+m[1], +m[2]);
      case 'lcm': m = t.match(/^(\d+) 和 (\d+) 的最小公倍数是？$/); return !!m && q.answer === lcm(+m[1], +m[2]);
      case 'avg3': m = t.match(/^(\d+)、(\d+)、(\d+) 的平均数是？$/); return !!m && q.answer === (+m[1] + +m[2] + +m[3]) / 3;
      case 'squareArea': m = t.match(/^正方形边长 (\d+) 厘米，面积是？$/); return !!m && q.answer === +m[1] * +m[1];
      case 'rectArea': m = t.match(/^长方形长 (\d+) 厘米、宽 (\d+) 厘米，面积是？$/); return !!m && q.answer === +m[1] * +m[2];
      case 'triArea': m = t.match(/^三角形底 (\d+) 厘米、高 (\d+) 厘米，面积是？$/); return !!m && q.answer === +m[1] * +m[2] / 2;
      case 'paraArea': m = t.match(/^平行四边形底 (\d+) 厘米、高 (\d+) 厘米，面积是？$/); return !!m && q.answer === +m[1] * +m[2];
      case 'cuboidVol': m = t.match(/^长方体长 (\d+)、宽 (\d+)、高 (\d+) 厘米，体积是？$/); return !!m && q.answer === +m[1] * +m[2] * +m[3];
      case 'cuboidArea': m = t.match(/^长方体长 (\d+)、宽 (\d+)、高 (\d+) 厘米，表面积是？$/); return !!m && q.answer === 2 * (+m[1] * +m[2] + +m[1] * +m[3] + +m[2] * +m[3]);
      case 'primeFactor': m = t.match(/^(\d+) 的最小质因数是？$/); if (!m) return false; { const n = +m[1]; for (let p = 2; p * p <= n; p++) if (n % p === 0) return q.answer === p; return q.answer === n; }
      case 'chickenRabbit': m = t.match(/^鸡兔同笼，共 (\d+) 个头、(\d+) 条腿。兔有多少只？$/); return !!m && q.answer === (+m[2] - 2 * +m[1]) / 2;
      case 'unitConvert': {
        if ((m = t.match(/^([\d.]+) 平方千米 = ？公顷$/))) return approx(q.answer, round2(+m[1] * 100));
        if ((m = t.match(/^(\d+) 平方厘米 = ？平方分米$/))) return approx(q.answer, round2(+m[1] / 100));
        if ((m = t.match(/^(\d+) 平方米 (\d+) 平方分米 = ？平方米$/))) return approx(q.answer, round2(+m[1] + +m[2] / 100));
        if ((m = t.match(/^([\d.]+) 时 = ？分$/))) return approx(q.answer, round2(+m[1] * 60));
        if ((m = t.match(/^(\d+) 时 (\d+) 分 = ？时$/))) return approx(q.answer, round2(+m[1] + +m[2] / 60));
        return false;
      }
      case 'trapArea': m = t.match(/^梯形上底 (\d+) 厘米、下底 (\d+) 厘米、高 (\d+) 厘米，面积是？$/); return !!m && q.answer === (+m[1] + +m[2]) * +m[3] / 2;
      case 'triAreaRev': m = t.match(/^三角形面积 (\d+) 平方厘米、底 (\d+) 厘米，高是？$/); return !!m && approx(q.answer, +m[1] * 2 / +m[2]);
      case 'paraAreaRev': m = t.match(/^平行四边形面积 (\d+) 平方厘米、底 (\d+) 厘米，高是？$/); return !!m && approx(q.answer, +m[1] / +m[2]);
      case 'treePlant': {
        if ((m = t.match(/^公路长 (\d+) 米，每隔 (\d+) 米设一个垃圾桶（两端都设），共需几个？$/))) return q.answer === +m[1] / +m[2] + 1;
        if ((m = t.match(/^圆形花坛周长 (\d+) 米，每隔 (\d+) 米栽一棵树，共栽几棵？$/))) return q.answer === +m[1] / +m[2];
        if ((m = t.match(/^一根木头锯成 (\d+) 段，每锯一次要 (\d+) 分钟，锯完一共要几分钟？$/))) return q.answer === (+m[1] - 1) * +m[2];
        if ((m = t.match(/^大桥长 (\d+) 米，每隔 (\d+) 米装一盏路灯（两端都装），两侧共装几盏？$/))) return q.answer === 2 * (+m[1] / +m[2] + 1);
        return false;
      }
      case 'tieredFee': {
        if ((m = t.match(/^出租车 3 千米内 (\d+) 元，超过部分每千米 ([\d.]+) 元（不足 1 千米按 1 千米算），行驶 ([\d.]+) 千米应付多少元？$/))) return approx(q.answer, round2(+m[1] + Math.ceil(+m[3] - 3 - 1e-9) * +m[2]));
        if ((m = t.match(/^快递首重 1 千克 (\d+) 元，续重每千克 (\d+) 元（不足 1 千克按 1 千克算），寄 ([\d.]+) 千克应付多少元？$/))) return approx(q.answer, round2(+m[1] + (Math.ceil(+m[3] - 1e-9) - 1) * +m[2]));
        return false;
      }
      case 'ceilFloorDiv': {
        if ((m = t.match(/^([\d.]+) 千克蜂蜜，每瓶最多装 ([\d.]+) 千克，至少需要几个瓶子？$/))) return q.answer === ceilDiv(+m[1], +m[2]);
        if ((m = t.match(/^(\d+) 克糖，每个糖人要用 (\d+) 克，最多能捏几个？$/))) return q.answer === floorDiv(+m[1], +m[2]);
        if ((m = t.match(/^([\d.]+) 吨物资，每辆货车载重 ([\d.]+) 吨，至少需要几辆车？$/))) return q.answer === ceilDiv(+m[1], +m[2]);
        return false;
      }
      case 'loopDigit': {
        m = t.match(/^(\d+) ÷ (\d+) 的商是循环小数 0\.\d+…，小数点后第 (\d+) 个数字是？$/);
        if (!m) return false;
        const b = +m[2], n = +m[3];
        let rem = +m[1] % b, dg = 0;
        for (let i = 1; i <= n; i++) { rem *= 10; dg = Math.floor(rem / b); rem %= b; }
        return q.answer === dg;
      }
      case 'decApprox': {
        if ((m = t.match(/^([\d.]+) ÷ ([\d.]+) ≈ ？（保留两位小数）$/))) return approx(q.answer, round2(+m[1] / +m[2]));
        if ((m = t.match(/^([\d.]+) × ([\d.]+) 的积精确到百分位是？$/))) return approx(q.answer, round2(+m[1] * +m[2]));
        return false;
      }
      case 'eqMerge': {
        if ((m = t.match(/^([\d.]*)x \+ ([\d.]*)x = ([\d.]+)$/))) return approx(q.answer, +m[3] / ((+m[1] || 1) + (+m[2] || 1)));
        if ((m = t.match(/^([\d.]*)x − ([\d.]*)x = ([\d.]+)$/))) return approx(q.answer, +m[3] / ((+m[1] || 1) - (+m[2] || 1)));
        return false;
      }
      case 'decMulInt2': m = t.match(/^([\d.]+) × (\d+) = \?$/); return !!m && approx(q.answer, round2(+m[1] * +m[2]));
      default: return true;
    }
  }

  function validQuestion(q) {
    return !!q && typeof q.text === 'string' && q.text.trim() !== '' &&
      typeof q.answer === 'number' && isFinite(q.answer) && q.answer >= 0 && verifyMath(q);
  }

  function validGenerated(q) {
    if (!validQuestion(q)) return false;
    const expected = { easy: 1, medium: 2, hard: 3 };
    if (expected[q.difficulty] !== q.multiplier) return false;
    if (q.isColumn) {
      if (!q.column || !q.steps || q.steps.length !== 3 || q.stepIdx !== 0) return false;
      if (q.steps[0].answer + q.steps[1].answer * 10 !== q.steps[2].answer) return false;
      if (q.answer !== q.steps[2].answer) return false;
    }
    return true;
  }

  window.MathGen = {
    generate,
    correct() {
      const q = this._last;
      if (q) {
        (errStats[q.type] = errStats[q.type] || { wrong: 0, right: 0 }).right++;
        streak[q.type] = (streak[q.type] || 0) + 1;   // 连对累加 → 逐步消解该题型的固定提频
      }
      totalCorrect++;
    },
    wrong() {
      const q = this._last;
      if (q) {
        (errStats[q.type] = errStats[q.type] || { wrong: 0, right: 0 }).wrong++;
        streak[q.type] = 0;                            // 答错清零连对 → 固定提频恢复满额
      }
      totalWrong++;
    },
    leak() { totalWrong++; },
    setLast(q) { this._last = q; },
    setUser,                                    // 切换用户时选用其历史权重表
    boostInfo() { return { scope: boostScope, size: Object.keys(activeBoost).length }; },
    errorReport() {
      return Object.keys(errStats)
        .map(k => ({ type: k, name: TYPE_NAME[k] || k, ...errStats[k] }))
        .sort((a, b) => b.wrong - a.wrong);
    },
    reset() {
      totalCorrect = 0; totalWrong = 0;
      for (const k in errStats) delete errStats[k];
      for (const k in streak) delete streak[k];
    },
    selfTest(n) {
      const runs = Math.max(1, Math.floor(Number(n) || 1));
      let bad = 0, tested = 0;
      const fail = (where, q) => {
        bad++;
        if (bad <= 5) console.error('math self-test FAIL:', where, q);
      };
      /* 每种模板单独跑 runs 次，避免 pool 长度变化导致某些题型漏测。 */
      for (const key of DIFF_ORDER) {
        for (const tpl of DIFFICULTIES[key].templates) {
          for (let i = 0; i < runs; i++) {
            const q = tpl.make();
            tested++;
            if (!validQuestion(q)) fail(`${key}/${tpl.type}`, q);
          }
        }
      }
      /* 再走真实 generate() 通道，检查难度/倍率/竖式步骤等包装逻辑。 */
      for (let i = 0; i < runs * 20; i++) {
        const q = generate();
        tested++;
        if (!validGenerated(q)) fail('generate', q);
      }
      console.log(bad === 0 ? `math self-test PASS (${tested} 题)` : `math self-test FAIL: ${bad}/${tested}`);
      return bad === 0;
    },
  };
})();
