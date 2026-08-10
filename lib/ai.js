'use strict';
/*
 * AI 终选顾问（见 ADR-0004）：从 Top N 候选中选一个并解释
 * 不参与数值打分，只做最终挑选与解释
 */

const fs = require('node:fs');
const path = require('node:path');
const { sendJSON } = require('./http');

const ROOT = path.join(__dirname, '..');

// 读取 AI 配置
let aiConfig = null;
try {
  const cfgPath = path.join(ROOT, 'ai.config.json');
  if (fs.existsSync(cfgPath)) aiConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
} catch (e) { console.warn('⚠️ AI 配置读取失败:', e.message); }

async function aiPick(candidates, tripParams) {
  if (!aiConfig) return { error: 'AI 未配置（缺少 ai.config.json）' };
  if (!candidates.length) return { error: '无候选方案' };

  // 构建 prompt：把候选方案压缩成结构化摘要
  const summary = candidates.map((c, i) => {
    const cities = c.cities.join(' → ');
    return `方案${i + 1}：${cities}
  总成本 ¥${Math.round(c.cost)}（机票 ${Math.round(c.breakdown.airfare)} + 住宿 ${Math.round(c.breakdown.lodging)} + 日均 ${Math.round(c.breakdown.daily)} + 签证 ${Math.round(c.breakdown.visa)} + 交通 ${Math.round(c.breakdown.transport)}）
  舒适度分 ${c.scores.comfort.toFixed(2)}（越低越扣分，原始 ${c.comfort}）
  综合评分 ${c.totalScore.toFixed(3)}`;
  }).join('\n\n');

  const prompt = `你是一个旅行航线顾问。用户要从 ${tripParams.origin} 出发，锚点城市是 ${tripParams.destination}，计划 ${candidates[0].breakdown.tripDays} 天行程。

以下是数学模型算出的 Top ${candidates.length} 候选方案（已按综合评分降序排列）：

${summary}

请结合以下软因素，从中选一个最推荐的方案，并说明理由：
1. 近期城市事件（赛事、演唱会、节日等可能导致酒店爆满或体验下降）
2. 旅游资源丰富度（景点数量、多样性）
3. 安全局势
4. 气候与季节适宜性

输出 JSON 格式：
{"pick": 方案编号(1-N), "reason": "推荐理由（2-3句话，中文）"}`;

  try {
    const resp = await fetch(`${aiConfig.baseURL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({
        model: aiConfig.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        response_format: { type: 'json_object' }
      })
    });
    if (!resp.ok) return { error: `AI 调用失败: ${resp.status}` };
    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || '{}';
    const result = JSON.parse(content);
    return { pick: result.pick || 1, reason: result.reason || '无理由' };
  } catch (e) {
    return { error: `AI 调用异常: ${e.message}` };
  }
}

module.exports = { aiPick };
