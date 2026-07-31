# 用关系表，而非 JSON blob

航线矩阵的核心数据（票组、备用价格、城市）用 SQLite 关系表存储，而非复用 sparrow 的"每用户一个 JSON blob"模式。

sparrow 的 JSON blob 成立，是因为工作台是单用户的私有状态——整体读、整体写、不跨用户查询。航线矩阵完全不同：核心操作是按 origin/destination/日期/价格 过滤、排序、聚合，数据天然是表格的、可查询的。JSON blob 模式下每次查询都要读整个 blob 进内存 JSON.parse 再遍历，数据一多就慢，且无法跨记录聚合。

关系表让 `SELECT ... WHERE origin=? AND destination=? AND dep_date BETWEEN ? AND ? ORDER BY price` 一句话完成查询，这正是 SQLite 的设计意图。
