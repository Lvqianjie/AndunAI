-- 02_DATABASE.sql — PostgreSQL 16 最小可执行 DDL

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 账号与角色
CREATE TABLE users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE classes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE class_members (
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role     TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
  PRIMARY KEY (class_id, user_id)
);

-- 2. 题本快照与变式补丁
CREATE TABLE case_versions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_code   TEXT NOT NULL,
  version     INT NOT NULL,
  title       TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  schema_json JSONB NOT NULL,
  rubric_json JSONB NOT NULL,
  created_by  UUID NOT NULL REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (case_code, version)
);

CREATE TABLE variant_patches (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_case_version_id UUID NOT NULL REFERENCES case_versions(id) ON DELETE CASCADE,
  patch_code           TEXT NOT NULL,
  title                TEXT NOT NULL,
  override_json        JSONB NOT NULL,
  status               TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (base_case_version_id, patch_code)
);

-- 3. 班级任务
CREATE TABLE tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id        UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  case_version_id UUID NOT NULL REFERENCES case_versions(id),
  mode            TEXT NOT NULL CHECK (mode IN ('train', 'exam')),
  task_code       CHAR(6) NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  start_at        TIMESTAMPTZ,
  end_at          TIMESTAMPTZ,
  config_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by      UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. 作答记录
CREATE TABLE attempts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id          UUID NOT NULL REFERENCES tasks(id),
  user_id          UUID NOT NULL REFERENCES users(id),
  role             TEXT NOT NULL CHECK (role IN ('operator', 'safety')),
  variant_patch_id UUID REFERENCES variant_patches(id),
  step             INT NOT NULL DEFAULT 0,
  version          INT NOT NULL DEFAULT 0,
  status           TEXT NOT NULL CHECK (status IN ('in_progress', 'submitted', 'reviewed')),
  rule_score       NUMERIC(5,2),
  redline_failed   BOOLEAN NOT NULL DEFAULT FALSE,
  ai_status        TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending', 'completed', 'failed')),
  needs_review     BOOLEAN NOT NULL DEFAULT FALSE,
  final_score      NUMERIC(5,2),
  started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at     TIMESTAMPTZ
);

CREATE INDEX idx_attempts_user_task ON attempts(user_id, task_id);
CREATE INDEX idx_attempts_review_queue ON attempts(needs_review, status, submitted_at DESC);

-- 5. 不可变事件流（幂等 + 时间轴回放源）
CREATE TABLE attempt_events (
  id           BIGSERIAL PRIMARY KEY,
  attempt_id   UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  event_id     TEXT NOT NULL,
  seq          INT NOT NULL,
  step         INT NOT NULL,
  op_type      TEXT NOT NULL,
  triggered_by TEXT NOT NULL DEFAULT 'user' CHECK (triggered_by IN ('user', 'after_coach')),
  signal_time  INT NOT NULL,
  payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, event_id),
  UNIQUE (attempt_id, seq)
);

CREATE INDEX idx_attempt_events_payload ON attempt_events USING GIN (payload);

-- 6. 取证记录
CREATE TABLE evidence_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id        UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  event_id          TEXT NOT NULL,
  source_id         TEXT NOT NULL,
  inspection_method TEXT NOT NULL CHECK (inspection_method IN ('visual', 'audio_smell', 'inquire', 'instrument_check', 'dcs_trend')),
  hazard_category   TEXT CHECK (hazard_category IN ('process_param', 'leak', 'interlock', 'safety_accessory', 'design_mismatch')),
  object_key        TEXT,
  camera_or_tag     TEXT,
  note              TEXT NOT NULL,
  signal_snapshot   JSONB NOT NULL,
  vision_check      JSONB,
  step              INT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_evidence_attempt ON evidence_items(attempt_id, step);

