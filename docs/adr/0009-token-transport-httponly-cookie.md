# ADR-0009: token 传输改为 httpOnly cookie，跨子域共享

**Date**: 2026-08-05

## Status

Accepted（修订 [ADR-0005](0005-user-center-issues-signed-tokens-verified-locally.md) 的"退出登录=客户端丢弃令牌"）

## Context

[ADR-0005](0005-user-center-issues-signed-tokens-verified-locally.md) 定了 user-center 签发 Ed25519 JWT、各业务本地验签、无撤销表、TTL 7 天。其原始实现把 token 存在浏览器 `localStorage`，前端手动给业务请求加 `Authorization: Bearer`。两个痛点：

1. **XSS 风险**：localStorage 可被任意脚本读取，一旦前端有 XSS 漏洞，token 即被窃取。产品虽非资金账户，但平台统一身份跨所有 jijieji.com 业务，失窃影响面大。
2. **跨子域不共享**：生产部署是三个子域名 `user.jijieji.com` / `admin.jijieji.com` / `fly.jijieji.com`（见 `deploy/nginx.conf`）。localStorage 按源隔离，用户在 fly 登录后访问 admin 仍需重新登录，体验差。

[ADR-0005](0005-user-center-issues-signed-tokens-verified-locally.md) 的核心——"签发签名令牌 + 本地验签 + 无 session + 无撤销表"——与传输方式正交，不因 cookie 化而动摇。本 ADR 只改"令牌怎么从浏览器带到服务端"。

## Decision

令牌通过 **httpOnly cookie** 传输，跨子域共享：

1. **Cookie 属性**：`Domain=.jijieji.com; SameSite=Lax; Secure; HttpOnly; Path=/`。
   - `HttpOnly`：JS 不可读，杜绝 XSS 窃取。
   - `Domain=.jijieji.com`：所有子域共享登录态。
   - `SameSite=Lax`：同站请求自动带 cookie（子域间 fetch 需 `credentials:'include'`）；阻断跨站 CSRF 的子请求。
   - `Secure`：仅 HTTPS 传输（线上 nginx 终结 TLS）。
2. **签发**：user-center 在 `login` / `register` / `reset` 成功后 `Set-Cookie`。令牌载荷与 TTL（7 天）不变（见 `packages/contracts/jwt.js`）。
3. **登出**：新增 `POST /api/auth/logout`，user-center 返回 `Set-Cookie: token=; Max-Age=0; Domain=.jijieji.com; Path=/` 清除 cookie。**修订 ADR-0005**：退出登录不再是"客户端丢弃令牌"（httpOnly 下 JS 丢不掉），改为"调 logout 端点清 cookie"。无撤销表不变——被窃 cookie 仍有效到 TTL，与 localStorage 时代风险等价。
4. **业务后端验签**：`requireAuth` 从 `Cookie` 头读 JWT（键名 `token`），不再读 `Authorization`。本地公钥验签逻辑不变。
5. **前端**：所有 `fetch` 带 `credentials:'include'`；移除 localStorage 读写与手动 `Authorization` 头。
6. **CORS**：user-center 改 `Access-Control-Allow-Credentials: true`，且 `Access-Control-Allow-Origin` 必须是精确 origin（不能 `*`），按请求头 `Origin` 白名单回显。

## Consequences

- **正面**：XSS 无法窃取 token；跨子域登录态共享（fly 登录后 admin 免登）；前端不再管理 token 存储。
- **负面**：user-center 成为 logout 的运行时依赖（业务请求仍本地验签，不受影响）；CORS 不能用 `*`，需维护 origin 白名单；前端每个 fetch 需 `credentials:'include'`。
- **风险**：`*.jijieji.com` 所有子域都需受信（任一子域被攻破可读 cookie——但 httpOnly 下也不能被 XSS 读，只有服务端可写/清）；CSRF 由 `SameSite=Lax` 缓解，写操作仍应校验 origin。
- **与 ADR-0005 的关系**：本 ADR 仅修订"退出登录"机制与"令牌传输介质"，ADR-0005 的签名、本地验签、无 session、无撤销表、TTL 7 天全部保留。
