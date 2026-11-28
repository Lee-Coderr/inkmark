# 墨评 InkMark

Obsidian 划线评论插件。评论数据独立存储、原文零改写；可选开启本机 HTTP 接口供 AI 读取评论与回写状态。

## 方案文档

完整设计与验收文档集中在工作区专用文档目录：

- [架构总览](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/ARCHITECTURE.md)
- [数据模型](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/DATA_MODEL.md)
- [接口契约](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/CONTRACTS.md)
- [UI 规格](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/UI_SPEC.md)
- [项目跟踪与验收清单](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/TRACKING.md)

若相对链接在你使用的阅读器中不可用，可直接使用绝对路径：
`/Users/lee/WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/ARCHITECTURE.md`

## 快速使用

1. 复制 `main.js`、`manifest.json`、`styles.css` 到本目录，重启 Obsidian 并启用插件。
2. 在笔记中选中文字，松手弹出评论弹窗；点左侧颜色立即划线，输入文字后确认保存。
3. 右侧评论面板支持筛选、追评、状态切换、点击定位。
4. 设置页开启本地服务后，可用 AI 或脚本读取评论并处理，详见[本机服务使用指南](../../../../../../WorkBuddy/spaces/2026_11_27_22-26-16/docs/inkmark/LOCAL_SERVICE.md)。

## 开发

```bash
npm install
npm run dev      # 监听构建
npm run verify   # 类型检查 + 单测 + 生产构建
```
