# Shopify SEO 与 AI 搜索（GEO）· 具体实施清单

> **适用**：Shopify 全代码主题（Liquid 自研）独立站
> **目标**：上线时 SEO 结构完整可验收；上线后可按月复盘；GEO（AI 搜索优化）作为第二阶段叠加
> **原则**：后台字段 → 主题代码 → 技术文件 → 内容 → GEO，五层按顺序做，前一层没做对，后一层全白费
> **日期**：2026-11-11

---

## 0. 实施总览：谁在什么时候做什么

| 层级 | 具体动作 | 负责 | 挂载阶段 | 工时估算 |
|---|---|---|---|---|
| L1 主题代码 | SEO meta snippet、JSON-LD、H1/alt 规范、性能 | 开发者 | 阶段 2 页面开发同步做 | 2–3 人日 |
| L2 后台字段 | 每页 title/meta、handle、图片 alt、集合描述 | 运营 | 页面开发完成即填 | 按 SKU 数，约 3–5 人日 |
| L3 技术文件 | sitemap/GSC 提交、robots.txt、agents.md/llms-full、验证 | 开发者 + 运营 | 阶段 4 | 1 人日 |
| L4 内容 | 产品文案、集合导购、博客、内链 | 内容/运营 | 上线前 + 每周 | 持续 |
| L5 GEO 专项 | AI 爬虫、属性填全、可摘取内容、品牌一致、站外证据 | 运营主导 | 上线后持续 | 持续 |

**一句话**：L1 决定"能不能被正确读出"，L2 决定"能不能被正确理解"，L4 决定"值不值得被引用"。

---

## 1. L1 主题代码层（开发者）

### 1.1 统一 SEO 输出：`snippets/seo-meta.liquid`

在 `layout/theme.liquid` 的 `<head>` 里 include 这个 snippet，全站生效：

```liquid
{%- liquid
  assign seo_title = page_title | default: shop.name
  assign seo_desc = page_description | default: shop.description | strip_html | strip | truncate: 155
  assign seo_img = page_image | default: settings.share_image
-%}
<title>{{ seo_title }}</title>
{%- if seo_desc != blank %}
<meta name="description" content="{{ seo_desc | escape }}">
{%- endif %}
<link rel="canonical" href="{{ canonical_url }}">
<meta property="og:type" content="website">
<meta property="og:title" content="{{ seo_title | escape }}">
<meta property="og:description" content="{{ seo_desc | escape }}">
{%- if seo_img %}
<meta property="og:image" content="{{ seo_img | image_url: width: 1200 | prepend: 'https:' }}">
{%- endif %}
<meta name="twitter:card" content="summary_large_image">
```

**说明**：

- `page_title` / `page_description` 是 Shopify 全局对象，后台"Search engine listing"填了就自动有值；
- `canonical_url` 由 Shopify 自动计算，带 collection 前缀的产品 URL 会自动 canonical 到 `/products/handle`；
- 不要在这里写死关键词——文案在 L2 后台填，代码只负责输出。

### 1.2 产品页结构化数据：`snippets/product-jsonld.liquid`

在 `sections/main-product.liquid` 里 include：

```liquid
{%- liquid
  assign v = product.selected_or_first_available_variant
-%}
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": {{ product.title | json }},
  "description": {{ product.description | strip_html | strip | truncate: 320 | json }},
  "sku": {{ v.sku | json }},
  "brand": { "@type": "Brand", "name": {{ product.vendor | json }} },
  "image": [{{ product.featured_image | image_url: width: 1200 | prepend: 'https:' | json }}],
  "url": {{ request.origin | append: product.url | json }},
  "offers": {
    "@type": "Offer",
    "url": {{ request.origin | append: product.url | json }},
    "priceCurrency": {{ cart.currency.iso_code | json }},
    "price": {{ v.price | divided_by: 100.0 | json }},
    "availability": "{% if v.available %}https://schema.org/InStock{% else %}https://schema.org/OutOfStock{% endif %}",
    "itemCondition": "https://schema.org/NewCondition",
    "seller": { "@type": "Organization", "name": {{ shop.name | json }} }
  }{%- if product.metafields.reviews.rating.value != blank -%},
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": {{ product.metafields.reviews.rating.value | json }},
    "reviewCount": {{ product.metafields.reviews.rating_count.value | default: 1 | json }}
  }{%- endif -%}
}
</script>
```

