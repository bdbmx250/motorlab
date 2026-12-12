/* 连接负载 / 电力系统分析特性入口。
   这里只负责注册和监听生命周期；具体电网模型、潮流计算、面板 UI 都写在本目录。 */
(function () {
  var ML = window.MotorLab;
  if (!ML || !ML.Features) return;
  var feature = {
    name: 'grid',
    context: null,
    machine: null,
    init: function (ctx) {
      this.context = ctx;
    },
    onMachineOpened: function (payload) {
      this.machine = payload.machine;
    }
  };
  ML.Features.register('grid', feature);
  ML.Features.on('machine:opened', function (payload) { feature.onMachineOpened(payload); });
  ML.GridFeature = feature;
})();
