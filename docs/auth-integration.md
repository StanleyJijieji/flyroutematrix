# jijieji 平台认证接入文档

## 概述

jijieji 平台采用 **user-center 签发签名令牌 + 各业务本地验签** 的认证架构（[ADR-0005](adr/0005-user-center-issues-signed-tokens-verified-locally.md)）。user-center 持 Ed25519 私钥签发 JWT，各业务服务持公钥本地验签，运行时不依赖 user-center（user-center 宕机不影响已登录用户使用业务）。

令牌通过 **httpOnly cookie** 传输，跨 `*.jijieji.com` 子域共享登录态（[ADR-0009](adr/0009-token-transport-httponly-cookie.md)）。cookie 对 JS 不可见，杜绝 XSS 窃取；前端无需管理 token 存储。

## 端点表

所有端点位于 user-center（生产 `https://user.jijieji.com`，本地 `http://localhost:3001`）。

| 方法 | 路径 | 请求体 | 说明 |
|------|------|--------|------|
| POST | `/api/auth/send-code` | `{email, type:'register'\|'reset'}` | 发送验证码 |
| POST | `/api/auth/register` | `{email, code, password}` | 注册并签发 token（Set-Cookie） |
| POST | `/api/auth/login` | `{email, password}` | 登录并签发 token（Set-Cookie） |
| POST | `/api/auth/reset` | `{email, code, newPassword}` | 改密并签发 token（Set-Cookie） |
| POST | `/api/auth/logout` | — | 清除 token cookie |
| GET | `/api/auth/public-key` | — | 返回 Ed25519 公钥（PEM），供各业务启动时拉取 |
| GET | `/api/auth/me` | — | 验令牌返当前用户（调试用，业务应本地验签） |

**login / register / reset 成功响应**：`Set-Cookie: token=<jwt>; ...` + 响应体 `{ ok:true, user:{ id, email } }`（响应体不再返回 token）。

**logout 成功响应**：`Set-Cookie: token=; Max-Age=0; ...` + 响应体 `{ ok:true }`。

## Cookie 契约

| 属性 | 值 | 说明 |
|------|----|------|
| name | `token` | cookie 键名 |
| Domain | `.jijieji.com` | 跨子域共享（本地开发留空 = host-only） |
| Path | `/` | 全路径 |
| Max-Age | `604800` | 7 天（与 JWT TTL 一致） |
| SameSite | `Lax` | 阻断跨站 CSRF 子请求 |
| Secure | 启用 | 仅 HTTPS 传输（本地开发 `COOKIE_SECURE=false` 关闭） |
| HttpOnly | 启用 | JS 不可读 |

清除 cookie（logout）使用相同 Domain/Path/Secure/HttpOnly/SameSite，Max-Age=0。

## CORS

前端跨域调 user-center 时需 `credentials:'include'`，user-center 的 CORS 配置：

- `Access-Control-Allow-Origin`：精确回显请求 Origin（**不能用 `*`**，credentials 模式下浏览器拒绝 `*`）
- `Access-Control-Allow-Credentials: true`
- `Access-Control-Allow-Headers: Content-Type, Authorization`
- Origin 白名单由环境变量 `ALLOWED_ORIGINS`（逗号分隔）控制，不在白名单的请求不带 CORS 头

## 前端接入

1. **所有 fetch 加 `credentials:'include'`**——无论是调 user-center（跨域）还是调本业务后端（同源），cookie 都会自动携带。
2. **不存 token**——不要用 localStorage/sessionStorage 存 token，cookie 是 httpOnly 的，JS 无法读取。
3. **401 处理**——收到 401 时触发登录态失效（如 `window.dispatchEvent(new Event('unauthorized'))`），App 监听该事件将用户状态置空、显示登录页。
4. **跨子域共享**——cookie Domain=`.jijieji.com`，用户在任一子域登录后，所有 `*.jijieji.com` 子域自动共享登录态。
5. **退出登录**——调 `POST /api/auth/logout`（带 `credentials:'include'`）清 cookie，不能在前端本地清（httpOnly）。

## 后端接入

