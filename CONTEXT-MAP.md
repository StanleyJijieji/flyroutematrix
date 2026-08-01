# Context Map

jijieji.com 平台由共享基础设施 + 多个独立业务组成。各业务运行时互不依赖、不依赖用户中心（仅签发时依赖），基础数据走只读直连。MVP 阶段三个上下文：

## Contexts

- [User Center](./services/user-center/CONTEXT.md) — 平台统一身份服务：注册/登录/改密，签发签名令牌。各业务运行时本地验签，不调它。
- [Base Data](./services/base-data/CONTEXT.md) — 基础数据中心 + 统一管理后台（同进程同库）：航司、机场、城市、地域、景点、国内航班等参考数据；后台管理这些数据。各业务只读直连其库。
- [Route Matrix](./services/flyroutematrix/CONTEXT.md) — 航线矩阵业务：给定起终点时间算最划算方案。消费 user-center（登录）与 base-data（城市/机场只读），自有业务库存票组/备用价格/求解记录。

## Relationships

- **User Center → 各业务**：签发 JWT（Ed25519 私钥）。各业务用本地公钥验签。**运行时不依赖**用户中心——用户中心挂了，已登录用户继续可用，只有登录/注册/改密失败。见 [ADR-0005](./docs/adr/0005-user-center-issues-signed-tokens-verified-locally.md)。
- **Base Data → 各业务**：各业务用只读连接直连 `base.db`（WAL 多读一写）。**运行时不依赖** base-data 服务进程——服务挂了读路径照常，只有写入/后台挂了。见 [ADR-0006](./docs/adr/0006-base-data-direct-read-only-db.md)。
- **Admin ↔ Base Data**：同进程同库。后台是 `base.db` 唯一 writer；后台账户体系独立于 user-center（admin 账户存在 `base.db`）。MVP 后台只管基础数据，不管用户。
- **各业务 ↔ User Center**：业务前端调 user-center 登录 API 拿 JWT（各业务自带登录页，非托管 SSO）。新服务加一个登录表单即可；将来可升级 hosted SSO，不影响业务端验签。

## Shared Contracts

跨上下文契约集中在 `packages/contracts`，是各服务共同遵守的"有版本契约"：

- **JWT 载荷**：`{ user_id, email, iss, exp, iat }`，Ed25519 签名。user-center 持私钥签发，各业务持公钥验签。
- **base.db schema**：基础数据表结构契约。各业务按此只读消费；schema 变更走版本化。后台提供 API 表文档作为此契约的人类可读副本（见规划"后台有 API 表文档"）。

## Deployment

- 仓库：monorepo，`services/{user-center,base-data,flyroutematrix}` + `packages/contracts`。见 [ADR-0007](./docs/adr/0007-monorepo-for-jijieji-platform.md)。
- 数据库：每服务一个 SQLite 文件（`users.db` / `base.db` / 业务库）+ Litestream 备份。线上仍 `node:sqlite` 零依赖。
- 进程：user-center（独立）、base-data+admin（同进程）、各业务（各自独立）。
