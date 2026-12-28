# 00 ARCHITECTURE — 安盾AI（化安研判）最小化架构约束

> 面向编码智能体（Codex）执行。只写锁定约束，不写背景说明。

## 1. 目标与边界

本阶段交付**可供他人独立体验的本地部署端到端版本**，覆盖：
- 三端账号分流：`student` / `teacher` / `admin`
- 双岗核心闭环：`ethanol_export` 1 个主案例 + 1 个 `variant_patch`（复用 `docs/乙醇外输实训_V1.1`），含中控 2D + 安全员 3D 巡检取证、望闻问切清单化 SOP、提交判断、确定性流水线追问、交卷规则判分、异步逐条评阅、教师时间轴回放与改判
- 技术验证：真实 PG + Redis/BullMQ + DeepSeek（共用模型），含可量化的测试与 Codex 自迭代 Bad Case 记录

**本阶段不做**：可视化题本拖拽编辑器、化危为安式资讯/课程门户、复杂 RAG / 向量库、自主多轮 Agent Tool Loop、多人联机、移动端适配、跨校多租户、连续视频流 VLM 监控。

## 2. 技术栈锁定

| 层 | 选型 | 备注 |
| --- | --- | --- |
| Monorepo | pnpm workspaces + TypeScript 5 | 统一 tsconfig 与 Zod Schema |
| 前端 | React 18 + Vite + Tailwind CSS + Radix Colors + Framer Motion | 三端路由懒加载独立分包 |
| 3D | Three.js r180+（WebGL 2） | 直接复用 `docs/乙醇外输实训_V1.1` 场景；变式阶段几何拓扑不变 |
| 后端 API | Node.js 22 LTS + Fastify 5 | 同进程调用 `packages/sim-engine` |
| Worker | Node.js 22 LTS + BullMQ | 消费 `grade_attempt` 异步评阅任务 |
| AI 节点 | 确定性工作流 + DeepSeek OpenAI 兼容接口（`pi-agent` 节点封装） | **禁止自由 tool_call 循环**，模型只是流水线上单次输入/输出的纯节点 |
| 数据库 | PostgreSQL 16 | 参数化 SQL，使用 `02_DATABASE.sql` |
| 缓存/队列 | Redis 7 | 热点缓存、幂等锁、BullMQ、限流 |
| 对象存储 | MinIO（本地 docker-compose）/ S3 兼容 | 存 `.glb`、`.ktx2`、取证截图 |

## 3. 目录骨架（新开发仓库）

```text
apps/
  web/                    # 前端（src/routes/{login,student,teacher,admin}）
  api/                    # Fastify API（src/modules/{auth,student,teacher,admin}）
  ai-worker/              # BullMQ consumer + Grader 确定性流水线
packages/
  shared-schema/          # Zod schemas、领域枚举、API DTO、ErrorCode
  sim-engine/             # 纯函数仿真内核（迁移自 engine.mjs / signals.js）
  skills-registry/        # 静态隔离文本资产：{common,coach,grader}（由宿主按确定规则加载）
  eval-suite/             # 脱敏回归样本 + 回归脚本 + bad_cases.jsonl
  ui-kit/                 # Radix 语义 Token、动效常数、基础组件
```

## 4. 开发仓库终身维护与硬约束（DO / DON'T）

**DO**
- **代码即唯一真实上下文**：开发仓库文档与代码的具体信息交集为 0；文档只写业务需求与维护规则，不重复写字段/接口/表结构。
- **零注释硬拦截**：所有源码与测试文件禁止注释（仅豁免 shebang 与工具指令），挂进 pre-commit 与 CI 的 ESLint/AST 检查硬拦截。
- **部署与拓扑代码化**：用 `compose.yaml` 与拓扑校验脚本声明并验证网络暴露边界、端口、持久化卷与健康检查。
- **依赖严格单向**：`apps/*` → `packages/*`；`packages/sim-engine` 零 DB / HTTP / UI 依赖。
- **确定性流水线**：所有流程分支、Skill 选择、重试次数与跳转全部写死在代码里；模型只执行单次无状态调用并返回严格 Zod 校验后的结构。
- **全异步非阻塞（零空转/零阻塞）**：
  - 全部 AI 推理（Coach 追问、Grader 评阅、Vision 单图校验）、审计日志写库、物化视图刷新（`CONCURRENTLY`）全部异步化，主请求只做快校验 + 写核心状态 + 入队，不阻塞等待上游 LLM。
  - 状态通知全部采用事件驱动：**BullMQ + Redis Pub/Sub → SSE 推送**，严禁前端/后端使用 `while` 忙等或高频 `setInterval` 轮询数据库。
  - Grader 多条采分点使用受控并发（`Promise.allSettled` + 并发上限）执行，禁止串行死等。
  - Node.js 主线程严禁同步 I/O（`readFileSync` 等）；前端 3D 重计算或压缩逻辑放构建期/Web Worker。
