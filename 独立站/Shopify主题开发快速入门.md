# Shopify 主题开发快速入门

适合已接触 HTML、CSS、JavaScript，希望快速读懂本项目的开发者。学习目标是找到页面代码、读取 Shopify 数据、配置可编辑区块，并完成一次商品展示与加购练习。

以 `shopify-cyd-store` 和 `shopify-capabilities-lab` 两个项目为例。示例采用 Shopify Online Store 主题开发方式，涉及的平台说明核对于 2026 年 11 月 9 日。

## 1 学习顺序

| 阶段 | 建议用时 | 阅读范围 | 完成标志 |
| --- | --- | --- | --- |
| 看懂项目 | 10 分钟 | 第 2 至 3 节 | 能从首页模板找到轮播区块与样式 |
| 学会取数据 | 20 分钟 | 第 4 至 6 节 | 能解释一段条件、循环和商品卡代码 |
| 学会配置 | 15 分钟 | 第 7 至 8 节 | 能区分后台数据、模板设置和自定义字段 |
| 做一次练习 | 20 至 30 分钟 | 第 9 至 11 节 | 添加可在编辑器选商品的区块，并验证加购 |
| 按功能查找 | 需要时阅读 | 第 12 至 14 节 | 能找到多语言、功能边界及问题排查入口 |

文档中的命令和练习由阅读者按步骤执行。学习练习会创建自己的区块文件，便于与现有商城代码一起查看。

## 2 页面如何生成

