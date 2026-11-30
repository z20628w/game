# 城市素材 · Kenney City Kit（CC0）

> 用于搭建现代城市街道。原作者 Kenney，授权 **CC0 1.0**（公共领域，可商用、无需署名）。
> 来源：OpenGameArt / kenney.nl。下载于 2026-11-19，未经用户确认路径要求，直接下载至本目录。

## 目录结构

```
城市素材_Kenney/
├── kenney_city-kit-commercial_2.1.zip   ← 原始包（4MB，228文件）完整保留
├── kenney_city-kit-roads_2.2.zip        ← 原始包（2.8MB，496文件）完整保留
├── kenney_city-kit-suburban_2.0.zip     ← 原始包（3MB，郊区住宅40模型）
├── kenney_city-kit-industrial_1.0.zip   ← 原始包（3.8MB，工业建筑25模型）
├── commercial/                          ← 商业楼套件解压
│   └── Models/
│       ├── GLB format/   (41 个 GLB：建筑 a~n、摩天楼 a~e、细节件)
│       ├── FBX format/   (41 个 FBX)
│       ├── OBJ format/   (41 个 OBJ + MTL)
│       └── Textures/     (贴图)
├── roads/                               ← 道路套件解压
│   └── Models/
│       ├── GLB format/   (95 个 GLB：直路/弯道/十字路口/人行道/路灯/交通灯)
│       ├── FBX format/
│       ├── OBJ format/
│       └── Textures/
├── city_kenney.glb                      ← ★ 组装好的城市（42栋+十字街道+路灯，6MB）
├── city_preview.png                     ← 城市渲染预览
└── README.md                            ← 本文件
```

## 授权说明（重要）

- **CC0 1.0 Universal**：可用于任意项目（含商业），无需申请许可，无需署名（署名可选）。
- 素材由 Kenney 创作，未使用生成式 AI（作者页面声明）。
- 建议随项目保留 license 文件（`commercial/` 与 `roads/` 解压目录内附原版授权说明）。

## 组装的城市（city_kenney.glb）

| 项目 | 内容 |
|---|---|
| 建筑 | 42 栋，来自 14 种楼型 + 5 种摩天楼轮换 |
| 道路 | 十字主干道（含车道线）+ 人行道 + 路灯 |
| 网格 | 154 个 mesh |
| 体积 | 6 MB（轻量，适合游戏） |
| 比例 | 全局 6 倍缩放（建筑约 5~30 米高） |

## Cocos 导入

- `city_kenney.glb` 可直接导入 Cocos Creator（GLB 自包含贴图，导入即用）。
- 也可单独导入 `commercial/Models/GLB format/` 下的建筑，按需自行摆放。
- 每个 GLB 都是独立完整建筑，方便做 Prefab 与图块化拼装。
- 低多边形（每栋数百面），同屏数量建议真机实测。
