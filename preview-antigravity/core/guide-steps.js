/* 分步向导脚本：教学版和竞赛版共用一份（物理口径由「虚拟电机软件专项」把关，提示语语气可由 ppt大师 再改）。
 *
 * 结构（core/guide.js 读取）：
 *   ML.GuideSteps = { version: 1, common: [], machines: { transformer: [...], dc: [...], induction: [...], synchronous: [...] } }
 *   引擎按 machines[当前机型] 播放，再接上 machines['*']。本文件不设 '*'：公共的“选择电机”做成每台电机的第 1 步。
 *
 * 每一步字段：
 *   id         唯一标识
 *   machine    所属机型（仅供审阅，引擎按 machines 分组读取）
 *   target     CSS 选择器，向导高亮它；null 表示气泡居中、不高亮
 *   title      本步标题（短）
 *   text       竞赛版提示（中性、稳重）
 *   teachText  教学版提示（可俏皮，物理同样准确，不出现具体角色名）
 *   action     可选，进入这一步前引擎自动执行，白名单：
 *              'drawer:structure' | 'drawer:console' | 'drawer:field' | 'drawer:none' | 'field:on' | 'field:off' | 'console:run'
 *   hint       可选，提示用户要做的动作：'click' | 'drag' | 'observe'（引擎暂不使用）
 *   placement  可选，气泡位置偏好：'auto' | 'top' | 'bottom' | 'left' | 'right'（引擎暂不使用）
 *
 * 说明：
 *   - 简洁界面下面板靠 transform 移出屏幕，元素尺寸仍不为 0，所以凡是高亮面板里的控件，都先用 action 打开对应抽屉。
 *   - 「实验任务」「原理讲解」里的子项要等面板打开后才存在，所以只高亮入口按钮（#labBtn / #knowledgeTop），文字里写出条目名。
 */
