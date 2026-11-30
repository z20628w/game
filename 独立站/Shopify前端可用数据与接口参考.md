# Shopify 前端可用数据与接口参考（Liquid 主题开发）

> **适用范围**：基于 Dawn 定制 Shopify Online Store 主题；本文是常用能力速查，不是全部 API 清单。
> **配套流程**：[Shopify 技术开发流程与所需材料](Shopify技术开发流程与所需材料.md)。
> **创建日期**：2026-10-30；**核对更新**：2026-11-03。平台能力会变化，以文末官方文档和目标店铺实际权限为准。

## 0. 先选对数据通道

| 通道 | 适用场景 | 关键边界 |
| --- | --- | --- |
| Liquid 对象与过滤器 | 服务端生成商品、集合、内容页面的 HTML | 对象受页面上下文、登录状态和资源可见性限制；不能执行任意后台写操作 |
| Ajax API | Online Store 当前访客的购物车、商品 JSON、搜索建议 | 使用店铺同源、支持语言路径的 URL；不是后台管理接口 |
| Section Rendering API | 按当前页面上下文局部刷新主题区块 | 返回服务器渲染的 HTML，不是任意集合数据接口 |
| Storefront API | Headless、其他客户端或确有需要的 GraphQL 查询 | 有独立版本、授权和购物车模型；普通 Liquid 主题不必默认接入 |
| 后端应用 / Admin API | 库存同步、订单处理、退款等后台业务 | 管理凭据只留在服务端；不放进主题 JS 或 Liquid 输出 |

**不要混用同名对象。** Liquid、Ajax JSON、Storefront GraphQL 的字段、金额类型和 ID 形式不完全相同。以下第 1-10 节均指 Liquid，第 11 节起单独说明接口。

## 1. 常用全局对象

### 1.1 店铺与资源入口

| 字段 | 含义与注意事项 |
| --- | --- |
| `shop.name`、`shop.email` | 店铺名称、店铺发件邮箱；发件邮箱不默认等同于客服邮箱 |
| `shop.domain`、`shop.url` | 店铺域名、完整 URL |
| `shop.currency` | 店铺主货币，不一定等于当前买家的展示货币 |
| `shop.money_format` | 店铺金额显示格式；通常直接使用 `money` 等过滤器 |
| `shop.published_locales` | 已发布的语言 |
| `shop.metafields` | 店铺 Metafields，自定义字段按类型读取 |
| `collections['handle']` | 按 handle 获取集合；它是全局对象，不写成 `shop.collections` |

金额应使用 Shopify 返回的原值，不把美元数直接当作最小单位输入。以美元为例，`1999` 经 `money` 格式化表示 19.99 美元；不要用 `19.99` 表示同一价格。Liquid 对 JPY 等无小数货币也有特定整数表示规则，显示时优先使用金额过滤器，不跨 API 机械套用除以 100。

### 1.2 购物车 `cart`

| 字段 | 含义与注意事项 |
| --- | --- |
| `cart.items` | `line_item` 数组，见第 5 节 |
| `cart.item_count` | 商品总件数，不是行数 |
| `cart.total_price` | 折扣后的商品合计，不应直接标作含运费的最终结账应付额 |
| `cart.original_total_price`、`cart.total_discount` | 折扣前商品合计、折扣总额 |
| `cart.total_weight` | 购物车总重量，单位为克 |
| `cart.currency` | Liquid currency 对象；币种代码使用 `cart.currency.iso_code` |
| `cart.note`、`cart.attributes` | 买家备注、自定义购物车属性 |

Liquid cart 没有 `cart.checkout_url`。标准结账方式是向 `routes.cart_url` 提交购物车表单，提交按钮名为 `checkout`。以下只展示结账入口；完整页面还应包含行项目、数量与错误提示。

```liquid
<form action="{{ routes.cart_url }}" method="post">
  <button type="submit" name="checkout">去结账</button>
</form>
```

### 1.3 客户 `customer` 与账户版本

