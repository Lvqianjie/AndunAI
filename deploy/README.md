# 安盾 AI 服务器版本 20261228-2104

发布清单 [release-20261228-2104.sha256](release-20261228-2104.sha256) 记录线上应用目录的 87 个常规文件，包含构建后的前端、三维资产、后端、知识库、数据库脚本和依赖锁。清单不含 node_modules。生产环境变量、登录口令、数据库记录及对象存储数据均在仓库之外管理。

## 重建和核验

在仓库根目录执行以下命令。打包脚本要求新的输出目录，重复执行时请更换标签。校验命令适用于 Linux 或 Git Bash。

~~~sh
pnpm install --frozen-lockfile
pnpm build
node tools/public-package.mjs 20261228-2104
(cd .run/public/release-20261228-2104 && sha256sum -c ../../../deploy/release-20261228-2104.sha256)
~~~

根目录 package.json 用于开发。打包时 tools/public-package.mjs 生成服务所需的 package.json，并将 deploy/service-lock.json 复制为 package-lock.json。发布目录里的 apps/web/dist 由 Vite 构建。请在部署前确认清单中的文件全部匹配。

## 部署配置

生产服务由 tools/public-serve.ts 启动。andun.service 和 andun.nginx 使用示例主机名 andun.example.com，部署时需在两处填写同一个实际域名。站点路径为 /andun/，应用监听 127.0.0.1:4288。生产凭据需单独配置，开发示例口令仅供本地测试。

compose.production.yaml 与根目录 compose.yaml 配合使用。转发服务和 resolve-port 依赖 Compose 项目名 andun_public。已有数据库请勿重复运行 public-init.ts。正式考核应限制题库、评分规则与标准图的访问权限。