**关键点**：

- 价格必须是**数字**（`divided_by: 100.0` 把分转成元，输出 `29.99`），不能带 `$`；
- `| json` 过滤器负责转义，中文和引号不会破坏 JSON；
- 只在产品页调用，别放全站（会造成重复实体）。

### 1.3 全站实体：`snippets/organization-jsonld.liquid`

在 `theme.liquid` 里调用一次，让搜索引擎和 AI 建立"这是一家公司"的认知：

```liquid
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": {{ shop.name | json }},
  "url": {{ shop.url | json }},
  {%- if settings.logo %}
  "logo": {{ settings.logo | image_url: width: 512 | prepend: 'https:' | json }},
  {%- endif %}
  "sameAs": [
    "https://www.instagram.com/你的账号",
    "https://www.facebook.com/你的账号",
    "https://www.tiktok.com/@你的账号"
  ]
}
</script>
```

`sameAs` 是品牌实体一致性的技术落点——社媒账号与官网互认。

### 1.4 FAQ 结构化（可选，但回报高）

1. 后台建 metafield：产品 → 命名空间 `custom`、键 `faq`、类型 JSON，内容形如：
```json
[{"q":"Is it dishwasher safe?","a":"Yes, top rack only."},{"q":"How long does shipping take?","a":"3-7 business days to US."}]
```
2. 产品页循环生成 FAQPage JSON-LD：
```liquid
{%- if product.metafields.custom.faq.value != blank -%}
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {%- for item in product.metafields.custom.faq.value -%}
    {
      "@type": "Question",
      "name": {{ item.q | json }},
      "acceptedAnswer": { "@type": "Answer", "text": {{ item.a | json }} }
    }{%- unless forloop.last -%},{%- endunless -%}
    {%- endfor -%}
  ]
}
</script>
{%- endif -%}
```
3. **要求**：页面正文里必须真的有对应的 FAQ 区块（可见文本与 schema 一致），不能只塞 JSON。

### 1.5 页面结构硬规范（写代码时就守住）

| 规范 | 做法 | 为什么要 |
|---|---|---|
| 唯一 H1 | 每页 1 个，产品页用产品名 | 多 H1 让引擎不知道主题 |
| H2 分卖点 | 卖点、规格、FAQ 各一个 H2 | AI 摘取时按段落取 |
| 图片 alt | `{{ product.title }} - {{ image.alt \| default: 'detail' }}` | 图片流量 + 无障碍 |
| 文本优先 | 价格、规格、卖点必须是**文本**，不能只在图片或前端 JS 里 | 图片和 JS 里的文字，引擎和 AI 都读不到 |
| 内链 | 产品→同类集合→相关博客 | 传递权重、帮助 AI 建立品类结构 |

### 1.6 性能三件事（影响抓取预算与排名）

1. 图片给 `width` / `height` + 非首屏 `loading="lazy"`，用 `image_url: width:1600` 生成 WebP/AVIF；
2. 字体 `preload`，避免首屏字体闪烁与延迟；
3. App 脚本延后加载（`defer`），每装一个 App 都问一句"它值不值这个速度代价"；
4. 验收目标：移动端 PageSpeed ≥ 80，首屏 < 3 秒。

---

## 2. L2 后台字段层（运营）

### 2.1 title / meta description 文案公式

**title 公式**：`{核心关键词} - {核心卖点} | {品牌名}`（≤55 字符）

示例：
- 产品：`Insulated Water Bottle 32oz - Cold 24h | YourBrand`
- 集合：`Stainless Steel Bottles - 20+ Styles | YourBrand`
- 博客：`How to Choose a Water Bottle (2026 Guide) | YourBrand`

**meta description 公式**：`{卖点1}，{卖点2}。{行动引导}`（≤150 字符）

示例：`Double-wall vacuum insulation keeps drinks cold 24 hours. Leak-proof, BPA-free lid. Free shipping over $50.`