登录后可按上下文读取 `customer.id`、`first_name`、`last_name`、`email`、`phone`、`orders`、`addresses`、`default_address`、`tags`、`metafields`；先判断 `customer` 是否存在，不把任意客户数据当作公开全局数据。

**新店按新版客户账户设计。** 旧客户账户已于 2026-02-26 被官方宣布弃用，新店及未使用旧账户的店铺不能再选择它。`customers/account`、`customers/addresses`、`customers/order` 属于旧账户主题模板，不能作为新店客户中心的默认方案。新版账户使用平台账户页面及受支持扩展；按所用 Dawn 版本接入账户入口，独立客户端需求另行评估 Customer Account API。

### 1.4 其他入口

| 对象 | 用途 |
| --- | --- |
| `settings` | `config/settings_schema.json` 定义的主题全局设置 |
| `section.settings`、`block.settings` | 当前 section / block 的设置 |
| `request` | 当前请求的 `path`、`page_type`、`locale` 等已定义属性；不是任意查询参数字典 |
| `routes` | `cart_url`、`cart_add_url`、`search_url` 等标准路由；注意复数拼写 |
| `localization` | 当前国家、语言及可用本地化选项；结合 `localization` 表单切换 |
| `content_for_header` | 在 layout 的 head 中保留 Shopify 必需输出，不只是追踪代码 |
| `content_for_layout` | 在 layout 中输出当前模板内容 |

## 2. 产品与规格

### 2.1 `product`

| 字段 | 含义与注意事项 |
| --- | --- |
| `product.id`、`product.title`、`product.handle` | ID、标题、URL handle |
| `product.description` | 商品描述，可含 HTML；纯文本摘要可用 `strip_html`，输出普通文本再 `escape` |
| `product.price`、`product.price_min`、`product.price_max` | 最低价格、价格范围；不是买家已选规格的必然价格 |
| `product.compare_at_price` | 规格比较价中的最低值；不能保证与最低售价属于同一规格 |
| `product.images`、`product.featured_image` | 图片数组、主图，主图可能为空 |
| `product.media` | 图片、视频、3D 等媒体 |
| `product.variants`、`product.options_with_values` | 规格与选项；高规格商品需按平台限制设计，不能假设一次输出无限规格 |
| `product.selected_or_first_available_variant` | 当前所选或首个可售规格，可能返回不可售规格或空值；使用前检查对象及 `available`，具体规则见下文 |
| `product.available` | 是否存在可售规格，不表示所有规格均有库存 |
| `product.tags`、`product.type`、`product.vendor` | 标签、类型、品牌 / 供应商 |
| `product.url`、`product.created_at`、`product.metafields` | 链接、创建时间、自定义字段 |

不要把其他 API 的 `description_html` 或 `updated_at` 写作已确认的 Liquid product 字段。产品详情的价格、比较价、图片和加购 ID 应绑定同一选中规格。

`selected_or_first_available_variant` 的返回规则：已选择规格时，即使该规格不可售，也会返回它；未选择时返回首个可售规格，没有可售规格则返回第一个规格。使用 URL 的 `option_values` 选择不存在的规格组合时，可能返回空值。不能仅根据对象存在就启用加购，还需检查其 `available`；切换选项后同步更新价格、图片、规格 ID 和按钮状态。

### 2.2 `variant`

| 字段 | 含义与注意事项 |
| --- | --- |
| `variant.id` | Ajax 加购时传入的规格 ID |
| `variant.title`、`variant.sku` | 规格名、SKU |
| `variant.price`、`variant.compare_at_price` | 该规格的售价与比较价 |
| `variant.inventory_quantity` | 跟踪库存时为库存数量；未跟踪库存时，官方定义返回已售数量，不能统一展示为“剩余库存”，也不能单独代替可售性判断 |
| `variant.available` | 是否可售，受库存跟踪、缺货继续销售等规则影响 |
| `variant.options`、`variant.featured_image` | 选项值、规格图片 |

## 3. 集合 `collection`

