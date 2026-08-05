# 用户中心 (User Center)

平台统一身份服务：注册 / 登录 / 改密 / 邮箱验证码 / **用户资料管理**（昵称、头像、语言、地区）。签发 JWT 供各业务本地验签，业务 API 请求**运行时不被调用**（本地验签）；profile 读写运行时依赖 user-center（见 [ADR-0011](../../docs/adr/0011-user-center-extends-to-profile-service.md)）。

## Language

**User (用户)**:
平台账号，`email` 为唯一标识。一个 User 跨所有 jijieji.com 业务共享同一身份（同一登录态访问航线矩阵、小麻雀等）。`users.db` 存 email、password_hash、nickname、avatar_url、locale、timezone、status 等字段。
_Avoid_: account（口语）、member

**Token (令牌)**:
user-center 签发的 JWT（Ed25519），业务持公钥**本地验签**。载荷 `{ user_id, email, iss, exp, iat }`，TTL 7 天。见 `packages/contracts/jwt.js`。
_Avoid_: session（无服务端 session——本地验签不需要）

**Verify Code (验证码)**:
邮箱验证码，用于注册 / 改密（reset 流程）。一次性、短期有效。存于 `users.db.verify_codes`。

**Profile (用户资料)**:
用户的展示信息：昵称（nickname）、头像（avatar_url）、语言偏好（locale）、时区（timezone）。各业务通过 `GET /api/profile` 读取展示，通过 `PUT /api/profile` 修改。头像上传走 base-data 公开上传 API（见 [ADR-0012](../../docs/adr/0012-base-data-public-upload-api.md)）。

**Change Password (改密)**:
已登录用户通过旧密码换新密码（`POST /api/auth/change-password`），无需邮件验证码。与 reset 流程（邮箱+验证码）并存——reset 用于忘记密码场景，change-password 用于已登录场景。

## Relationships
- 一个 **User** 可持有多个 **Token**（随时间签发多个，TTL 各自独立）
- 业务验证 **Token** 时**不调用** user-center（本地公钥验签）；只有签发 Token（登录/注册/改密）才依赖 user-center
- user-center 不存 session：登出 = 客户端丢弃 Token（见 ADR-0005，无撤销表）
- 各业务读 **Profile** 时调 `GET /api/profile`（运行时依赖 user-center）；改 Profile 时调 `PUT /api/profile`
- **头像上传**：前端调 base-data `POST /api/public/upload` → 拿到 URL → 调 user-center `PUT /api/profile` 存 avatar_url

## Flagged ambiguities

- "session"——resolved：JWT 模式下**无服务端 session**。现有航线矩阵的 `sessions` 表是旧 session 模式遗留，迁移时废弃；user-center 只存 `users` + `verify_codes`。
- "OSS 登录"——resolved：指**现有 user-center 的 JWT 登录体系**（邮箱+密码+验证码 + Ed25519 JWT，各业务本地验签），**非 OAuth/OIDC**。兄弟项目接入 = 文档化该体系 + 可复用 prompt，不新增协议层（见 ADR-0005）。
- "运行时依赖"——resolved：业务 API 请求（验签）**不依赖** user-center 进程（ADR-0005 不变）；**Profile 读写依赖** user-center 进程（ADR-0011）。user-center 挂了：登录/注册/改密/profile 不可用，已登录用户的业务 API 请求正常。
- "改密流程"——resolved：已登录用 `change-password`（旧密码→新密码）；忘记密码用 `reset`（邮箱+验证码）。两套并存。