### 2.2 逐页填写要求（一个都不能漏）

| 页面类型 | title | meta | 额外要求 |
|---|---|---|---|
| 首页 | 品牌 + 主营品类词 | 一句话定位 + 免邮/退换政策 | 导航全部可点 |
| 产品页 | 产品名 + 规格 + 卖点 | 材质 + 场景 + 政策 | 描述 ≥300 词、FAQ ≥5 条 |
| 集合页 | 集合名 + 数量/风格 | 150–300 词导购文案 | 描述不能空 |
| 博客 | 问题式标题 | 文章摘要 | 内链 2 产品 + 1 集合 |
| About | 品牌名 + 故事 | 创始故事一句话 | 建立 E-E-A-T |
| 政策页 | 页名 | 政策摘要 | 隐私/条款/退换/配送齐全 |

**禁忌**：全店用默认模板（"产品名 – 店铺名"）；meta 全站复制；关键词硬堆。

### 2.3 handle 与 301 重定向

- handle 规则：英文小写、连字符分隔、含核心词、≤5 词（`insulated-water-bottle-32oz`）；
- **上线后不改 handle**；必须改时：`Online Store → Navigation → URL Redirects` 建 301 旧→新；
- 删除产品/集合前，先建 301 到最接近的替代页，别留 404。

### 2.4 图片 alt 规范

- 产品图：`{产品名} - {视角或场景}`，如 `Stainless steel water bottle - front view`
- 场景图：`{产品名} - {使用场景}`，如 `Water bottle - hiking in mountains`
- 装饰图/背景：`alt=""`（留空比乱填好）

---

## 3. L3 技术文件层（开发者 + 运营）

### 3.1 sitemap 与 Google Search Console（照顺序操作）

1. 关闭店铺密码保护（否则爬虫看到的是登录页）；
2. GSC 添加资源 → 选"域名"验证（DNS TXT 记录）或"网址前缀"（HTML 标签验证）；
3. 提交 sitemap：`https://你的域名/sitemap.xml`（Shopify 自动生成，含产品/集合/博客/页面子图）；
4. 一周后看"页面索引"报告：处理"已抓取未索引"（多为内容太薄或重复）；
5. GSC 里关联 GA4，方便对照"搜索点击 vs 站内行为"。

### 3.2 robots.txt

- Shopify 默认自动生成 `robots.txt`，适配大多数店；
- 需要自定义时，在主题 `templates/` 下新建 `robots.txt.liquid`（属于官方标注"不受支持"的定制，改前备份原文件）；
- 安全模板（屏蔽购物车/账户，保留 sitemap，不误伤 AI 爬虫）：

```
User-agent: *
Disallow: /cart
Disallow: /checkout
Disallow: /account
Disallow: /search
Allow: /

Sitemap: {{ shop.url }}/sitemap.xml
```

**检查点**：

- 绝对不能出现 `Disallow: /`（一行写错全站掉出索引）；
- 不要屏蔽 `GPTBot`、`OAI-SearchBot`、`PerplexityBot`、`ClaudeBot`（默认 `User-agent: *` 即已放行，不需要单独列）；
- `Google-Extended` 只控制 Gemini 使用你内容的授权，**不影响 Google 搜索收录**，别当收录开关。

### 3.3 agents.md / llms.txt / llms-full.txt（2026 年 Shopify 的新机制）

平台现状（按 2026 年官方 changelog 与开发者社区）：
- **2026-05-28**：Shopify 支持用模板定制 `/llms.txt`、`/llms-full.txt`、`/agents.md`——在主题 `templates/` 下加 `llms.txt.liquid`、`llms-full.txt.liquid`、`agents.md.liquid` 即可；
- **2026-08**：Shopify 平台接管 `/llms.txt`，将其指向 `/agents.md`，自定义 llms.txt 会失效；`agents.md` 可在后台设置中编辑。

**因此实施优先级**：

1. **agents.md**（后台可编辑、维护成本最低）→ 先做；
2. **llms-full.txt**（模板生成全量清单）→ 有空再做；
3. **llms.txt** → 不再自己维护，交给平台。

`agents.md` 内容模板：

