/* UI 设计特性入口。只改本目录（ui.js / ui.css），不要改 core 和 index.html。 */
(function () {
  var ML = window.MotorLab;
  if (!ML || !ML.Features) return;
  ML.Features.register('ui', {
    init: function () {
      document.body.classList.add('feature-ui');
    }
  });
})();
