# ADR-0014: 规划 (Plan) 实体 + fare_groups.plan_id

**Date**: 2026-08-05

## Status

Accepted

## Context

flyroutematrix 当前只有 `trips` 表存求解请求（参数 + 结果快照），无持久化规划概念。用户每次进入"路线优化"看到的是上次的表单（localStorage 持久化），无法管理多个并行规划。

新需求要求：
- 用户默认进入空状态，需新建规划
- 支持同时创建多个规划
- 每个规划含出发城市、归来城市、往返日期、停留城市（可排优先级）
- 用户在航班卡片上录入票价
- 只有去程+回程票价都录入（闭环）才能点击分析
- 分析复用现有 solve 引擎

## Decision

### 新增 `plans` 表

```sql
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,          -- 用户 ID（JWT payload.user_id）
  name TEXT NOT NULL,                -- 规划名称
  origin_city TEXT NOT NULL,         -- 出发城市码（IATA city code）
  return_city TEXT NOT NULL,         -- 归来城市码（默认 = origin_city）
  depart_date TEXT NOT NULL,         -- 出发日期 YYYY-MM-DD
  return_date TEXT NOT NULL,         -- 归来日期 YYYY-MM-DD
  stopovers_json TEXT,              -- [{city_code, priority, selected_airports?}] 按优先级排序
  status TEXT DEFAULT 'draft',      -- draft / configured / searching / results / analyzed
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### fare_groups 新增 plan_id 列

```sql
ALTER TABLE fare_groups ADD COLUMN plan_id INTEGER REFERENCES plans(id);
```

- 用户在航班卡片上录入的票价 INSERT 到 `fare_groups`，带 `plan_id`。
- solve 引擎查询时 `WHERE plan_id = ?` 读取当前规划的票价。
- `plan_id = NULL` 的 fare_groups 为手动录入的全局票组（兼容现有数据）。

### 规划生命周期

1. **draft** — 刚创建，填了名称+城市+日期
2. **configured** — 停留城市已选定并排好优先级
3. **searching** — 多步骤加载中（分析行程→检索机场→检索航班）
4. **results** — 航班结果已返回，等待用户录入票价
5. **analyzed** — 用户已点击分析，solve 结果已生成

### 闭环判定

- **最小闭环**：用户录入了至少 1 张去程票组（origin → 某城市）+ 1 张回程票组（某城市 → return_city）。
- 停留城市间的票组可选——用户可用其他交通工具（火车/大巴等）。
- 闭环判定查 `fare_groups WHERE plan_id=?` 检查是否有覆盖去程和回程的票组。

### 航班搜索范围

搜索所有相邻城市对的**双向**航班：
- origin → stop1, stop1 → stop2, ..., stopN → return（去程方向）
- return → stopN, ..., stop1 → origin（回程方向）
- 城市级选择时展开为该城市所有 IATA 大中型机场

### solve 引擎复用

- solve 引擎输入不变（origin, destination, transit_cities, weights 等）。
- 内部查询 `fare_groups` 时增加 `AND plan_id = ?` 过滤。
- 用户录入的票价即为 fare_groups 数据，solve 用现有三维评分逻辑排序。
- **去掉 AI 终选**：新流程只做数学排序，不走 AI pick（用户已手动选航班录票价，不需 AI 再选）。

## Consequences

- **正面**：规划持久化，支持多规划并行；票价与规划关联，solve 查询精确；复用现有引擎，改动最小。
- **负面**：fare_groups 表加列（兼容性 OK——plan_id 可空）；trips 表与新 plans 表有概念重叠（trips 保留做求解记录快照）。
- **风险**：stopovers_json 是 JSON 列，查询不灵活（可接受——只在读取时解析）；闭环判定逻辑需前端实时校验。
