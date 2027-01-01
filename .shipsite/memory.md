# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-30 · 首屏工具卡六态（empty/ready/working/playing/paused/error）中，只有空输入才是未就绪降对比；ready 必须全亮黄铜，错误态用 #F2A1A1 警示字而非黄铜。 — why: 渲染实测发现 ready 态误用降对比会被读作禁用；QA 以像素测对比度。 (from run_0b56af8c-cc6-design)

## Open issues
- 2026-12-31 · 支付计量缺口：Stripe 端找不到可归因到本站的商品/结账记录（stripe_site_not_found），测试档缺 active test price，站点销售尚未开放。首单前必须先修复归因并离线验证结账，未确认前真实订单数按未知报告，不报零。 — why: conversion-brief northStar 处于 repair_measurement，orders 摘要要求核对商户账号与商品归属 (from dijiang:turn_b70841d232c54ae68d0a)

## Lessons
- 2026-12-30 · 本站 check_design 的 components 检查只在正文（prose）里找 "primary button / secondary button / text input / slider" 等英文控件名，放在 rationale 或契约字段里无效；正文须有「组件与状态」节逐控件写全状态。 — why: 第 1 轮三次提交均因此被拒，第 2 轮在 prose 补节后一次通过。 (from run_0b56af8c-cc6-design)
