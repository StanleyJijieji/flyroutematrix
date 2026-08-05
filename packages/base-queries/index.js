'use strict';
/*
 * 共享查询包（ADR-0010）：纯函数，接收 db 句柄（node:sqlite DatabaseSync 风格）。
 * base-data public 层与直连 base.db 的业务 require 同一模块，保证两路查询结果一致。
 */
module.exports = {
  exchange: require('./exchange'),
  flights: require('./flights'),
};
