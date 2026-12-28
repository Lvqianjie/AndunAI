# 01 MODULES — 领域枚举、状态机、仿真内核与确定性 AI 流水线

## 1. 领域枚举（`packages/shared-schema/src/enums.ts`）

源自《工艺设备巡检要点》与岗位任务边界，前后端、题本、Skills 与复核筛选共用（**必选清单化 SOP**）：

```ts
export type UserRole = 'student' | 'teacher' | 'admin';
export type JobRole = 'operator' | 'safety';
export type TaskMode = 'train' | 'exam';
export type CaseStatus = 'draft' | 'published' | 'archived';
export type AttemptStatus = 'in_progress' | 'submitted' | 'reviewed';
export type AiStatus = 'pending' | 'completed' | 'failed';
export type Verdict = 'hit' | 'miss' | 'uncertain';
export type AssessmentLayer = 'rule' | 'ai' | 'teacher';

export type InspectionMethod =
  | 'visual'            // 望：跑冒滴漏、颜色、位置、仪表读数
  | 'audio_smell'       // 闻：异响/异味（剧毒/挥发介质靠近闻触发红线）
  | 'inquire'           // 问：交接班、岗位通信、负荷/天气变化
  | 'instrument_check'  // 切：专用测温/测振工具（未确认工具触发红线）
  | 'dcs_trend';        // 中控：监控画面、报警生命周期、历史趋势

export type HazardCategory =
  | 'process_param'
  | 'leak'
  | 'interlock'
  | 'safety_accessory'
  | 'design_mismatch';

export type ErrorGapType =
  | 'missed_clue'
  | 'weak_evidence'
  | 'role_mismatch';
```

## 2. `packages/sim-engine` 纯函数接口

```ts
export interface SignalValue {
  tag: string;
  value: number | null; // null = 缺测/断流，严禁转 0
  unit: string;
  alarm?: 'normal' | 'warning' | 'critical';
}

export interface SignalSnapshot {
  signal_time: number;
  values: Record<string, SignalValue>;
}

export function compileCase(
  baseSchema: CaseSchema,
  patch?: VariantPatchOverride
): CompiledCaseSchema;

export function getSignalsAt(
  compiled: CompiledCaseSchema,
  step: number,
  signalTimeSec: number
): SignalSnapshot;

export function evaluateRules(
  compiled: CompiledCaseSchema,
  events: AttemptEvent[]
): {
  rule_score: number;
  redline_hits: Array<{ rule_id: string; reason: string; event_id: string }>;
  verdicts: Array<{ rubric_item_id: string; verdict: Verdict; reason: string }>;
};

export function validateCaseGraph(
  compiled: CompiledCaseSchema
): {
  ok: boolean;
  errors: Array<{
    code: 'UNREACHABLE_NODE' | 'DEAD_END' | 'DANGLING_REDLINE' | 'MISSING_RUBRIC' | 'INVALID_PATCH';
    node_id?: string;
    detail: string;
  }>;
};
```

