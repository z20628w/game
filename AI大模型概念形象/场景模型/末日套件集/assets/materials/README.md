# 材质说明 · post_apocalypse_pbr

GLB 内已封装一套共享 PBR 材质，330 个建筑模块共用。

## 贴图通道映射

| 通道 | 贴图文件 | 色彩空间 | 说明 |
|---|---|---|---|
| Base Color | city_color_dark.png | sRGB | 深色城市配色（当前启用） |
| Base Color（备选） | city_color_light.png | sRGB | 浅色城市配色，替换上面即可切换昼夜 |
| Normal | city_normal.png | Non-Color | 法线贴图 |
| Roughness | city_roughness.png | Non-Color | 粗糙度 |
| Metalness | city_metalness.png | Non-Color | 金属度 |
| Alpha (Opacity) | city_opacity.png | Non-Color | 透明遮罩，Alpha Clip 模式 |

## 切换深色/浅色配色

默认使用 `city_color_dark.png`。要换成浅色：

1. 在 Cocos 材质编辑器中，找到 Base Color 贴图槽
2. 替换为 `textures/post_apocalypse_city/city_color_light.png`
3. 保存材质

## 贴图路径

- 当前 GLB 内嵌 1K 贴图：`assets/textures/post_apocalypse_city/1k/`
- 4K 原图：`assets/textures/post_apocalypse_city/`（根目录）

注意：GLB 内嵌贴图与外链贴图是独立的。替换外链贴图不会自动影响 GLB，需在材质中重新指定。
