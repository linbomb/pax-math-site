/* ===== sprites.js —— 程序化绘制 sprite + 离屏缓存 ===== */
(function () {
  const SIZE = 128;
  const cache = {}; // key -> offscreen canvas

  function createOffscreen(drawFn) {
    const c = document.createElement('canvas');
    c.width = SIZE; c.height = SIZE;
    const g = c.getContext('2d');
    g.translate(SIZE / 2, SIZE / 2);
    drawFn(g);
    return c;
  }

  /* ========== 敌人绘制函数 ========== */

  function drawRabbit(g) {
    // 身体
    const bodyG = g.createRadialGradient(0, 8, 5, 0, 8, 38);
    bodyG.addColorStop(0, '#f0f8ff'); bodyG.addColorStop(1, '#a8d4e6');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 8, 28, 32, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#4a8fa8'; g.lineWidth = 2.5; g.stroke();
    // 耳朵
    g.fillStyle = '#d4eef8';
    g.beginPath(); g.ellipse(-10, -38, 7, 22, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(10, -38, 7, 22, 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
    // 内耳
    g.fillStyle = '#ffb0c0';
    g.beginPath(); g.ellipse(-10, -36, 4, 14, -0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(10, -36, 4, 14, 0.2, 0, Math.PI * 2); g.fill();
    // 眼睛
    g.fillStyle = '#ff3344';
    g.beginPath(); g.arc(-9, 2, 5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(9, 2, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-7, 0, 2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(11, 0, 2, 0, Math.PI * 2); g.fill();
    // 鼻子
    g.fillStyle = '#ff8099'; g.beginPath();
    g.moveTo(0, 10); g.lineTo(-3, 14); g.lineTo(3, 14); g.fill();
    // 腮红
    g.fillStyle = 'rgba(255,150,180,0.35)';
    g.beginPath(); g.ellipse(-18, 12, 6, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(18, 12, 6, 4, 0, 0, Math.PI * 2); g.fill();
  }

  function drawTurtle(g) {
    // 壳
    const shellG = g.createRadialGradient(0, 0, 5, 0, 0, 42);
    shellG.addColorStop(0, '#5a8a3c'); shellG.addColorStop(0.7, '#2d5a1e'); shellG.addColorStop(1, '#1a3d12');
    g.fillStyle = shellG;
    g.beginPath(); g.ellipse(0, 0, 38, 36, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8b6914'; g.lineWidth = 3; g.stroke();
    // 壳纹路
    g.strokeStyle = 'rgba(139,105,20,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-18, -20); g.lineTo(-18, 20); g.stroke();
    g.beginPath(); g.moveTo(18, -20); g.lineTo(18, 20); g.stroke();
    g.beginPath(); g.moveTo(-30, 0); g.lineTo(30, 0); g.stroke();
    // 金色板甲装饰
    g.fillStyle = 'rgba(255,200,60,0.4)';
    g.beginPath(); g.ellipse(0, -12, 12, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-18, 5, 8, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(18, 5, 8, 6, 0, 0, Math.PI * 2); g.fill();
    // 头
    const headG = g.createRadialGradient(0, -40, 2, 0, -40, 14);
    headG.addColorStop(0, '#8fc96a'); headG.addColorStop(1, '#4a7a2e');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -40, 12, 10, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2d5a1e'; g.lineWidth = 2; g.stroke();
    // 眼睛
    g.fillStyle = '#222';
    g.beginPath(); g.arc(-4, -42, 3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(4, -42, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-3, -43, 1.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(5, -43, 1.2, 0, Math.PI * 2); g.fill();
    // 脚
    g.fillStyle = '#5a8a3c';
    g.beginPath(); g.ellipse(-28, 28, 10, 7, -0.3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(28, 28, 10, 7, 0.3, 0, Math.PI * 2); g.fill();
  }

  function drawGoblin(g) {
    // 身体
    const bodyG = g.createRadialGradient(0, 10, 5, 0, 10, 32);
    bodyG.addColorStop(0, '#7bc558'); bodyG.addColorStop(1, '#3d7a28');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 10, 24, 28, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2a5518'; g.lineWidth = 2.5; g.stroke();
    // 耳朵
    g.fillStyle = '#6ab84a'; g.strokeStyle = '#2a5518'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-22, -12); g.lineTo(-42, -28); g.lineTo(-20, -2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(22, -12); g.lineTo(42, -28); g.lineTo(20, -2); g.fill(); g.stroke();
    // 眼睛
    g.fillStyle = '#ffdd00';
    g.beginPath(); g.ellipse(-8, -2, 5, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(8, -2, 5, 4, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111';
    g.beginPath(); g.arc(-8, -2, 2.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(8, -2, 2.5, 0, Math.PI * 2); g.fill();
    // 大嘴
    g.fillStyle = '#cc4422';
    g.beginPath(); g.ellipse(0, 14, 14, 8, 0, 0, Math.PI); g.fill();
    g.strokeStyle = '#2a5518'; g.lineWidth = 2; g.stroke();
    // 牙齿
    g.fillStyle = '#fff';
    for (let i = -8; i <= 8; i += 5) {
      g.beginPath(); g.moveTo(i - 2, 14); g.lineTo(i, 19); g.lineTo(i + 2, 14); g.fill();
    }
    // 衣服 (破背心)
    g.fillStyle = '#8b6914';
    g.beginPath(); g.moveTo(-16, 8); g.lineTo(16, 8); g.lineTo(12, 36); g.lineTo(-12, 36); g.fill();
    g.fillStyle = '#6b4e0a';
    g.beginPath(); g.moveTo(-16, 8); g.lineTo(16, 8); g.lineTo(14, 16); g.lineTo(-14, 16); g.fill();
  }

  function drawGhost(g) {
    // 半透明身体
    g.globalAlpha = 0.85;
    const bodyG = g.createRadialGradient(0, -5, 8, 0, 0, 42);
    bodyG.addColorStop(0, '#e8f4ff'); bodyG.addColorStop(0.6, '#a8d4f0'); bodyG.addColorStop(1, 'rgba(120,180,220,0.3)');
    g.fillStyle = bodyG;
    g.beginPath();
    g.moveTo(-30, 10); g.quadraticCurveTo(-32, -25, 0, -35);
    g.quadraticCurveTo(32, -25, 30, 10);
    // 波浪底边
    g.quadraticCurveTo(24, 20, 20, 30); g.quadraticCurveTo(16, 20, 10, 30);
    g.quadraticCurveTo(6, 20, 0, 30); g.quadraticCurveTo(-6, 20, -10, 30);
    g.quadraticCurveTo(-16, 20, -20, 30); g.quadraticCurveTo(-26, 20, -30, 10);
    g.fill();
    g.strokeStyle = 'rgba(100,180,230,0.6)'; g.lineWidth = 2; g.stroke();
    // 发光眼睛
    g.globalAlpha = 1;
    g.shadowColor = '#9b59b6'; g.shadowBlur = 10;
    g.fillStyle = '#7b2fbe';
    g.beginPath(); g.ellipse(-10, -10, 6, 7, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(10, -10, 6, 7, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#e8d0ff';
    g.beginPath(); g.arc(-8, -12, 2.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(12, -12, 2.5, 0, Math.PI * 2); g.fill();
    // 嘴巴
    g.fillStyle = 'rgba(80,30,100,0.5)';
    g.beginPath(); g.ellipse(0, 6, 8, 5, 0, 0, Math.PI * 2); g.fill();
    // 数学符号漂浮
    g.font = 'bold 14px sans-serif'; g.fillStyle = 'rgba(200,160,255,0.7)';
    g.fillText('+', -20, -28); g.fillText('×', 18, -32); g.fillText('−', 5, -38);
  }

  function drawSlime(g) {
    // 果冻身体
    const slimeG = g.createRadialGradient(-5, -5, 5, 0, 5, 36);
    slimeG.addColorStop(0, '#88ff88'); slimeG.addColorStop(0.5, '#44cc66'); slimeG.addColorStop(1, '#228844');
    g.fillStyle = slimeG;
    g.beginPath();
    g.moveTo(-32, 16); g.quadraticCurveTo(-34, -10, 0, -24);
    g.quadraticCurveTo(34, -10, 32, 16);
    g.quadraticCurveTo(20, 28, 0, 28);
    g.quadraticCurveTo(-20, 28, -32, 16);
    g.fill();
    g.strokeStyle = '#1a6633'; g.lineWidth = 2; g.stroke();
    // 高光
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.ellipse(-10, -12, 8, 5, -0.4, 0, Math.PI * 2); g.fill();
    // 眼睛
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(-8, 2, 7, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(10, 2, 7, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222';
    g.beginPath(); g.arc(-7, 4, 4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(11, 4, 4, 0, Math.PI * 2); g.fill();
    // 小嘴
    g.strokeStyle = '#1a6633'; g.lineWidth = 2;
    g.beginPath(); g.arc(1, 14, 6, 0.2, Math.PI - 0.2); g.stroke();
  }

  function drawBoss(g) {
    // 龙身
    const bodyG = g.createRadialGradient(0, 10, 10, 0, 10, 50);
    bodyG.addColorStop(0, '#ff6644'); bodyG.addColorStop(0.6, '#cc2200'); bodyG.addColorStop(1, '#661100');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 10, 36, 40, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8b1a00'; g.lineWidth = 3; g.stroke();
    // 腹部
    g.fillStyle = '#ffcc44';
    g.beginPath(); g.ellipse(0, 20, 20, 24, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#cc9922'; g.lineWidth = 1.5; g.stroke();
    // 翅膀
    g.fillStyle = 'rgba(180,30,0,0.7)'; g.strokeStyle = '#8b1a00'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-30, -5); g.lineTo(-55, -30); g.lineTo(-45, -5); g.lineTo(-55, 10); g.lineTo(-30, 8); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(30, -5); g.lineTo(55, -30); g.lineTo(45, -5); g.lineTo(55, 10); g.lineTo(30, 8); g.fill(); g.stroke();
    // 头
    const headG = g.createRadialGradient(0, -32, 4, 0, -32, 20);
    headG.addColorStop(0, '#ff8866'); headG.addColorStop(1, '#cc2200');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -32, 18, 14, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8b1a00'; g.lineWidth = 2; g.stroke();
    // 角
    g.fillStyle = '#ffd700';
    g.beginPath(); g.moveTo(-10, -42); g.lineTo(-16, -58); g.lineTo(-6, -46); g.fill();
    g.beginPath(); g.moveTo(10, -42); g.lineTo(16, -58); g.lineTo(6, -46); g.fill();
    // 发光眼
    g.shadowColor = '#ff0'; g.shadowBlur = 8;
    g.fillStyle = '#ffee00';
    g.beginPath(); g.ellipse(-7, -34, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(7, -34, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#111';
    g.beginPath(); g.ellipse(-7, -34, 2, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(7, -34, 2, 4, 0, 0, Math.PI * 2); g.fill();
    // 嘴 (火龙气息)
    g.fillStyle = '#ff4400';
    g.beginPath(); g.ellipse(0, -24, 8, 4, 0, 0, Math.PI); g.fill();
    g.fillStyle = 'rgba(255,200,0,0.5)';
    g.beginPath(); g.ellipse(0, -20, 5, 3, 0, 0, Math.PI * 2); g.fill();
  }

  function drawBossGolem(g) {
    // 岩石身体
    const bodyG = g.createLinearGradient(-30, -20, 30, 40);
    bodyG.addColorStop(0, '#a0978a'); bodyG.addColorStop(0.5, '#7a7060'); bodyG.addColorStop(1, '#5a5045');
    g.fillStyle = bodyG;
    g.beginPath(); g.moveTo(-32, 30); g.lineTo(-36, -10); g.lineTo(-24, -30);
    g.lineTo(24, -30); g.lineTo(36, -10); g.lineTo(32, 30); g.closePath(); g.fill();
    g.strokeStyle = '#3a3025'; g.lineWidth = 3; g.stroke();
    // 裂纹
    g.strokeStyle = '#4a4035'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-20, -20); g.lineTo(-8, 0); g.lineTo(-16, 20); g.stroke();
    g.beginPath(); g.moveTo(15, -15); g.lineTo(10, 5); g.lineTo(18, 25); g.stroke();
    // 发光眼睛
    g.shadowColor = '#ffaa00'; g.shadowBlur = 12;
    g.fillStyle = '#ffcc33';
    g.beginPath(); g.ellipse(-12, -12, 6, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(12, -12, 6, 4, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    // 石臂
    g.fillStyle = '#6a6055'; g.strokeStyle = '#3a3025'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-36, -5); g.lineTo(-50, 10); g.lineTo(-46, 22); g.lineTo(-32, 15); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(36, -5); g.lineTo(50, 10); g.lineTo(46, 22); g.lineTo(32, 15); g.fill(); g.stroke();
    // 护甲金纹
    g.strokeStyle = '#daa520'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-18, -28); g.lineTo(0, -22); g.lineTo(18, -28); g.stroke();
    g.beginPath(); g.moveTo(-14, 8); g.lineTo(0, 14); g.lineTo(14, 8); g.stroke();
  }

  function drawBossPhoenix(g) {
    // 火焰光晕
    g.shadowColor = '#ff6600'; g.shadowBlur = 20;
    // 身体
    const bodyG = g.createRadialGradient(0, 5, 5, 0, 5, 35);
    bodyG.addColorStop(0, '#ffee00'); bodyG.addColorStop(0.4, '#ff8800'); bodyG.addColorStop(1, '#cc2200');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 5, 26, 30, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    // 翅膀（火焰状）
    g.fillStyle = '#ff4400';
    g.beginPath(); g.moveTo(-22, -5); g.lineTo(-48, -28); g.lineTo(-38, -8); g.lineTo(-52, 5); g.lineTo(-22, 5); g.fill();
    g.beginPath(); g.moveTo(22, -5); g.lineTo(48, -28); g.lineTo(38, -8); g.lineTo(52, 5); g.lineTo(22, 5); g.fill();
    // 翼尖亮色
    g.fillStyle = '#ffaa00';
    g.beginPath(); g.moveTo(-22, -5); g.lineTo(-40, -22); g.lineTo(-34, -8); g.lineTo(-22, 0); g.fill();
    g.beginPath(); g.moveTo(22, -5); g.lineTo(40, -22); g.lineTo(34, -8); g.lineTo(22, 0); g.fill();
    // 头
    const headG = g.createRadialGradient(0, -28, 3, 0, -28, 16);
    headG.addColorStop(0, '#fff5cc'); headG.addColorStop(1, '#ff8800');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -28, 14, 12, 0, 0, Math.PI * 2); g.fill();
    // 凤冠
    g.fillStyle = '#ff2200';
    g.beginPath(); g.moveTo(-4, -40); g.lineTo(0, -54); g.lineTo(4, -40); g.fill();
    g.beginPath(); g.moveTo(-10, -38); g.lineTo(-8, -48); g.lineTo(-4, -38); g.fill();
    g.beginPath(); g.moveTo(10, -38); g.lineTo(8, -48); g.lineTo(4, -38); g.fill();
    // 眼睛
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-5, -30, 3.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(5, -30, 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#110';
    g.beginPath(); g.arc(-5, -30, 2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(5, -30, 2, 0, Math.PI * 2); g.fill();
    // 尾羽
    g.strokeStyle = '#ff6600'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-8, 32); g.quadraticCurveTo(-20, 50, -12, 58); g.stroke();
    g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(0, 54, 6, 60); g.stroke();
    g.beginPath(); g.moveTo(8, 32); g.quadraticCurveTo(20, 50, 12, 58); g.stroke();
  }

  function drawBossWitch(g) {
    // 暗紫斗篷
    const cloakG = g.createRadialGradient(0, 10, 8, 0, 10, 42);
    cloakG.addColorStop(0, '#6a2c8a'); cloakG.addColorStop(0.7, '#3d1a5c'); cloakG.addColorStop(1, '#1a0a2e');
    g.fillStyle = cloakG;
    g.beginPath();
    g.moveTo(-28, -15); g.lineTo(-34, 35); g.quadraticCurveTo(0, 42, 34, 35);
    g.lineTo(28, -15); g.quadraticCurveTo(0, -22, -28, -15);
    g.fill();
    g.strokeStyle = '#2a0e40'; g.lineWidth = 2; g.stroke();
    // 脸
    const faceG = g.createRadialGradient(0, -18, 3, 0, -18, 14);
    faceG.addColorStop(0, '#c8b8d8'); faceG.addColorStop(1, '#8a7a9a');
    g.fillStyle = faceG;
    g.beginPath(); g.ellipse(0, -18, 13, 12, 0, 0, Math.PI * 2); g.fill();
    // 尖帽
    g.fillStyle = '#2a0e40';
    g.beginPath(); g.moveTo(-16, -24); g.lineTo(0, -58); g.lineTo(16, -24); g.closePath(); g.fill();
    g.strokeStyle = '#6a2c8a'; g.lineWidth = 2; g.stroke();
    // 帽檐
    g.fillStyle = '#3d1a5c';
    g.beginPath(); g.ellipse(0, -24, 20, 5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6a2c8a'; g.lineWidth = 1.5; g.stroke();
    // 发光眼
    g.shadowColor = '#cc44ff'; g.shadowBlur = 10;
    g.fillStyle = '#dd66ff';
    g.beginPath(); g.ellipse(-5, -20, 3, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(5, -20, 3, 4, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    // 魔杖
    g.strokeStyle = '#8b6914'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(24, 0); g.lineTo(42, -28); g.stroke();
    // 魔杖顶端星星
    g.shadowColor = '#ffcc00'; g.shadowBlur = 8;
    g.fillStyle = '#ffdd44';
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
      const r = i % 2 === 0 ? 8 : 4;
      g[i === 0 ? 'moveTo' : 'lineTo'](42 + Math.cos(a) * r, -28 + Math.sin(a) * r);
      const a2 = a + Math.PI / 5;
      g.lineTo(42 + Math.cos(a2) * 4, -28 + Math.sin(a2) * 4);
    }
    g.closePath(); g.fill();
    g.shadowBlur = 0;
    // 暗能量粒子
    g.fillStyle = 'rgba(180,80,255,0.5)';
    g.beginPath(); g.arc(-20, -30, 3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(16, -38, 2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(-10, 28, 2.5, 0, Math.PI * 2); g.fill();
  }

  function drawBossKraken(g) {
    // 触手身体
    const bodyG = g.createRadialGradient(0, 0, 10, 0, 0, 40);
    bodyG.addColorStop(0, '#4a7a9a'); bodyG.addColorStop(0.6, '#2a5a7a'); bodyG.addColorStop(1, '#1a3a5a');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, -5, 32, 28, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0a2a4a'; g.lineWidth = 3; g.stroke();
    // 触手
    g.strokeStyle = '#2a5a7a'; g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI + Math.PI * 0.1;
      const x1 = Math.cos(angle) * 28, y1 = Math.sin(angle) * 24 + 5;
      const x2 = Math.cos(angle) * 45, y2 = Math.sin(angle) * 40 + 10;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x1 + 10, y1 + 15, x2, y2); g.stroke();
    }
    // 吸盘
    g.fillStyle = '#6a9aba';
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI + Math.PI * 0.1;
      const x = Math.cos(angle) * 38, y = Math.sin(angle) * 32 + 8;
      g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
    // 眼睛
    g.shadowColor = '#00ffff'; g.shadowBlur = 10;
    g.fillStyle = '#00ddff';
    g.beginPath(); g.ellipse(-10, -8, 6, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(10, -8, 6, 8, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#001a33';
    g.beginPath(); g.ellipse(-10, -8, 3, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(10, -8, 3, 6, 0, 0, Math.PI * 2); g.fill();
    // 嘴
    g.fillStyle = '#1a3a5a';
    g.beginPath(); g.ellipse(0, 8, 8, 5, 0, 0, Math.PI); g.fill();
  }

  function drawBossSpider(g) {
    // 腹部
    const abdG = g.createRadialGradient(0, 10, 8, 0, 10, 30);
    abdG.addColorStop(0, '#6a2a8a'); abdG.addColorStop(0.7, '#4a1a6a'); abdG.addColorStop(1, '#2a0a4a');
    g.fillStyle = abdG;
    g.beginPath(); g.ellipse(0, 12, 26, 28, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a0a2a'; g.lineWidth = 2; g.stroke();
    // 腹部花纹
    g.fillStyle = '#8a3aaa';
    g.beginPath(); g.ellipse(-8, 8, 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(8, 8, 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(0, 18, 6, 5, 0, 0, Math.PI * 2); g.fill();
    // 头胸部
    const headG = g.createRadialGradient(0, -15, 4, 0, -15, 16);
    headG.addColorStop(0, '#7a3a9a'); headG.addColorStop(1, '#4a1a6a');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -15, 14, 12, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a0a2a'; g.lineWidth = 2; g.stroke();
    // 8只眼睛
    g.fillStyle = '#ff0044';
    const eyePositions = [[-6,-18],[-2,-20],[2,-20],[6,-18],[-4,-14],[4,-14],[-2,-12],[2,-12]];
    for (const [ex, ey] of eyePositions) {
      g.beginPath(); g.arc(ex, ey, 2, 0, Math.PI * 2); g.fill();
    }
    // 毒牙
    g.fillStyle = '#ffdd00';
    g.beginPath(); g.moveTo(-4, -8); g.lineTo(-6, -2); g.lineTo(-2, -4); g.fill();
    g.beginPath(); g.moveTo(4, -8); g.lineTo(6, -2); g.lineTo(2, -4); g.fill();
    // 8条腿
    g.strokeStyle = '#4a1a6a'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 0.8 + Math.PI * 0.1;
      const x1 = Math.cos(angle) * 22, y1 = Math.sin(angle) * 18 + 5;
      const x2 = Math.cos(angle) * 42, y2 = Math.sin(angle) * 35 + 10;
      const x3 = Math.cos(angle) * 50, y3 = Math.sin(angle) * 45 + 15;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.stroke();
      g.beginPath(); g.moveTo(-x1, y1); g.lineTo(-x2, y2); g.lineTo(-x3, y3); g.stroke();
    }
  }

  function drawBossWolf(g) {
    // 身体
    const bodyG = g.createRadialGradient(0, 5, 8, 0, 5, 35);
    bodyG.addColorStop(0, '#4a4a5a'); bodyG.addColorStop(0.6, '#2a2a3a'); bodyG.addColorStop(1, '#1a1a2a');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 5, 30, 26, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0a0a1a'; g.lineWidth = 2; g.stroke();
    // 暗影能量
    g.shadowColor = '#8844ff'; g.shadowBlur = 15;
    g.strokeStyle = 'rgba(136,68,255,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 5, 32, 0, Math.PI * 2); g.stroke();
    g.shadowBlur = 0;
    // 头
    const headG = g.createRadialGradient(0, -22, 4, 0, -22, 18);
    headG.addColorStop(0, '#5a5a6a'); headG.addColorStop(1, '#2a2a3a');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -22, 16, 14, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0a0a1a'; g.lineWidth = 2; g.stroke();
    // 耳朵
    g.fillStyle = '#3a3a4a';
    g.beginPath(); g.moveTo(-12, -32); g.lineTo(-16, -44); g.lineTo(-8, -36); g.fill();
    g.beginPath(); g.moveTo(12, -32); g.lineTo(16, -44); g.lineTo(8, -36); g.fill();
    // 发光眼
    g.shadowColor = '#ff0044'; g.shadowBlur = 8;
    g.fillStyle = '#ff2244';
    g.beginPath(); g.ellipse(-6, -24, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(6, -24, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-5, -25, 1.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(7, -25, 1.5, 0, Math.PI * 2); g.fill();
    // 嘴
    g.fillStyle = '#1a1a2a';
    g.beginPath(); g.ellipse(0, -14, 8, 4, 0, 0, Math.PI); g.fill();
    // 牙齿
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(-4, -14); g.lineTo(-3, -10); g.lineTo(-2, -14); g.fill();
    g.beginPath(); g.moveTo(4, -14); g.lineTo(3, -10); g.lineTo(2, -14); g.fill();
    // 尾巴
    g.strokeStyle = '#2a2a3a'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, 28); g.quadraticCurveTo(20, 35, 30, 25); g.stroke();
  }

  function drawBossScorpion(g) {
    // 身体
    const bodyG = g.createRadialGradient(0, 5, 8, 0, 5, 32);
    bodyG.addColorStop(0, '#d4a44a'); bodyG.addColorStop(0.6, '#a47a2a'); bodyG.addColorStop(1, '#7a5a1a');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 5, 28, 24, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5a3a0a'; g.lineWidth = 2; g.stroke();
    // 甲壳纹理
    g.strokeStyle = 'rgba(90,58,10,0.5)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-20, -5); g.lineTo(20, -5); g.stroke();
    g.beginPath(); g.moveTo(-22, 5); g.lineTo(22, 5); g.stroke();
    g.beginPath(); g.moveTo(-18, 15); g.lineTo(18, 15); g.stroke();
    // 头
    const headG = g.createRadialGradient(0, -18, 3, 0, -18, 14);
    headG.addColorStop(0, '#e4b45a'); headG.addColorStop(1, '#a47a2a');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -18, 12, 10, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5a3a0a'; g.lineWidth = 2; g.stroke();
    // 眼睛
    g.fillStyle = '#ff0000';
    g.beginPath(); g.arc(-4, -20, 3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(4, -20, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-3, -21, 1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(5, -21, 1, 0, Math.PI * 2); g.fill();
    // 钳子
    g.fillStyle = '#a47a2a'; g.strokeStyle = '#5a3a0a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-28, 0); g.lineTo(-42, -8); g.lineTo(-48, -4); g.lineTo(-44, 4); g.lineTo(-28, 8); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(28, 0); g.lineTo(42, -8); g.lineTo(48, -4); g.lineTo(44, 4); g.lineTo(28, 8); g.fill(); g.stroke();
    // 尾巴
    g.strokeStyle = '#a47a2a'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(0, 28); g.quadraticCurveTo(0, 45, -10, 50); g.stroke();
    // 毒刺
    g.fillStyle = '#ff4444';
    g.beginPath(); g.moveTo(-10, 50); g.lineTo(-14, 56); g.lineTo(-6, 54); g.fill();
    // 腿
    g.strokeStyle = '#7a5a1a'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const y = -5 + i * 8;
      g.beginPath(); g.moveTo(-28, y); g.lineTo(-38, y + 4); g.stroke();
      g.beginPath(); g.moveTo(28, y); g.lineTo(38, y + 4); g.stroke();
    }
  }

  function drawBossHydra(g) {
    // 主体
    const bodyG = g.createRadialGradient(0, 15, 10, 0, 15, 35);
    bodyG.addColorStop(0, '#4a8a4a'); bodyG.addColorStop(0.6, '#2a6a2a'); bodyG.addColorStop(1, '#1a4a1a');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 15, 30, 28, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0a2a0a'; g.lineWidth = 2; g.stroke();
    // 鳞片纹理
    g.fillStyle = 'rgba(10,42,10,0.3)';
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const x = Math.cos(angle) * 20, y = Math.sin(angle) * 18 + 15;
      g.beginPath(); g.ellipse(x, y, 4, 6, angle, 0, Math.PI * 2); g.fill();
    }
    // 9个头
    const headPositions = [
      [-25, -20], [-15, -28], [-5, -32], [5, -32], [15, -28], [25, -20],
      [-20, -10], [0, -15], [20, -10]
    ];
    for (const [hx, hy] of headPositions) {
      // 脖子
      g.strokeStyle = '#2a6a2a'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(hx * 0.5, hy + 20); g.lineTo(hx, hy); g.stroke();
      // 头
      const headG = g.createRadialGradient(hx, hy, 2, hx, hy, 10);
      headG.addColorStop(0, '#5a9a5a'); headG.addColorStop(1, '#2a6a2a');
      g.fillStyle = headG;
      g.beginPath(); g.ellipse(hx, hy, 9, 7, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#0a2a0a'; g.lineWidth = 1.5; g.stroke();
      // 眼睛
      g.fillStyle = '#ffdd00';
      g.beginPath(); g.arc(hx - 3, hy - 2, 2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(hx + 3, hy - 2, 2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111';
      g.beginPath(); g.arc(hx - 3, hy - 2, 1, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(hx + 3, hy - 2, 1, 0, Math.PI * 2); g.fill();
    }
  }

  function drawBossDemon(g) {
    // 暗能量光环
    g.shadowColor = '#ff0044'; g.shadowBlur = 25;
    // 身体
    const bodyG = g.createRadialGradient(0, 5, 10, 0, 5, 38);
    bodyG.addColorStop(0, '#8a2a4a'); bodyG.addColorStop(0.6, '#5a1a3a'); bodyG.addColorStop(1, '#2a0a1a');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 5, 32, 36, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = '#1a0a0a'; g.lineWidth = 3; g.stroke();
    // 翅膀
    g.fillStyle = 'rgba(42,10,26,0.8)';
    g.beginPath(); g.moveTo(-28, -5); g.lineTo(-52, -32); g.lineTo(-48, -8); g.lineTo(-56, 12); g.lineTo(-28, 8); g.fill();
    g.beginPath(); g.moveTo(28, -5); g.lineTo(52, -32); g.lineTo(48, -8); g.lineTo(56, 12); g.lineTo(28, 8); g.fill();
    g.strokeStyle = '#5a1a3a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-28, -5); g.lineTo(-52, -32); g.lineTo(-48, -8); g.lineTo(-56, 12); g.lineTo(-28, 8); g.stroke();
    g.beginPath(); g.moveTo(28, -5); g.lineTo(52, -32); g.lineTo(48, -8); g.lineTo(56, 12); g.lineTo(28, 8); g.stroke();
    // 头
    const headG = g.createRadialGradient(0, -28, 4, 0, -28, 18);
    headG.addColorStop(0, '#aa3a5a'); headG.addColorStop(1, '#5a1a3a');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -28, 16, 14, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a0a0a'; g.lineWidth = 2; g.stroke();
    // 角
    g.fillStyle = '#222';
    g.beginPath(); g.moveTo(-10, -38); g.lineTo(-14, -56); g.lineTo(-6, -42); g.fill();
    g.beginPath(); g.moveTo(10, -38); g.lineTo(14, -56); g.lineTo(6, -42); g.fill();
    // 发光眼
    g.shadowColor = '#ff0044'; g.shadowBlur = 12;
    g.fillStyle = '#ff2244';
    g.beginPath(); g.ellipse(-6, -30, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(6, -30, 4, 5, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-5, -31, 1.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(7, -31, 1.5, 0, Math.PI * 2); g.fill();
    // 嘴
    g.fillStyle = '#1a0a0a';
    g.beginPath(); g.ellipse(0, -20, 10, 5, 0, 0, Math.PI); g.fill();
    // 牙齿
    g.fillStyle = '#fff';
    for (let i = -6; i <= 6; i += 4) {
      g.beginPath(); g.moveTo(i - 1, -20); g.lineTo(i, -16); g.lineTo(i + 1, -20); g.fill();
    }
    // 尾巴
    g.strokeStyle = '#5a1a3a'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 38); g.quadraticCurveTo(25, 48, 35, 38); g.stroke();
    // 尾尖
    g.fillStyle = '#ff2244';
    g.beginPath(); g.moveTo(35, 38); g.lineTo(40, 34); g.lineTo(38, 42); g.fill();
  }

  function drawBossAncientDragon(g) {
    // 神圣光环
    g.shadowColor = '#ffd700'; g.shadowBlur = 30;
    // 身体
    const bodyG = g.createRadialGradient(0, 10, 12, 0, 10, 45);
    bodyG.addColorStop(0, '#ffd700'); bodyG.addColorStop(0.4, '#ff8800'); bodyG.addColorStop(0.8, '#cc2200'); bodyG.addColorStop(1, '#661100');
    g.fillStyle = bodyG;
    g.beginPath(); g.ellipse(0, 10, 38, 42, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = '#8b1a00'; g.lineWidth = 3; g.stroke();
    // 腹部
    g.fillStyle = '#ffee88';
    g.beginPath(); g.ellipse(0, 22, 22, 26, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#daa520'; g.lineWidth = 1.5; g.stroke();
    // 鳞片纹理
    g.strokeStyle = 'rgba(218,165,32,0.4)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = 10 + i * 6;
      g.beginPath(); g.moveTo(-18, y); g.lineTo(18, y); g.stroke();
    }
    // 翅膀（更大更华丽）
    g.fillStyle = 'rgba(255,136,0,0.7)'; g.strokeStyle = '#8b1a00'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-32, -5); g.lineTo(-62, -35); g.lineTo(-52, -5); g.lineTo(-65, 15); g.lineTo(-32, 8); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(32, -5); g.lineTo(62, -35); g.lineTo(52, -5); g.lineTo(65, 15); g.lineTo(32, 8); g.fill(); g.stroke();
    // 翼尖金色
    g.fillStyle = '#ffd700';
    g.beginPath(); g.moveTo(-32, -5); g.lineTo(-55, -28); g.lineTo(-48, -5); g.lineTo(-32, 0); g.fill();
    g.beginPath(); g.moveTo(32, -5); g.lineTo(55, -28); g.lineTo(48, -5); g.lineTo(32, 0); g.fill();
    // 头
    const headG = g.createRadialGradient(0, -35, 5, 0, -35, 22);
    headG.addColorStop(0, '#ffdd66'); headG.addColorStop(0.6, '#ff8800'); headG.addColorStop(1, '#cc2200');
    g.fillStyle = headG;
    g.beginPath(); g.ellipse(0, -35, 20, 16, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8b1a00'; g.lineWidth = 2; g.stroke();
    // 角（金色）
    g.fillStyle = '#ffd700';
    g.beginPath(); g.moveTo(-12, -46); g.lineTo(-18, -66); g.lineTo(-8, -50); g.fill();
    g.beginPath(); g.moveTo(12, -46); g.lineTo(18, -66); g.lineTo(8, -50); g.fill();
    g.strokeStyle = '#daa520'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-12, -46); g.lineTo(-18, -66); g.lineTo(-8, -50); g.stroke();
    g.beginPath(); g.moveTo(12, -46); g.lineTo(18, -66); g.lineTo(8, -50); g.stroke();
    // 发光眼（更亮）
    g.shadowColor = '#ffd700'; g.shadowBlur = 15;
    g.fillStyle = '#ffee00';
    g.beginPath(); g.ellipse(-8, -38, 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(8, -38, 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#111';
    g.beginPath(); g.ellipse(-8, -38, 2.5, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(8, -38, 2.5, 5, 0, 0, Math.PI * 2); g.fill();
    // 嘴（龙息）
    g.fillStyle = '#ff4400';
    g.beginPath(); g.ellipse(0, -26, 10, 5, 0, 0, Math.PI); g.fill();
    g.fillStyle = 'rgba(255,220,0,0.6)';
    g.beginPath(); g.ellipse(0, -22, 6, 3, 0, 0, Math.PI * 2); g.fill();
    // 尾巴
    g.strokeStyle = '#cc2200'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(0, 48); g.quadraticCurveTo(30, 58, 45, 48); g.stroke();
    // 尾尖火焰
    g.fillStyle = '#ffd700';
    g.beginPath(); g.moveTo(45, 48); g.lineTo(52, 42); g.lineTo(50, 52); g.fill();
  }

  /* ========== 场景物件 ========== */

  function drawPortal(g) {
    // 外圈发光
    g.shadowColor = '#9b59b6'; g.shadowBlur = 18;
    const ringG = g.createRadialGradient(0, 0, 20, 0, 0, 40);
    ringG.addColorStop(0, 'rgba(155,89,182,0.8)'); ringG.addColorStop(1, 'rgba(155,89,182,0)');
    g.fillStyle = ringG;
    g.beginPath(); g.arc(0, 0, 42, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    // 旋涡
    g.strokeStyle = '#c39ef0'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      g.quadraticCurveTo(Math.cos(a + 0.8) * 25, Math.sin(a + 0.8) * 25, Math.cos(a + 1.5) * 35, Math.sin(a + 1.5) * 35);
      g.stroke();
    }
    // 内核
    const coreG = g.createRadialGradient(0, 0, 2, 0, 0, 16);
    coreG.addColorStop(0, '#fff'); coreG.addColorStop(0.5, '#c084fc'); coreG.addColorStop(1, 'rgba(100,50,180,0.5)');
    g.fillStyle = coreG;
    g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill();
  }

  function drawTree(g) {
    // 树干
    g.fillStyle = '#6b4226';
    g.fillRect(-5, 12, 10, 24);
    // 树冠 (三层三角)
    const greens = ['#2d8a3e', '#38a34a', '#4abd5c'];
    for (let i = 0; i < 3; i++) {
      g.fillStyle = greens[i];
      g.beginPath();
      const w = 28 - i * 6, y = 12 - i * 14;
      g.moveTo(0, y - 22); g.lineTo(-w, y); g.lineTo(w, y); g.closePath(); g.fill();
      g.strokeStyle = '#1a5c28'; g.lineWidth = 1.5; g.stroke();
    }
  }

  function drawBush(g) {
    const bushG = g.createRadialGradient(0, 0, 5, 0, 0, 28);
    bushG.addColorStop(0, '#66cc66'); bushG.addColorStop(1, '#2d7a2d');
    g.fillStyle = bushG;
    g.beginPath(); g.ellipse(-12, 4, 16, 14, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(12, 4, 16, 14, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(0, -6, 18, 16, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a5c28'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(0, 0, 26, 18, 0, 0, Math.PI * 2); g.stroke();
    // 高光
    g.fillStyle = 'rgba(255,255,200,0.2)';
    g.beginPath(); g.ellipse(-6, -10, 8, 5, -0.3, 0, Math.PI * 2); g.fill();
  }

  function drawRock(g) {
    const rockG = g.createLinearGradient(-20, -15, 20, 20);
    rockG.addColorStop(0, '#9aa8b8'); rockG.addColorStop(0.5, '#6b7a8a'); rockG.addColorStop(1, '#4a5668');
    g.fillStyle = rockG;
    g.beginPath();
    g.moveTo(-24, 12); g.lineTo(-20, -8); g.lineTo(-8, -18);
    g.lineTo(10, -16); g.lineTo(22, -4); g.lineTo(24, 12);
    g.lineTo(0, 18); g.closePath(); g.fill();
    g.strokeStyle = '#3a4a5a'; g.lineWidth = 2; g.stroke();
    // 裂纹
    g.strokeStyle = 'rgba(40,50,60,0.5)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-8, -10); g.lineTo(-2, 4); g.lineTo(6, -4); g.stroke();
    // 高光
    g.fillStyle = 'rgba(255,255,255,0.2)';
    g.beginPath(); g.ellipse(-6, -10, 8, 4, -0.4, 0, Math.PI * 2); g.fill();
  }

  function drawFlower(g) {
    // 茎
    g.strokeStyle = '#3a8a3a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 12); g.quadraticCurveTo(-2, 0, 0, -8); g.stroke();
    // 叶子
    g.fillStyle = '#4abf4a';
    g.beginPath(); g.ellipse(-5, 4, 5, 3, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(4, 6, 4, 2.5, 0.4, 0, Math.PI * 2); g.fill();
    // 花瓣
    const colors = ['#ff6b8a', '#ff8fa8', '#ffb0c4', '#ff4d6a', '#ff7090'];
    const petalCount = 5;
    for (let i = 0; i < petalCount; i++) {
      const angle = (i / petalCount) * Math.PI * 2 - Math.PI / 2;
      g.fillStyle = colors[i % colors.length];
      g.beginPath();
      g.ellipse(Math.cos(angle) * 6, -8 + Math.sin(angle) * 6, 5, 3.5, angle, 0, Math.PI * 2);
      g.fill();
    }
    // 花心
    g.fillStyle = '#ffdd44';
    g.beginPath(); g.arc(0, -8, 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffaa00';
    g.beginPath(); g.arc(0, -8, 2, 0, Math.PI * 2); g.fill();
  }

  function drawMushroom(g) {
    // 菌柄
    const stemG = g.createLinearGradient(-5, 0, 5, 0);
    stemG.addColorStop(0, '#e8dcc8'); stemG.addColorStop(0.5, '#f5eed8'); stemG.addColorStop(1, '#d8ccb8');
    g.fillStyle = stemG;
    g.beginPath();
    g.moveTo(-6, 14); g.lineTo(-5, 0); g.lineTo(5, 0); g.lineTo(6, 14);
    g.closePath(); g.fill();
    g.strokeStyle = '#b8a888'; g.lineWidth = 1; g.stroke();
    // 菌盖
    const capG = g.createRadialGradient(0, -4, 3, 0, -4, 18);
    capG.addColorStop(0, '#e84040'); capG.addColorStop(0.7, '#cc2222'); capG.addColorStop(1, '#8a1111');
    g.fillStyle = capG;
    g.beginPath(); g.ellipse(0, -2, 16, 12, 0, Math.PI, 0); g.fill();
    g.strokeStyle = '#6a0a0a'; g.lineWidth = 1.5; g.stroke();
    // 菌盖底边
    g.fillStyle = '#f5eed8';
    g.beginPath(); g.ellipse(0, -2, 14, 3, 0, 0, Math.PI); g.fill();
    // 白色斑点
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(-6, -8, 2.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(4, -10, 2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(8, -5, 1.8, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(-2, -12, 1.5, 0, Math.PI * 2); g.fill();
  }

  /* ========== 注册所有 sprite ========== */
  const drawFns = {
    rabbit: drawRabbit,
    turtle: drawTurtle,
    goblin: drawGoblin,
    ghost: drawGhost,
    slime: drawSlime,
    boss_dragon: drawBoss,
    boss_golem: drawBossGolem,
    boss_phoenix: drawBossPhoenix,
    boss_witch: drawBossWitch,
    boss_kraken: drawBossKraken,
    boss_spider: drawBossSpider,
    boss_wolf: drawBossWolf,
    boss_scorpion: drawBossScorpion,
    boss_hydra: drawBossHydra,
    boss_demon: drawBossDemon,
    boss_ancient: drawBossAncientDragon,
    // AI 生成的法师角色 (PNG only, no programmatic fallback)
    fire_mage: (ctx, x, y, size) => { ctx.fillStyle = "#ff4400"; ctx.beginPath(); ctx.arc(x, y, size/2, 0, Math.PI*2); ctx.fill(); },
    ice_witch: (ctx, x, y, size) => { ctx.fillStyle = "#00aaff"; ctx.beginPath(); ctx.arc(x, y, size/2, 0, Math.PI*2); ctx.fill(); },
    nature_druid: (ctx, x, y, size) => { ctx.fillStyle = "#44aa44"; ctx.beginPath(); ctx.arc(x, y, size/2, 0, Math.PI*2); ctx.fill(); },
    shadow_warlock: (ctx, x, y, size) => { ctx.fillStyle = "#aa44ff"; ctx.beginPath(); ctx.arc(x, y, size/2, 0, Math.PI*2); ctx.fill(); },
    portal: drawPortal,
    tree: drawTree,
    bush: drawBush,
    rock: drawRock,
    flower: drawFlower,
    mushroom: drawMushroom,
  };

  /* ========== 公共 API ========== */
  const embeddedPngs = window.__MATH_GUARDIAN_SPRITES__ || Object.create(null);
  delete window.__MATH_GUARDIAN_SPRITES__;
  const pngCache = {};
  const pngLoads = {};

  const PNG_SPRITES = new Set([
    'rabbit', 'turtle', 'goblin', 'ghost', 'slime',
    'boss_dragon',
    'fire_mage', 'ice_witch', 'nature_druid', 'shadow_warlock',
  ]);

  /* 横屏 3D 版另有一套 CC0 像素素材（assets/sprites/px_<key>.png，来源见
     assets/sprites/PIXEL-PACK-SOURCE.txt）；找不到就退回代码画的。
     12-06 他拍板：**四个法师不换**，用回原来的图（只是不再压扁，见 draw）。 */
  const PIXEL_SPRITES = new Set([
    'rabbit', 'turtle', 'goblin', 'ghost', 'slime',
    'boss_dragon', 'boss_golem', 'boss_phoenix', 'boss_ancient',
    'portal', 'bush', 'mushroom', 'flower',
  ]);
  /* 12-08：横屏五种普通怪换成手绘卡通移动序列
     （assets/sprites/px_<key>_sheet.png，横排 29 帧＝一个完整动作周期 1.2s，
     每帧 128×128，透明底；源自 24fps 原始视频逐帧切格子）。
     找不到 sheet 就自动退回原来的 32×32 像素图，再退回代码画的。 */
  const ANIM_SPRITES = new Set(['goblin', 'rabbit', 'ghost', 'slime', 'turtle', 'boss_evil',
    'boss_golem', 'boss_phoenix', 'boss_ancient', 'boss_lavaslime']);
  const ANIM_MS = 41;            // 每帧停留毫秒（≈24fps，还原视频原速；序列图帧数即循环长度）
  /* Boss 的 idle 动画首尾接不上（AI 视频不是闭环），硬循环会在接缝处"抽一下"。
     这几个用 ping-pong（正放到尾再倒放回来），接缝彻底消失。 */
  const ANIM_PINGPONG = new Set(['boss_golem', 'boss_phoenix', 'boss_ancient', 'boss_lavaslime']);
  const animPng = {};            // key -> true：这张图是序列图，按时间切帧
  const pixelPng = {};   // key -> true：这张图来自像素素材包，放大时要关掉平滑
  function usePixel(key) { return PIXEL_SPRITES.has(key); }
  function useAnim(key) { return ANIM_SPRITES.has(key); }

  function pngSource(key) {
    if (useAnim(key)) return embeddedPngs['px_' + key + '_sheet'] || 'assets/sprites/px_' + key + '_sheet.png';
    if (usePixel(key)) return embeddedPngs['px_' + key] || 'assets/sprites/px_' + key + '.png';
    return embeddedPngs[key] || 'assets/sprites/' + key + '.png';
  }

  function loadPng(key) {
    if (!PNG_SPRITES.has(key) && !usePixel(key) && !useAnim(key)) return Promise.resolve(null);
    if (pngLoads[key]) return pngLoads[key];
    const pixel = usePixel(key) && !useAnim(key);
    const anim = useAnim(key);
    pngLoads[key] = new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        pngCache[key] = img;
        if (pixel) pixelPng[key] = true;
        if (anim) animPng[key] = true;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = pngSource(key);
    });
    return pngLoads[key];
  }

  window.Sprites = {
    /* DOM 里要用怪物图（战况面板图鉴）：给 dataURL 和已加载的 Image */
    dataURL(key) { return pngSource(key); },
    img(key) { return pngCache[key] || null; },
    preloadMages() {
      const mageKeys = ['fire_mage', 'ice_witch', 'nature_druid', 'shadow_warlock'];
      return Promise.all(mageKeys.map(loadPng));
    },
    init() {
      for (const [key, fn] of Object.entries(drawFns)) {
        cache[key] = createOffscreen(fn);
        loadPng(key);
      }
      /* 12-08：只出现在序列图里的 key（如精英怪 boss_evil）没有程序化画法，
         上面那圈遍历不到，这里单独补加载，否则永远拿不到图。 */
      for (const key of ANIM_SPRITES) if (!(key in drawFns)) loadPng(key);
      window.Sprites.ready = true;
    },
    ready: false,
    draw(ctx, key, x, y, size) {
      const png = pngCache[key];
      if (png) {
        /* 像素素材原始只有 32×32，放大时必须关掉平滑，否则糊成一片 */
        const pixel = pixelPng[key] === true;
        if (pixel) ctx.imageSmoothingEnabled = false;
        /* 原图不是正方形的（四个法师是 143×256），硬塞进方框会把人压扁，按原比例缩进去。 */
        const nw = png.naturalWidth || png.width, nh = png.naturalHeight || png.height;
        /* 序列图：横排 N 帧正方形，按时间轮播 */
        let sx = 0, sw = nw, sh = nh;
        if (animPng[key] === true && nh > 0) {
          const total = Math.max(1, Math.round(nw / nh));
          const tick = Math.floor(performance.now() / ANIM_MS);
          let f;
          if (ANIM_PINGPONG.has(key) && total > 2) {
            const period = total * 2 - 2;      /* 0..total-1 再 total-2..1 */
            const i = tick % period;
            f = i < total ? i : period - i;
          } else {
            f = tick % total;
          }
          sw = nh; sh = nh; sx = f * sw;
        }
        let dw = size, dh = size;
        if (sw && sh && sw !== sh) {
          const k = Math.min(size / sw, size / sh);
          dw = sw * k; dh = sh * k;
        }
        ctx.drawImage(png, sx, 0, sw, sh, x - dw / 2, y - dh / 2, dw, dh);
        if (pixel) ctx.imageSmoothingEnabled = true;
        return true;
      }
      const img = cache[key];
      if (!img) return false;
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
      return true;
    },
  };

  // 立即初始化（同步绘制 + 异步加载 PNG）
  window.Sprites.init();
})();