(function (ML) {
  if (!ML) return;

  var steps = [
    /* ---------------- 变压器（三相三柱芯式） ---------------- */
    {
      id: 'tr-structure', machine: 'transformer', target: '#partsList', action: 'drawer:structure', hint: 'click', placement: 'right',
      title: '看结构：铁心与绕组',
      text: '三相三柱芯式：三根心柱经上下铁轭闭合，每柱套一相高、低压绕组。',
      teachText: '三根柱子加上下横梁，就是磁通的环形跑道；点点部件，看谁管什么。'
    },
    {
      id: 'tr-voltage', machine: 'transformer', target: '[data-control-row="primaryVoltage"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '设定输入：空载与一次电压',
      text: '负载率拖到 0% 为空载，再调一次电压：线电压比 K = U₁/U₂ ≈ 25，匝数比 N₁/N₂ = √3×25 ≈ 43。',
      teachText: '负载率拉到 0 先空载，再推电压：二次侧按线电压比约 25 跟着走；Dyn11 的匝数比是 √3 倍，约 43。'
    },
    {
      id: 'tr-field', machine: 'transformer', target: '#mmfFieldBar', action: 'drawer:field', hint: 'observe', placement: 'top',
      title: '看磁场：三柱主磁通',
      text: 'Φa、Φb、Φc 等幅、互差 120°，ΣΦ = 0；上轭 A–B 段为 Φa，B–C 段为 −Φc。',
      teachText: '三支箭头加起来始终是 0，主磁通就在铁心里兜圈，不用另找回路。'
    },
    {
      id: 'tr-step', machine: 'transformer', target: '#mmfStepBtn', action: 'drawer:field', hint: 'click', placement: 'top',
      title: '逐步看相位',
      text: '按「+30°」推进：ωt = 90° 时 A 柱磁通最大，B、C 柱各为其一半且与之反向。',
      teachText: '走到 90°：A 柱最长，B、C 各一半反向抵消；中柱路最近，励磁电流稍小。'
    },
    {
      id: 'tr-load', machine: 'transformer', target: '[data-control-row="load"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '加负载：电流与漏磁',
      text: '调大负载率：一、二次电流增大，主磁通基本不变；漏阻抗压降使二次电压下降。',
      teachText: '加负载：两侧电流变大，主磁通稳住；小箭头是漏磁通，只绕本侧绕组。'
    },
    {
      id: 'tr-formula', machine: 'transformer', target: '#chartViewToggle [data-chart-view="formula"]', action: 'drawer:console', hint: 'click', placement: 'left',
      title: '读曲线与公式链',
      text: '「公式链」：U₁、β、cosφ → K → S → U₂ → I₂ → η；「曲线」看相量图与效率。',
      teachText: '点「公式链」看滑块怎样一步步算到效率；「曲线」里有相量图和效率曲线。'
    },
    {
      id: 'tr-lecture', machine: 'transformer', target: '#knowledgeTop', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '对照讲义',
      text: '「原理讲解」→「磁路与变比」：对照 E = 4.44fNΦm；Dyn11 下 K = U₁/U₂ ≈ 25，N₁/N₂ = √3 K ≈ 43。',
      teachText: '刚才的现象，讲义「磁路与变比」里都有公式撑腰，去对一对。'
    },
    {
      id: 'tr-lab', machine: 'transformer', target: '#labBtn', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '做一个实验',
      text: '「实验任务」含变比与空载测量、负载特性与电压调整，及课程实验 2A 三相变压器空载、2B 三相变压器短路；先一键设置再记录。',
      teachText: '动手喵！先做「变比与空载测量」：一键设置，读数稳了再记，K 应基本一致。'
    },

    /* ---------------- 直流电机（他励） ---------------- */
    {
      id: 'dc-structure', machine: 'dc', target: '#partsList', action: 'drawer:structure', hint: 'click', placement: 'right',
      title: '看结构：磁极、电枢与换向器',
      text: '励磁绕组通直流建立主磁场；换向器与电刷使电磁转矩方向保持不变。',
      teachText: '主磁极造主磁场，小磁极是换向极；换向器和电刷让转矩始终朝一个方向。'
    },
    {
      id: 'dc-explode', machine: 'dc', target: '#explodeBtn', action: 'drawer:none', hint: 'click', placement: 'top',
      title: '剖开看换向器和电刷',
      text: '「外壳剖解」可观察换向器与电刷；合拢装配后才显示磁场层。',
      teachText: '拆开看看换向器和电刷，看完点「合拢装配」，磁场才会出来喵。'
    },
    {
      id: 'dc-field', machine: 'dc', target: '#fluxBtn', action: 'field:on', hint: 'observe', placement: 'top',
      title: '看主磁场',
      text: '主磁场由 N 极经气隙、电枢到 S 极，经机座磁轭闭合；灰线为几何中性线。',
      teachText: '主磁场从 N 极穿过电枢到 S 极，再沿机座绕回；灰线是几何中性线，电刷就在上面。'
    },
    {
      id: 'dc-excitation', machine: 'dc', target: '[data-control-row="fieldCurrent"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '调励磁电流',
      text: '减小励磁电流，主磁通减弱、转速升高（弱磁升速）；运行中励磁回路不可开路。',
      teachText: '励磁调小，主磁通变弱，反而转得更快；可千万别断励磁，会飞车。'
    },
    {
      id: 'dc-load', machine: 'dc', target: '[data-control-row="loadTorque"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '加负载：电枢反应',
      text: '负载增大，电枢反应使物理中性线偏离几何中性线，电动运行时逆着转向偏移。',
      teachText: '负载一大，电枢反应把主磁场“挤歪”，电动时物理中性线逆着转向偏离几何中性线。'
    },
    {
      id: 'dc-curve', machine: 'dc', target: '#chartTabs [data-chart="mech"]', action: 'drawer:console', hint: 'click', placement: 'left',
      title: '读机械特性与公式链',
      text: '机械特性为略向下倾斜的硬特性；「公式链」：Φ → E = CₑΦn → Iₐ → T → η。',
      teachText: '负载越大，工作点沿下斜直线往右下走：转速略降，电流、转矩上升。'
    },
    {
      id: 'dc-lecture', machine: 'dc', target: '#knowledgeTop', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '对照讲义',
      text: '讲义四节：换向与电刷、电动势与转矩公式、启动与调速、机械特性。',
      teachText: '讲义四节对上刚才所见：换向、公式、调速、机械特性，挑一节读读。'
    },
    {
      id: 'dc-lab', machine: 'dc', target: '#labBtn', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '做一个实验',
      text: '「实验任务」含空载励磁特性、机械特性，及课程实验 1A 电枢冷态电阻、1B 启动与调速；先一键设置再记录。',
      teachText: '先做「机械特性」：4、12、20 N·m 各记一组，转速降、电流升一目了然。'
    },

    /* ---------------- 三相异步电机 ---------------- */
    {
      id: 'ind-structure', machine: 'induction', target: '#partsList', action: 'drawer:structure', hint: 'click', placement: 'right',
      title: '看结构：定子绕组与鼠笼转子',
      text: '定子三相绕组空间互差 120° 电角度；鼠笼转子无外接电源，电流靠感应产生。',
      teachText: '定子三组绕组错开 120° 排队；鼠笼转子不接电，靠感应生出电流。'
    },
    {
      id: 'ind-freq', machine: 'induction', target: '[data-control-row="frequency"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '设定输入：供电频率',
      text: 'nₛ = 60f/p，50 Hz 时为 1500 rpm；「V/f 电压」使磁通近似恒定。',
      teachText: '频率是旋转磁场的“油门”：nₛ = 60f/p，拉一拉，看转子怎么跟。'
    },
    {
      id: 'ind-load', machine: 'induction', target: '[data-control-row="load"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '加负载：转差率',
      text: '负载增大，转速下降，s = (nₛ − n)/nₛ 增大；电动运行时 n 始终低于 nₛ。',
      teachText: '转子总比磁场慢一点，差多少就是转差率；负载越重，落得越多。'
    },
    {
      id: 'ind-field', machine: 'induction', target: '#mmfFieldBar', action: 'drawer:field', hint: 'click', placement: 'top',
      title: '看旋转磁场',
      text: '三相对称电流通入空间互差 120° 的绕组，合成幅值恒定、匀速旋转的磁场。',
      teachText: '单看一相，磁场只原地伸缩；三相一合就匀速转圈，点「逐相展示」看看喵。'
    },
    {
      id: 'ind-panel', machine: 'induction', target: '#fieldPanel', action: 'drawer:field', hint: 'observe', placement: 'right',
      title: '2D 气隙磁场面板',
      text: '2D 面板展开气隙三相与合成磁动势；3D 按两极等效显示，计算仍按四极。',
      teachText: '小面板把气隙“摊平”：三条分相波加一条合成波，合成波在平移。'
    },
    {
      id: 'ind-curve', machine: 'induction', target: '#chartTabs [data-chart="ts"]', action: 'drawer:console', hint: 'click', placement: 'left',
      title: '读 T-s 曲线与公式链',
      text: 'T-s 曲线按 Kloss 公式绘制，s = sₘ 处转矩最大，0 < s < sₘ 为稳定区。',
      teachText: 'S 形曲线的峰顶是最大转矩，工作点待在峰顶左侧（小转差一侧）才稳。'
    },
    {
      id: 'ind-lecture', machine: 'induction', target: '#knowledgeTop', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '对照讲义',
      text: '讲义四节：旋转磁场、转差与转子频率、Kloss 公式与等效电路、V/f 变频运行。',
      teachText: '讲义四节按这个顺序：旋转磁场、转差、Kloss、V/f，挑最好奇的看。'
    },
    {
      id: 'ind-lab', machine: 'induction', target: '#labBtn', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '做一个实验',
      text: '「实验任务」含转差率与负载、V/f 变频调速、堵转试验，及课程实验 3A 异步电机空载、3C 直接起动 / Y-Δ 对比；堵转时只加低电压。',
      teachText: '先做「转差率与负载」：空载、18、30 N·m 各记一组；堵转只加低电压。'
    },

    /* ---------------- 三相同步电机 ---------------- */
    {
      id: 'syn-structure', machine: 'synchronous', target: '#partsList', action: 'drawer:structure', hint: 'click', placement: 'right',
      title: '看结构：定子与凸极转子',
      text: '凸极转子的励磁绕组经滑环、电刷通直流；阻尼绕组抑制振荡、提供异步启动转矩。',
      teachText: '定子和异步机很像；凸极转子的励磁绕组通直流，靠滑环和电刷送电。'
    },
    {
      id: 'syn-field', machine: 'synchronous', target: '#mmfFieldBar', action: 'drawer:field', hint: 'observe', placement: 'top',
      title: '看磁场：同步旋转',
      text: '转子磁场与定子旋转磁场同速、相对静止：n = n₁ = 60f/p，s = 0。',
      teachText: '默认两极样机 p=1，50 Hz 时 nₛ=60f/p=3000 rpm；定子磁场与转子同速旋转。'
    },
    {
      id: 'syn-load', machine: 'synchronous', target: '[data-control-row="loadTorque"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '加负载：功角 δ',
      text: '负载增大，转速仍为同步转速，功角 δ 增大，电磁转矩随之与负载重新平衡。',
      teachText: '负载加大，转速不变，变的是功角 δ，像弹簧被拉长了一点。'
    },
    {
      id: 'syn-pdelta', machine: 'synchronous', target: '#chartTabs [data-chart="pdelta"]', action: 'drawer:console', hint: 'click', placement: 'left',
      title: '功角特性 P–δ',
      text: '按隐极近似，P = 3VE₀ sinδ / Xₛ，δ = 90° 时最大；负载超过失步转矩会失去同步。',
      teachText: '按隐极近似，δ 到 90° 是极限，再加负载就会失步，别拉断“弹簧”。'
    },
    {
      id: 'syn-excitation', machine: 'synchronous', target: '[data-control-row="fieldCurrent"]', action: 'drawer:console', hint: 'drag', placement: 'left',
      title: '调励磁电流',
      text: '欠励时电流滞后、吸收感性无功；过励时超前、发出感性无功；cosφ = 1 时电流最小。',
      teachText: '励磁是“无功旋钮”：欠励吸无功，过励发无功，中间 cosφ = 1 电流最小。'
    },
    {
      id: 'syn-vcurve', machine: 'synchronous', target: '#chartTabs [data-chart="vcurve"]', action: 'drawer:console', hint: 'click', placement: 'left',
      title: '读 V 形曲线',
      text: 'V 形曲线谷底 cosφ = 1，左欠励（滞后）、右过励（超前）；负载越大曲线越高。',
      teachText: '把调励磁的结果画出来就是“V”：谷底 cosφ = 1，负载越重 V 越往上抬。'
    },
    {
      id: 'syn-lecture', machine: 'synchronous', target: '#knowledgeTop', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '对照讲义',
      text: '讲义四节：同步转速、励磁与功角、V 形曲线、并网与失步；Q 以吸收为正。',
      teachText: '讲义四节：同步转速、励磁与功角、V 形曲线、并网与失步，正好对上。'
    },
    {
      id: 'syn-lab', machine: 'synchronous', target: '#labBtn', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '做一个实验',
      text: '「实验任务」含功角特性、V 形曲线及课程实验 4A 同步发电机空载、4B 同步发电机短路（自动切到发电运行）。',
      teachText: '先做「V 形曲线」：负载 15 N·m 不动，励磁 0.8、1.2、1.6 A 各记一组。'
    }
  ];

  var NAMES = { transformer: '三相变压器', dc: '直流电机', induction: '三相异步电机', synchronous: '三相同步电机' };
  function pickStep(id) {
    return {
      id: id + '-pick', machine: id, target: '#machineTabs', action: 'drawer:none', hint: 'click', placement: 'bottom',
      title: '选择电机',
      text: '当前是' + NAMES[id] + '，顶栏可随时切换机型；底部情境控制坞收纳各功能，「向导」可重看。',
      teachText: '今天的主角是' + NAMES[id] + '，换电机点顶栏；底部控制坞是“收纳柜”，用啥点开啥。'
    };
  }

  var machines = {
    transformer: [pickStep('transformer')],
    dc: [pickStep('dc')],
    induction: [pickStep('induction')],
    synchronous: [pickStep('synchronous')]
  };
  steps.forEach(function (s) {
    if (machines[s.machine]) machines[s.machine].push(s);
  });

  ML.GuideSteps = { version: 1, common: [], machines: machines };
})(window.MotorLab = window.MotorLab || {});
