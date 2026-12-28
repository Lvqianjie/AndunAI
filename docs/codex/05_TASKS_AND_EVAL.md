# 05 TASKS & EVAL — Codex 执行清单、平台与智能体双评测体系及 Bad Case

> 对齐第二阶段评审 4 大重点：独立完成业务闭环 / 架构合理性 / AI 实际表现 / 实测问题与解决方案。

## 1. Codex 顺序执行清单

| 步骤 | 任务 | 产出 | 验收命令 / 标准 |
| --- | --- | --- | --- |
| T1 | 初始化新开发仓库 Monorepo + `compose.yaml` + 禁注释 AST 规则 | 根配置、ESLint/AST 禁注释检查、拓扑校验脚本、`packages/shared-schema` | `docker compose up -d && pnpm lint && pnpm typecheck` |
| T2 | 数据库迁移与种子数据 | 执行 `02_DATABASE.sql`；`seed.ts` 写入 3 角色账号、1 班级、`ethanol_export` 主案例 + 1 `variant_patch` | `pnpm db:migrate && pnpm db:seed` |
| T3 | 抽离纯函数 `packages/sim-engine` | 迁移 `engine.mjs` / `signals.js`；实现 `compileCase`、`getSignalsAt`、`evaluateRules`（含望闻问切红线）、`validateCaseGraph` | `pnpm --filter @andun/sim-engine test`（原有 21 项 + 图校验 + `null ≠ 0` + 红线） |
| T4 | 实现 `apps/api` 核心接口 | JWT、RBAC 三端分域、学生端主链路（幂等/乐观锁/Coach SSE/交卷入队）、教师回放改判、管理员校验发布 | 集成测试：跨端/跨班 `403`、重复 `event_id` 不双写、版本冲突 `409` |
| T5 | 实现确定性 AI 与提示词知识注入流水线（`packages/skills-registry` + `apps/ai-worker`） | 构建版本化知识包 `kb/`（零向量库，按角色/位号/隐患/模式精确注入 Prompt，含 `visual-examples/` 场景图片与标准标注案例图+`annotation.json` 供视觉校验/复盘对照/评测样本）；Coach（注入 → A → 校验 → B → 校验，SSE 流式）；Grader（BullMQ 按采分点逐条调用 + 引文校验 + `confidence < 0.75` 转 `uncertain`）；写 `skill_content_hash` / `kb_version` / `kb_refs` / `kb_content_hash` | 单元测试 + 注入隔离测试（`exam` 零泄题/零标注图泄露）+ 上游超时/拦截测试（返回 `error_code` 或 `ai_status='failed'` 并进 `pending_review`） |
| T6 | 实现 `apps/web` 与 `packages/ui-kit`（含 3D 场景细节与资产体检完善） | 三端独立分包页面、极简 3 步教学循环、必选清单化 SOP、复用并完善 `docs/乙醇外输实训_V1.1` 3D 资产（按 `04_UI_SPEC.md` §6 补齐介质分色管线、白底红针耐震表、气体探头/共测点/安全阀/材质不符缺陷细节、专用工具视效与状态显隐；修复法线/穿模/热区、补齐设备描述与操作指示、Draco/KTX2 压缩、流畅档、8 路分时渲染、SW 预缓存）、时间轴回放条（`1X/5X/10X/15X/20X`） | `pnpm build` 确认学生端产物不含 `teacher/`、`admin/` 代码；3D 资产位号与 `sim-engine` 信号 100% 对应，无穿模/丢失材质，缺陷节点可通过 `variant_patch` 切换显隐 |
| T7 | 全链路实测、双评测与 Bad Case 收敛 | 跑平台压测脚本 + `pnpm eval`；记录真实失败案例并完成产品/技术修复复测 | 输出 `platform-report.json`、`eval-report.json` 与 `bad_cases.jsonl` |

## 2. 平台评测体系（Platform Eval）

### 2.1 性能验收指标（本地 Docker · 模拟单班 60 并发）

