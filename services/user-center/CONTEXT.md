# 用户中心 (User Center)

平台统一身份服务：注册 / 登录 / 改密 / 邮箱验证码。签发 JWT 供各业务本地验签，**运行时不被业务调用**。见 [ADR-0005](../../docs/adr/0005-user-center-issues-signed-tokens-verified-locally.md)。

## Language

**User (用户)**:
平台账号，`email` 为唯一标识。一个 User 跨所有 jijieji.com 业务共享同一身份（同一登录态访问航线矩阵、小麻雀等）。
_Avoid_: account（口语）、member

**Token (令牌)**:
user-center 签发的 JWT（Ed25519），业务持公钥**本地验签**。载荷 `{ user_id, email, iss, exp, iat }`，TTL 7 天。见 `packages/contracts/jwt.js`。
_Avoid_: session（无服务端 session——本地验签不需要）

**Verify Code (验证码)**:
邮箱验证码，用于注册 / 登录 / 改密。一次性、短期有效。存于 `users.db.verify_codes`。

## Relationships

- 一个 **User** 可持有多个 **Token**（随时间签发多个，TTL 各自独立）
- 业务验证 **Token** 时**不调用** user-center（本地公钥验签）；只有签发 Token（登录/注册/改密）才依赖 user-center
- user-center 不存 session：登出 = 客户端丢弃 Token（见 ADR-0005，无撤销表）

## Flagged ambiguities

- "session"——resolved：JWT 模式下**无服务端 session**。现有航线矩阵的 `sessions` 表是旧 session 模式遗留，迁移时废弃；user-center 只存 `users` + `verify_codes`。
- "OSS 登录"——resolved：指**现有 user-center 的 JWT 登录体系**（邮箱+密码+验证码 + Ed25519 JWT，各业务本地验签），**非 OAuth/OIDC**。兄弟项目接入 = 文档化该体系 + 可复用 prompt，不新增协议层（见 ADR-0005）。