**SOP、仿真操作、垂直文案与红线规则（源自《工艺设备巡检要点》）**
- **清单化可验证原则**：对齐“清单化、可测量、可追溯、可考评、可执行”与“一切处于受控状态”。一般装置现场巡检间隔 ≤ 2h，“两重点一重大” ≤ 1h；工艺卡片明确正常控制范围、偏离后果与纠偏步骤。
- **流程简、操作真**：3 步教学循环不删减核心工业操作——中控保留 `HH/H/L/LL` 多级报警确认（`active → ack → cleared`）、PID/调节阀（`PV/SP/OP`、`MAN/AUTO`）、联锁状态核查与弹窗（`投入联锁`/`切除` + 触发条件表达式）及对讲发起现场核实；现场保留白底红针耐震压力表动态读数、阀门开度与远传对比、安全附件检查，以及**红外测温枪 / 听音棒与测振仪 / 便携式气体检测仪**工具接口。所有读数统一由 `getSignalsAt` 驱动（严格区分 `null` 缺测与 `0`）。
- **垂直隐患与交接班语料（写入题本与 Coach/Grader Skill）**：
  - `visual`（望·眼勤）：跑冒滴漏、设备及零部件位置/颜色变化、就地表盘与远传一致性、安全附件完好性。
  - `audio_smell`（闻·耳鼻勤）：辨异响与气味变化；**剧毒/挥发/刺激性气体区域严禁盲目靠近嗅闻**。
  - `inquire`（问·嘴勤）：涵盖“一问自己”（天气/负荷/人员/操作指标变化）与“二问同事”（交清“在做什么、要做什么、如何去做”及前班未完成工作，防信息传递偏差）。
  - `instrument_check`（切·手勤）：强调专用工具检测与操作前“空手模拟操作程序与动作”，切忌乱摸乱碰引起误操作。
  - `process_param`：偏离工艺卡片正常控制范围；低温工况未按周期巡检盘泵导致冻凝/泵头裂纹风险。
  - `leak`：垫片/焊缝渗漏；警惕“反复换垫片氨水试漏却未排查减薄根因”的治标误判。
  - `safety_accessory`：气体探测器探头被塑料膜包裹、就地压力表与远传仪表共用测点、顶部开式安全阀/泵出口缺管道安全阀。
  - `interlock`：DCS 低低液位/汽包联锁非授权处于`切除`状态，未执行审批或恢复措施。
  - `design_mismatch`：现场材质、吹扫管线或表计配置与 P&ID 设计不符（如私改聚丙烯塑料管、违规增设杂用空气吹扫管线）。
- 训练与考试模式均**允许带着漏项提交**（不靠按钮变灰替学生查漏），漏项由 `evaluateRules` 计分。
- 剧毒/挥发/刺激性介质选 `audio_smell`、未切换专用工具执行 `instrument_check` 或非授权切除联锁时，`evaluateRules` 直接产出 `redline_hits`。
- `variant_patch` 可覆写参数、报警阈值、故障时刻、分支条件与采分点；第一阶段 3D 几何拓扑不变，仅读数/指针、报警、趋势、附件状态显隐与题本条件随补丁变化。

## 3. 作答状态机（极简 3 步教学循环 · 对齐真实巡检闭环）

```text
01 找证据 (五勤取证/清单化SOP/中控对账) -> 02 做决定 (初判依据 -> 情境变化/可改判；train 内嵌 Coach) -> 03 看错因再练 (submitted -> reviewed -> 变式补练)
```

- **顶栏 3 行交接与工艺卡片摘要**（常驻，不单独占一步）：①装置工况、工艺卡片正常范围、负荷与天气/季节提示；②前班交接遗留（“在做什么/要做什么/如何去做”，含近期重复缺陷记录）；③本岗位操作与联锁权限边界。
- **01 找证据（落实“五勤”与“就地-远传”互验）**：中控先看 PFD 介质管线/报警生命周期/趋势与联锁态，再发起对讲要求现场核实；现场按“望闻问切”选专用工具取证（测温/测振/气检），核对安全附件与 P&ID 一致性，每条证据带位号、读数（区分缺测 `null`）、检查方式与隐患分类。
- **02 做决定（初判 → 动态情境变化 → 可改判）**：提交初判与依据后触发真实工况推进（如参数进一步偏离、对讲回执返回或暴露“治标未根治”新线索），允许改判并留存前后依据轨迹；`train` 模式内嵌 1–2 轮 Coach 追问（严禁泄题），`exam` 模式静默。
- **03 看错因再练（可追溯、可考评）**：同步产出规则分与红线，异步 SSE 推 AI 诊断单（3 类错因 + 原话高亮），提供“查看对面岗位此刻视角”切换标签（还原同刻中控 vs 现场信息差）与按错因定向推荐变式补练（`variant_patch`）。