```
# YourBrand

> DTC brand selling insulated stainless steel bottles for outdoor and office use.
> Ships to US/EU in 3-7 days. 30-day returns.

## Core collections
- [Insulated Bottles](https://yourdomain.com/collections/insulated): 20+ sizes, cold 24h
- [Accessories](https://yourdomain.com/collections/accessories): lids, brushes, sleeves

## Guides
- [How to choose a bottle](https://yourdomain.com/blogs/guides/how-to-choose)

## Policies
- Shipping: 3-7 days US/EU, free over $50
- Returns: 30 days, unused condition

## Contact
- support@yourdomain.com
```

**重要提醒**：Google 官方明确表示不要求也不期待 llms.txt 用于其生成式 AI 功能——它是给 ChatGPT、Perplexity、Claude 这类引擎的可选加分项。**不要为它卡上线进度**。

### 3.4 验证工具与命令

| 工具 | 查什么 | 判定标准 |
|---|---|---|
| Rich Results Test | 产品页 Product/Offer/FAQ 是否有效 | 0 错误、0 警告 |
| Schema Markup Validator | JSON-LD 语法 | 能解析、字段完整 |
| GSC 增强功能报告 | 结构化数据覆盖 | 报错清零 |
| PageSpeed Insights | 移动端性能 | ≥80，首屏 <3 秒 |
| `curl -I https://域名/robots.txt` | 状态码 | 200，内容正确 |
| `curl -I https://域名/agents.md` | 状态码 | 200 |
| `curl -I https://域名/sitemap.xml` | 状态码 | 200 |

---

## 4. L4 内容层（运营/内容）

### 4.1 产品页内容模板（300–500 词）

结构固定为 6 段：

1. **价值主张**（1 句，回答"为什么买它"）
2. **三个卖点**（H2 + 各 2 句，带具体数字）
3. **规格表**（尺寸/材质/重量/容量/适用温度）
4. **使用场景**（2–3 个具体场景描述）
5. **FAQ 5 条**（与页面 FAQ 区块、FAQPage schema 三者一致）
6. **保养 / 包装 / 配送说明**

禁忌：直接复制供应商描述——这是重复内容，SEO 上等于白送排名。

### 4.2 集合页导购文案（150–300 词）

三段：这是什么/适合谁 → 选购 3 个要点 → 指向子集合或指南的内链。

### 4.3 博客选题矩阵（每周 1–2 篇，1200–2000 词）

| 类型 | 标题模式 | 目的 |
|---|---|---|
| 选购指南 | How to choose X for Y | 抢决策前搜索 |
| 对比评测 | A vs B: which is better | 抢对比搜索 |
| 使用教程 | How to clean/maintain X | 长尾流量 |
| 场景榜单 | Best X for hiking/office 2026 | 抢"best"类高意图词 |

每篇内链 2 个产品 + 1 个集合；文章末尾放 CTA。

### 4.4 内链规则

- 博客 → 2 产品 + 1 集合；
- 产品 → 1 同类集合 + 2 篇相关博客；
- 集合 → 子集合 + 1 篇指南；
- 首页 → 核心集合 + 主推产品。

---

## 5. L5 GEO 专项（AI 搜索优化）

| 优先级 | 动作 | 具体做法 |
|---|---|---|
| P0 | robots 放行 AI 爬虫 | 默认已放行；只在自定义 robots.txt.liquid 时确认没屏蔽 |
| P0 | 产品属性填全 | 颜色、尺寸、材质、适用场景、GTIN——AI 购物代理按商品数据/feed 读取 |
| P0 | 结构化数据完整 | Product + Offer + AggregateRating + FAQPage，用 Rich Results Test 验证 |
| P1 | 内容可摘取 | 结论前置、问答式 H2、具体数字、对比表格——提高"事实密度" |
| P1 | agents.md / llms-full.txt | 核心页面 10–30 条 + 一句话描述 |
| P1 | 品牌实体一致 | 官网、社媒、Google Business、第三方评测用同一套品牌名与描述 |
| P1 | 站外证据 | 评测站、行业榜单、Reddit、YouTube——AI 引用源头常在站外 |
| P2 | 监控 AI 流量 | GA4 自定义渠道组，匹配 `chatgpt.com`、`perplexity.ai`、`gemini.google.com`、`copilot.microsoft.com`、`claude.ai` |

