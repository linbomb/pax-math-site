/* ===== chestQuestions.js —— 宝箱题引擎（32 种题型，选择题） =====
 * 数学 / 科学 / 语文，中等/难题，4 选 1
 *
 * 题型：
 *   A. 两种怪物总 HP（中等）
 *   B. 射击后剩余 HP（中等）
 *   C. 剩余到达时间（中等）
 *   E. 总射击次数（难题）
 *   F. 平均速度（中等）
 *   H. 到达时间差（难题）
 *   I. 连击伤害（中等）
 *   J. 因数个数（难题）
 *   K. 魔法阵面积（中等，长方形面积）
 *   L. 城墙体积（中等，长方体体积）
 *   M. 折扣价（中等，百分数）
 *   N. 命中率（中等，百分数）
 *   O. 单位换算（中等，千米/米、分/秒、时/分）
 *   P. 经过时间（中等，时间计算）
 *   Q. 数列规律（难题，等差找规律）
 *   R. 逆推原数（难题，逆运算/方程）
 *   S1-S8. 科学（五、六年级，单选）
 *   C1-C8. 语文（五、六年级，单选）
 *
 * 对外接口：
 *   ChestGen.generate()  随机生成一道选择题
 */
(function () {
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  // 生成干扰项（围绕正确答案波动）
  function generateOptions(correct, min, max) {
    const options = new Set([correct]);
    let attempts = 0;
    while (options.size < 4 && attempts < 50) {
      const offset = ri(-Math.max(5, Math.floor(correct * 0.3)), Math.max(5, Math.floor(correct * 0.3)));
      const wrong = correct + offset;
      if (wrong >= min && wrong <= max && wrong !== correct) {
        options.add(wrong);
      }
      attempts++;
    }
    // 如果还不够 4 个，随机填充
    while (options.size < 4) {
      const r = ri(min, max);
      if (r !== correct) options.add(r);
    }
    return Array.from(options).sort(() => Math.random() - 0.5);
  }

  // ========== A. 两种怪物总 HP（中等） ==========
  function generateA() {
    const n1 = ri(2, 5);
    const h1 = ri(20, 80);
    const n2 = ri(2, 5);
    const h2 = ri(20, 80);

    const correct = n1 * h1 + n2 * h2;
    const options = generateOptions(correct, 50, 500);

    return {
      type: 'chestA',
      text: `${n1}只怪物 A(HP${h1})+${n2}只怪物 B(HP${h2})总 HP=?`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${n1}×${h1}=${n1*h1}，${n2}×${h2}=${n2*h2}，${n1*h1}+${n2*h2}=${correct}`,
    };
  }

  // ========== B. 射击后剩余 HP（中等） ==========
  function generateB() {
    const dmg = ri(20, 60);
    const maxHp = ri(100, 300);
    const shots = ri(2, 4);
    const totalDmg = dmg * shots;

    if (totalDmg >= maxHp) return generateB(); // 重新生成

    const correct = maxHp - totalDmg;
    const options = generateOptions(correct, 10, 200);

    return {
      type: 'chestB',
      text: `法师${dmg}伤害，怪物 HP${maxHp}，打${shots}发后剩多少 HP?`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${dmg}×${shots}=${totalDmg}，${maxHp}-${totalDmg}=${correct}`,
    };
  }

  // ========== C. 剩余到达时间（中等） ==========
  function generateC() {
    const distance = ri(200, 600);
    const speed = ri(15, 40);
    const maxElapsed = Math.floor(distance / speed) - 2;
    if (maxElapsed < 2) return generateC();

    const elapsed = ri(2, Math.min(8, maxElapsed));
    const remainDist = distance - speed * elapsed;
    const correct = Math.round(remainDist / speed);

    if (correct < 1) return generateC();

    const options = generateOptions(correct, 1, 30);

    return {
      type: 'chestC',
      text: `怪物距离${distance}米，速度${speed}米/秒，已走${elapsed}秒，还剩几秒？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${speed}×${elapsed}=${speed*elapsed}米，${distance}-${speed*elapsed}=${remainDist}米，${remainDist}÷${speed}=${correct}秒`,
    };
  }

  // ========== E. 总射击次数（难题） ==========
  function generateE() {
    const dmg = ri(30, 60);
    const count = ri(2, 3);
    const hpList = [];
    for (let i = 0; i < count; i++) {
      hpList.push(ri(50, 150));
    }

    let correct = 0;
    for (const hp of hpList) {
      correct += Math.ceil(hp / dmg);
    }

    const options = generateOptions(correct, 2, 15);

    return {
      type: 'chestE',
      text: `法师${dmg}伤害，${count}只怪物 HP 分别是${hpList.join(',')}，一共几发打死？`,
      answer: correct,
      options: options,
      difficulty: 'hard',
      hint: hpList.map(hp => {
        const s = Math.ceil(hp / dmg);
        return `${hp}÷${dmg}=${(hp/dmg).toFixed(1)}→${s}`;
      }).join('，') + `，共${correct}发`,
    };
  }

  // ========== F. 平均速度（中等） ==========
  function generateF() {
    const s1 = ri(10, 40);
    const s2 = ri(10, 40);
    const correct = Math.round((s1 + s2) / 2);
    const options = generateOptions(correct, 10, 40);

    return {
      type: 'chestF',
      text: `怪物 A 速度${s1}米/秒，怪物 B 速度${s2}米/秒，平均速度？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `(${s1}+${s2})÷2=${s1+s2}÷2=${correct}`,
    };
  }

  // ========== H. 到达时间差（难题） ==========
  function generateH() {
    const d1 = ri(200, 600);
    const s1 = ri(15, 40);
    const d2 = ri(200, 600);
    const s2 = ri(15, 40);

    const t1 = Math.round(d1 / s1);
    const t2 = Math.round(d2 / s2);
    const correct = Math.abs(t1 - t2);

    if (correct < 2) return generateH(); // 时间太接近

    const options = generateOptions(correct, 2, 30);

    return {
      type: 'chestH',
      text: `怪物 A 距离${d1}米速度${s1}，怪物 B 距离${d2}米速度${s2}，差几秒到达？`,
      answer: correct,
      options: options,
      difficulty: 'hard',
      hint: `A：${d1}÷${s1}=${t1}秒，B：${d2}÷${s2}=${t2}秒，差${Math.max(t1,t2)}-${Math.min(t1,t2)}=${correct}秒`,
    };
  }

  // ========== I. 连击伤害（中等） ==========
  function generateI() {
    const dmg = ri(40, 80);
    const combo = ri(2, 6);
    const bonusPercent = combo * 15;
    const correct = Math.round(dmg * (1 + combo * 0.15));
    const options = generateOptions(correct, 40, 150);

    return {
      type: 'chestI',
      text: `基础${dmg}伤害，连击${combo}次(+${bonusPercent}%)，实际伤害？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${dmg}×(1+${combo}×15%)=${dmg}×${(1+combo*0.15).toFixed(2)}=${correct}`,
    };
  }

  // ========== J. 因数个数（难题） ==========
  function generateJ() {
    const num = ri(6, 20);
    let correct = 0;
    const factors = [];
    for (let i = 1; i <= num; i++) {
      if (num % i === 0) {
        correct++;
        factors.push(i);
      }
    }

    const options = generateOptions(correct, 2, 10);

    return {
      type: 'chestJ',
      text: `${num}有几个因数？`,
      answer: correct,
      options: options,
      difficulty: 'hard',
      hint: `${num}的因数：${factors.join(',')}，共${correct}个`,
    };
  }

  // ========== K. 魔法阵面积（中等） ==========
  function generateK() {
    const w = ri(6, 20);
    const h = ri(4, 15);
    const correct = w * h;
    const options = generateOptions(correct, 10, 400);

    return {
      type: 'chestK',
      text: `魔法阵长${w}米宽${h}米，面积是？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${w}×${h}=${correct}（平方米）`,
    };
  }

  // ========== L. 城墙体积（中等） ==========
  function generateL() {
    const a = ri(2, 8);
    const b = ri(2, 6);
    const c = ri(3, 10);
    const correct = a * b * c;
    const options = generateOptions(correct, 10, 500);

    return {
      type: 'chestL',
      text: `城墙长${a}宽${b}高${c}，体积是？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${a}×${b}×${c}=${correct}`,
    };
  }

  // ========== M. 折扣价（中等） ==========
  function generateM() {
    const price = ri(2, 20) * 10;            // 20 ~ 200 金币
    const discount = ri(5, 9);               // 5 ~ 9 折
    const correct = (price / 10) * discount;
    const options = generateOptions(correct, 5, 250);

    return {
      type: 'chestM',
      text: `卷轴原价${price}金币，打${discount}折，现价是？`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${price}×0.${discount}=${correct}（金币）`,
    };
  }

  // ========== N. 命中率（中等） ==========
  function generateN() {
    const total = [10, 20, 25, 50][ri(0, 3)];
    const hit = ri(1, total - 1);
    const correct = Math.round(hit / total * 100);
    const options = generateOptions(correct, 2, 100);

    return {
      type: 'chestN',
      text: `打${total}发中${hit}发，命中率是？%`,
      answer: correct,
      options: options,
      difficulty: 'medium',
      hint: `${hit}÷${total}×100%=${correct}%`,
    };
  }

  // ========== O. 单位换算（中等） ==========
  function generateO() {
    const kind = ri(0, 2);
    let text, answer, hint;
    if (kind === 0) {
      const km = ri(4, 19) / 2;              // 2 ~ 9.5 千米
      answer = Math.round(km * 1000);
      text = `${km}千米=？米`;
      hint = `1千米=1000米，${km}×1000=${answer}`;
    } else if (kind === 1) {
      const m = ri(2, 9);
      answer = m * 60;
      text = `${m}分钟=？秒`;
      hint = `1分钟=60秒，${m}×60=${answer}`;
    } else {
      const h = ri(2, 5);
      answer = h * 60;
      text = `${h}小时=？分钟`;
      hint = `1小时=60分钟，${h}×60=${answer}`;
    }
    const options = generateOptions(answer, Math.max(1, Math.floor(answer * 0.5)), Math.ceil(answer * 1.5));

    return {
      type: 'chestO',
      text: text,
      answer: answer,
      options: options,
      difficulty: 'medium',
      hint: hint,
    };
  }

  // ========== P. 经过时间（中等） ==========
  function generateP() {
    const sh = ri(6, 19);
    const sm = ri(0, 11) * 5;
    const dur = ri(3, 30) * 5;               // 15 ~ 150 分钟
    const start = sh * 60 + sm;
    const end = start + dur;
    const eh = Math.floor(end / 60), em = end % 60;
    const fmt = (h, m) => h + ':' + String(m).padStart(2, '0');
    const options = generateOptions(dur, 5, 300);

    return {
      type: 'chestP',
      text: `${fmt(sh, sm)}出发，${fmt(eh, em)}到达，经过多少分？`,
      answer: dur,
      options: options,
      difficulty: 'medium',
      hint: `${fmt(sh, sm)} → ${fmt(eh, em)}，一共 ${dur} 分钟`,
    };
  }

  // ========== Q. 数列规律（难题） ==========
  function generateQ() {
    const a = ri(1, 12);
    const d = ri(2, 9);
    const list = [a, a + d, a + 2 * d, a + 3 * d];
    const correct = a + 4 * d;
    const options = generateOptions(correct, 1, 90);

    return {
      type: 'chestQ',
      text: `${list.join(', ')}，下一个是？`,
      answer: correct,
      options: options,
      difficulty: 'hard',
      hint: `每次 +${d}，${list[3]}+${d}=${correct}`,
    };
  }

  // ========== R. 逆推原数（难题） ==========
  function generateR() {
    const x = ri(2, 12);
    const mult = ri(2, 9);
    const add = ri(1, 20);
    const variant = ri(0, 1);
    let text, result, hint;
    if (variant === 0) {
      result = x * mult + add;
      text = `某数×${mult}+${add}=${result}，这个数是？`;
      hint = `(${result}-${add})÷${mult}=${x}`;
    } else {
      result = (x + add) * mult;
      text = `(某数+${add})×${mult}=${result}，这个数是？`;
      hint = `${result}÷${mult}=${x + add}，${x + add}-${add}=${x}`;
    }
    const options = generateOptions(x, 1, 40);

    return {
      type: 'chestR',
      text: text,
      answer: x,
      options: options,
      difficulty: 'hard',
      hint: hint,
    };
  }

  // ========== 科学与语文宝箱题（S1-S8 / C1-C8） ==========
  // 文字答案只用于判题；effectAnswer 提供原有效果所需的数值，避免 NaN。
  const contentQuestions = {
    S1: [
      {
        id: 'science-light-001', grade: 6, unit: '光', difficulty: 'medium',
        text: '【科学·六年级】光在同一种均匀介质中怎样传播？',
        options: ['沿直线传播', '沿曲线传播', '往返传播', '随机传播'], answer: '沿直线传播',
        hint: '影子的形成和小孔成像都说明光沿直线传播。',
      },
      {
        id: 'science-light-002', grade: 6, unit: '光', difficulty: 'medium',
        text: '【科学·六年级】平面镜成像时，像与物到镜面的距离有什么关系？',
        options: ['距离相等', '像的距离总是物的一半', '像的距离总是物的两倍', '没有规律'], answer: '距离相等',
        hint: '像与物关于镜面对称，所以到镜面的距离相等。',
      },
    ],
    S2: [
      {
        id: 'science-micro-001', grade: 5, unit: '微小世界', difficulty: 'medium',
        text: '【科学·五年级】放大镜的主要作用是什么？',
        options: ['让物体看起来更大', '让物体变得更重', '改变物体的温度', '让物体发出声音'], answer: '让物体看起来更大',
        hint: '放大镜是中间厚、边缘薄的透明透镜，能把物体的像放大。',
      },
      {
        id: 'science-micro-002', grade: 6, unit: '微小世界', difficulty: 'hard',
        text: '【科学·六年级】洋葱表皮适合直接放在显微镜下观察，主要因为它_____。',
        options: ['薄而透明', '厚而不透明', '能自己发光', '含有大量叶绿素'], answer: '薄而透明',
        hint: '显微镜需要光透过材料，薄而透明的洋葱表皮便于观察细胞。',
      },
    ],
    S3: [
      {
        id: 'science-seed-001', grade: 5, unit: '生物与环境', difficulty: 'medium',
        text: '【科学·五年级】种子萌发通常需要哪些外界条件？',
        options: ['适量的水、充足的空气和适宜的温度', '阳光、土壤和肥料', '只有水和阳光', '只有土壤和肥料'], answer: '适量的水、充足的空气和适宜的温度',
        hint: '种子萌发需要水、空气和适宜温度；多数种子萌发不需要阳光。',
      },
      {
        id: 'science-seed-002', grade: 5, unit: '生物与环境', difficulty: 'hard',
        text: '【科学·五年级】研究种子发芽是否需要水分时，两组实验应该怎样设计？',
        options: ['只有水分不同，其他条件相同', '水分和温度都不同', '所有条件都不同', '两组都不加水'], answer: '只有水分不同，其他条件相同',
        hint: '对比实验只改变研究的条件，才能判断结果是否由水分引起。',
      },
    ],
    S4: [
      {
        id: 'science-eco-001', grade: 5, unit: '生物与环境', difficulty: 'medium',
        text: '【科学·五年级】“草→兔→鹰”这条食物链中，生产者是谁？',
        options: ['草', '兔', '鹰', '阳光'], answer: '草',
        hint: '绿色植物能通过光合作用制造养分，是食物链中的生产者。',
      },
      {
        id: 'science-eco-002', grade: 6, unit: '生物的多样性', difficulty: 'hard',
        text: '【科学·六年级】生态系统中，细菌和真菌通常扮演什么角色？',
        options: ['分解者', '生产者', '初级消费者', '最高级消费者'], answer: '分解者',
        hint: '细菌和真菌分解遗体和排泄物，把物质归还环境。',
      },
    ],
    S5: [
      {
        id: 'science-force-001', grade: 5, unit: '运动和力', difficulty: 'medium',
        text: '【科学·五年级】在冰面上比在粗糙地面上更难推动同一物体，主要因为冰面_____。',
        options: ['摩擦力更小', '重力更小', '没有质量', '使物体惯性消失'], answer: '摩擦力更小',
        hint: '接触面越光滑，摩擦力通常越小。',
      },
      {
        id: 'science-force-002', grade: 5, unit: '工具与技术', difficulty: 'hard',
        text: '【科学·五年级】把重物沿斜面推上车，比直接抬上车省力，是因为_____。',
        options: ['斜面延长了移动距离', '斜面减小了物体的质量', '斜面消除了重力', '斜面让物体不受重力'], answer: '斜面延长了移动距离',
        hint: '斜面省力但费距离，不省功。',
      },
    ],
    S6: [
      {
        id: 'science-heat-001', grade: 5, unit: '热', difficulty: 'medium',
        text: '【科学·五年级】湿衣服晾在通风处更快变干，主要因为_____。',
        options: ['空气流动加快，促进蒸发', '通风使水的沸点降低', '风把水变成了油', '衣服不再含水'], answer: '空气流动加快，促进蒸发',
        hint: '液体表面空气流动越快，蒸发通常越快。',
      },
      {
        id: 'science-heat-002', grade: 5, unit: '热', difficulty: 'hard',
        text: '【科学·五年级】金属勺和木勺放在同一间房里，冬天摸金属勺感觉更冷，主要因为金属_____。',
        options: ['导热快', '温度一定更低', '不传热', '能制造冷量'], answer: '导热快',
        hint: '金属是热的良导体，能更快把手的热量传走。',
      },
    ],
    S7: [
      {
        id: 'science-earth-001', grade: 6, unit: '地球的运动', difficulty: 'medium',
        text: '【科学·六年级】地球上昼夜交替的主要原因是什么？',
        options: ['地球不停自转', '月球绕地球公转', '太阳每天绕地球转', '地球每天公转一圈'], answer: '地球不停自转',
        hint: '地球自转使各地依次朝向太阳和背向太阳。',
      },
      {
        id: 'science-earth-002', grade: 6, unit: '地球的运动', difficulty: 'hard',
        text: '【科学·六年级】一年中四季变化的主要原因是什么？',
        options: ['地轴倾斜且地球绕太阳公转', '地球每天自转一圈', '月球改变地球形状', '太阳每天大小不同'], answer: '地轴倾斜且地球绕太阳公转',
        hint: '地轴倾斜使同一地区一年中接受的阳光角度和时长发生变化。',
      },
    ],
    S8: [
      {
        id: 'science-change-001', grade: 6, unit: '物质的变化', difficulty: 'medium',
        text: '【科学·六年级】下列变化中，属于化学变化的是哪一个？',
        options: ['铁钉生锈', '冰融化成水', '玻璃破碎', '纸折成飞机'], answer: '铁钉生锈',
        hint: '生锈产生了新物质铁锈，属于化学变化。',
      },
      {
        id: 'science-change-002', grade: 6, unit: '物质的变化', difficulty: 'hard',
        text: '【科学·六年级】把白糖加热至焦黑并产生气味，这一变化属于_____。',
        options: ['化学变化', '物理变化', '只是形状改变', '状态改变'], answer: '化学变化',
        hint: '白糖焦化生成了新物质，不能靠简单逆转恢复原样。',
      },
    ],
    C1: [
      {
        id: 'chinese-polyphone-001', grade: 5, unit: '字音', difficulty: 'medium',
        text: '【语文·五年级】“长大”中的“长”正确读音是哪一个？',
        options: ['zhǎng', 'cháng', 'zhàng', 'chǎng'], answer: 'zhǎng',
        hint: '表示生长、成长时读 zhǎng；表示长度时读 cháng。',
      },
      {
        id: 'chinese-polyphone-002', grade: 6, unit: '字音', difficulty: 'hard',
        text: '【语文·六年级】“银行”中的“行”正确读音是哪一个？',
        options: ['háng', 'xíng', 'hàng', 'xín'], answer: 'háng',
        hint: '表示行业、商行时读 háng；表示行走时读 xíng。',
      },
      {
        id: 'chinese-polyphone-003', grade: 5, unit: '字音', difficulty: 'medium',
        text: '【语文·五年级】“默而识之”中的“识”正确读音是哪一个？',
        options: ['zhì', 'shí', 'zhī', 'zhǐ'], answer: 'zhì',
        hint: '“识”在这里同“志”，是记住的意思。',
      },
      {
        id: 'chinese-polyphone-004', grade: 6, unit: '字音', difficulty: 'hard',
        text: '【语文·六年级】“水浒传”中的“传”正确读音是哪一个？',
        options: ['zhuàn', 'chuán', 'zhuǎn', 'cuán'], answer: 'zhuàn',
        hint: '“传”表示传记、小说体裁时读 zhuàn，如《水浒传》。',
      },
      {
        id: 'chinese-polyphone-005', grade: 5, unit: '字音', difficulty: 'medium',
        text: '【语文·五年级】“强逼”中的“强”正确读音是哪一个？',
        options: ['qiǎng', 'qiáng', 'jiàng', 'qiāng'], answer: 'qiǎng',
        hint: '“强逼”的“强”是勉强、强迫的意思，读 qiǎng。',
      },
      {
        id: 'chinese-polyphone-006', grade: 6, unit: '字音', difficulty: 'hard',
        text: '【语文·六年级】“威吓”中的“吓”正确读音是哪一个？',
        options: ['hè', 'xià', 'hē', 'xiá'], answer: 'hè',
        hint: '“吓”表示恐吓、吓唬时读 hè，如“威吓”“恐吓”。',
      },
    ],
    C2: [
      {
        id: 'chinese-character-001', grade: 5, unit: '字形', difficulty: 'medium',
        text: '【语文·五年级】“辨”字最常用于下列哪个词？',
        options: ['分辨', '辫子', '辩论', '花瓣'], answer: '分辨',
        hint: '“分辨”表示区分、辨别；“辩论”的“辩”中间是言字旁。',
      },
      {
        id: 'chinese-character-002', grade: 6, unit: '字形', difficulty: 'hard',
        text: '【语文·六年级】“戴”字最常用于下列哪个词？',
        options: ['穿戴', '带路', '带领', '皮带'], answer: '穿戴',
        hint: '“戴”可表示把物品加在头、面、颈、胸等处，如戴帽子。',
      },
      {
        id: 'chinese-character-003', grade: 5, unit: '字形', difficulty: 'medium',
        text: '【语文·五年级】“完（ ）归赵”中应填的汉字是哪一个？',
        options: ['璧', '壁', '碧', '臂'], answer: '璧',
        hint: '“完璧归赵”的“璧”指古代玉器，所以是“玉”字底。',
      },
      {
        id: 'chinese-character-004', grade: 5, unit: '字形', difficulty: 'medium',
        text: '【语文·五年级】“应接不（ ）”中应填的汉字是哪一个？',
        options: ['暇', '瑕', '遐', '霞'], answer: '暇',
        hint: '“暇”指空闲；“应接不暇”形容景物太多，来不及观赏。',
      },
      {
        id: 'chinese-character-005', grade: 5, unit: '字形', difficulty: 'medium',
        text: '【语文·五年级】下列词语书写完全正确的是哪一个？',
        options: ['手疾眼快', '手急眼快', '手疾眼块', '手急眼块'], answer: '手疾眼快',
        hint: '“疾”有迅速的意思；“手疾眼快”形容动作迅速、眼光敏锐。',
      },
      {
        id: 'chinese-character-006', grade: 6, unit: '字形', difficulty: 'hard',
        text: '【语文·六年级】下列词语书写完全正确的是哪一个？',
        options: ['慈祥', '慈详', '磁祥', '慈样'], answer: '慈祥',
        hint: '“慈祥”形容和蔼安详，注意是“礻”旁不是“讠”旁。',
      },
    ],
    C3: [
      {
        id: 'chinese-collocation-001', grade: 5, unit: '词语搭配', difficulty: 'medium',
        text: '【语文·五年级】下列词语搭配最恰当的是哪一个？',
        options: ['遵守纪律', '提高纪律', '穿纪律', '吃纪律'], answer: '遵守纪律',
        hint: '“遵守”常与纪律、规则、制度搭配；穿衣一般用“穿”。',
      },
      {
        id: 'chinese-collocation-002', grade: 6, unit: '词语搭配', difficulty: 'hard',
        text: '【语文·六年级】下列词语搭配最恰当的是哪一个？',
        options: ['改进方法', '改进水平', '改进困难', '改革友谊'], answer: '改进方法',
        hint: '“改进”常与方法、技术、工作搭配，表示使原有事物有所进步。',
      },
      {
        id: 'chinese-collocation-003', grade: 5, unit: '词语搭配', difficulty: 'medium',
        text: '【语文·五年级】下列词语搭配最恰当的是哪一个？',
        options: ['发扬传统', '发表传统', '发动传统', '发现传统'], answer: '发扬传统',
        hint: '“发扬”常与作风、传统、精神等搭配。',
      },
      {
        id: 'chinese-collocation-004', grade: 5, unit: '词语理解', difficulty: 'medium',
        text: '【语文·五年级】“车水马龙”最恰当的意思是哪一个？',
        options: ['车马往来不断，热闹繁华', '街道冷清，行人稀少', '水流湍急，波涛汹涌', '车辆停放得整整齐齐'],
        answer: '车马往来不断，热闹繁华',
        hint: '车像流水，马像游龙，形容热闹繁华的景象。',
      },
      {
        id: 'chinese-collocation-005', grade: 5, unit: '词语理解', difficulty: 'medium',
        text: '【语文·五年级】“应接不暇”中“暇”的意思是哪一个？',
        options: ['空闲', '玉上的斑点', '遥远', '日光'], answer: '空闲',
        hint: '“暇”是空闲的意思，“应接不暇”指景物太多来不及观赏。',
      },
      {
        id: 'chinese-collocation-006', grade: 6, unit: '词语理解', difficulty: 'hard',
        text: '【语文·六年级】形容节日里的街道热闹非凡，最恰当的是哪一个词语？',
        options: ['车水马龙', '门可罗雀', '鸦雀无声', '一针见血'], answer: '车水马龙',
        hint: '“车水马龙”形容车马往来不绝、热闹繁华。',
      },
    ],
    C4: [
      {
        id: 'chinese-synonym-001', grade: 5, unit: '近义词反义词', difficulty: 'medium',
        text: '【语文·五年级】“美丽”最接近的近义词是哪一个？',
        options: ['漂亮', '丑陋', '危险', '安静'], answer: '漂亮',
        hint: '“美丽”和“漂亮”都表示好看，意思相近。',
      },
      {
        id: 'chinese-synonym-002', grade: 6, unit: '近义词反义词', difficulty: 'hard',
        text: '【语文·六年级】“谦虚”最恰当的反义词是哪一个？',
        options: ['骄傲', '认真', '勤奋', '诚实'], answer: '骄傲',
        hint: '“谦虚”与“骄傲”意思相反，但“骄傲”也有自豪的意思，需看语境。',
      },
      {
        id: 'chinese-synonym-003', grade: 5, unit: '近义词反义词', difficulty: 'medium',
        text: '【语文·五年级】“心旷神怡”最接近的近义词是哪一个？',
        options: ['神清气爽', '心烦意乱', '心惊肉跳', '心灰意冷'], answer: '神清气爽',
        hint: '“心旷神怡”和“神清气爽”都表示心情舒畅、精神愉快。',
      },
      {
        id: 'chinese-synonym-004', grade: 5, unit: '年龄称谓', difficulty: 'medium',
        text: '【语文·五年级】古代称女子十三四岁的年纪是什么？',
        options: ['豆蔻年华', '弱冠之年', '花甲之年', '古稀之年'], answer: '豆蔻年华',
        hint: '豆蔻年华指女子十三四岁；弱冠指男子二十岁，花甲六十岁，古稀七十岁。',
      },
      {
        id: 'chinese-synonym-005', grade: 5, unit: '歇后语', difficulty: 'medium',
        text: '【语文·五年级】“八仙过海——各显神通”的意思是什么？',
        options: ['各自施展本领，各显其能', '大家一起乘船过海', '互相推诿，不肯出力', '八个人一起做同一件事'],
        answer: '各自施展本领，各显其能',
        hint: '歇后语的意思通常在破折号后的部分。',
      },
      {
        id: 'chinese-synonym-006', grade: 6, unit: '歇后语', difficulty: 'hard',
        text: '【语文·六年级】“芝麻开花——节节高”常用来比喻什么？',
        options: ['生活或事业一天天变好', '芝麻长得又高又壮', '做事越来越马虎', '天气一天比一天热'],
        answer: '生活或事业一天天变好',
        hint: '芝麻从下往上开花，比喻生活、学业等越来越好。',
      },
    ],
    C5: [
      {
        id: 'chinese-poetry-001', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“床前明月光”的下一句是什么？',
        options: ['疑是地上霜', '低头思故乡', '举头望明月', '春眠不觉晓'], answer: '疑是地上霜',
        hint: '李白《静夜思》：床前明月光，疑是地上霜。',
      },
      {
        id: 'chinese-poetry-002', grade: 6, unit: '古诗词', difficulty: 'hard',
        text: '【语文·六年级】“不识庐山真面目”的下一句是什么？',
        options: ['只缘身在此山中', '柳暗花明又一村', '山重水复疑无路', '一行白鹭上青天'], answer: '只缘身在此山中',
        hint: '苏轼《题西林壁》：不识庐山真面目，只缘身在此山中。',
      },
      {
        id: 'chinese-poetry-003', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“王师北定中原日”的下一句是什么？',
        options: ['家祭无忘告乃翁', '但悲不见九州同', '死去元知万事空', '南望王师又一年'], answer: '家祭无忘告乃翁',
        hint: '陆游《示儿》：王师北定中原日，家祭无忘告乃翁。',
      },
      {
        id: 'chinese-poetry-004', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“问渠那得清如许”的下一句是什么？',
        options: ['为有源头活水来', '一日难再晨', '不拘一格降人才', '西湖歌舞几时休'], answer: '为有源头活水来',
        hint: '朱熹《观书有感（其一）》：问渠那得清如许？为有源头活水来。',
      },
      {
        id: 'chinese-poetry-005', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“明月松间照”的下一句是什么？',
        options: ['清泉石上流', '天气晚来秋', '竹喧归浣女', '随意春芳歇'], answer: '清泉石上流',
        hint: '王维《山居秋暝》：明月松间照，清泉石上流。',
      },
      {
        id: 'chinese-poetry-006', grade: 6, unit: '古诗词', difficulty: 'hard',
        text: '【语文·六年级】“黄沙百战穿金甲”的下一句是什么？',
        options: ['不破楼兰终不还', '南望王师又一年', '不教胡马度阴山', '青春作伴好还乡'], answer: '不破楼兰终不还',
        hint: '王昌龄《从军行》：黄沙百战穿金甲，不破楼兰终不还。',
      },
      {
        id: 'chinese-poetry-007', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“童孙未解供耕织”的下一句是什么？',
        options: ['也傍桑阴学种瓜', '村庄儿女各当家', '草满池塘水满陂', '子规声里雨如烟'], answer: '也傍桑阴学种瓜',
        hint: '范成大《四时田园杂兴》：童孙未解供耕织，也傍桑阴学种瓜。',
      },
      {
        id: 'chinese-poetry-008', grade: 5, unit: '古诗词', difficulty: 'medium',
        text: '【语文·五年级】“牧童归去横牛背”的下一句是什么？',
        options: ['短笛无腔信口吹', '敲成玉磬穿林响', '山衔落日浸寒漪', '童孙未解供耕织'], answer: '短笛无腔信口吹',
        hint: '雷震《村晚》：牧童归去横牛背，短笛无腔信口吹。',
      },
      {
        id: 'chinese-poetry-009', grade: 6, unit: '古诗词', difficulty: 'hard',
        text: '【语文·六年级】“谁言寸草心”的下一句是什么？',
        options: ['报得三春晖', '临行密密缝', '意恐迟迟归', '归来见天子'], answer: '报得三春晖',
        hint: '孟郊《游子吟》：谁言寸草心，报得三春晖。',
      },
      {
        id: 'chinese-poetry-010', grade: 6, unit: '古诗词', difficulty: 'hard',
        text: '【语文·六年级】“美哉我少年中国”的下一句是什么？',
        options: ['与天不老', '与国无疆', '干将发硎', '有作其芒'], answer: '与天不老',
        hint: '梁启超《少年中国说》：美哉我少年中国，与天不老！壮哉我中国少年，与国无疆！',
      },
    ],
    C6: [
      {
        id: 'chinese-idiom-001', grade: 5, unit: '成语', difficulty: 'medium',
        text: '【语文·五年级】“画蛇添足”最恰当的意思是哪一个？',
        options: ['做了多余的事，反而不好', '画画技术高超', '做事情非常仔细', '蛇的脚很好看'], answer: '做了多余的事，反而不好',
        hint: '蛇本来没有脚，多画脚反而弄巧成拙，比喻做多余的事反而不恰当。',
      },
      {
        id: 'chinese-idiom-002', grade: 6, unit: '成语', difficulty: 'hard',
        text: '【语文·六年级】“胸有成竹”最恰当的意思是哪一个？',
        options: ['做事前已有成熟的把握', '胸口长着一根竹子', '只会画竹子', '遇事十分慌张'], answer: '做事前已有成熟的把握',
        hint: '原指画竹前心中已有竹子的形象，后比喻做事之前已有通盘考虑。',
      },
      {
        id: 'chinese-idiom-003', grade: 5, unit: '成语', difficulty: 'medium',
        text: '【语文·五年级】“一针见血”最恰当的意思是哪一个？',
        options: ['说话直截了当，切中要害', '打针时流血很多', '针刺得又快又准', '做事非常细心'], answer: '说话直截了当，切中要害',
        hint: '“一针见血”比喻说话简短而能切中要害。',
      },
      {
        id: 'chinese-idiom-004', grade: 5, unit: '成语', difficulty: 'medium',
        text: '【语文·五年级】“黄发垂髫”指的是什么？',
        options: ['老人和小孩', '年轻人和中年人', '男人和女人', '城里人和乡下人'], answer: '老人和小孩',
        hint: '黄发指老人，垂髫指儿童。',
      },
      {
        id: 'chinese-idiom-005', grade: 5, unit: '日积月累', difficulty: 'medium',
        text: '【语文·五年级】“君子喻于义”的下一句是什么？',
        options: ['小人喻于利', '小人长戚戚', '小人反是', '小人喻于言'], answer: '小人喻于利',
        hint: '《论语》：君子喻于义，小人喻于利。',
      },
      {
        id: 'chinese-idiom-006', grade: 5, unit: '日积月累', difficulty: 'medium',
        text: '【语文·五年级】“由俭入奢易”的下一句是什么？',
        options: ['由奢入俭难', '由俭入奢难', '由奢入俭易', '戒奢以俭难'], answer: '由奢入俭难',
        hint: '司马光：由俭入奢易，由奢入俭难。',
      },
      {
        id: 'chinese-idiom-007', grade: 6, unit: '日积月累', difficulty: 'hard',
        text: '【语文·六年级】“莫等闲，白了少年头”的下一句是什么？',
        options: ['空悲切', '莫伤悲', '徒叹息', '空自怜'], answer: '空悲切',
        hint: '岳飞《满江红》：莫等闲，白了少年头，空悲切。',
      },
      {
        id: 'chinese-idiom-008', grade: 6, unit: '课文原句', difficulty: 'hard',
        text: '【语文·六年级】《杨氏之子》中，杨氏子回答“未闻孔雀是夫子家禽”应对的是哪一句？',
        options: ['此是君家果', '此是夫子家果', '此是孔家果', '此是君家禽'], answer: '此是君家果',
        hint: '孔君平指着杨梅说“此是君家果”，杨氏子应声而答。',
      },
    ],
    C7: [
      {
        id: 'chinese-rhetoric-001', grade: 5, unit: '修辞', difficulty: 'medium',
        text: '【语文·五年级】“月亮像一只小船挂在夜空中”用了什么修辞手法？',
        options: ['比喻', '拟人', '排比', '反问'], answer: '比喻',
        hint: '把月亮比作小船，有明确的比喻词“像”。',
      },
      {
        id: 'chinese-rhetoric-002', grade: 6, unit: '修辞', difficulty: 'hard',
        text: '【语文·六年级】“桃花、杏花、梨花，你不让我，我不让你，都开满了花赶趟儿”主要用了什么修辞手法？',
        options: ['拟人', '比喻', '夸张', '设问'], answer: '拟人',
        hint: '“你不让我，我不让你”把花儿当作人来写，是拟人。',
      },
      {
        id: 'chinese-rhetoric-003', grade: 5, unit: '修辞', difficulty: 'medium',
        text: '【语文·五年级】“危楼高百尺，手可摘星辰”主要用了什么修辞手法？',
        options: ['夸张', '比喻', '拟人', '排比'], answer: '夸张',
        hint: '“高百尺”“手可摘星辰”极言楼之高，是夸张。',
      },
      {
        id: 'chinese-rhetoric-004', grade: 5, unit: '修辞', difficulty: 'medium',
        text: '【语文·五年级】“这难道不是伟大的奇观吗？”用了什么修辞手法？',
        options: ['反问', '设问', '疑问', '祈使'], answer: '反问',
        hint: '用问句表达肯定的意思，不需要回答，是反问。',
      },
      {
        id: 'chinese-rhetoric-005', grade: 6, unit: '修辞', difficulty: 'hard',
        text: '【语文·六年级】“是谁创造了人类世界？是我们劳动群众。”用了什么修辞手法？',
        options: ['设问', '反问', '疑问', '排比'], answer: '设问',
        hint: '自问自答，是设问。',
      },
      {
        id: 'chinese-rhetoric-006', grade: 5, unit: '修辞', difficulty: 'medium',
        text: '【语文·五年级】“下课了，操场上有的同学在跳绳，有的同学在踢毽子，有的同学在打篮球。”用了什么修辞手法？',
        options: ['排比', '比喻', '拟人', '夸张'], answer: '排比',
        hint: '三个“有的同学……”结构相同、语气一致，是排比。',
      },
    ],
    C8: [
      {
        id: 'chinese-reading-001', grade: 5, unit: '短文理解', difficulty: 'medium',
        text: '【语文·五年级】“小明先把书放进书包，再检查文具是否带齐。”这句话主要写什么？',
        options: ['小明整理上学用品', '小明在图书馆看书', '小明购买新书包', '小明帮助同学扫地'], answer: '小明整理上学用品',
        hint: '放书和检查文具都属于整理上学用品。',
      },
      {
        id: 'chinese-reading-002', grade: 6, unit: '短文理解', difficulty: 'hard',
        text: '【语文·六年级】“虽然这次没有获奖，但他没有气馁，而是继续练习。”这说明他怎样？',
        options: ['遇到挫折仍能坚持', '遇到困难就放弃', '只在意奖励', '不愿参加练习'], answer: '遇到挫折仍能坚持',
        hint: '“没有气馁”“继续练习”体现了他不怕挫折、坚持努力。',
      },
      {
        id: 'chinese-reading-003', grade: 5, unit: '名著', difficulty: 'medium',
        text: '【语文·五年级】孙悟空的武器是什么？',
        options: ['如意金箍棒', '九齿钉耙', '降妖宝杖', '方天画戟'], answer: '如意金箍棒',
        hint: '金箍棒原是大禹治水的定海神针。',
      },
      {
        id: 'chinese-reading-004', grade: 5, unit: '名著', difficulty: 'medium',
        text: '【语文·五年级】《西游记》中，唐僧收了孙悟空之后，接着收的徒弟是谁？',
        options: ['白龙马', '猪八戒', '沙僧', '牛魔王'], answer: '白龙马',
        hint: '收徒顺序：孙悟空（五行山）→ 白龙马（鹰愁涧）→ 猪八戒（高老庄）→ 沙僧（流沙河）。',
      },
      {
        id: 'chinese-reading-005', grade: 5, unit: '名著', difficulty: 'medium',
        text: '【语文·五年级】“倒拔垂杨柳”的是《水浒传》中的哪位人物？',
        options: ['鲁智深', '武松', '李逵', '林冲'], answer: '鲁智深',
        hint: '鲁智深在大相国寺菜园倒拔垂杨柳，力大无穷。',
      },
      {
        id: 'chinese-reading-006', grade: 5, unit: '民间故事', difficulty: 'medium',
        text: '【语文·五年级】下列民间故事中，男女主人公最后化蝶的是哪一个？',
        options: ['梁山伯与祝英台', '牛郎织女', '孟姜女哭长城', '白蛇传'], answer: '梁山伯与祝英台',
        hint: '梁祝化蝶是《梁山伯与祝英台》的结局。',
      },
      {
        id: 'chinese-reading-007', grade: 5, unit: '文学常识', difficulty: 'medium',
        text: '【语文·五年级】“三顾茅庐”的故事出自哪部古典名著？',
        options: ['《三国演义》', '《水浒传》', '《西游记》', '《红楼梦》'], answer: '《三国演义》',
        hint: '刘备三顾茅庐请诸葛亮出山，出自《三国演义》。',
      },
      {
        id: 'chinese-reading-008', grade: 6, unit: '短文理解', difficulty: 'hard',
        text: '【语文·六年级】“他宁可自己多走几步，也要把方便留给别人。”这句话说明他怎样？',
        options: ['处处为他人着想', '做事犹豫不决', '走路特别慢', '不喜欢走大路'], answer: '处处为他人着想',
        hint: '“宁可……也要……”体现他先人后己、为他人着想。',
      },
    ],
  };

  const contentEffects = {
    S1: 'chestK', S2: 'chestM', S3: 'chestN', S4: 'chestP',
    S5: 'chestQ', S6: 'chestF', S7: 'chestI', S8: 'chestC',
    C1: 'chestK', C2: 'chestM', C3: 'chestN', C4: 'chestP',
    C5: 'chestK', C6: 'chestM', C7: 'chestN', C8: 'chestP',
  };
  const effectAnswers = {
    S1: 80, S2: 60, S3: 100, S4: 100, S5: 100, S6: 100, S7: 100, S8: 80,
    C1: 80, C2: 60, C3: 100, C4: 100, C5: 80, C6: 60, C7: 100, C8: 100,
  };

  function generateContent(kind) {
    const list = contentQuestions[kind];
    const q = list[ri(0, list.length - 1)];
    return Object.assign({}, q, {
      type: 'chest' + kind,
      options: q.options.slice().sort(() => Math.random() - 0.5),
      effectType: contentEffects[kind],
      effectAnswer: effectAnswers[kind],
    });
  }

  // ========== 统一接口：随机生成一道选择题 ==========
  function generate() {
    const generators = [
      generateA,
      generateB,
      generateC,
      generateE,
      generateF,
      generateH,
      generateI,
      generateJ,
      generateK,
      generateL,
      generateM,
      generateN,
      generateO,
      generateP,
      generateQ,
      generateR,
      generateS1, generateS2, generateS3, generateS4,
      generateS5, generateS6, generateS7, generateS8,
      generateC1, generateC2, generateC3, generateC4,
      generateC5, generateC6, generateC7, generateC8,
    ];

    // 随机打乱顺序，尝试生成
    const shuffled = generators.sort(() => Math.random() - 0.5);
    for (const gen of shuffled) {
      const q = gen();
      if (q) return q;
    }

    return null;
  }

  function generateS1() { return generateContent('S1'); }
  function generateS2() { return generateContent('S2'); }
  function generateS3() { return generateContent('S3'); }
  function generateS4() { return generateContent('S4'); }
  function generateS5() { return generateContent('S5'); }
  function generateS6() { return generateContent('S6'); }
  function generateS7() { return generateContent('S7'); }
  function generateS8() { return generateContent('S8'); }
  function generateC1() { return generateContent('C1'); }
  function generateC2() { return generateContent('C2'); }
  function generateC3() { return generateContent('C3'); }
  function generateC4() { return generateContent('C4'); }
  function generateC5() { return generateContent('C5'); }
  function generateC6() { return generateContent('C6'); }
  function generateC7() { return generateContent('C7'); }
  function generateC8() { return generateContent('C8'); }

  window.ChestGen = {
    generate,
    generateS1,
    generateS2,
    generateS3,
    generateS4,
    generateS5,
    generateS6,
    generateS7,
    generateS8,
    generateC1,
    generateC2,
    generateC3,
    generateC4,
    generateC5,
    generateC6,
    generateC7,
    generateC8,
    generateA,
    generateB,
    generateC,
    generateE,
    generateF,
    generateH,
    generateI,
    generateJ,
    generateK,
    generateL,
    generateM,
    generateN,
    generateO,
    generateP,
    generateQ,
    generateR,
  };
})();