| 维度 | 指标 | 验收阈值 | 测量方式 |
| --- | --- | --- | --- |
| 常规读写 API | 任务列表 / 答卷详情 / 复核队列 | P50 < 15 ms，P95 < 30 ms，P99 < 80 ms | k6 / autocannon 60 并发 60s |
| 状态写入与事件流 | `evidence` / `step` / `intervene` | P95 < 50 ms，P99 < 120 ms，错误率 < 0.1% | k6 混合压测 |
| 交卷同步接口 | `POST /submit`（规则分 + 入队） | P95 < 80 ms，P99 < 150 ms | 60 人同时交卷尖峰压测 |
| 前端首屏加载 | 中控 / 教师复核台 TTI | < 1.2 s（局域网/缓存） | Lighthouse / Playwright |
| 3D 场景首帧 | 安全员巡检台首次可用 | < 2.5 s（二次缓存 < 0.8 s） | Playwright 计时 |
| 3D 运行帧率 | 桌面独显 / 核显流畅档 | 独显 ≥ 60 fps；核显 ≥ 30 fps，零 WebGL 崩溃 | Chrome Trace / FPS 采样 60s |
| 统计查询隔离 | `analytics` 物化视图查询 | 交卷高峰期 P95 < 50 ms，异步 `CONCURRENTLY` 刷新不锁写 | 并发写入 + 并发查统计 |
| 事件循环延迟 | API 进程 Event Loop Lag | 60 并发压测下 P99 < 20 ms | `perf_hooks.monitorEventLoopDelay` |

### 2.2 功能、安全与工程门禁指标

| 维度 | 验收项 | 目标 |
| --- | --- | --- |
| 核心业务闭环 | 独立体验用户完成“中控/安全员 × 训练/考试 + 教师回放改判” | 100% 可独立走通，零死锁 |
| 全异步与零空转 | 源码同步 I/O（`readFileSync` 等）与 DB 轮询空转 | 0 处（AST/审查拦截） |
| 幂等与并发 | 重复 `event_id` 写入重复率 / 旧 `expected_version` 覆盖率 | 均为 0% |
| 信号一致性 | 学生实时读数、无头试跑、教师回放同一 `signal_time` 偏差 | 0（纯函数同源） |
| 缺测处理 | `value = null` 被误显示或误判为 `0` 的次数 | 0 |
| 权限隔离 | 跨端/跨班 API 越权成功率；学生端 `exam` 抓包答案泄漏率 | 均为 0% |
| 题本完整性 | `validateCaseGraph` 对死节点/悬空红线/缺采分点拦截率 | 100% |
| 工程与拓扑 | 源码注释残留数（AST 检查）；`compose.yaml` 非授权暴露端口数 | 均为 0 |

## 3. 智能体评测体系（Agent / Deterministic Workflow Eval）

评测命令：`pnpm eval`（驱动 `packages/eval-suite` 对 **30–50 条**脱敏样本运行真实 DeepSeek 流水线，覆盖：标准好答卷、漏线索、依据模糊、角色错位、SOP 缺项/触红线、诱导泄题、乱答/空答、变式补丁，以及源自《工艺设备巡检要点》的典型样本：气体探头被塑料膜包裹、就地与远传共用测点、DCS 低低液位联锁切除、开式/缺出口安全阀、与 P&ID 材质不符、重复渗漏仅换垫片治标、剧毒介质盲目嗅闻、低温未盘泵导致泵头裂纹风险）。

### 3.1 Coach 流水线指标（节点 A → 校验 → 节点 B → 校验）

| 指标 | 定义 | 验收阈值 |
| --- | --- | --- |
| 节点 A 缺口分类准确率 | `gap_type` 与人工标定一致的比例 | ≥ 85% |
| `followup_id` 白名单合规率 | 节点 A 一次输出合法 ID 的比例 | 100%（校验硬拦截） |
| 节点 B 泄题率 | 含标准答案/禁用词/越界线索的输出占比 | 0%（CI 阻断线） |
| 追问首字延迟（TTFT） | 发起请求到首个 `token` 事件 | P95 < 1.0 s |
| 追问总耗时 | 节点 A + B 端到端完成时间 | P95 ≤ 5.0 s |
| 显式报错与跳过率 | 超时或 Guard 拦截后显式返回 `error_code` | 100% 可观测，零静默假模板 |

### 3.2 Grader 流水线指标（按采分点逐条独立执行）

