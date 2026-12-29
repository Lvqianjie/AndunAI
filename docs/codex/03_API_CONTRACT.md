# 03 API CONTRACT — 三端最小接口契约

## 1. 通用规范

- **鉴权**：除 `/api/auth/login` 外均需 `Authorization: Bearer <jwt>`。
- **分域校验**：`/api/student/*` 仅限 `student`；`/api/teacher/*` 仅限 `teacher`；`/api/admin/*` 仅限 `admin`。越权统一返回 `403 FORBIDDEN`。
- **幂等与并发控制**：所有修改 `attempt` 状态的 POST 请求必填 `event_id` 与 `expected_version`。重复 `event_id` 直接返回原结果（不重复写入）；版本不匹配返回 `409 VERSION_CONFLICT`。
- **统一错误体**：
```json
{
  "error_code": "COACH_TIMEOUT",
  "message": "AI 追问超时，请重试",
  "request_id": "req_01J9..."
}
```
- **错误码清单**：`UNAUTHORIZED`、`FORBIDDEN`、`NOT_FOUND`、`VALIDATION_ERROR`、`VERSION_CONFLICT`、`EXAM_STEP_LOCKED`、`COACH_TIMEOUT`、`COACH_GUARD_BLOCKED`、`CASE_GRAPH_INVALID`、`LLM_UPSTREAM_ERROR`。

## 2. 公共认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | `{ account, password }` → `{ token, user: { id, role, display_name } }` |
| GET | `/api/auth/me` | 返回当前登录用户信息与绑定班级列表 |

## 3. 学生端（`/api/student/*`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/student/tasks` | 所属班级任务列表（分 `train` / `exam` / `completed`） |
| POST | `/api/student/tasks/join` | `{ task_code }` 加入对应任务 |
| POST | `/api/student/attempts` | `{ task_id, role }` 开题；锁定 `case_version_id` 与可选 `variant_patch_id` |
| GET | `/api/student/attempts/:id` | 返回当前节点允许可见的题本内容、最新 `version`、已存证据与当前 `SignalSnapshot` |
| POST | `/api/student/attempts/:id/evidence` | 保存取证（含 `inspection_method`、`hazard_category`、`source_id`、`note`、可选 `object_key`） |
| POST | `/api/student/attempts/:id/uploads/presign` | 获取 MinIO/OSS 截图直传预签名 URL |
| POST | `/api/student/attempts/:id/step` | 提交本步判断/依据/处置并推进状态机；`exam` 模式拒改已提交步骤 |
| POST | `/api/student/attempts/:id/coach` | **异步入队**：立即返回 `202 { job_id }`，由 `ai-worker` 执行 `A → 校验 → B → 校验` 并经 Redis Pub/Sub 推至 SSE（零阻塞、零轮询） |
| POST | `/api/student/attempts/:id/intervene` | 上报结构化行为事件（停留/跳步），仅 `train` 模式返回是否亮起微胶囊 |
| POST | `/api/student/attempts/:id/submit` | 交卷：80ms 内返回 `{ rule_score, redline_hits, ai_status: 'pending' }` 并入队 BullMQ |
| GET | `/api/student/attempts/:id/report` | 获取规则分、红线、AI 采分点明细（带 `quote`）、错因标签与推荐变式题 |
| GET | `/api/student/attempts/:id/events/stream` | **SSE**：订阅异步评阅完成推送（`grade_completed` / `grade_failed`） |
| POST | `/api/student/attempts/:id/appeals` | `{ reason }` 发起成绩申诉 |
| GET | `/api/student/profile` | 个人 5 项能力历次记录与准入状态 |

### 示例：`POST /api/student/attempts/:id/evidence`
```json
{
  "event_id": "evt_01J9...",
  "expected_version": 3,
  "step": 0,
  "signal_time": 523,
  "source_id": "PI-101A",
  "inspection_method": "visual",
  "hazard_category": "process_param",
  "camera_or_tag": "V3",
  "object_key": "evidence/att_01J9/01.png",
  "note": "泵出口就地压力表 0.311 MPa(g)"
}
```

### 示例：Coach SSE 事件帧
```text
event: status
data: {"label":"已核对当前节点规程"}

event: token
data: {"delta":"你判断出口压力异常，"}

event: done
data: {"followup_id":"fu_verify_independent_pressure","evidence_gap_type":"weak_evidence"}

event: error
data: {"error_code":"COACH_TIMEOUT","message":"AI 追问超时，请重试"}
```

## 4. 教师端（`/api/teacher/*`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/teacher/classes` | 仅返回当前教师绑定的班级 |
| GET / POST | `/api/teacher/tasks` | 查询/创建训练或考试任务（自动生成 6 位 `task_code`） |
| GET | `/api/teacher/reviews` | 复核队列，支持筛选 `uncertain` / `failed` / `redline` / `appeal` |
| GET | `/api/teacher/attempts/:id/replay` | 返回完整 `attempt_events` + `evidence_items` + `assessments` 供时间轴回放 |
| POST | `/api/teacher/attempts/:id/review` | 提交教师改判（必填 `rubric_item_id`, `verdict`, `score`, `reason`），追加 `assessments(layer='teacher')` 与 `audit_logs` |
| GET | `/api/teacher/analytics` | 读取 `mv_class_task_stats` / Redis 缓存返回班级统计 |
| GET | `/api/teacher/exports/admission` | 导出含成绩与评分依据摘要的 CSV/XLSX 准入名单 |
| GET / POST | `/api/teacher/cases` | 提交/查看题本与 `variant_patch` 草稿 |

## 5. 管理员端（`/api/admin/*`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET / POST / PATCH | `/api/admin/users` | 账号查询、创建/批量导入、角色与启用状态变更 |
| POST | `/api/admin/cases/:id/validate` | 调 `validateCaseGraph` 执行 Schema + 图连通性 + 无头试跑 |
| POST | `/api/admin/cases/:id/publish` | 校验通过后发布为 `published` 并归档旧版本 |
| GET / PATCH | `/api/admin/ai-config` | 模型路由、超时上限、Skill 白名单、禁用词库配置 |
| GET / POST | `/api/admin/kb/versions` | 列表/新建知识版本草稿（`kb_versions`） |
| GET / POST / PATCH / DELETE | `/api/admin/kb/versions/:vid/assets` | 知识资产 CRUD（规程条款/标准/工艺卡片/案例图+`annotations_json`/题库/`answer_key`/`rubric` 及隔离标志） |
| POST | `/api/admin/kb/versions/:vid/uploads/presign` | 获取案例图/标准标注图直传预签名 URL |
| GET | `/api/admin/kb/versions/:vid/diff` | 返回草稿与线上已发布版本的条目 Diff 及隔离开关误配预警（如 `answer_key`/`rubric` 误开给 Coach/exam） |
| POST | `/api/admin/kb/versions/:vid/publish` | 校验并发布为不可变 `published` 版本（阻断隔离误配），生成 `content_hash` 并写入 `audit_logs` |
| GET | `/api/admin/health/preflight` | 一键考前体检：返回 DB / Redis / MinIO / AI 上游连通性、当前 `kb_version` 与案例无头试跑状态 |
| POST | `/api/admin/eval-suite/run` | 触发离线回归评测并返回一致率/复核率/泄题率 |
| GET | `/api/admin/audit` | 检索 `ai_invocations`（含 `prompt_version` / `skill_content_hash` / `kb_version` / Token 消耗）与 `audit_logs` |
