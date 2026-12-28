# AndunAI

安盾 · 乙醇外输泵区双岗位实训

本次源码对应线上版本 `20261228-2104`。[发布清单与复核步骤](deploy/README.md)列出了如何重建并逐项校验该版本。仓库不含生产凭据、学生数据或运行时配置。

## 本地启动

使用 Node.js 22 或更新版本、pnpm、Docker Compose 和 Chrome。安装依赖后配置本地环境。按顺序执行以下命令。

~~~sh
pnpm install --frozen-lockfile
docker compose up -d
pnpm db:migrate
pnpm db:seed
pnpm dev
~~~

环境变量从进程、ANDUN_ENV 指向的文件或本目录 .env、同级 andun-ai/.env、.env.example 依次读取，已有配置优先。通过本地文件设置 DEEPSEEK_API_KEY，官方服务使用 https://api.deepseek.com 和 deepseek-flash，推理开关为 disabled。使用独立的开发数据库。首次创建账号前可指定 SEED_PASSWORD，部署时替换开发口令、JWT 和对象存储凭据。禁止提交 .env。

## 课堂体验

访问 http://127.0.0.1:5188/ 。student.html、teacher.html、admin.html 分别使用同名种子账号。初始口令见 tools/db.ts 的 SEED_PASSWORD 设置。训练任务码 361101，考试任务码 361102。学生从安全员或中控员开始，观察并取证、判断和处置后交卷。教师按时间回放并复核各项判定，管理员校验与发布版本。考试锁定追问及训练辅助内容。

案例和场景读数用于教学仿真。课堂正式准入考核前应由专业教师复审现场适用条款、评分项和变式。原始资料保存在 docs 下，知识包与图像标注见 packages/skills-registry/kb。更新来源后执行 node tools/kb-hash.mjs 并复核差异。pnpm assets 可重建压缩模型。

## 验收与迭代

pnpm verify 串行运行静态检查、数据库初始化、测试、构建、平台压测和真实模型评测。此过程写入测试记录，使用模型配额。请确保本地服务可用、浏览器有硬件加速。metrics 目录内的 verify-report.json、platform-report.json、browser-report.json、eval-report.json 记录各阶段数据。packages/eval-suite/bad_cases.jsonl 保留失败、修复和复测结果。

仅在独立开发 worktree 执行 pnpm rsi snapshot。该步骤采集脱敏异常并保存当前开发文件的 Git 树，随后进行允许范围内的修改，依次运行 pnpm verify 与 pnpm rsi。首次比较使用 metrics/origin-eval.json 中原 30 条同标定样本的追问与评分联合完成率。核验通过且目标提升、基线无退化才提交。失败轮次仅恢复本轮变更并写入 metrics/history.jsonl。后续目标更改必须先冻结新的基准和回归条件。