| 当前状态 | 输入动作 | 守卫条件 | 下一状态 | 副作用 |
| --- | --- | --- | --- | --- |
| `in_progress` | `save_evidence` | `status == 'in_progress'`；`expected_version` 匹配 | 不变（`version + 1`） | 写 `attempt_events` + `evidence_items`；可选单图视觉校验 |
| `in_progress` | `stall_detected` | 仅 `train`；前端节流检测停留 > 60s 且无取证 | 不变 | 写摘要事件，触发边缘微胶囊（高频镜头移动不进库） |
| `in_progress` | `submit_step` | `exam` 禁改已提交 `step`；`expected_version` 匹配 | 由确定性规则推进 `01 -> 02 -> 03`（含情境变化回执） | 写事件；`train` 触发 Coach 流水线 |
| `in_progress` | `skip_unavailable_coach` | 仅在显式发生 `COACH_TIMEOUT` / `COACH_GUARD_BLOCKED` 后允许 | 推进当前决策分支 | 写 `coach_unavailable` 审计事件防死锁 |
| `in_progress` | `submit_attempt` | 幂等键未重复 | `submitted` | 同步 `evaluateRules`；入队 BullMQ `grade_attempt`；80ms 内返回 |
| `submitted` | `grade_completed` | Worker 校验完成 | `submitted`（`ai_status='completed'`） | 写 `assessments(layer='ai')`；含 `uncertain`/红线置 `needs_review=true` |
| `submitted` | `grade_failed` | BullMQ 重试 2 次仍失败 | `submitted`（`ai_status='failed'`） | 置 `needs_review=true` 进教师复核队列 |
| `submitted` | `teacher_review` | 本班 `teacher` 或 `admin`；必填 `reason` | `reviewed` | 追加 `assessments(layer='teacher')`、更新 `final_score`、写审计 |

## 4. 确定性 AI 流水线（模型 = 单次输入/输出节点）

**核心原则**：路径由工程师代码写死。**没有自主 `tool_call` 循环**；宿主代码按确定规则从 `packages/skills-registry/` 读取对应文件并计算 SHA-256 写入 `skill_content_hash`，拼装 Prompt 后发起单次 DeepSeek 请求，结果过 Zod + 确定性规则校验。

```text
packages/skills-registry/
  common/
    device-tags.md
  coach/
    operator/cooling-water-anomaly.md
    safety/pump-leak-sop.md
    followups/allowed-followups.json
  grader/
    rubrics/ethanol-export-rubric.json
    examples.json
```

### 4.1 Coach 流水线（全异步入队 + Pub/Sub → SSE，固定 A → 校验 → B → 校验）

API 进程不阻塞等待 DeepSeek；上下文每次从 `attempt_events` 确定性重建（不在 Redis 存第二份对话历史）：

```text
API 收到追问请求 -> 校验幂等/乐观锁 -> 入队 BullMQ coach_job -> 立即返回 202 { job_id }
  -> ai-worker 异步消费（零阻塞、零轮询）：
     1. 组装输入（公开信号 + 证据清单 + 去标识回答 + 匹配的 coach/ Skill 正文 + 允许追问 ID）
     2. 节点 A（DeepSeek，低温度，非流式，timeout=2500ms）
        输出：{ "gap_type": "missed_clue" | "weak_evidence" | "role_mismatch", "missing_refs": string[], "selected_followup_id": string }
     3. 代码硬校验 A：Zod Schema + selected_followup_id ∈ allowed_followup_ids
     4. 节点 B（DeepSeek，异步流式，timeout=5000ms）
        输入：节点 A 输出 + 原文；仅生成面向学生的追问文本（1~2 句）
     5. 代码硬校验 B：禁用词拦截（正确答案 / 你答错了 / 采分点 / 应该选）
     6. 逐 token publish 到 Redis Pub/Sub -> api-server SSE 实时推送前端
     7. 审计记录异步入队写入 ai_invocations；任一步失败发送 error_code（COACH_TIMEOUT / COACH_GUARD_BLOCKED）
```

**轮次推进**：是否进入第 2 轮追问完全由宿主代码按确定性条件判断（`followup_round < 2` 且当前节点尚未完成独立核实），不由模型决定。

### 4.2 Grader 流水线（BullMQ 异步 + 受控并发逐条执行）