| 字段 | 用途 |
| --- | --- |
| `collection.title`、`collection.handle`、`collection.description` | 名称、handle、描述 |
| `collection.products` | 当前集合产品，使用 `paginate` 分页 |
| `collection.products_count` | 当前视图的产品数，会受筛选影响 |
| `collection.all_products_count` | 集合未筛选时的产品数 |
| `collection.image`、`collection.metafields` | 封面图、自定义字段 |
| `collection.filters`、`collection.sort_options` | 可用筛选器、排序选项；筛选器需在店铺中配置并满足可用条件 |

集合页、搜索页分别沿用对应资源上下文。首页需要指定集合时使用 `collections['实际-handle']` 或主题编辑器配置的 collection 设置。

## 4. 产品卡片示例

以下用于集合页非首屏列表，包含分页、图片为空保护和普通文本转义。首屏主视觉图片不要照搬 `loading: 'lazy'`。

```liquid
{% paginate collection.products by 24 %}
  {% for product in collection.products %}
    <a href="{{ product.url }}">
      {% if product.featured_image %}
        {{ product.featured_image
          | image_url: width: 900
          | image_tag: widths: '300, 600, 900',
            sizes: '(min-width: 990px) 25vw, 50vw',
            loading: 'lazy' }}
      {% endif %}
      <h3>{{ product.title | escape }}</h3>
      <p>
        {% if product.price_varies %}起价 {% endif %}
        {{ product.price | money }}
      </p>
    </a>
  {% endfor %}
  {{ paginate | default_pagination }}
{% endpaginate %}
```

生产主题中将“起价”等文案放入 `locales`，为无图商品提供项目统一的占位展示，并在后台维护图片替代文本。

## 5. 购物车行 `line_item`

| 字段 | 含义与注意事项 |
| --- | --- |
| `item.id`、`item.variant_id` | 在 `cart.items` 中指规格 ID，同规格的多行可能相同 |
| `item.key` | 当前行的唯一 key；属性或折扣变化后可能改变，更新后重新读取 |
| `item.quantity` | 数量 |
| `item.original_price`、`item.final_price` | 原始单价、应用行级折扣后的单价 |
| `item.final_line_price` | 应用行级折扣后的行小计，不等于已分摊所有整车折扣的最终付款额 |
| `item.product`、`item.variant` | 所属商品、规格 |
| `item.properties` | 定制文字等行属性，同规格不同属性可以分成多行 |
| `item.image`、`item.url` | 行图片、商品链接 |

修改指定行优先传最新 `item.key`；也可传 `line`，但它是从 1 开始的当前购物车行号。不要用规格 ID 当作永不重复的行标识。并行修改易造成数量覆盖，应串行处理或按主题已有购物车机制协调。

## 6. 订单与客户中心

在支持的旧客户账户上下文中，`customer.orders` 和 `order` 可提供订单 ID、订单号、时间、`total_price`、`line_items`、`financial_status`、`fulfillment_status` 以及授权可见的地址信息。

这些不是任意 storefront 页面都可读取的订单接口。新版客户账户、感谢页和订单状态页不应按普通 Liquid 主题页面开发；使用平台支持的账户 / 结账扩展及对应 API。不能通过 Ajax Cart API 获取整个店铺的订单、退款或客户列表。

## 7. CMS 与博客

| 对象 | 常用字段 |
| --- | --- |
| `page` | `title`、`content`、`author`、`url` |
| `article` | `title`、`author`、`content`、`image`、`published_at`、`tags`、`url` |
| `blog` | `title`、`articles`、`url` |

对象依模板上下文可用。商品描述、页面正文等富文本与普通标题分开处理，不能为了展示标题而任意使用 HTML 注入。

## 8. 图片与响应式输出

- 优先使用 `image_url` 生成尺寸 URL，再用 `image_tag` 生成图片标签和响应式候选；`width` / `height`、`alt`、`aspect_ratio` 等从 image 对象读取。
- 图片 URL 原始属性使用文档中的 `image.src`，不要把 `image.url` 当成通用字段。
- `image_url` 至少指定宽或高；固定比例裁剪需要结合宽、高和 `crop`，只有宽度并不意味着裁出指定比例。
- 不写 `format: 'webp'`。显式 format 参数支持 `jpg`、`pjpg`；Shopify CDN 会依据客户端支持自动选择 WebP / AVIF 等格式。
- `image_url: width: 1600` 只生成一个尺寸 URL，不等于完整响应式方案；配合 `widths`、`sizes` 和真实展示尺寸。
- 为图片预留尺寸空间；首屏关键图片优先加载，非首屏图片按需懒加载。

