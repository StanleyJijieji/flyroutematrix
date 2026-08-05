# ADR-0010: base-data 新增公开只读 API 层 /api/public/*

**Date**: 2026-08-05

## Status

Accepted

## Context

[ADR-0006](0006-base-data-direct-read-only-db.md) 定了各业务**只读直连 `base.db`**，运行时不调 base-data 服务进程（base-data 挂了业务读路径仍存活）。这条约束保护的是 jijieji 内部业务的运行时依赖。

但基础数据（汇率换算、航班排班）需要被**外部 / 兄弟项目**经 HTTP 消费。若不开 HTTP 接口，外部项目拿不到数据；若把 HTTP 端点直接挂进 `/api/admin/*`，又会被 admin 鉴权挡住，且混淆"后台管理"与"对外参考数据"两个不同受众。

需要一个**对外只读、无 admin 鉴权**的 API 层，且不破坏 ADR-0006（内部业务仍直连 base.db）。

## Decision

base-data 服务新增 **`/api/public/*` 公开只读 API 层**：

1. **路由分层**：`/api/public/*` 与 `/api/admin/*` 分开。public 层只读、无 admin 鉴权；admin 层仍需 HMAC admin 令牌（`lib/admin-auth.js`）。
2. **首批端点**：汇率换算 `GET /api/public/exchange/convert`、`GET /api/public/exchange/rate`；航班查询 `GET /api/public/flights`。
3. **查询逻辑下沉到共享包 `packages/base-queries/`**：纯函数（接收 `db` 句柄 + 参数，返回结果对象），不含 HTTP 逻辑。base-data public 层调它（用自己的 `base.db`），flyroutematrix 直连 `base.db` 时也 require 同一模块复用逻辑。保证两路查询结果一致。
4. **不违反 ADR-0006**：internal 业务（flyroutematrix）运行时仍直连 `base.db`，不调 base-data 服务；`/api/public/*` 是给**外部**的新门面。base-data 服务进程挂了，内部业务读路径照常（ADR-0006 不变），仅公开 API 不可用。

## Consequences

- **正面**：外部可经 HTTP 消费基础数据；查询逻辑单一来源（共享包），直连与 HTTP 两路不漂移；与 admin 鉴权干净分离。
- **负面**：base-data 服务进程挂了公开 API 不可用（可接受——外部消费非核心路径）；新增未鉴权只读端点，长期需加速率限制 / 防滥用（MVP 暂不做，记为远期）。
- **风险**：公开端点暴露数据范围需审慎（只放可公开的参考数据，不含用户/业务数据）；schema 变更通过 `packages/contracts/base-schema.sql` 版本化契约约束（见 [ADR-0006](0006-base-data-direct-read-only-db.md)）。