访问 `/products/cyd-preview-178` 时，Shopify 根据网址找到商品，并在商品页面上下文提供 `product`。主题使用模板、区块和片段将数据渲染为 HTML，浏览器再执行 CSS 和 JavaScript。[主题结构](https://shopify.dev/docs/storefronts/themes/architecture)

```text
layout/theme.liquid                         全站外壳
├─ sections/header-group.json                页眉区块组
├─ content_for_layout                       当前页面的主体
│  └─ templates/product.json                 页面用哪些区块、按什么顺序
│     └─ sections/main-product.liquid        商品详情布局
│        ├─ snippets/price.liquid            价格
│        ├─ snippets/product-variant-picker.liquid   规格控件
│        └─ snippets/buy-buttons.liquid      购买表单
└─ sections/footer-group.json                页脚区块组

assets/*.css                                浏览器中的布局与样式
assets/*.js                                 规格联动、购物车等交互
```

Liquid 在 Shopify 渲染页面时执行。浏览器收到页面后，点击收藏、切换轮播等操作由 JavaScript 处理。JavaScript 请求新数据或新 HTML 后，才有机会更新已经显示的页面。

### 本项目首页的实际对应关系

打开 [CYD 首页模板](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/templates/index.json>)，可以看到三个区块。

| 模板中的实例 ID | `type` | 实际实现文件 | 作用 |
| --- | --- | --- | --- |
| `hero` | `cyd-hero` | [cyd-hero.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/sections/cyd-hero.liquid>) | 首页轮播 |
| `series` | `cyd-series` | [cyd-series.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/sections/cyd-series.liquid>) | 系列入口 |
| `catalog` | `cyd-catalog` | [cyd-catalog.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/sections/cyd-catalog.liquid>) | 首页商品列表 |

`hero` 是这份模板里的区块实例名称，`type` 才决定加载哪个 Liquid 文件。模板的 `order` 决定区块顺序，区块内部的 `block_order` 决定内容块顺序。

## 3 目录与后台入口

### 主题目录

| 目录或文件 | 负责什么 | 常见修改 |
| --- | --- | --- |
| `layout/theme.liquid` | 页眉、主体、页脚和公共资源入口 | 加载全站脚本、设置页面外壳 |
| `templates/*.json` | 页面区块的组合及保存值 | 调整首页结构、创建备用页面模板 |
| `sections/*.liquid` | 可编辑的页面区块 | 添加轮播、商品区、联系表单 |
| `snippets/*.liquid` | 由其他文件调用的公共片段 | 商品卡、价格、规格控件 |
| `blocks/*.liquid` | 可复用主题块 | 演示主题中的独立说明卡片 |
| `assets` | 样式、脚本、主题自带图片 | 品牌样式、轮播与收藏交互 |
| `config/settings_schema.json` | 全局主题设置的定义 | 定义收藏开关、购物车类型等选项 |
| `config/settings_data.json` | 全局主题设置的保存值 | 查看编辑器实际保存的选择 |
| `locales/*.json` | 店面固定界面文案 | 加购按钮、搜索提示、多语言标签 |
| `locales/*.schema.json` | 编辑器设置面板的文案 | 设置名称、标签和说明的翻译 |

JSON 模板主要保存结构和配置值，HTML 布局写在它引用的 Liquid 区块中。模板、区块、片段和主题块的用途见官方结构说明。[主题结构](https://shopify.dev/docs/storefronts/themes/architecture)

### 店铺后台

| 要维护的内容 | 常用入口 | 主题如何使用 |
| --- | --- | --- |
| 商品、图片、规格、售价 | 产品中的商品详情 | `product`、`variant` |
| 商品分组 | 产品系列 | `collection` |
| 关于我们、公司介绍 | 在线商店的页面 | `page` 与页面模板 |
| 资讯文章 | 内容中的博客文章 | `blog`、`article` |
| 导航链接 | 内容中的菜单 | 菜单设置、`linklists` |
| 页面布局及模块开关 | 在线商店的主题编辑器 | `settings`、`section.settings` |
| 商品额外字段 | 设置中的自定义数据 | `metafields` |
| 可共享的结构化内容 | 元对象定义与条目 | `metaobjects` |

“关于我们”通常先在后台创建页面，再为它选择主题中的页面模板。该页面也能拥有独立 SEO 设置、链接、表单和可编辑区块。[创建和编辑页面](https://help.shopify.com/en/manual/online-store/add-edit-pages)

商品、系列、文章等资源属于店铺。上传同一套主题到另一家店铺时，需要为目标店铺准备相应数据。主题里的商品选择器保存的关联，也需要指向目标店铺已有商品。

## 4 Liquid 的基础语法

### 输出和执行

```liquid
{{ product.title | escape }}

{% assign heading = '精选商品' %}
<h2>{{ heading | escape }}</h2>
```

`{{ }}` 输出结果，`{% %}` 执行赋值、判断或循环等逻辑。对象通过点号或方括号读取属性。`assign` 定义局部使用的变量，命名时避开 `product` 等内置对象名。[assign](https://shopify.dev/docs/api/liquid/tags/assign)

```liquid
{% assign selected_collection = collections['cyd-preview-catalog'] %}
{{ selected_collection.title | escape }}
```

`cyd-preview-catalog` 是系列的 `handle`，即网址和代码中使用的资源标识。标题修改后，原有 handle 通常仍保持原值，实际值可在后台查看。[Liquid 基础](https://shopify.dev/docs/api/liquid/basics)

### 条件判断

```liquid
{% if product != blank %}
  {% if product.available %}
    <p>存在可购买的规格</p>
  {% else %}
    <p>当前不可购买</p>
  {% endif %}
{% endif %}
```

常见写法如下。

| 写法 | 含义 |
| --- | --- |
| `if`、`elsif`、`else` | 按条件选择内容 |
| `unless` | 条件不成立时执行 |
| `case`、`when` | 根据固定值进入对应分支 |
| `==`、`!=`、`>`、`<` | 比较 |
| `and`、`or` | 组合条件 |
| `contains` | 判断字符串包含内容，或字符串数组包含某个值 |
| `blank` | 检查空值、空字符串等情况 |

Liquid 中只有 `false` 和 `nil` 为假，数字 `0` 与空字符串本身也会被判断为真。判断是否填写内容时，可使用 `value != blank`。复杂条件可以拆成嵌套判断，Liquid 的逻辑表达式不支持用括号分组。[类型与条件判断](https://shopify.dev/docs/api/liquid/basics)

### 变量和 HTML 片段

```liquid
{% assign heading = section.settings.title | default: '精选商品' %}

{% capture heading_markup %}
  <h2>{{ heading | escape }}</h2>
{% endcapture %}

{{ heading_markup }}
```

`assign` 保存值或对象引用，`capture` 将标签内部渲染的内容保存为字符串。上面的 `heading_markup` 保存了用于输出的 HTML。[capture](https://shopify.dev/docs/api/liquid/tags/capture)

### 循环与分页

```liquid
{% for item in collection.products limit: 8 %}
  <p>{{ forloop.index }}. {{ item.title | escape }}</p>
{% else %}
  <p>这个系列暂时没有可展示的商品。</p>
{% endfor %}
```

`forloop.index` 从 1 开始，`forloop.index0` 从 0 开始，还能使用 `first`、`last`。`break` 结束循环，`continue` 跳过当前项。普通循环最多迭代 50 次。[for](https://shopify.dev/docs/api/liquid/tags/for)

列表页使用平台支持的分页数组，例如 `collection.products`。

```liquid
{% paginate collection.products by 12 %}
  {% for item in collection.products %}
    <p>{{ item.title | escape }}</p>
  {% endfor %}

  {% if paginate.pages > 1 %}
    {% render 'pagination', paginate: paginate %}
  {% endif %}
{% endpaginate %}
```

这里的 `pagination` 是本项目已有公共片段。分页需使用 Shopify 支持的数组类型。[paginate](https://shopify.dev/docs/api/liquid/tags/paginate)

### 多条逻辑集中书写

```liquid
{% liquid
  assign chosen_product = section.settings.product
  assign heading = section.settings.heading | default: '精选商品'
  assign show_product = false

  if chosen_product != blank
    assign show_product = true
  endif
%}
```

`{% liquid %}` 内每行写一条 Liquid 语句，适合区块开头的数据准备。HTML 放在逻辑块后，便于阅读。[liquid 标签](https://shopify.dev/docs/api/liquid/tags/liquid)

### 注释和空白控制

```liquid
{% comment %}
  选择编辑器配置的商品，未配置时在页面显示空态。
{% endcomment %}

{{ product.title }}
{{- product.title -}}
```

Liquid 注释内容不会输出到页面。`{{-` 与 `-}}` 会移除标签相邻的空白，`{%-` 与 `-%}` 同理。处理行内文字时按需要使用，避免将原本需要分隔的词连接起来。[注释](https://shopify.dev/docs/api/liquid/tags/comment) · [空白控制](https://shopify.dev/docs/api/liquid/basics#whitespace-control)

## 5 过滤器如何使用

过滤器用管道符 `|` 连接，结果从左向右传递。

```liquid
{{ product.title | default: '商品名称' | escape }}
{{ product.price | money }}
```

| 过滤器 | 用途 | 例子 |
| --- | --- | --- |
| `escape` | 将普通文字转义后放进 HTML | `product.title \| escape` |
| `default` | 空值等情况使用备用值 | `section.settings.title \| default: '商品'` |
| `money` | 根据店铺上下文格式化金额 | `product.price \| money` |
| `image_url` | 生成 Shopify 图片地址 | `image \| image_url: width: 800` |
| `image_tag` | 根据图片地址输出图片标签 | `image \| image_url: width: 800 \| image_tag` |
| `asset_url` | 读取主题 assets 中的文件 | `'cyd-store.css' \| asset_url` |
| `stylesheet_tag` | 输出样式表链接 | `'cyd-store.css' \| asset_url \| stylesheet_tag` |
| `t` | 读取当前语言的固定界面词 | `'cyd.home.view_products' \| t` |
| `plus`、`minus`、`times`、`divided_by` | 计算数值 | `count \| plus: 1` |
| `split`、`join` | 拆分或拼接文本数组 | `'红,蓝' \| split: ','` |
| `json` | 输出 JSON 表示 | `product.title \| json` |

Shopify 的过滤器按输入类型使用，图片与金额优先使用对应平台过滤器。[过滤器索引](https://shopify.dev/docs/api/liquid/filters)

`default` 也会替换布尔值 `false`。若需要让关闭状态生效，可以使用 `allow_false`。

```liquid
{% assign show_badge = section.settings.show_badge | default: true, allow_false: true %}
```

如果写成 `default: true`，后台保存的 `false` 也会被换为 `true`。[default](https://shopify.dev/docs/api/liquid/filters/default)

商品正文和普通文本的输出方式不同。下面两处分别展示经过后台富文本编辑的正文，以及普通名称。

```liquid
<h1>{{ product.title | escape }}</h1>
<div class="rte">{{ product.description }}</div>
```

`product.description` 提供 HTML，直接输出才能显示段落等结构。来自输入框或接口的普通文字，在 JavaScript 中用 `textContent` 写入页面。[product](https://shopify.dev/docs/api/liquid/objects/product)

## 6 常用对象与页面上下文

| 对象 | 常用属性 | 使用场景 |
| --- | --- | --- |
| `product` | `title`、`description`、`media`、`variants`、`available` | 当前商品详情 |
| `variant` | `id`、`price`、`available`、`sku` | 商品的具体规格 |
| `collection` | `title`、`products`、`url` | 当前系列页 |
| `collections['handle']` | 指定系列对象 | 首页等位置读取一个系列 |
| `page` | `title`、`content` | 普通页面 |
| `blog`、`article` | 博客文章及正文 | 资讯列表和详情 |
| `cart` | `items`、`item_count`、`total_price` | 当前访客购物车 |
| `routes` | `root_url`、`search_url`、`cart_url` | 使用平台提供的路由 |
| `request` | `page_type`、`locale`、`design_mode` | 页面类型、语言和编辑器状态 |
| `localization` | `country`、`language`、可用选项 | 市场与语言选择器 |

对象是否有内容取决于页面上下文及资源可见性。商品页可以直接使用 `product`，首页的独立商品模块通常先从商品选择器获取对象。循环中取名 `item` 也能减少与当前页面对象混淆。[Liquid 对象索引](https://shopify.dev/docs/api/liquid/objects)

### 用 render 复用片段

```liquid
{% for item in collection.products limit: 8 %}
  {% render 'card-product', card_product: item, section_id: section.id %}
{% endfor %}
```

调用对应 [card-product.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/snippets/card-product.liquid>)。`card_product` 是参数名，`item` 是传入的商品对象。

外部 `assign` 创建的局部变量需要显式传给 `render`。片段仍可访问适用的全局及页面上下文对象，片段内部创建的变量也有自己的作用域。[render](https://shopify.dev/docs/api/liquid/tags/render)

## 7 设置如何变成可拖拽区块

| 代码 | 配置来源 | 本项目例子 |
| --- | --- | --- |
| `settings.cyd_enable_favorites` | 全局主题设置 | 是否启用 CYD 收藏 |
| `section.settings.limit` | 当前区块的设置 | 首页展示多少件商品 |
| `block.settings.heading` | 当前内容块的设置 | 一张轮播图的标题 |
| `product.title` | Shopify 商品后台 | 商品名称 |

全局设置定义在 [settings_schema.json](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/config/settings_schema.json>)。区块设置定义在当前 Liquid 文件的 `{% schema %}` 中。保存值则由全局设置文件、模板或区块组维护。[主题设置](https://shopify.dev/docs/storefronts/themes/architecture/settings)

```liquid
<h2>{{ section.settings.heading | escape }}</h2>

{% schema %}
{
  "name": "学习标题区块",
  "settings": [
    {
      "type": "text",
      "id": "heading",
      "label": "标题",
      "default": "精选商品"
    }
  ],
  "presets": [
    {
      "name": "学习标题区块"
    }
  ]
}
{% endschema %}
```

`id` 对应 `section.settings.heading` 中的字段名，`label` 是编辑器标签，`default` 是默认值，`presets` 让这个区块具有可供添加的预设。已有实例通常使用它保存的配置值，修改 schema 默认值后，应检查已有实例的实际保存值。[section schema](https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema)

选择器返回值按类型读取。例如 `product` 设置在 Liquid 中返回商品对象，`image_picker` 返回图片对象，可继续读取 `.title`、`.url` 等相应属性。[输入设置](https://shopify.dev/docs/storefronts/themes/architecture/settings/input-settings)

### 两种内容块写法

CYD 轮播在区块 schema 中定义 `slide`，通过 `section.blocks` 循环输出。演示主题的 [lab-flex.liquid](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/sections/lab-flex.liquid>) 使用 `{% content_for 'blocks' %}`，渲染独立的 [lab-note.liquid](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/blocks/lab-note.liquid>) 主题块。阅读现有模块时，先判断它采用哪种组织方式。[主题块](https://shopify.dev/docs/storefronts/themes/architecture/blocks/theme-blocks/quick-start)

内容块的根元素上保留 `{{ block.shopify_attributes }}`，主题编辑器据此识别选中目标。[block](https://shopify.dev/docs/api/liquid/objects/block)

## 8 元字段和元对象

### 给商品增加自定义字段

先在后台为商品定义字段，再在商品编辑页填写值。例如定义单行文本字段，命名空间为 `lab_demo`，键为 `material`。

```liquid
{% assign material = product.metafields.lab_demo.material.value %}

{% if material != blank %}
  <p>材质 {{ material | escape }}</p>
{% endif %}
```

现代类型化元字段通常通过 `.value` 获取实际值。列表字段的 `.value` 返回可遍历的列表，引用字段的 `.value` 可以返回所引用的资源。[metafield](https://shopify.dev/docs/api/liquid/objects/metafield)

普通元字段的 Liquid 读取与 Storefront API 读取有不同的访问规则。定义中的 `access.storefront` 控制 Storefront API 可见性，不是普通主题 Liquid 取值的开关。[元字段访问](https://shopify.dev/docs/apps/build/metafields)

```liquid
{% for feature in product.metafields.lab_demo.features.value %}
  <p>{{ feature | escape }}</p>
{% endfor %}
```

### 用元对象维护可共享内容

在后台定义 `lab_demo_guide` 类型，添加 `title` 和 `body` 字段，再创建 `lab-demo-care` 条目。为商品定义引用该类型的元字段 `lab_demo.guide`，然后选择条目。

```liquid
{% assign guide = product.metafields.lab_demo.guide.value %}

{% if guide != blank %}
  <h3>{{ guide.title.value | escape }}</h3>
  <p>{{ guide.body.value | escape | newline_to_br }}</p>
{% endif %}
```

也可以在首页等位置按类型和 handle 直接读取共享条目。

```liquid
{% assign guide = shop.metaobjects.lab_demo_guide['lab-demo-care'] %}
```

元对象定义需允许店面读取，启用了发布状态功能的条目还需处于 Active 状态。`body` 若定义为多行文本，可按示例转义后输出；富文本元字段可以用 `metafield_tag` 渲染结构。[元对象](https://shopify.dev/docs/api/liquid/objects/metaobject) · [元对象访问](https://shopify.dev/docs/apps/build/metaobjects/manage-metaobjects)

本项目可对照 [lab-data.liquid](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/sections/lab-data.liquid>) 与 [lab-product-tools.liquid](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/snippets/lab-product-tools.liquid>)。这些演示数据需要在当前店铺后台存在。

## 9 CSS 和 JavaScript 如何配合

固定样式放在 assets 文件，例如本项目的 [cyd-store.css](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/cyd-store.css>)。在布局或需要它的区块加载。

```liquid
{{ 'cyd-store.css' | asset_url | stylesheet_tag }}
<script src="{{ 'cyd-store.js' | asset_url }}" defer></script>
```

依赖区块设置的样式可用 `{% style %}` 输出，并用 `section.id` 限定实例。这样同页的两个区块可以配置不同间距。

```liquid
{% style %}
  #LearningProduct-{{ section.id }} {
    padding-top: {{ section.settings.padding_top }}px;
  }
{% endstyle %}
```

这个例子需要 schema 中已定义 `padding_top`。`{% stylesheet %}` 和 `{% javascript %}` 适合打包固定资源，其中的 Liquid 表达式不会被执行。[样式与脚本标签](https://shopify.dev/docs/storefronts/themes/best-practices/javascript-and-stylesheet-tags)

需要把数据交给 JavaScript 时，使用属性或 JSON 序列化。

```liquid
<button type="button" data-product-id="{{ product.id }}">
  查看商品
</button>

<script type="application/json" id="LearningTitle-{{ section.id }}">
  {{ product.title | json }}
</script>
```

脚本读取 JSON 节点的 `textContent` 再 `JSON.parse`，可以处理标题中的引号等字符。JSON 内容使用 `json` 序列化，HTML 属性里的普通文本使用 `escape`。[json](https://shopify.dev/docs/api/liquid/filters/json)

## 10 商品规格与购物车

一件商品是 `product`，某个具体可购买规格是 `variant`。加购表单的 `id` 字段保存变体 ID。当前规格与价格、SKU、可售状态需要同步。[商品规格](https://shopify.dev/docs/api/liquid/objects/variant)

本项目的实际调用关系如下。

```text
product-variant-picker.liquid   输出规格控件
            ↓ 选项变化
product-info.js                获取 Shopify 渲染的新商品信息
            ↓ 更新价格、SKU、库存及表单 id
buy-buttons.liquid             提供购买表单
            ↓ 提交
product-form.js                请求 Shopify 购物车，并刷新抽屉或通知
```

| 功能 | 同源请求 | 代码入口 |
| --- | --- | --- |
| 读取当前购物车 | `GET cart.js` | [cart.js](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/cart.js>) |
| 加入购物车 | `POST cart/add.js` | [product-form.js](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/product-form.js>) |
| 修改一行数量 | `POST cart/change.js` | [cart.js](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/cart.js>) |
| 修改备注等信息 | `POST cart/update.js` | [cart.js](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/cart.js>) |

请求路径保留当前语言前缀。例如 JavaScript 中可用 `window.Shopify.routes.root + 'cart.js'`。Ajax API 服务于当前店面访客会话，管理商品和导入数据使用有授权的后台 Admin API。[购物车接口](https://shopify.dev/docs/api/ajax/reference/cart)

购物车可以做成独立页、左右抽屉、居中弹窗或底部面板。演示主题的 [lab-ui.liquid](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/sections/lab-ui.liquid>) 提供同一购物车的布局实验，交互见 [lab.js](<D:/my_code/我的学习/独立站/shopify-capabilities-lab/theme/assets/lab.js>)。

## 11 动手添加一个可选商品的区块

在 CYD 项目中创建 `theme/sections/learning-product.liquid`，粘贴下面完整代码。随后在主题编辑器的首页添加“学习商品卡”区块，选择一件已有演示商品。

```liquid
{% comment %}
  练习商品选择器、对象读取、空态和 Shopify 原生购买表单。
  简化表单使用选中的或第一个可售变体，完整规格选择参考现有商品详情区块。
{% endcomment %}
{% liquid
  assign chosen_product = section.settings.product
  assign chosen_variant = chosen_product.selected_or_first_available_variant
  assign form_id = 'LearningProductForm-' | append: section.id
%}

<section class="page-width">
  <h2>{{ section.settings.heading | escape }}</h2>

  {% if chosen_product != blank %}
    <h3>
      <a href="{{ chosen_product.url }}">
        {{ chosen_product.title | escape }}
      </a>
    </h3>

    {% if chosen_product.featured_image != blank %}
      {{
        chosen_product.featured_image
        | image_url: width: 360
        | image_tag: loading: 'lazy', widths: '180, 360'
      }}
    {% endif %}

    <p>{{ chosen_variant.price | money }}</p>

    {% form 'product', chosen_product, id: form_id %}
      <input type="hidden" name="id" value="{{ chosen_variant.id }}">
      <input type="hidden" name="quantity" value="1">
      <button
        class="button"
        type="submit"
        {% if chosen_variant == blank or chosen_variant.available == false %}
          disabled
        {% endif %}
      >
        添加一件商品
      </button>
    {% endform %}
  {% else %}
    <p>请在主题编辑器中选择商品。</p>
  {% endif %}
</section>

{% schema %}
{
  "name": "学习商品卡",
  "enabled_on": {
    "templates": ["index"]
  },
  "settings": [
    {
      "type": "text",
      "id": "heading",
      "label": "标题",
      "default": "学习商品展示"
    },
    {
      "type": "product",
      "id": "product",
      "label": "商品"
    }
  ],
  "presets": [
    {
      "name": "学习商品卡"
    }
  ]
}
{% endschema %}
```

练习的原生购买表单由 Shopify 处理，完整加购交互可以继续阅读 [buy-buttons.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/snippets/buy-buttons.liquid>)。[product 表单](https://shopify.dev/docs/api/liquid/tags/form#form-product)

按顺序验收以下结果。

1. 未选商品时，页面显示配置提示。
2. 选中商品后，标题、图片和价格来自该商品。
3. 修改区块标题并保存，页面显示新的标题。
4. 拖动区块顺序，首页位置随之变化。
5. 点击加购后，购物车增加对应的规格和一件数量。

## 12 多语言与市场

### 固定界面文案

本项目的 `locales/en.default.json` 与 `locales/zh-CN.json` 分别提供英语和简体中文界面词。

```liquid
{{ 'cyd.home.view_products' | t }}
```

添加新键时，在两个语言文件的对应结构中分别提供值。语言文件保存 JSON，Liquid 使用相同键读取当前语言的内容。[店面语言文件](https://shopify.dev/docs/storefronts/themes/architecture/locales/storefront-locale-files)

商品标题、正文、页面内容以及已保存的主题横幅设置，有各自的内容翻译。商品名称通常直接输出 `product.title`，由 Shopify 根据当前语言提供译文。[商家内容翻译](https://shopify.dev/docs/apps/build/markets/manage-translated-content)

### 国家和语言切换

国家／地区选择对应店铺市场，语言选择对应发布语言。选项由后台配置，主题通过 `localization` 对象读取，并通过 localization 表单提交。CYD 的实现见 [footer.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/sections/footer.liquid>)、[language-localization.liquid](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/snippets/language-localization.liquid>) 和 [localization-form.js](<D:/my_code/我的学习/独立站/shopify-cyd-store/theme/assets/localization-form.js>)。[多市场与多语言](https://shopify.dev/docs/storefronts/themes/markets/multiple-currencies-languages)

语言发布和文案翻译分别维护。国家切换后的币种取决于市场及支付配置，本项目的加拿大测试市场曾配置为美元展示。[市场本地化](https://help.shopify.com/en/manual/markets/getting-started/localization)

## 13 本项目的预览与上传

### 启动学习预览

在 PowerShell 中运行以下命令。运行环境沿用项目要求的 Node.js 22.12 或以上版本。

```powershell
Set-Location -LiteralPath 'D:\my_code\我的学习\独立站\shopify-cyd-store'
npm run check
npm exec -- shopify theme dev --path theme --store cyd-theme-lab.myshopify.com
```

CLI 会给出本地预览和主题编辑器入口。按终端提示完成 Shopify 登录，进入编辑器添加学习区块。默认的 `theme dev` 用开发主题提供预览，也会向店铺同步代码。[theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)

切换到演示主题时，在它的项目目录运行同样的显式命令。

```powershell
Set-Location -LiteralPath 'D:\my_code\我的学习\独立站\shopify-capabilities-lab'
npm run check
npm test
npm exec -- shopify theme dev --path theme --store cyd-theme-lab.myshopify.com
```

两个项目的部分快捷脚本和演示项目的 `config/project.json` 仍保存旧试用店铺 `0e80cm-rd.myshopify.com`。本文的命令显式传入 CYD Theme Lab，执行其他项目脚本前同样先核对目标店铺配置。

### 区分本地目录与店铺主题

| 项目记录 | 本地目录 | CYD Theme Lab 中的主题 ID |
| --- | --- | --- |
| CYD 商城 | `shopify-cyd-store/theme` | `155681554510` |
| 能力演示主题 | `shopify-capabilities-lab/theme` | `155681620046` |

这些 ID 来自本项目迁移记录。上传前读取店铺当前清单，核对主题的名称、ID 和状态。

```powershell
npm exec -- shopify theme list --store cyd-theme-lab.myshopify.com
```

一个本地目录可以对应店铺中的多个主题副本。远端主题通过 ID 区分，本地文件由当前目录与 `--path` 决定。[theme list](https://shopify.dev/docs/api/shopify-cli/theme/theme-list)

需要供他人持续查看的学习草稿时，可创建一个明确命名的未发布主题。

```powershell
npm exec -- shopify theme push --path theme --store cyd-theme-lab.myshopify.com --unpublished --theme 'CYD 学习练习'
```

这条命令会新增主题副本。后续更新同一份草稿时，使用它返回的 ID，通过 `--theme` 指向该主题。`theme push` 上传代码，`theme publish` 将已有主题设为当前主题。[theme push](https://shopify.dev/docs/api/shopify-cli/theme/theme-push) · [theme publish](https://shopify.dev/docs/api/shopify-cli/theme/theme-publish)

后台主题编辑器也会保存设置。需要取得其最新配置时，可将远端主题拉取到单独目录核对，`theme pull` 会写入指定的本地路径。[theme pull](https://shopify.dev/docs/api/shopify-cli/theme/theme-pull)

## 14 功能速查与排查

### 需求如何找到实现入口

| 需求 | 主要实现方式 | 本项目阅读入口 |
| --- | --- | --- |
| 调整首页版式 | 模板顺序、区块设置、CSS | CYD 的 `templates/index.json`、`sections/cyd-hero.liquid` |
| 商品列表与系列页 | Shopify 系列数据、分页、商品卡 | `main-collection-product-grid.liquid`、`card-product.liquid` |
| 商品规格和价格联动 | 变体数据、表单、区块刷新 | `product-variant-picker.liquid`、`product-info.js` |
| 商品筛选和排序 | 后台可用筛选字段、Liquid、前端刷新 | `facets.liquid`、`facets.js` |
| 搜索与搜索建议 | Shopify 搜索、预测搜索 | `cyd-search.liquid`、`main-search.liquid` |
| 关于我们与联系表单 | 后台页面、页面模板、contact 表单 | `main-page.liquid`、`contact-form.liquid` |
| 自定义商品资料 | 元字段、元对象 | 演示主题的 `lab-data.liquid` |
| 本机收藏 | JavaScript 与 localStorage | `cyd-store.js` 或演示主题的 `lab.js` |
| 跨设备账户收藏 | 应用或受保护的持久存储 | 在现有本机收藏之外设计数据与授权方案 |
| 商品、资讯批量导入 | 授权后的 Admin API | CYD 的 `scripts/seed-preview.mjs` |
| 结账和客户账户扩展 | Shopify 对应配置、应用与扩展 | 按目标店铺及扩展位置核对支持条件 |

主题布局和交互由代码组织，订单金额与交易校验由 Shopify 处理。结账与客户账户使用各自的扩展体系，具体支持范围按店铺和扩展目标确认。[结账扩展](https://shopify.dev/docs/apps/build/checkout) · [客户账户扩展](https://shopify.dev/docs/apps/build/customer-accounts)

### 常见问题

| 现象 | 优先检查 |
| --- | --- |
| 首页有版式但没有商品 | 当前店铺是否存在商品、是否向在线商店发布、区块选择了哪个系列 |
| 改了本地文件但预览未变化 | 当前目录、`--path`、目标店铺与预览主题是否一致 |
| 新区块在编辑器里找不到 | 文件是否在 sections、schema 是否有效、是否有 presets、enabled_on 是否允许当前模板 |
| 修改 schema 默认值后页面未变 | 已有实例是否保存了自己的设置值 |
| 元字段显示空 | 定义所属资源、namespace、key、字段值，以及引用资源本身是否可访问 |
| 元对象引用显示空 | 商品是否选择了条目、引用是否取 value、条目访问及发布状态 |
| 中文页面仍有英文 | 对应语言是否发布、固定词是否有语言键、商家内容是否有译文 |
| 金额格式或币种不对 | 是否使用 money、当前市场币种、是否混用了不同 API 的金额字段 |
| 规格界面变化但加购错误 | 隐藏 id 是否更新为当前变体 ID、各控件是否关联同一个表单 |
| 编辑器重载后按钮响应多次 | 自定义组件是否在卸载时解绑事件，重新挂载时是否重复绑定 |

进一步阅读本项目已有的 [前端可用数据与接口参考](<D:/my_code/我的学习/独立站/Shopify前端可用数据与接口参考.md>) 与 [技术开发流程与所需材料](<D:/my_code/我的学习/独立站/Shopify技术开发流程与所需材料.md>)。需要体验功能边界时，使用演示主题的能力地图与 UI 设计速查页。