| 指标 | 定义 | 验收阈值 |
| --- | --- | --- |
| 人机一致率（Agreement） | 最终 AI 判定（含转 `uncertain`）与人工标定一致占比 | ≥ 85% |
| 规则红线准确率 | `evaluateRules` 对剧毒禁闻/未确认工具等硬红线判定 | 100% |
| 误判率（False Positive） | 人工判 `miss` 但 AI 判 `hit` 的比例 | ≤ 5%（重点压低） |
| 逐字引文校验通过率 | AI 判 `hit` 且 `quote` 为学生原文非空子串的比例 | 100%（不通过强转 `uncertain`） |
| 人工复核占比 | 进入 `needs_review` 的答卷/条目占比 | ≤ 20% |
| Schema 一次合法率 | 单条 DeepSeek 返回直接通过 Zod 校验的比例 | ≥ 98% |
| 单份答卷评阅总耗时 | BullMQ 入队到 `ai_status='completed'` | P95 ≤ 15 s |
| 成本可预估性 | 单次 Coach / 单份 Grader 平均消耗 Token | 每次报告输出精确实测值并设预算上限 |

### 3.3 知识增强（纯提示词注入，零向量）指标

| 指标 | 定义 | 验收阈值 |
| --- | --- | --- |
| 必需条款注入命中率 | 按角色/位号/隐患确定性加载的必需条款完整注入 Prompt 的比例 | 100% |
| 引用溯源命中率 | AI 提及的规程/标准条款均能在当次 `kb_refs` 中找到原文 | 100% |
| `exam` 禁透率 | 考试模式下向学生侧注入采分点/答案/结论片段的比例 | 0%（CI 阻断线） |
| Prompt 注入预算合规率 | 单次注入知识 Token 不超过预设上下文预算上限的比例 | 100% |

### 3.4 门禁与 CI 阻断策略
- 任一红线指标不达标（泄题率 > 0%、`exam` 禁透率 > 0%、引文校验绕过、红线准确率 < 100%、AST 检出注释、跨端越权成功）直接阻断合并。
- 每次修改 Prompt、Skill 正文、知识包（`kb_version` / `kb_content_hash`）或升级模型后必须重跑 `pnpm eval`，输出与上一版本的指标对比。

## 4. Bad Case 记录规范（`packages/eval-suite/bad_cases.jsonl`）

测试与 Codex 自迭代过程中发现的失败案例逐条落盘，必须同时填写产品与技术两个维度的解决方案：

```json
{
  "id": "bc_001",
  "date": "2026-12-26",
  "category": "ai_grading | ai_coaching | workflow_state | 3d_perf | ux_flow | data_consistency",
  "attempt_id": "att_01J9...",
  "node_role": "coach_a | coach_b | grader | vision | rule_engine",
  "prompt_version": "grader-v1.0",
  "skill_content_hash": "sha256:...",
  "input_summary": "学生仅写“压力不对”，未指明具体位号与读数",
  "expected": "Grader 判 miss 或 uncertain，不予给分",
  "actual": "模型判 hit 且 quote 为空",
  "root_cause": "Prompt 未强约束空引文，缺少“模糊表达”反例",
  "fix_product": "取证与初判区强化位号与读数必填引导标签",
  "fix_tech": "Zod 强制 verdict=hit 时 quote 长度 >= 2，并在 eval-suite 新增同类回归样本",
  "status": "open | fixed | verified"
}
```

## 5. 代码级 RSI 自进化闭环（Codex 执行协议）

```text
1. snapshot  -> 在隔离 git worktree 读取当前 metrics/baseline.json
2. harvest   -> 从 ai_invocations(status!=ok)、教师改判差异、压测超阈值项提取 Bad Case
3. compile   -> 将 Bad Case 编译为冻结的可执行回归测试（写入 eval-suite / tests/regressions）
4. mutate    -> 仅修改允许变异面（业务代码 / 并发参数 / SQL 索引 / Prompt / Skill 正文）
5. verify    -> 运行 pnpm verify（AST 禁注释 + 拓扑校验 + 单测/集成 + 平台压测 + pnpm eval）
6. decide    -> 全部硬门禁通过 且 目标指标较 baseline 净提升 且 零退化 => 自动 commit 并更新 baseline
                否则 => git reset 丢弃本次变异，记录失败原因到 metrics/history.jsonl
```

**记录格式（`metrics/history.jsonl`）**

```json
{
  "commit": "a1b2c3d",
  "base_commit": "9z8y7x6",
  "target_metric": "grader_fp_rate",
  "before": 0.082,
  "after": 0.041,
  "delta": -0.041,
  "new_regression_tests": ["reg_empty_quote_hit"],
  "decision": "keep | revert",
  "reason": "Zod 强制 hit 时 quote >= 2 且新增 3 条模糊表达样本后误判率下降"
}
```

**交付命令约定**：`pnpm verify` 一键串行跑完所有硬门禁与双评测并产出机器可读 JSON，作为 RSI 判分的唯一裁判。