**GA4 配置步骤**：管理 → 数据流 → 配置事件 → 自定义渠道组，新建"AI Referral"，条件为 Session source 包含上述域名，单独观察会话数与转化。

**心态提醒**：AI Overviews 会"吞点击"，被引用不等于带来点击——要把品牌词搜索和直接访问纳入考核，不能只看自然搜索流量。

---

## 6. 验收清单

### 6.1 上线前（15 项，逐项打勾）

1. 每页 title ≤55 字符、唯一、关键词前置
2. 每页 meta description ≤150 字符、唯一
3. 产品页 JSON-LD 通过 Rich Results Test（0 错误）
4. 全站 Organization schema 存在且 sameAs 正确
5. 每张产品图有描述性 alt
6. 价格/规格/卖点是可见文本，非图片或 JS
7. 每页唯一 H1
8. sitemap.xml 返回 200 且已提交 GSC
9. robots.txt 无 `Disallow: /`
10. agents.md 返回 200、内容正确
11. 所有集合页有 150 词以上描述
12. 旧 URL 301 全部配好，无死链
13. 移动端 PageSpeed ≥80
14. GA4 能收到实时流量与购买事件
15. 首页/产品/集合/博客各抽查 3 个页面人工过一遍

### 6.2 上线后每月（8 项）

1. GSC 索引覆盖率变化，处理"已抓取未索引"；
2. 核心词排名变化（Ahrefs / Semrush）；
3. GSC"增强功能"报错清零；
4. GA4 AI Referral 渠道的会话与转化；
5. 新增内容数量（博客/产品页）；
6. 站外引用与品牌词搜索量；
7. PageSpeed 回归检查（装新 App 后必测）；
8. 404 与重定向错误扫描。

---

## 7. 常见坑（按严重程度排）

1. **自定义 robots.txt 写错 `Disallow: /`** → 全站掉出索引，最严重；
2. **改 handle 不配 301** → 老链接全变 404，排名归零；
3. **产品描述抄供应商** → 重复内容，SEO 直接废；
4. **集合页空白** → 白掉一批可排名页面；
5. **价格/规格只做在图片里** → 搜索引擎和 AI 都读不到；
6. **App 装太多** → 每装一个都拖速度，速度是排名因子；
7. **把 llms.txt 当 Google 入场券** → 它不是，别为它卡进度；
8. **meta 用模板批量生成** → 全站重复描述，点击率崩。

---

## 8. 参考来源

- Shopify 帮助中心｜为商店添加 SEO 关键字：https://help.shopify.com/zh-CN/manual/promoting-marketing/seo/adding-keywords?q=DTC
- Shopify 帮助中心｜编辑 robots.txt.liquid：https://help.shopify.com/zh-CN/manual/promoting-marketing/seo/editing-robots-txt?platform=hootsui
- Shopify 模板文档｜robots.txt.liquid：https://shopify.dev/docs/storefronts/themes/architecture/templates/robots-txt-liquid?utm=pendiumai
- Shopify 开发者 Changelog｜Customize /llms.txt, /llms-full.txt and /agents.md：https://shopify.dev/changelog/customize-llmstxt-llms-fulltxt-and-agentsmd
- Shopify 社区｜llms.txt 被平台接管后的处理：https://community.shopify.com/t/shopify-just-killed-llms-txt-for-all-stores-heres-what-to-do/629150/4
- Shopify 博客｜Shopify SEO 标题与描述字符建议：https://www.shopify.com/nz/blog/shopify-seo
- Shopify 博客｜GEO 指南与电商数据：https://www.shopify.com/id-id/blog/optimasi-mesin-pencari-generatif
- Yotpo｜Ranking in AI Search: 18 Expert GEO Tips：https://www.yotpo.com/blog/ranking-ai-search-geo-tips/
- arXiv｜E-GEO: A Testbed for Generative Engine Optimization in E-Commerce：https://arxiv.org/pdf/2511.20867v2
