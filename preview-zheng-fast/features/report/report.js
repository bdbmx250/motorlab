/* 实验报告特性入口。报告生成逻辑在本目录 design-report.js。 */
(function () {
  var ML = window.MotorLab;
  if (!ML || !ML.Features) return;
  ML.Features.register('report', {
    init: function () {
      document.body.classList.add('feature-report');
    }
  });
})();
