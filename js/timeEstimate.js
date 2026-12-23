/* ===== timeEstimate.js —— 答题耗时估算引擎 =====
 * 核心机制：根据题目特征估算答题时间
 *
 * 估算公式：总时间 = 读题 + 计算 + 输入
 *
 * 读题时间：固定 0.5 秒
 * 计算时间：步骤数 × (数字位数系数 × 运算类型系数)
 * 输入时间：答案位数 × 0.4 秒 + 小数点 0.3 秒
 *
 * 对外接口：
 *   TimeEstimate.estimate(question)  返回 {total, read, calc, input}
 *   TimeEstimate.multiplier(question) 返回倍率（基于基准时间 2.5 秒）
 *   TimeEstimate.isBattleSuitable(question) 是否适合战斗（≤10 秒）
 */
(function () {
  const BASE_TIME = 2.5;
  const BATTLE_LIMIT = 10;
  const READ_TIME = 0.5;

  // 数字位数系数（每步基础时间）
  const DIGIT_COEFF = {1: 1.0, 2: 2.0, 3: 3.0};

  // 运算类型系数
  const OP_COEFF = {'+': 1.0, '-': 1.3, '×': 2.0, '÷': 1.5};

  // 题型特征库
  const TYPE_FEATURES = {
    // 简单档
    add20: {steps: 1, maxDigit: 1, op: '+'},
    sub20: {steps: 1, maxDigit: 2, op: '-'},
    mulTab: {steps: 1, maxDigit: 1, op: '×'},
    divTab: {steps: 1, maxDigit: 2, op: '÷'},
    add100: {steps: 1, maxDigit: 2, op: '+'},
    sub100: {steps: 1, maxDigit: 2, op: '-'},
    decMul10: {steps: 1, maxDigit: 2, op: '×'},
    decMul100: {steps: 1, maxDigit: 2, op: '×'},
    decDiv10: {steps: 1, maxDigit: 2, op: '÷'},
    decDiv100: {steps: 1, maxDigit: 2, op: '÷'},

    // 中等档
    add3num: {steps: 2, maxDigit: 2, op: '+'},
    sub3num: {steps: 2, maxDigit: 2, op: '-'},
    mulAdd: {steps: 2, maxDigit: 1, op: '×'},
    mulSub: {steps: 2, maxDigit: 2, op: '×'},
    divAdd: {steps: 2, maxDigit: 2, op: '÷'},
    addSub3: {steps: 2, maxDigit: 2, op: '+'},
    bracket: {steps: 2, maxDigit: 1, op: '×'},
    mix3num: {steps: 2, maxDigit: 1, op: '×'},
    mixDivMul: {steps: 2, maxDigit: 2, op: '÷'},
    near100: {steps: 1, maxDigit: 2, op: '+'},
    reverse: {steps: 1, maxDigit: 1, op: '÷'},
    reverse2: {steps: 1, maxDigit: 2, op: '×'},
    decAdd1: {steps: 2, maxDigit: 2, op: '+'},
    decSub1: {steps: 2, maxDigit: 2, op: '-'},
    decMulInt: {steps: 2, maxDigit: 2, op: '×'},
    decDivInt: {steps: 2, maxDigit: 2, op: '÷'},

    // 难题档
    smart25: {steps: 1, maxDigit: 2, op: '×'},
    smart99: {steps: 1, maxDigit: 2, op: '×'},
    smart25x4: {steps: 1, maxDigit: 2, op: '×'},
    mul101: {steps: 1, maxDigit: 3, op: '×'},
    mul11: {steps: 1, maxDigit: 2, op: '×'},
    mul5: {steps: 1, maxDigit: 2, op: '×'},
    mul15: {steps: 2, maxDigit: 2, op: '×'},
    div25: {steps: 1, maxDigit: 3, op: '÷'},
    div5: {steps: 1, maxDigit: 2, op: '÷'},
    near98: {steps: 1, maxDigit: 2, op: '+'},
    sub99: {steps: 1, maxDigit: 3, op: '-'},
    bracket3: {steps: 2, maxDigit: 1, op: '×'},
    chain3: {steps: 2, maxDigit: 1, op: '×'},
    mix3step: {steps: 3, maxDigit: 1, op: '×'},
    reverse3: {steps: 2, maxDigit: 1, op: '-'},
    decMoney: {steps: 2, maxDigit: 2, op: '+'},
    distAdd: {steps: 3, maxDigit: 2, op: '×'},
    distSub: {steps: 3, maxDigit: 2, op: '×'},
    chainSub: {steps: 2, maxDigit: 3, op: '-'},
    chainDiv: {steps: 2, maxDigit: 3, op: '÷'},
    decDivDec: {steps: 2, maxDigit: 2, op: '÷'},
    decMul2: {steps: 3, maxDigit: 2, op: '×'},
    decMix: {steps: 2, maxDigit: 2, op: '×'},
    mul2x1: {steps: 2, maxDigit: 2, op: '×'},
    div1: {steps: 1, maxDigit: 2, op: '÷'},
    div2x1: {steps: 1, maxDigit: 3, op: '÷'},
    mul3x1: {steps: 1, maxDigit: 3, op: '×'},
    decAdd2: {steps: 2, maxDigit: 2, op: '+'},
    decSub2: {steps: 2, maxDigit: 2, op: '-'},
    gcd: {steps: 3, maxDigit: 2, op: '÷'},
    avg3: {steps: 2, maxDigit: 2, op: '÷'},
    squareArea: {steps: 1, maxDigit: 2, op: '×'},
    rectArea: {steps: 1, maxDigit: 2, op: '×'},
    mul2x2: {steps: 2, maxDigit: 2, op: '×'},
    div3x1: {steps: 1, maxDigit: 3, op: '÷'},
    decDiv2: {steps: 2, maxDigit: 2, op: '÷'},
    eq1: {steps: 1, maxDigit: 2, op: '-'},
    eq2: {steps: 1, maxDigit: 2, op: '+'},
    eq3: {steps: 1, maxDigit: 2, op: '÷'},
    eq4: {steps: 1, maxDigit: 2, op: '×'},
    equivFrac: {steps: 1, maxDigit: 2, op: '×'},
    triArea: {steps: 2, maxDigit: 2, op: '×'},
    paraArea: {steps: 1, maxDigit: 2, op: '×'},
    fracAddDec: {steps: 3, maxDigit: 1, op: '+'},
    fracMulDec: {steps: 3, maxDigit: 1, op: '×'},
    eq5: {steps: 2, maxDigit: 2, op: '×'},
    eq6: {steps: 2, maxDigit: 2, op: '×'},
    eq7: {steps: 2, maxDigit: 2, op: '÷'},
    eq8: {steps: 2, maxDigit: 2, op: '×'},
    fracSubDec: {steps: 3, maxDigit: 1, op: '-'},
    fracDivDec: {steps: 3, maxDigit: 1, op: '÷'},
    chickenRabbit: {steps: 3, maxDigit: 2, op: '÷'},
    cuboidVol: {steps: 3, maxDigit: 1, op: '×'},
    cuboidArea: {steps: 3, maxDigit: 1, op: '×'},
    primeFactor: {steps: 3, maxDigit: 2, op: '÷'},
    lcm: {steps: 3, maxDigit: 2, op: '×'},
    unitConvert: {steps: 1, maxDigit: 2, op: '+'},
    trapArea: {steps: 2, maxDigit: 2, op: '×'},
    triAreaRev: {steps: 2, maxDigit: 2, op: '÷'},
    paraAreaRev: {steps: 1, maxDigit: 2, op: '÷'},
    treePlant: {steps: 2, maxDigit: 2, op: '÷'},
    tieredFee: {steps: 3, maxDigit: 2, op: '×'},
    ceilFloorDiv: {steps: 2, maxDigit: 2, op: '÷'},
    loopDigit: {steps: 3, maxDigit: 2, op: '÷'},
    decApprox: {steps: 2, maxDigit: 2, op: '÷'},
    eqMerge: {steps: 2, maxDigit: 2, op: '÷'},
    decMulInt2: {steps: 2, maxDigit: 2, op: '×'},
  };

  function inputTime(answer) {
    const str = String(answer);
    const digits = str.replace(/[^0-9]/g, '').length;
    const hasDecimal = str.includes('.') ? 0.3 : 0;
    return digits * 0.4 + hasDecimal;
  }

  function estimate(question) {
    const f = TYPE_FEATURES[question.type];
    if (!f) {
      return {total: 5.0, read: READ_TIME, calc: 4.0, input: 0.7, steps: 1};
    }

    const digitCoeff = DIGIT_COEFF[f.maxDigit] || 2.0;
    const opCoeff = OP_COEFF[f.op] || 1.5;
    const calcTime = f.steps * digitCoeff * opCoeff;
    const inTime = inputTime(question.answer);

    return {
      total: READ_TIME + calcTime + inTime,
      read: READ_TIME,
      calc: calcTime,
      input: inTime,
      steps: f.steps,
    };
  }

  function multiplier(question) {
    const est = estimate(question);
    const raw = est.total / BASE_TIME;
    // 5 档离散化：1x/2x/3x/4x/5x
    if (raw <= 1.5) return 1;
    if (raw <= 2.5) return 2;
    if (raw <= 3.5) return 3;
    if (raw <= 4.5) return 4;
    return 5;
  }

  function isBattleSuitable(question) {
    return estimate(question).total <= BATTLE_LIMIT;
  }

  window.TimeEstimate = {estimate, multiplier, isBattleSuitable, BASE_TIME, BATTLE_LIMIT, TYPE_FEATURES};
})();