- 每次写操作携带 `event_id`（唯一幂等）与 `expected_version`（乐观锁）；多轮追问上下文每次从 `attempt_events` 确定性重建。
- 严格区分缺测 `null` 与数值 `0`。
- 每次模型调用写入 `prompt_version`、`skill_refs`、`skill_content_hash`、`latency_ms`、`status`、`error_code`。
- 新方案通过测试后立即删除被替代的旧实现。

**DON'T**
- **严禁静默兜底/假模板/Mock 数据**：Coach 节点超时或拦截命中直接返回显式 `error_code`（前端显示错误与重试；连续重试仍失败允许显式记录 `coach_unavailable` 后跳过以防死锁），禁止用固定中性句子冒充 AI；Grader 重试 2 次仍失败标 `ai_status = 'failed'` 并进 `pending_review`，禁止伪造评分。
- **严禁同步阻塞与轮询空转**：禁止在 API 事务内同步调 LLM 或刷新统计视图，禁止轮询 DB 等待异步结果。
- **严禁自主 Agent 循环**：不开放模型自行决定调工具、选分支或读越权文件。
- 严禁把 `grader/`、`answers/` 或未解锁节点下发给学生端或注入 Coach 节点。
- 严禁在 API 前缀鉴权之外跳过 `user_id` / `class_ids` 行级过滤。
- 严禁将 `.glb` / 截图二进制存入 PostgreSQL。
- 严禁把高频镜头视角移动全量刷入 PostgreSQL `attempt_events`。
- 严禁在拖拽 3D 视角、框选或文本输入期间弹出主动提示。
- 考试模式（`mode = 'exam'`）严禁下发提示、微胶囊或允许修改已提交步骤。

## 5. 环境变量契约（`.env.example`）

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/andun_ai
REDIS_URL=redis://localhost:6379
JWT_SECRET=change_me_in_prod
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=andun-assets
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-chat
LLM_MODEL_VISION=
COACH_TIMEOUT_MS=5000
GRADER_TIMEOUT_MS=15000
```

## 6. 交付运行要求

- 根目录提供 `compose.yaml`（PostgreSQL 16、Redis 7、MinIO）及拓扑校验脚本。
- 提供一键命令：`pnpm lint`（含禁注释 AST 检查）、`pnpm db:migrate`、`pnpm db:seed`（3 角色测试账号 + 1 班级 + `ethanol_export` 题本 + 1 个 `variant_patch`）、`pnpm dev`、`pnpm test`、`pnpm eval`。

## 7. Codex 自主权限与替换空间

**只锁结果与硬边界，不锁死实现手法**。Codex 拥有最大自主权进行调试、压测、重构和库替换：

- **可自由替换/优化**：第 2 节技术栈为默认起点；ORM/查询层、前端状态管理、队列封装、SSE/Stream 传输实现、Redis Pub/Sub 细节、图表库、动效库、目录细分子层、Prompt 措辞与 Skill 切片粒度、并发上限与超时参数，均可在实测更优时自主替换，并在提交记录中附实测依据。
- **可自主迭代**：自行构造评测样本、跑 `pnpm eval` 和压测、定位 Bad Case、修改代码与 Prompt 直到达标；发现冗余抽象或被替代的旧实现直接删除。
- **不可突破的硬边界**：三端与双角色隔离、零代码注释 AST 硬拦截、全异步非阻塞零空转、确定性主链路（无自由 tool_call 循环）、缺测 `null ≠ 0`、零静默兜底/假数据、平台与智能体双评测门禁。

## 8. 开发过程代码级 RSI 自进化边界

自进化贯穿**整个软件开发过程（从 T1 起每轮迭代）**，全部落在**可执行代码、回归样本、基准指标与 Git 提交**上，禁止仅写反思文档。

- **唯一允许变异面**：`apps/*`、`packages/sim-engine`、`packages/skills-registry`、`packages/ui-kit`、查询索引、并发与超时参数、Prompt 模板。
- **只读锁定面（防作弊红线）**：`packages/eval-suite` 的金标答案与通过阈值、零注释 AST 规则、RBAC 越权测试、`compose.yaml` 暴露端口校验。任何对锁定面的改动必须经人工审查，禁止 RSI 自动修改。
- **单向进化原则**：每次线上失败或压测退化，必须先编译成一条失败的可执行回归测试，再改代码使之变绿。
