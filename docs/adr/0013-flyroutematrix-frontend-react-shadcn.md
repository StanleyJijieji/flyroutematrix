# ADR-0013: flyroutematrix 前端迁移到 React/shadcn + 深色 Miro token

**Date**: 2026-08-05

## Status

Accepted

## Context

flyroutematrix 前端当前是 Vue 3 SFC + Vite，深色主题，手写 CSS。`.foraiagent/DESIGN-miro.md` 是一套完整的设计系统（颜色、字体、圆角、间距、组件 token），但是为 admin 前端的 React/shadcn 技术栈编写的。

核心矛盾：DESIGN-miro.md 的 token 和 shadcn 组件无法直接用于 Vue 3。要么手动映射 token 到 Vue CSS（工作量大、不共享），要么迁移到 React/shadcn（可直接复用 admin 前端的组件库和设计 token）。

## Decision

flyroutematrix 前端从 Vue 3 迁移到 **React + shadcn/ui + Tailwind CSS**，与 admin 前端技术栈统一。

### 迁移策略

1. **核心优先**：先重写登录页 + 头部 + 路线优化（Plan）功能。票组管理和价格数据库保留 Vue 或后续迁移。
2. **技术栈**：React 18 + Vite + shadcn/ui + Tailwind CSS + react-i18next。
3. **构建产出**：Vite 构建静态文件，由 flyroutematrix 后端 `node:http` 托管（与现有模式一致）。

### 深色主题 + Miro token

- **保留深色主题**：当前应用是深色，Miro 设计系统支持深色模式。默认深色，不切白色。
- **应用 Miro 设计 token**：
  - 圆角：pill 按钮 `rounded.full`（9999px）、卡片 `rounded.xl`（16px）/`rounded.xxxl`（28px）
  - 间距：4px 基准（`spacing.xs`=8px, `spacing.md`=16px, `spacing.xxl`=32px）
  - 字体：Roobert PRO 不可用（专有字体），fallback 到系统字体栈（`Noto Sans, -apple-system, BlinkMacSystemFont, sans-serif`），保持字体层级（display/heading/body/caption/micro）
  - 组件：pill 按钮、card-base、text-input、badge、pill-tab 等 shadcn 组件映射 Miro token
  - 深色调色：primary `#1c1c1e`、surface `#0f0f0f`、hairline `#1f1f1f`、accent `#ffaa00`（保留现有品牌色作为 brand-yellow 等价）

### globe.gl 保留

- 3D 地球保留，配色适配深色主题（现有已是深色背景）。
- 地球作为规划详情中的可视化辅助，展示航线弧线。

### i18n

- `react-i18next`，支持中英文 UI 标签切换。
- 后端数据（机场/城市名）始终返回中文 `name_zh`（业务面向中文用户）。
- 用户 `locale` 存储在 user-center profile（见 [ADR-0011](0011-user-center-extends-to-profile-service.md)），前端读取后切换语言。

## Consequences

- **正面**：与 admin 前端技术栈统一，可共享 shadcn 组件和设计 token；DESIGN-miro.md 直接可用；i18n 基础设施就位。
- **负面**：前端全部重写，工作量大；Vue 3 的现有组件（AuthForm、CitySearch、SolvePanel 等）不可复用。
- **风险**：迁移期间功能不可用——需一次性完成核心功能重写；globe.gl 在 React 中的集成需验证（现有是 Vue 动态 import）。
