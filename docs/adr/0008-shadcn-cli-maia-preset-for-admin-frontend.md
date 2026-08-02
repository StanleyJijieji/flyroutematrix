# ADR-0008: shadcn CLI + maia 预设管理后台前端组件

**Date**: 2026-08-02

## Status

Accepted

## Context

集解综合管理后台（原 base-data admin）前端初期使用手写 shadcn/ui 风格组件（6 个：button、input、label、badge、table、dialog），基于 Tailwind CSS v3 + HSL 色彩变量。随着功能扩展（用户管理、国家数据、Dashboard 等），手写组件的维护成本上升，且无法快速获得 shadcn 生态的新组件（Sidebar、Data Table、Combobox、Chart 等）。

用户决定统一使用 shadcn CLI 管理组件，并准备了主题预设（preset `b1G2CF3zk`，style `maia`）。

## Decision

采用 shadcn CLI + maia 预设管理后台前端组件，具体配置：

1. **shadcn CLI**：在现有 Vite 项目中初始化（`--template vite`，非 Next.js），通过 `components.json` 管理。所有组件用 `shadcn add` 安装、`shadcn update` 升级，不再手写。

2. **预设 b1G2CF3zk（maia 风格）**：
   - 基础色：neutral
   - 主题色：cyan（oklch 色彩空间）
   - 图表色：amber
   - 图标库：tabler（与既有硬要求一致）
   - 字体：Noto Sans Variable（中文友好）
   - 圆角：small（0.45rem），按钮使用 `rounded-4xl`（2rem，胶囊形）
   - 菜单样式：bold accent / default color

3. **组件范围**：全量安装（60 个组件），覆盖表单、布局、弹层、反馈、展示全部类别。

4. **React 19**：因 shadcn 部分组件依赖 `@shadcn/react`（要求 `@types/react >= 19`），同步升级 React 18 → 19。

5. **Tailwind v3 兼容**：maia 风格为 Tailwind v4 设计，当前项目保持 v3。差异处理：
   - CSS 变量从 HSL 改为 OKLCH 直接值（`var(--primary)` 替代 `hsl(var(--primary))`）
   - 手动补充 v4 缺失的 `borderRadius.4xl: 2rem`
   - 移除 `outline-ring/50` 等 v4 专有语法

## Consequences

- **正面**：60 个高质量组件可用，新增页面只需 `shadcn add <component>`；主题统一管理；tabler 图标与既定规范一致。
- **负面**：Tailwind v3/v4 混用——maia 组件含少量 v4 专有类（如 `rounded-4xl`）需手动兼容；未来升级到 v4 时需迁移 `@tailwind` 指令和 `tailwind.config.js`。
- **风险**：`@base-ui/react` 取代 `@radix-ui/react-*` 作为底层原语——两者 API 接近但不完全相同，自定义组件需注意。
