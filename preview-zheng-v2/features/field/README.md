# 电机磁场优化

只改这个目录：

- `field-mmf-viz.js` — 3D 磁场、磁力线、矢量
- `field-panel.js` — 2D 场图、磁密云图
- `mmf3phase.js` — 三相磁动势
- `dc-magnetostatics.js` — 直流磁路
- `field.css` — 场图/面板样式

这些文件已从 `core/` 搬到这里，模块内部逻辑没有改。不要动 `core/stage.js`、`core/workbench.js` 和 `machines/*.js`；需要核心扩展点先写 `docs/INTEGRATION-REQUEST.md`。

重点：

- 四台机型的磁场方向、相位、闭合磁路要一致
- 载流/负载变化时场图和读数同步
- 切换机型、剖解、深浅主题不残留旧场
- 性能：低画质下不掉到个位数 FPS

验收：

- 四台机型分别打开磁场，控制台无错
- 变压器三柱、直流主磁通/电枢反应、异步旋转磁场、同步旋转磁场都能讲解
- 1440 宽截图与改前对比