1. **启动时拉公钥**——从 `GET /api/auth/public-key` 拉取 Ed25519 公钥（PEM）并缓存，带重试（user-center 可能尚未启动）。公钥不变，进程生命周期内只需拉一次。
2. **requireAuth 中间件**——从 `Cookie` 头读 `token`（键名 `token`），调 `verifyToken(token, publicKey)` 本地验签。验签来自共享契约 `packages/contracts/jwt.js`，零依赖（仅 `node:crypto`）。
3. **不调 user-center 验签**——运行时不依赖 user-center，令牌过期/篡改由本地公钥判定。
4. **Authorization Bearer fallback**——过渡期可保留 Authorization 头作为 fallback（调试用），cookie 优先。

参考实现：`services/flyroutematrix/lib/auth.js`、`services/flyroutematrix/lib/http.js`。

## 本地开发

```bash
# 启动 user-center（cookie 不加 Secure，不加 Domain = host-only）
COOKIE_SECURE=false COOKIE_DOMAIN= ALLOWED_ORIGINS='http://localhost:5173,http://localhost:5174' node --experimental-sqlite services/user-center/server.js

# 前端 origin 必须在 ALLOWED_ORIGINS 白名单内
```

本地开发时 cookie 为 host-only（无 Domain），因 cookie 不区分端口，localhost:3001 设置的 cookie 会自动发送到 localhost:3000 / localhost:5173等同主机请求。

## 接入 prompt

以下 prompt 可复用，将 `{{STACK}}` 替换为 `vue3`、`react` 或 `node-http`，让 LLM 生成完整的前端登录/注册页 + 后端本地验签中间件。

```
你是一个资深全栈工程师。请基于以下 jijieji 平台认证契约，为 {{STACK}} 技术栈生成一整套接入代码：前端登录/注册页 + 后端本地验签中间件。

## 认证架构
- user-center（https://user.jijieji.com，本地 http://localhost:3001）签发 Ed25519 JWT。
- 各业务本地验签，运行时不依赖 user-center。
- token 走 httpOnly cookie，跨 *.jijieji.com 子域共享。

## 端点
- POST /api/auth/send-code  {email, type:'register'|'reset'}  → 发验证码
- POST /api/auth/register   {email, code, password}           → 注册，Set-Cookie + {ok:true, user:{id,email}}
- POST /api/auth/login      {email, password}                 → 登录，Set-Cookie + {ok:true, user:{id,email}}
- POST /api/auth/reset      {email, code, newPassword}        → 改密，Set-Cookie + {ok:true, user:{id,email}}
- POST /api/auth/logout                                      → 清 cookie + {ok:true}
- GET  /api/auth/public-key                                  → {ok:true, publicKey:'<PEM>'}
- GET  /api/auth/me                                          → {ok:true, user:{id,email}|null}

## Cookie 契约
- name=token, Domain=.jijieji.com, Path=/, Max-Age=604800, SameSite=Lax, Secure, HttpOnly
- 本地开发：COOKIE_SECURE=false, COOKIE_DOMAIN=（空，host-only）

## CORS
- credentials:'include'，Access-Control-Allow-Origin 精确回显（不能用 *）
- ALLOWED_ORIGINS 逗号分隔白名单

## 前端要求
- 所有 fetch 加 credentials:'include'
- 不存 token 到 localStorage（httpOnly，JS 不可读）
- 401 时 window.dispatchEvent(new Event('unauthorized'))，App 监听后显示登录页
- 退出登录调 POST /api/auth/logout（credentials:'include'）

## 后端要求
- 启动时从 GET /api/auth/public-key 拉公钥并缓存（带重试）
- requireAuth 从 Cookie 头读 token（键名 token），调 verifyToken 本地验签
- verifyToken 来自共享契约 packages/contracts/jwt.js（Ed25519，零依赖 node:crypto）
- 失败返回 401 {ok:false, error:'未登录或令牌已过期'}
- Authorization Bearer 作为 fallback（调试用）

## 技术栈：{{STACK}}
- vue3：Vue 3 <script setup> + Vite，组合式 API
- react：React 18 + Vite，函数组件 + Hooks
- node-http：零依赖 node:http（与平台风格一致）

请生成：
1. 前端：登录/注册/重置密码表单组件（调 user-center，credentials:'include'）
2. 前端：API 客户端（业务请求 credentials:'include'，401 派发 unauthorized 事件）
3. 后端：auth 中间件（启动拉公钥 + requireAuth 从 cookie 验签）
4. 后端：http 工具（getToken 从 Cookie 读 token，Bearer fallback）
```