```text
submit_attempt -> 同步算 evaluateRules + 入队 BullMQ grade_attempt -> 立即返回（< 80ms）
  -> ai-worker 读取完整 attempt_events、evidence_items 与 grader/rubrics/*.json
  -> 对所有 rubric_item 使用 Promise.allSettled + 并发上限受控并行调用 Grader 节点
     （单条 DeepSeek timeout=15000ms，单条独立最多重试 2 次，互不阻塞）
     输出：{ "rubric_item_id": string, "verdict": "hit"|"miss"|"uncertain", "quote": string, "confidence": number, "reason": string }
  -> 代码硬校验：
     1. Zod Schema 校验
     2. verdict === 'hit' 时，归一化比对 quote 是否为学生原文非空子串；不匹配强制改为 'uncertain'
     3. confidence < 0.75 时，强制改为 'uncertain'
  -> 汇总异步写入 assessments(layer='ai') 与 ai_invocations
  -> 若存在 uncertain / redline_failed / 任一条 retries 耗尽失败，置 needs_review = true
  -> 发布 Redis Pub/Sub 完成事件 -> api-server SSE 推送前端（零轮询）
```

### 4.3 教练主动介入规则（仅 `train` 模式，全部由代码判断）
- **卡顿**：单一 `step` 停留 > `60s` 且有效取证数为 0 → 返回边缘微胶囊，学生点击才启动 Coach 流水线。
- **跳步高危动作**：未执行任何 `inquire` / `instrument_check` / `dcs_trend` 核实即准备提交调节/上报 → 提交前展示轻确认条。
- **证据与文字矛盾**：取证位号与书面理由提及位号无交集 → 注入 Coach 节点 A 输入。
- **冷却**：同类行为单次作答 ≤ `1` 次；任意两次主动提醒间隔 ≥ `90s`。

### 4.4 单图按需视觉校验（可选，不阻塞主链路）
- 仅在学生保存 3D 框选取证截图且配置 `LLM_MODEL_VISION` 时，异步发起单次视觉校验并写入 `evidence_items.vision_check`；失败记录 `error_code`。

### 4.5 确定性知识增强（纯提示词注入，零向量库）
- **零向量、零自主检索**：不引入 `pgvector`、Embedding 或自主 `tool_call`；所有领域知识以版本化 Markdown/JSON 存放在 `packages/skills-registry/kb/`，由宿主代码按确定性规则精确加载并拼入 Prompt。
- **四类核心知识包**（按 `role` + `case_code` + `device_tags` + `hazard_category` + `mode` 精确选取）：
  1. 规程与法规（`regulation/`）：《安监总管三〔2012〕103号》、《应急〔2019〕78号》及岗位巡检频次/联锁管理条款。
  2. 国家/行业标准（`standards/`）：`HG 20559-1993`（P&ID 基本单元）、`GB/T 30579-2022`（承压设备损伤模式）、`GB/T 38109-2019`（安全附件及仪表）摘要条款。
  3. 典型隐患与事故案例（`hazards/`）：《工艺设备巡检要点》真实案例（探头塑料膜包裹、共用测点、DCS 低低液位联锁切除、开式/缺出口安全阀、与 P&ID 材质不符、低温未盘泵、重复渗漏仅换垫片治标）。
  4. 装置位号与工艺卡片（`process/`）：正常控制范围、偏离后果、介质风险与“五勤”操作要点。
  5. **场景图片与标准标注案例图（`visual-examples/`）**：每张标准样本图配套同目录 `annotation.json`（位号、异常区域框/说明、判定依据、对应标准条款、红线警示），覆盖典型场景（正常/异常表盘与指针、气体探头塑料膜包裹、共用测点、开式/缺出口安全阀、材质/吹扫管线不符、DCS 联锁`投入/切除`界面截图、法兰渗漏/低温结霜）。按需用于：①单图视觉校验（`LLM_MODEL_VISION`）的 few-shot 对照样本；②`train` 复盘页与教师复核台的“标准对照图”；③`eval-suite` 视觉回归样本。**文本-only Coach/Grader 主链路不无条件塞图以控延迟与成本**。
- **注入隔离与溯源**：每条注入片段（含图片 `visual_ref`）带稳定 `kb_ref`（文件#条款）与预算上限截断；**`exam` 模式严禁向 Coach/学生侧注入采分点、标准答案、标注图或案例结论片段**。模型仅允许引用本次注入的条款，禁编造标准编号；每次调用将 `kb_version`、`kb_refs` 与 `kb_content_hash`（SHA-256）写入 `ai_invocations`。
