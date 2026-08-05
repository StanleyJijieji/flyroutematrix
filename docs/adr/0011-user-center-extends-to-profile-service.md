# ADR-0011: user-center 扩展为 profile 服务

**Date**: 2026-08-05

## Status

Accepted

## Context

[ADR-0005](0005-user-center-issues-signed-tokens-verified-locally.md) 定了 user-center 签发 JWT、各业务本地验签、运行时不依赖 user-center。`users.db` 已有 `nickname`、`avatar_url`、`locale`、`timezone` 等扩展列（通过 ALTER TABLE migration 加的），但 `/api/auth/me` 只返回 `{id, email}`。

flyroutematrix 需要展示用户昵称/头像（替代邮箱），并支持修改昵称、头像、密码、语言、地区。这要求 user-center 从纯认证服务扩展为 profile 管理服务。

**核心矛盾**：ADR-0005 规定"业务运行时不依赖 user-center"，但 profile 读写需要 user-center 参与。
- 读 profile：flyroutematrix 可以像 base.db 一样只读直连 users.db，但写 profile（改昵称/头像/密码）无法本地完成。
- 如果 flyroutematrix 代理 profile 写操作到 user-center，前端只需调一个域，但增加了代理层复杂度。

## Decision

user-center 扩展为 profile 服务，新增 `/api/profile/*` 端点。flyroutematrix 前端**跨域直调** user-center（已有 CORS，见 [ADR-0009](0009-token-transport-httponly-cookie.md)）。

### 新增端点

1. **`GET /api/profile`** — 返回当前用户资料
   - 验 JWT（cookie 或 Bearer），返回 `{id, email, nickname, avatar_url, status, locale, timezone}`
   - flyroutematrix 前端调此端点获取昵称/头像展示

2. **`PUT /api/profile`** — 修改昵称/头像/locale/timezone
   - Body: `{nickname?, avatar_url?, locale?, timezone?}`（部分更新）
   - 只更新传入字段

3. **`POST /api/auth/change-password`** — 旧密码换新密码
   - Body: `{currentPassword, newPassword}`
   - 验证 currentPassword 后更新 password_hash
   - 不需要邮件验证码（已登录场景）
   - 与现有 `/api/auth/reset`（邮箱+验证码）并存，各有适用场景

### 运行时依赖说明

- **读 profile**：flyroutematrix 前端调 `GET /api/profile`，运行时依赖 user-center 进程。user-center 挂了，flyroutematrix 无法显示昵称/头像（可 fallback 到 email，JWT 本地验签不受影响）。
- **写 profile**：同上，依赖 user-center 进程。
- **不影响 ADR-0005 核心**：业务 API 请求的 JWT 验签仍本地完成，不调 user-center。只有 profile 相关功能依赖 user-center 进程。

### 头像上传

头像上传至七牛，复用 base-data 的 qiniu 模块。见 [ADR-0012](0012-base-data-public-upload-api.md)。

## Consequences

- **正面**：profile 逻辑集中在 user-center，所有业务共用；flyroutematrix 前端直调，不需后端代理；改密体验流畅（旧密码→新密码，无需邮件）。
- **负面**：flyroutematrix 运行时新增对 user-center 的依赖（仅 profile 功能）；user-center 从纯认证服务扩展为 profile 服务，职责增加。
- **风险**：user-center 挂了 profile 不可读写——可接受（登录/验签不受影响，fallback 展示 email）；跨域调用需 CORS 配置正确（已有基础，ADR-0009）。
