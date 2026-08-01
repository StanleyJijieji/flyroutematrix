# jijieji 平台用 monorepo，flyroutematrix 作为其中一个业务纳入

平台共享基础设施（user-center、base-data/管理后台）与各业务（flyroutematrix、小麻雀等）放在**同一个 monorepo**：`services/{user-center,base-data,flyroutematrix}` + `packages/contracts`。各子目录独立部署，运行时独立性不受影响。

之所以不采用"平台一个仓、各业务各一个仓"的多仓方案：平台与业务间有共享契约（JWT 载荷、base.db schema），单人开发下跨仓同步契约是纯开销；monorepo 让契约内部直引、跨服务重构零成本。代价是 flyroutematrix 现有代码需挪进 `services/flyroutematrix/` 子目录、仓库可能改名——但现在是 v0.1.0 早期，迁移成本低，越晚越贵。

业务独立性在 monorepo 下靠"各服务独立部署 + 各自独立数据库 + 运行时无相互调用"保证，与仓库布局正交。小麻雀等已有外部仓库的服务，可通过 vendored `packages/contracts` 接入，不强制并入。
