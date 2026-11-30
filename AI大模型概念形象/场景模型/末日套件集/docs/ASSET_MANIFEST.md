# 末日套件集 · 素材整理清单与 Cocos 导入指南

> 素材来源：Post Apocalypse Kitbash Free，作者 Oleg Ushenok（原说明见 `readme_original.txt`）
> 整理时间：2026-11-19
> 整理原则：保留原始素材内容；规范命名；符合 Cocos Creator 资源导入与引用习惯

---

## 一、目录结构

```
末日套件集/
├── assets/                                  ← 直接拷贝到 Cocos 项目的 assets 下
│   ├── models/
│   │   ├── post_apocalypse_buildings.glb    ← 主模型（已绑定 PBR，导入即用，47MB）
│   │   └── source/
│   │       └── post_apocalypse_buildings.fbx ← 原始 FBX（灰模，无贴图引用，37MB）
│   ├── textures/
│   │   └── post_apocalypse_city/
│   │       ├── *.png                        ← 4K 原始贴图（6 张，4096×4096）
│   │       └── 1k/
│   │           └── *.png                    ← 1K 游戏用贴图（6 张，1024×1024）
│   └── materials/
│       └── README.md                        ← 材质通道说明
├── previews/                                ← 预览图（不进游戏包，供挑选模块用）
│   ├── buildings/   (56 张)
│   ├── props/       (21 张)
│   └── titles/      (11 张：Icon + Title_01~10)
├── city_variants/                           ← 城市扩建方案
│   ├── city_street_56.glb (37MB, ★街道24栋+城市36栋=60栋, 12原型变换) ← 推荐
│   ├── city_grid2x2.glb   (166MB, 2×2棋盘, 1320网格)
│   ├── city_avenue3.glb   (127MB, 主干道三街区, 990网格)
│   └── city_plaza4.glb    (166MB, 中央广场, 1320网格)
├── docs/
│   ├── ASSET_MANIFEST.md                    ← 本文件
│   ├── WALKABILITY_GUIDE.md                 ← 建筑可进入性分析 + Cocos配置指南
│   └── readme_original.txt                  ← 作者原说明
├── source_archive/                          ← 原始素材完整保留
│   ├── 默认套件集.rar                        ← 原始压缩包（1.5GB，含视频等全部内容）
│   └── 末日套件集.fbx                        ← 用户原始 FBX 副本
├── _staging/                                ← 解压暂存（可删除）
└── preview.html                             ← 浏览器预览页
```

## 二、素材内容

| 项目 | 数值 |
|---|---|
| 模型模块数 | 330 个独立建筑网格（Building_12_000 ~ 329） |
| 总面数 | 1,054,540 面 |
| 总顶点数 | 613,553 |
| 材质 | 1 套共享 PBR 材质（post_apocalypse_pbr） |
| UV | 每网格 1 套 UV |
| 贴图通道 | BaseColor(dark/light) / Normal / Roughness / Metalness / Opacity |

## 三、贴图命名映射

| 原文件名 | 规范文件名 | 4K 大小 | 1K 大小 |
|---|---|---|---|
| Post_apocalypse_city_color_dark.png | city_color_dark.png | 29 MB | 见目录 |
| Post_apocalypse_city_color_light.png | city_color_light.png | 29 MB | 见目录 |
| Post_apocalypse_city_metalness.png | city_metalness.png | 17 MB | 见目录 |
| Post_apocalypse_city_normal.png | city_normal.png | 31 MB | 见目录 |
| Post_apocalypse_city_opacity.png | city_opacity.png | 1.1 MB | 见目录 |
| Post_apocalypse_city_roughness.png | city_roughness.png | 14 MB | 见目录 |

## 四、Cocos 导入步骤

1. **拷贝**：将 `assets/` 目录下所有内容拷贝到 Cocos 项目的 `assets/` 下（保持相对路径）。
2. **模型导入**：Cocos Creator 3.x 支持 FBX 与 glTF。推荐直接用 `post_apocalypse_buildings.glb`（贴图已内嵌，导入即用）；如需二次编辑材质，用 `models/source/` 下的 FBX。
3. **贴图选择**：默认 GLB 内嵌 1K 贴图。**若目标平台显存充足且需要近景高精度**，可在 Cocos 中手动将材质贴图替换为 `textures/post_apocalypse_city/` 下的 4K 原图。
4. **材质**：GLB 导入后材质自动创建；如需调整，见 `assets/materials/README.md`。
5. **Prefab 化**：建议将 GLB 拖入场景后，按模块拆成 Prefab（330 个网格可按需选取拼装），再配合 `previews/` 里的图挑选建筑/道具模块。

## 五、规格与性能提示（以 Cocos Creator 3.x 官方文档当前版本为准）

- **面数**：105 万面总量偏高。建议按模块选取后，对远景色做减面（Cocos 导入设置里可调 mesh 简化，或用 DCC 工具预处理）。同屏模块数量上限**需真机实测验证**。
- **贴图**：1K 版适合移动端；4K 原图（4096²）在部分平台无法压缩且显存占用大，慎用。
- **命名**：已全部改为小写英文+下划线，避免中文路径在打包与多平台出现兼容问题。
- **预览图**：`previews/` 不放入 `assets/`，避免打进游戏包。

## 六、自检清单

- [x] 原始素材完整保留（source_archive + _staging）
- [x] 命名规范：小写英文+下划线
- [x] 按类型/用途归类（models/textures/previews/docs）
- [x] PBR 贴图绑定并导出自包含 GLB
- [x] 4K 原图 + 1K 游戏版双份
- [x] Cocos 导入指南
- [x] 浏览器预览页（preview.html，含3个城市变体懒加载）
- [x] 建筑可进入性取证与分析（WALKABILITY_GUIDE.md）
- [x] 3个城市变体（整体街区模板变换拼接，内部合理性由原作者保证）
- [ ] 具体建筑门洞通行性 → 需逐栋目视确认
- [ ] 真机性能实测（需在实际项目与设备上验证）
