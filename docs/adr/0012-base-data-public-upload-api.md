# ADR-0012: base-data 新增公开上传 API（头像）

**Date**: 2026-08-05

## Status

Accepted

## Context

[ADR-0010](0010-base-data-public-readonly-api.md) 定了 base-data 的 `/api/public/*` 公开只读 API 层。base-data 已有 `lib/qiniu.js` 模块（七牛云上传 + token 生成），但只服务于 admin 后台的 logo 上传。

flyroutematrix 需要用户头像上传功能（见 [ADR-0011](0011-user-center-extends-to-profile-service.md)）。user-center 没有七牛模块，需要复用 base-data 的 qiniu 能力。

**选项分析**：
- 把 `qiniu.js` 移到 `packages/shared/`：共享代码但 user-center 需自带 `qiniu.config.json`，配置分散。
- 复制 `qiniu.js` 到 user-center：代码重复，两处维护。
- **调 base-data 上传 API**：user-center 不经手文件流，base-data 统一管理七牛配置和上传逻辑。

## Decision

base-data 新增 **`POST /api/public/upload`** 公开上传端点，复用现有 `lib/qiniu.js`。

### 端点设计

- **`POST /api/public/upload`** — 文件上传至七牛
  - 认证：需 JWT（cookie 或 Bearer），验证用户身份
  - Body: `multipart/form-data`，字段 `file`（图片）+ `type`（`avatar` / `logo` 等）
  - 返回：`{ok: true, url: "https://..."}`（七牛访问 URL）
  - 限制：文件大小 ≤ 2MB；MIME 白名单（image/jpeg, image/png, image/webp）
  - 存储路径：`{type}/{user_id}/{timestamp}.{ext}`

### 调用流程

1. flyroutematrix 前端选图片 → `POST /api/public/upload`（base-data 域，带 cookie）
2. base-data 验 JWT → 上传七牛 → 返回 URL
3. flyroutematrix 前端拿到 URL → `PUT /api/profile`（user-center 域，body: `{avatar_url: url}`）
4. user-center 更新 `users.avatar_url`

### 与 ADR-0010 的关系

- ADR-0010 的 `/api/public/*` 是只读的；本 ADR 新增写端点（上传）。
- 上传端点需认证（JWT），不是完全公开的。与只读端点的"无 admin 鉴权"不同——它需要用户级认证。
- base-data 的 qiniu 配置和上传逻辑保持单一来源，user-center 不重复。

## Consequences

- **正面**：七牛配置集中管理（base-data 一处）；user-center 不经手文件流，无需七牛 SDK；上传逻辑复用现有 `qiniu.js`。
- **负面**：base-data 公开 API 从纯只读扩展为含写端点；上传依赖 base-data 服务进程（base-data 挂了头像上传不可用——可接受）。
- **风险**：上传端点需限速防滥用（MVP 暂不做，记为远期）；CORS 需允许 fly.jijieji.com origin（已有基础或需补充）。
