# 06 VISUAL ASSETS — 离线生图资产清单与空间坐标映射规范

> 调用方式：**仅在构建/改版期离线运行一次**，读取 `docs/codex/生图模型 api.md` 中的端点与 `gpt-image-2.6` 模型（**严禁将 API Key 硬编码进源码、文档、前端包或提交到 Git**；仅从环境变量读取）。生成后经人工/脚本质检无乱码文字、无水印、尺寸与视角达标，压缩入库随 `apps/web/public/visual/` 发布。**运行期零调用 API**。

## 1. 离线生图资产清单

| 资产文件名 | 存放路径 | 比例 / 规格 | 用途 | 画面与 Prompt 核心要求 |
| --- | --- | --- | --- | --- |
| `login-hero.webp` | `apps/web/public/visual/` | `16:9`（1920×1080，WebP ≤ 450KB） | `/login` 左侧主视觉（参考 `10.png`） | 明亮干净的现代化工园区乙醇外输装置区全景（银灰储罐、钢结构管廊、整洁厂区道路与绿植），浅蓝白晴朗天空，右侧边缘柔和留白便于向登录表单渐隐过渡；**禁任何文字、logo、水印、人员正脸** |
| `pfd-isometric-base.webp` | `apps/web/public/visual/` | `16:9`（1920×1080，WebP ≤ 550KB） | 中控端 2.5D 等轴测工艺总览底图（参考 `4.webp`/`7.jpg`） | **深海灰蓝纯色背景（`#0B1622`）**，高精细等轴测（Isometric）3D 渲染风格乙醇外输系统：原料乙醇储罐、外输泵组（A/B 备用）、进出口缓冲罐、安全阀与管廊骨架，预留清晰的管线连接通道供前端叠加实时动态 SVG 流向；无杂乱背景建筑，**禁文字、数字、标签、水印** |
| `minimap-topdown.webp` | `apps/web/public/visual/` | `4:3`（1200×900，WebP ≤ 250KB） | 右上角游戏式平面小地图 & 放大全屏厂区平面图 | 干净低对比度深灰蓝背景（`#0E1B28`）的正交垂直俯视（90° top-down）厂区工程平面底图，轮廓线条清晰区分储罐区、泵房区、管廊带、装车区、消防通道与围栏边界；风格克制如同战术/工业游戏小地图；**禁文字、图标、箭头、水印** |
| `equip-tank.webp` | `apps/web/public/visual/equip/` | `4:3`（800×600，WebP ≤ 160KB） | 设备树档案页储罐配图（参考 `15.png`） | 写实工业摄影风格，整洁的乙醇立式内浮顶储罐、呼吸阀与护栏，浅灰蓝天光，**禁文字与水印** |
| `equip-pump.webp` | `apps/web/public/visual/equip/` | `4:3`（800×600，WebP ≤ 160KB） | 设备树档案页离心泵组配图 | 写实工业摄影风格，化工防爆乙醇外输离心泵组、进出口法兰与不锈钢管线，背景为干净泵房钢结构，**禁文字与水印** |
| `equip-valve-gauge.webp` | `apps/web/public/visual/equip/` | `4:3`（800×600，WebP ≤ 160KB） | 设备树档案页调节阀与耐震压力表配图 | 写实特写，不锈钢管线上的白底黑刻度红指针耐震压力表（表盘无数字）与气动调节阀手轮，干净柔和工业光，**禁文字与水印** |
| `equip-safety-valve.webp` | `apps/web/public/visual/equip/` | `4:3`（800×600，WebP ≤ 160KB） | 设备树档案页安全阀与气体探头配图 | 写实工业摄影，管道顶部闭式弹簧安全阀与旁侧防爆可燃气体探测器探头，**禁文字与水印** |

**可选增强资产（3D 环境与复盘对照图）**
- `env-sky-day.webp`（`2:1` 等距柱状图，用于 Three.js 柔和工业日间环境光照参考，避免死黑/塑料感）。
- `visual-examples/` 典型隐患标准对照图（**仅限 `train` 复盘页与教师复核台展示，`exam` 模式禁访问/禁注入**）：可先复用 `docs/乙醇外输实训_V1.1` 实拍/渲染截图，缺项（如“探头塑料膜包裹”“法兰渗漏”“共用测点”“开式安全阀”）再用 `gpt-image-2.6` 补齐并配套 `annotation.json`。

## 2. 质检硬门槛（生成脚本/人工校验）

1. **零乱码文字与零水印**：逐张打开检查，凡画面出现歪扭汉字、伪英文字符、品牌 logo 或公众号水印，一律重新生成或裁剪弃用。
2. **底图色调匹配**：`pfd-isometric-base.webp` 与 `minimap-topdown.webp` 边缘背景色必须与画布底色（`#0B1622` / `#0E1B28`）平滑衔接，无突兀白边。
3. **体积预算**：全套静态资产压缩为 WebP，单张 ≤ 550KB，总计 ≤ 2.2MB，纳入 `public/sw.js` 离线预缓存。
4. **安全与密钥红线**：离线生成脚本只从环境变量 `IMAGE_API_BASE`、`IMAGE_API_KEY`、`IMAGE_MODEL` 读取配置，脚本执行后不把密钥写入任何仓库文件或日志。

## 3. 空间坐标统一映射（`apps/web/src/config/map-layout.json`）

纯前端配置文件，**不修改后端 API、数据库或 `packages/sim-engine`**。所有位号在 2.5D 底图、小地图与 3D 视口中 1:1 绑定：

```json
{
  "version": "1.0",
  "assets": {
    "pfd_base": "/visual/pfd-isometric-base.webp",
    "minimap_base": "/visual/minimap-topdown.webp"
  },
  "zones": [
    { "id": "tank_area", "label": "储罐区", "minimap_bounds": [0.08, 0.14, 0.34, 0.56] },
    { "id": "pump_area", "label": "外输泵房", "minimap_bounds": [0.40, 0.30, 0.28, 0.42] },
    { "id": "rack_area", "label": "管廊带", "minimap_bounds": [0.34, 0.16, 0.58, 0.14] }
  ],
  "nodes": [
    {
      "tag": "P-101A",
      "label": "外输泵 A",
      "zone": "pump_area",
      "pfd_xy": [0.52, 0.58],
      "minimap_xy": [0.50, 0.48],
      "three_pos": [4.2, 0.0, -2.5],
      "three_preset": { "pos": [8.0, 2.6, 2.0], "target": [4.2, 1.1, -2.5] },
      "equip_thumb": "/visual/equip/equip-pump.webp"
    }
  ],
  "pipes": [
    {
      "id": "line_ethanol_main",
      "medium": "ethanol",
      "color": "#22C55E",
      "points_pfd": [[0.22, 0.44], [0.36, 0.44], [0.52, 0.58], [0.76, 0.48]]
    }
  ]
}
```

- **联动契约**：`nodes[].tag` 必须与 `sim-engine` 输出的信号位号一一对应（通过构建校验测试防止失配）；点击小地图某位号 → 中控模式平滑平移/高亮 2.5D 节点，安全员模式平滑过渡 3D 相机至 `three_preset`。
- **防泄题锁定**：`map-layout.json` 只存储客观几何坐标、区域名称、介质颜色与缩略图路径，**严禁写入 `is_fault`、`correct_answer` 等任何答案字段**。