## 9. Metafields 与 Metaobjects：自定义数据读取

### 9.1 Metafields：扩展已有资源的字段

后台先定义 namespace、key 和类型，再填充值。不是所有字段都可直接当字符串显示，也不能把主题中显示的“B2B 价”当作真实结账定价规则。

```liquid
{% assign material = product.metafields.custom.material %}
{% if material != blank %}
  <p>{{ material.value | escape }}</p>
{% endif %}

{% assign care = product.metafields.custom.care_instructions %}
{% if care != blank %}
  {{ care | metafield_tag }}
{% endif %}
```

示例假设 `material` 是文本字段，`care_instructions` 是富文本字段。引用类型用 `.value` 访问引用对象，列表类型按列表迭代；选择与类型匹配的输出方式。字段须满足相应访问条件，给 Storefront API 使用时还应核对定义的 storefront 访问设置。

### 9.2 Metaobjects：定义可复用的内容结构

Metafields（元字段）附属于商品等已有资源；Metaobjects（元对象）定义一组字段，并保存多条相同结构的内容。例如“保养指南”包含标题和说明，不同商品可以引用同一条指南，运营修改该条目后，各引用位置读取更新后的内容。

| 概念 | 示例与用途 |
| --- | --- |
| 元对象定义（definition） | 定义“保养指南”的结构，类型标识为 `care_guide` |
| 定义内的字段（field） | `heading` 为单行文本，`instructions` 为富文本 |
| 元对象条目（entry） | 一条“棉质衣物保养”内容，条目 handle 示例为 `cotton-care` |
| 商品上的引用元字段 | `custom.care_guide`，类型为单个元对象引用，限定引用 `care_guide` |

元对象按“类型标识 + 条目 handle”定位，没有元字段的 namespace 层级。字段通过各自的 key 读取；名称是后台显示标签，代码中的 type、key 和 handle 必须与实际定义一致。

后台配置步骤：

1. 在“内容 → 元对象”或“设置 → 自定义数据 / 元字段和元对象”中添加定义，类型标识设为 `care_guide`。
2. 添加 `heading`（单行文本）和 `instructions`（富文本）两个字段，确认字段 key；将标题设为条目显示名称，并保留店面访问权限。
3. 在“内容 → 元对象”中新建“棉质衣物保养”条目，填写标题与说明。若启用了发布状态，供前台使用的条目设为 `active`，不能保持草稿。
4. 在商品元字段中新增 `custom.care_guide`，选择元对象引用、单个值，限定为上述定义，并允许所需的店面访问。
5. 在具体商品的元字段区域选择该条目。定义由开发按需求建立，具体内容及商品关联由运营在 Shopify 后台维护。

