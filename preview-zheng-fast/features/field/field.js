/* 电机磁场优化特性入口。磁场代码在本目录，核心只提供 ML.Features 生命周期。 */
(function () {
  var ML = window.MotorLab;
  if (!ML || !ML.Features) return;
  ML.Features.register('field', {
    init: function () {
      document.body.classList.add('feature-field');
    }
  });
})();