-- 7. AI 调用与版本溯源审计
CREATE TABLE ai_invocations (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id         UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  node_role          TEXT NOT NULL CHECK (node_role IN ('coach', 'grader', 'vision')),
  model_name         TEXT NOT NULL,
  prompt_version     TEXT NOT NULL,
  skill_refs         TEXT[] NOT NULL DEFAULT '{}',
  skill_content_hash TEXT,
  kb_version         TEXT,
  kb_refs            TEXT[] NOT NULL DEFAULT '{}',
  kb_content_hash    TEXT,
  latency_ms         INT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('ok', 'error', 'blocked', 'timeout')),
  error_code         TEXT,
  raw_valid_json     JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_invocations_attempt ON ai_invocations(attempt_id, created_at DESC);
CREATE INDEX idx_ai_invocations_version ON ai_invocations(node_role, prompt_version, status);

-- 8. 三层评价结果（只追加，不覆盖）
CREATE TABLE assessments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id     UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  layer          TEXT NOT NULL CHECK (layer IN ('rule', 'ai', 'teacher')),
  rubric_item_id TEXT NOT NULL,
  verdict        TEXT NOT NULL CHECK (verdict IN ('hit', 'miss', 'uncertain')),
  quote_text     TEXT,
  confidence     NUMERIC(4,3),
  reason         TEXT NOT NULL,
  reviewer_id    UUID REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_assessments_attempt_layer ON assessments(attempt_id, layer);

-- 9. 申诉记录
CREATE TABLE appeals (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id),
  reason     TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. 全局审计日志
CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    UUID NOT NULL REFERENCES users(id),
  actor_role  TEXT NOT NULL,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  detail_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. 学情看板物化视图（避免考试高峰聚合 attempt_events）
CREATE MATERIALIZED VIEW mv_class_task_stats AS
SELECT
  t.class_id,
  t.id AS task_id,
  COUNT(a.id) AS total_attempts,
  COUNT(a.id) FILTER (WHERE a.status IN ('submitted', 'reviewed')) AS completed_attempts,
  COUNT(a.id) FILTER (WHERE a.needs_review) AS review_pending_count,
  ROUND(AVG(COALESCE(a.final_score, a.rule_score)), 2) AS avg_score
FROM tasks t
LEFT JOIN attempts a ON a.task_id = t.id
GROUP BY t.class_id, t.id;

CREATE UNIQUE INDEX idx_mv_class_task_stats ON mv_class_task_stats(class_id, task_id);

-- 12. 可管理知识资产版本与条目（零向量库，纯提示词确定性注入）
CREATE TABLE kb_versions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_code TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  content_hash TEXT,
  summary      TEXT NOT NULL DEFAULT '',
  created_by   UUID NOT NULL REFERENCES users(id),
  published_by UUID REFERENCES users(id),
  published_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE kb_assets (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kb_version_id    UUID NOT NULL REFERENCES kb_versions(id) ON DELETE CASCADE,
  kb_ref           TEXT NOT NULL,
  asset_type       TEXT NOT NULL CHECK (asset_type IN ('regulation', 'standard', 'process_card', 'sop', 'hazard_case', 'visual_example', 'question', 'answer_key', 'rubric')),
  title            TEXT NOT NULL,
  content_text     TEXT NOT NULL DEFAULT '',
  media_url        TEXT,
  annotations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  case_codes       TEXT[] NOT NULL DEFAULT '{}',
  device_tags      TEXT[] NOT NULL DEFAULT '{}',
  hazard_tags      TEXT[] NOT NULL DEFAULT '{}',
  applicable_roles TEXT[] NOT NULL DEFAULT '{operator,safety}',
  allow_in_coach   BOOLEAN NOT NULL DEFAULT FALSE,
  allow_in_exam    BOOLEAN NOT NULL DEFAULT FALSE,
  allow_in_grader  BOOLEAN NOT NULL DEFAULT TRUE,
  content_hash     TEXT NOT NULL,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (kb_version_id, kb_ref)
);

CREATE INDEX idx_kb_assets_filter ON kb_assets(kb_version_id, asset_type, allow_in_coach, allow_in_exam);
CREATE INDEX idx_kb_assets_device ON kb_assets USING GIN (device_tags);
CREATE INDEX idx_kb_assets_hazard ON kb_assets USING GIN (hazard_tags);