配置依据：[创建元对象](https://help.shopify.com/en/manual/custom-data/metaobjects/building-a-metaobject)、[建立元对象引用](https://help.shopify.com/en/manual/custom-data/metaobjects/referencing-metaobjects)。

### 9.3 在商品主题中读取单个引用

以下代码放在具有 `product` 上下文的商品 section 或 snippet 中；snippet 需要能访问或由调用方传入 `product`。示例字段类型与第 9.2 节一致：

```liquid
{% assign care_guide = product.metafields.custom.care_guide.value %}
{% if care_guide != blank %}
  <div class="product-care-guide">
    {% if care_guide.heading.value != blank %}
      <h2>{{ care_guide.heading.value | escape }}</h2>
    {% endif %}
    {% if care_guide.instructions != blank %}
      {{ care_guide.instructions | metafield_tag }}
    {% endif %}
  </div>
{% endif %}
```

商品元字段的 `.value` 返回所引用的元对象；`heading.value` 返回标题文本；富文本字段 `instructions` 本身交给 `metafield_tag` 输出 HTML，不先取 `.value` 再传给该过滤器。未选择引用或条目不可访问时，不渲染该区域。

### 9.4 读取元对象引用列表

多个内容条目使用列表引用。例如定义 `faq`，字段为 `question`（单行文本）和 `answer`（富文本）；再创建商品元字段 `custom.faqs`，类型为该元对象的引用列表（`list.metaobject_reference`），由运营为商品选择多条问答。以下代码同样放在商品上下文中：

```liquid
{% assign faqs = product.metafields.custom.faqs.value %}
{% if faqs != blank %}
  <div class="product-faqs">
    {% for faq in faqs %}
      {% if faq.question.value != blank and faq.answer != blank %}
        <details>
          <summary>{{ faq.question.value | escape }}</summary>
          {{ faq.answer | metafield_tag }}
        </details>
      {% endif %}
    {% endfor %}
  </div>
{% endif %}
```

列表应遍历引用元字段的 `.value`。这里展示运营为该商品选择的条目，不遍历店铺全部问答。

### 9.5 按类型与 handle 读取及主题配置

已知类型和条目 handle 时，可通过全局 `metaobjects` 直接读取。例如下列代码读取固定的 `care_guide` 条目：

```liquid
{% assign guide = metaobjects['care_guide']['cotton-care'] %}
{% if guide != blank %}
  <div class="care-guide">
    {% if guide.heading.value != blank %}
      <h2>{{ guide.heading.value | escape }}</h2>
    {% endif %}
    {% if guide.instructions != blank %}
      {{ guide.instructions | metafield_tag }}
    {% endif %}
  </div>
{% endif %}
```

固定 handle 适合明确绑定某条共享内容的场景；需要运营切换内容时，优先使用引用字段或主题的元对象选择设置。支持动态来源且字段类型兼容的 section / block 设置，也可在主题编辑器中连接数据，无需为每个商品单独写模板。

访问前提是元对象定义允许店面访问；启用发布状态的条目还必须为 `active`，草稿无法正常读取。Liquid 负责读取和展示，不负责创建定义或写入条目。仅上传主题代码不会同步创建这些定义、条目和商品引用，目标店铺需要另行配置。

读取与配置依据：[Liquid metaobject](https://shopify.dev/docs/api/liquid/objects/metaobject)、[动态来源](https://shopify.dev/docs/storefronts/themes/architecture/settings/dynamic-sources)。

## 10. 搜索与分页

| 字段 | 用途 |
| --- | --- |
| `search.results` | 搜索结果，可能包含商品、页面、文章；用 `object_type` 区分 |
| `search.results_count` | 搜索结果数量 |
| `paginate.current_page`、`paginate.pages` | 当前页码、总页数；对象在 `paginate` 标签作用域内可用 |
| `paginate.next`、`paginate.previous`、`paginate.parts` | 分页导航数据，也可用 `default_pagination` 输出 |

Liquid 分页不是无限抓取接口；遵守可分页对象及访问范围限制。筛选和排序变更后重新请求对应页面，避免沿用失效的页码。

## 11. Online Store Ajax API

这些接口针对当前访客的 Online Store 会话，不要求 Admin API 令牌。请求使用本地化路径，不能将“无需管理令牌”理解成跨任意域名都可直接调用。

### 11.1 常用端点

下表路径拼接在 `window.Shopify.routes.root` 后面；例如当前语言根路径为 `/fr/` 时，加购 URL 为 `/fr/cart/add.js`。

| 相对路径 | 方法 | 用途 |
| --- | --- | --- |
| `cart.js` | GET | 读取购物车 |
| `cart/add.js` | POST | 加购；`items` 可以包含多个规格 |
| `cart/change.js` | POST | 改一行；使用 key 或当前行号 |
| `cart/update.js` | POST | 更新购物车数量、备注或属性；更新已有规格的数量时不校验库存，限制见下文 |
| `cart/clear.js` | POST | 清空购物车商品 |
| `products/{handle}.js` | GET | 官方 Product Ajax JSON；variants 数组最多 250 项 |
| `search/suggest.json?q=关键词` | GET | 预测搜索，参数需 URL 编码 |

`cart/update.js` 不校验购物车中已有规格的库存数量，可能将数量设置得超过可用库存。修改已有行优先使用 `cart/change.js`，新增商品使用 `cart/add.js`；不能把 `update.js` 成功响应当成库存已验证的证明。具体可售与结账结果仍以 Shopify 的相应校验为准。

`/products/{handle}.json` 和集合 `.json` 路径不作为本文的标准 Ajax 开发合同。集合列表优先 Liquid 分页或 Section Rendering；确需结构化跨页面查询时评估 Storefront API。Ajax 金额和币种格式也不要直接套用 Storefront GraphQL 类型。

### 11.2 可处理失败的加购示例

假设页面已有 `#add-selected` 按钮和带 `role="status"` 的 `#cart-message` 文本节点。`selectedItems` 由规格选择器提供真实规格 ID 与数量，禁止把产品 ID 当作规格 ID。

```js
const addButton = document.querySelector('#add-selected')
const cartMessage = document.querySelector('#cart-message')
let adding = false

async function requestCart(path, options = {}) {
  const response = await fetch(window.Shopify.routes.root + path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...options.headers
    }
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(data?.description || data?.message || '购物车请求失败')
  }
  return data
}
```

在同一模块继续定义提交函数，复用上面的请求函数和状态：

```js
async function addSelectedItems(selectedItems) {
  if (adding) return
  adding = true
  addButton.disabled = true
  cartMessage.textContent = ''
  let addConfirmed = false
  try {
    await requestCart('cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: selectedItems })
    })
    addConfirmed = true
    const cart = await requestCart('cart.js')
    cartMessage.textContent = `购物车共 ${cart.item_count} 件商品`
    return cart
  } catch (error) {
    cartMessage.textContent = addConfirmed
      ? '已加购，但购物车刷新失败。请打开购物车确认，不要重复加购。'
      : `${error.message}。请先检查购物车，再决定是否重试。`
  } finally {
    adding = false
    addButton.disabled = false
  }
}
```

在页面初始化后绑定现有选择器事件，调用 `addSelectedItems(selectedItems)`。示例只展示请求和状态处理；购物车抽屉仍需通过主题已有组件或 section 更新。售罄、库存不足等可能返回 422；网络异常也可能发生在服务端已加购之后，不应自动重发 POST。生产中复用统一请求层并本地化提示。

## 12. Section Rendering：局部刷新 HTML

适合筛选、分页和购物车区域刷新，保留 Liquid 作为渲染来源。一次请求最多指定 5 个 section；使用实际 section ID，不能把 snippets 路径当作 ID。

```js
// sectionId 来自当前页面实际 section.id；url 保留当前本地化路径。
const url = new URL(window.location.href)
url.searchParams.set('sections', sectionId)
const response = await fetch(url, { headers: { Accept: 'application/json' } })
if (!response.ok) throw new Error('区块请求失败')
const sections = await response.json()
const html = sections[sectionId]
if (typeof html !== 'string') throw new Error('区块渲染失败')
// 将受信任的同源区块 HTML 交给主题已有替换逻辑。
// 替换后恢复事件、键盘焦点和无障碍播报；不要执行任意外部脚本。
```

HTTP 200 仍可能包含值为 `null` 的失败区块。购物车接口还支持 bundled section rendering，可在加购 / 修改购物车的响应中返回相关区块，减少请求；沿用当前 Dawn 版本的实现，不重复挂载监听。

## 13. Storefront API：什么时候才需要

普通 Dawn 定制优先 Liquid + Ajax + Section Rendering。Headless、多客户端或特定 GraphQL 查询需求再接入 Storefront API。

| 项目 | 约定 |
| --- | --- |
| 协议与版本 | GraphQL POST；路径为 `/api/{version}/graphql.json`，项目固定受支持版本并安排升级 |
| 认证 | 支持 tokenless 的部分能力，以及 public / private token；按所需字段选择并核对权限 |
| 浏览器令牌 | 仅使用允许公开的 Storefront token；Admin token 和 private token 只能留在服务端 |
| 数据模型 | GraphQL ID 常为 GID，金额为 amount / currencyCode；不能直接套用 Liquid 整数金额 |
| 购物车 | `cartCreate` / `cartLinesAdd` 等维护 Storefront cart，结账使用其 `checkoutUrl` |
| 会话边界 | Storefront cart 与 Online Store Ajax cart 不自动视为同一个购物车，避免双轨加购 |
| 错误 | 除 HTTP 状态，还检查 GraphQL `errors` 和 mutation 的 `userErrors`；列表用游标分页 |

客户账户数据按新版 Customer Account API 和授权范围另行设计。Storefront API 不是 Admin API，也不是绕过结账、库存或权限规则的入口。

## 14. 前端与后端的职责边界

- 主题展示价格、库存和订单相关授权数据，真正的价格、折扣、库存扣减、税费和运费结果由 Shopify 结算；前端改显示值不会改变收款规则。
- 退款、后台库存写入、国内小程序 / ERP 同步需要后端应用、Admin API 及必要的 Webhook；服务端验证签名、处理重复通知与失败重试。
- 主题工程本身不提供任意 Java / Node 服务端运行环境；有需要时单独部署应用，App Proxy 只是可选访问入口，仍需认证和授权。
- 新项目不采用 `checkout.liquid` 开发结账；Checkout Extensibility 的具体扩展点和套餐限制逐项核查，不能据“全代码主题”承诺结账无限定制。

## 15. 官方来源与核对入口

- [Liquid 对象总览](https://shopify.dev/docs/api/liquid/objects)、[collections](https://shopify.dev/docs/api/liquid/objects/collections)、[routes](https://shopify.dev/docs/api/liquid/objects/routes)
- [shop](https://shopify.dev/docs/api/liquid/objects/shop)、[product](https://shopify.dev/docs/api/liquid/objects/product)、[variant](https://shopify.dev/docs/api/liquid/objects/variant)、[高规格商品](https://shopify.dev/docs/storefronts/themes/product-merchandising/variants/support-high-variant-products)
- [collection](https://shopify.dev/docs/api/liquid/objects/collection)、[customer](https://shopify.dev/docs/api/liquid/objects/customer)
- [cart](https://shopify.dev/docs/api/liquid/objects/cart)、[购物车模板与结账](https://shopify.dev/docs/storefronts/themes/architecture/templates/cart)、[line_item](https://shopify.dev/docs/api/liquid/objects/line_item)
- [money](https://shopify.dev/docs/api/liquid/filters/money)、[image](https://shopify.dev/docs/api/liquid/objects/image)、[image_url](https://shopify.dev/docs/api/liquid/filters/image_url)
- [metafield](https://shopify.dev/docs/api/liquid/objects/metafield)、[metaobject](https://shopify.dev/docs/api/liquid/objects/metaobject)、[metafield_tag](https://shopify.dev/docs/api/liquid/filters/metafield_tag)、[paginate](https://shopify.dev/docs/api/liquid/objects/paginate)
- [Cart Ajax API](https://shopify.dev/docs/api/ajax/reference/cart)、[Product Ajax API](https://shopify.dev/docs/api/ajax/reference/product)、[Section Rendering API](https://shopify.dev/docs/api/ajax/section-rendering)
- [旧客户账户弃用公告](https://shopify.dev/changelog/posts/legacy-customer-accounts-are-deprecated)
- [Storefront API 与认证](https://shopify.dev/docs/api/storefront/latest)、[API 认证边界](https://shopify.dev/docs/api/usage/authentication)

本文已对照官方文档核对字段与用法；JavaScript 示例通过语法检查和模拟场景检查。Liquid 示例未在目标店铺完成渲染验证，元对象定义、访问权限和条目状态需在实际店铺检查；商品、支付及跨市场行为也需实测。上线检查见配套技术开发流程文档。
