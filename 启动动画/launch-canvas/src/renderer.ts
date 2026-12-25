import { escapeHTML as e, icon, toast } from './ui'
import { openAddGroup } from './components/add-group'
import { openGallery } from './components/gallery'
import { availableCuratedThemes, curatedSource, curatedDuration, defaultCuratedTheme, isBundledTheme, materialName, requiresThemePack, resolveCurated } from './curated'
import { openMediaPicker } from './components/media-picker'
import { openCalibration, calibrationSummary } from './components/calibration'
import { parseGallerySource, galleryThumbnail, galleryThemes } from './catalog'
import { mediaKind, mediaURL, type Snapshot, type Profile, type Slot } from './shared'
import { getVideoTheme, resolveVideoSource } from './video-catalog'
let snapshot: Snapshot, selected = '', draft: Profile | null = null, slot: Slot = 'warm', tab: 'design' | 'binding' = 'design', dirty = false, busy = false, search = ''
const app = document.querySelector<HTMLElement>('#app')!
const meta = { cold: { title: '冷启动动画', desc: '软件完全退出后打开', number: '01' }, warm: { title: '恢复动画', desc: '进程在后台，窗口已关闭', number: '02' }, background: { title: '软件背景', desc: '进入软件后的常驻画面', number: '03' } }
function sourceName(source: string) { const curated = resolveCurated(source); if (curated && curated.part !== 'poster') return materialName(curated.theme.name); const video = resolveVideoSource(source); if (video) { const theme = galleryThemes.find(item => item.id === video.themeId)!; const story = getVideoTheme(video.themeId)!; return materialName(theme.name) + ' · ' + (video.slot === 'cold' ? story.coldLabel || '连续视频开场' : video.slot === 'warm' ? story.warmLabel || '连续视频恢复' : '循环视频背景') } const gallery = parseGallerySource(source); if (gallery) return materialName(gallery.theme.name); return ({ 'builtin:cold': '银白龙娘 · 经典原版 · 完整开场', 'builtin:eye': '银白龙娘 · 经典原版 · 连续睁眼', 'builtin:background': '银白龙娘 · 经典原版 · 动态背景' } as Record<string, string>)[source] ?? materialName(snapshot.database.assets.find(asset => 'asset:' + asset.id === source)?.name ?? '素材不可用') }
function thumb(source: string, className = '') { if (!snapshot.themePackInstalled && requiresThemePack(source)) return `<span class="muted">待导入主题包</span>`; const curated = resolveCurated(source); if (curated) return `<img class="${className}" src="${e(mediaURL(curatedSource(curated.theme,'poster')))}" alt="${e(materialName(curated.theme.name))}">`; if (source.startsWith('builtin:')) return `<img class="${className}" src="${e(galleryThumbnail(galleryThemes[0]))}" alt="${e(sourceName(source))}">`; const gallery = parseGallerySource(source); if (gallery) return `<img class="${className}" src="${e(galleryThumbnail(gallery.theme))}" alt="${e(gallery.theme.name)}">`; const kind = mediaKind(source, snapshot.database.assets), url = mediaURL(source === 'builtin:cold' ? 'builtin:background' : source); return kind === 'video' ? `<video class="${className}" src="${e(url)}#t=0.01" muted preload="metadata" playsinline></video>` : `<img class="${className}" src="${e(url)}" alt="${e(sourceName(source))}">` }
function slotDuration(profile: Profile, slot: Slot) {
  const setting = profile[slot]
  const theme = resolveCurated(setting.source)
  return theme?.part === slot ? curatedDuration(theme.theme, slot) : resolveVideoSource(setting.source)?.durationMs ?? setting.durationMs
}
function sourceDescription(source: string) {
  if (source.startsWith('asset:')) return '独立副本 · 原文件移动也不影响'
  const curated = resolveCurated(source)
  if (curated && isBundledTheme(curated.theme)) return '默认主题 · 随应用提供'
  if (requiresThemePack(source)) return snapshot.themePackInstalled ? '补充主题 · 已导入' : '补充主题 · 待导入'
  return '内置素材 · 随应用提供'
}
function setDraft(id: string) { selected = id; draft = structuredClone(snapshot.database.profiles.find(profile => profile.id === id) ?? null); dirty = false }
function capability(profile: Profile) { return profile.adapter.capability === 'supported' ? '背景已确认适配' : '背景已禁用' }
function render() {
  const groups = snapshot.database.profiles.filter(profile => profile.name.toLowerCase().includes(search.toLowerCase()))
  app.innerHTML = `<aside class="sidebar"><div class="brand"><span class="brand-mark"><i></i><i></i><i></i></span><div>启幕<span>LAUNCHCANVAS</span></div><b id="app-version" title="当前软件版本">${e(snapshot.version)}</b></div><div class="workspace-label">你的软件，每次打开都有新意。</div><button class="nav-active" id="nav-home">${icon('grid')}我的软件<span>${snapshot.database.profiles.length}</span></button><div class="list-heading"><span>软件组</span><button class="icon-button add-group" aria-label="添加软件">${icon('plus', 17)}</button></div><label class="search">${icon('search', 15)}<input id="search" value="${e(search)}" placeholder="搜索软件组" aria-label="搜索软件组"></label><div class="group-list">${groups.map(profile => `<button class="group ${profile.id === selected ? 'selected' : ''}" data-select="${profile.id}"><span class="app-avatar">${profile.adapter.kind === 'codex' ? '✳' : e(profile.name[0]?.toUpperCase())}</span><span><strong>${e(profile.name)}</strong><small>${e(capability(profile))}</small></span><i></i></button>`).join('') || '<p class="muted list-empty">还没有匹配的软件组</p>'}</div><button class="add-outline add-group">${icon('plus', 17)}添加软件</button><div class="sidebar-bottom"><button class="nav-quiet" id="guide">${icon('info', 18)}使用指南</button><button class="nav-quiet" id="data-folder">${icon('folder', 18)}本地配置与素材</button>${snapshot.themePackInstalled ? '' : `<button class="nav-quiet" id="import-theme-pack">${icon('upload', 18)}导入主题包</button>`}<div class="local-status"><i></i> 本地运行 <span>·</span> 无需上传素材</div></div></aside><main class="workspace"><header class="topbar"><span>工作空间 <b>/</b> ${draft ? e(draft.name) : '开始创建'}</span><span class="top-hint">${icon('desktop', 15)} Windows 桌面版</span></header><div class="content">${draft ? editor() : empty()}</div></main>`
  bind()
}
function empty() { return `<div class="empty-state"><span class="eyebrow">MAKE AN ENTRANCE</span><h1>让软件拥有<br>自己的开场。</h1><p>选一个安装目录，创建第一组启动动画与背景。</p><button class="button primary add-group">${icon('plus')}添加第一个软件</button></div>` }
function editor() {
  if (!draft) return ''
  const d = draft, setting = d[slot], legacyVideo = resolveVideoSource(setting.source), curated = resolveCurated(setting.source), video = curated && slot !== 'background' ? {durationMs:curatedDuration(curated.theme,slot)} : legacyVideo, backgroundLocked = slot === 'background' && d.adapter.capability !== 'supported'
  return `<section class="page-heading"><div><span class="eyebrow">APPLICATION STUDIO</span><h1>${e(d.name)}</h1><p>三个独立画面，一次流畅的打开体验。</p></div><div class="heading-actions"><button class="button danger" data-remove>${icon('trash', 16)}移除软件</button><button class="button secondary" id="launch">${icon('play', 16)}启动软件</button><button class="button primary" id="shortcut">${icon('desktop', 17)}发送到桌面</button></div></section><div class="tabs"><button data-tab="design" class="${tab === 'design' ? 'active' : ''}">动画与背景</button><button data-tab="binding" class="${tab === 'binding' ? 'active' : ''}">适配与文件绑定</button><span class="capability"><i></i>${e(capability(d))}</span></div>${tab === 'binding' ? bindings(d) : `<section class="slot-grid">${(['cold', 'warm', 'background'] as Slot[]).map(key => `<button class="slot-card ${slot === key ? 'active' : ''}" data-slot="${key}"><div class="slot-art">${thumb(d[key].source)}<span class="slot-number">${meta[key].number}</span><span class="slot-time">${key === 'background' ? `${d.background.opacity}% 显现` : (slotDuration(d, key) / 1000).toFixed(1) + ' 秒'}</span>${key === 'background' && d.adapter.capability !== 'supported' ? '<span class="disabled-chip">未确认适配 · 已禁用</span>' : !d[key].enabled ? '<span class="disabled-chip">已关闭</span>' : ''}</div><div class="slot-info"><div><strong>${meta[key].title}</strong><span>${meta[key].desc}</span></div><i>${icon(slot === key ? 'check' : 'arrow', 16)}</i></div></button>`).join('')}</section><section class="edit-panel"><div class="panel-title"><div><span class="small-dot"></span><h2>${meta[slot].title}</h2><span>独立设置</span></div><label class="toggle"><input id="enabled" type="checkbox" ${setting.enabled ? 'checked' : ''} ${slot === 'background' && d.adapter.capability !== 'supported' ? 'disabled' : ''}><span></span><b>${setting.enabled ? '已启用' : '已关闭'}</b></label></div><div class="editor-columns"><div class="media-preview">${thumb(setting.source)}<div class="preview-vignette"></div><button class="preview-play" id="preview" ${backgroundLocked ? 'disabled' : ''} aria-label="预览${meta[slot].title}">${icon('play', 23)}</button><span class="preview-label">${slot === 'background' ? '背景预览' : '点击预览完整效果'}</span><span class="preview-resolution">${(setting.source.startsWith('builtin:') || setting.source.startsWith('gallery:') || setting.source.startsWith('curated:')) ? 'BUILT-IN COLLECTION' : 'YOUR LOCAL MEDIA'}</span></div><div class="media-controls"><label class="control-label">当前素材</label><div class="asset-row">${icon('image')}<div><strong title="${e(sourceName(setting.source))}">${e(sourceName(setting.source))}</strong><span>${e(sourceDescription(setting.source))}</span></div></div><div class="media-buttons"><button class="button secondary" id="open-gallery">${icon('grid',16)}主题图库 · 默认 ${availableCuratedThemes(false).length} 套</button><button class="button secondary" id="import-media" ${backgroundLocked ? 'disabled' : ''}>${icon('upload', 16)}更换素材</button><button class="text-button" id="reset-media" ${backgroundLocked ? 'disabled' : ''}>恢复默认</button></div><div class="control-divider"></div><div class="field-row">${slot === 'background' ? `<label class="field">背景显现程度<div class="range-row"><input id="opacity" ${backgroundLocked ? 'disabled' : ''} type="range" min="0" max="75" value="${setting.opacity}"><output id="opacity-value">${setting.opacity}%</output></div></label>` : `<label class="field">${curated?.part === 'warm' ? '恢复片段时长' : video ? '完整视频时长' : '播放时长'}<div class="number-input"><input id="duration" ${video ? 'disabled' : ''} type="number" min="0.5" max="60" step="0.1" value="${(video?.durationMs ?? setting.durationMs) / 1000}"><span>秒</span></div></label>`}<label class="field">画面适配<select id="fit" ${backgroundLocked ? 'disabled' : ''}><option value="cover" ${setting.fit === 'cover' ? 'selected' : ''}>填满画面</option><option value="contain" ${setting.fit === 'contain' ? 'selected' : ''}>完整显示</option></select></label></div><p class="format-note">${curated?.part === 'warm' ? '按原速播放 3 秒恢复片段。<br>' : video ? '按原速播放完整片段。<br>' : ''}${slot === 'background' ? '支持 GIF、PNG、JPG 和 WebP' : '支持 MP4、WebM、GIF、PNG、JPG 和 WebP'}<br>单个素材最大 64 MB，建议使用同尺寸画面。</p></div></div>${slot === 'background' && d.adapter.capability !== 'supported' ? `<div class="notice">${icon('info', 17)}${'内部背景仅向启幕已确认适配的 Codex 和 WorkBuddy 开放。其他软件统一禁用，窗口校准或导入配置不会开启背景。'}</div>` : ''}</section><div class="behavior-strip">${icon('bolt', 18)}<div><strong>窗口还开着？直接回到前台。</strong><span>不重播，不打断工作。只有恢复已关闭的窗口时才播放恢复动画。</span></div><span>已启用</span></div>`}<footer class="save-bar"><div><i class="${dirty ? 'dirty' : ''}"></i><span id="save-state">${dirty ? '有未保存的修改' : '配置已保存在本机'}</span></div><div><button class="text-button" id="duplicate">${icon('copy', 15)}复制软件组</button><button class="button primary" id="save">${icon('check', 17)}保存配置</button></div></footer><div id="launch-state" class="launch-state" aria-live="polite"></div>`
}
function bindings(d: Profile) {
  return `<section class="binding-panel"><div class="panel-title"><div><h2>绑定目标与适配能力</h2></div><span class="framework-badge">${d.adapter.kind === 'native' ? 'WINDOWS' : 'ELECTRON'}</span></div>${calibrationSummary(d,snapshot.verification?.[d.id])}<div class="calibration-entry"><button class="button primary" id="calibrate">${icon('search',16)}窗口校准向导</button><span class="muted">识别真实窗口，并分别验证启动、恢复、置前与背景。</span></div><div class="binding-fields"><label class="field">软件组名称<input id="profile-name" value="${e(d.name)}" maxlength="64"></label><label class="field wide">软件启动入口<input value="${e(d.adapter.executable)}" readonly></label><label class="field wide">窗口监测程序<input value="${e(d.adapter.windowExecutable || d.adapter.executable)}" readonly><span class="muted">用于识别已打开的窗口和后台主进程；启动器与窗口程序可以不同。</span></label><div class="field wide"><button class="button secondary" id="rebind">${icon('folder', 16)}重新绑定主程序</button><span class="muted">保留当前动画素材和桌面快捷方式，可重新检测目录或选择 EXE。</span></div><label class="field">窗口标题包含（可选）<input id="window-title" value="${e(d.adapter.title)}" placeholder="留空则自动选择主窗口"></label><label class="field">页面 URL 前缀（Electron）<input id="page-prefix" readonly value="${e(d.adapter.pagePrefix)}" placeholder="例如 app://-/index.html"></label><label class="field wide">附加启动参数（每行一个）<textarea id="arguments" rows="2" placeholder="不需要时留空">${e(d.adapter.args.join('\n'))}</textarea></label><label class="field wide">背景区域规则（由启幕内置适配管理）<textarea id="selectors" readonly rows="2">${e(d.adapter.selectors.join('\n'))}</textarea></label></div><div class="binding-explanation">${icon('info', 18)}<p>安装目录用于识别和绑定。启幕不会改写软件的 EXE、app.asar 或源码；背景在受支持的软件运行时接入。</p></div><h3>检测到的文件</h3><div class="file-list">${d.adapter.files.map(file => `<div><b>${e(file.purpose)}</b><code>${e(file.path)}</code><span>${e(file.action)}</span></div>`).join('')}<div><b>启幕配置与素材</b><code>${e(snapshot.dataDirectory)}</code><span>写入自己的配置和素材副本</span></div><div><b>桌面快捷方式</b><code>软件组名称 · 启幕.lnk</code><span>点击「发送到桌面」时创建</span></div></div><div class="binding-actions"><button class="button secondary" id="export-adapter">${icon('upload', 16)}导出适配配置</button><button class="button danger" data-remove>${icon('trash', 16)}移除软件</button></div></section>`
}
function modified() { dirty = true; const label = document.querySelector('#save-state'); if (label) label.textContent = '有未保存的修改'; document.querySelector('.save-bar i')?.classList.add('dirty') }
async function save(showToast = true) { if (!draft) return; snapshot = await window.studio.save(draft); setDraft(draft.id); if (showToast) toast('配置已保存'); render() }
async function action(task: () => Promise<void>) { if (busy) return; busy = true; document.body.classList.add('busy'); try { await task() } catch (error) { toast((error as Error).message.replace(/^Error invoking remote method '[^']+': Error: /, ''), true) } finally { busy = false; document.body.classList.remove('busy') } }
function on(selector: string, callback: (event: Event) => void) { document.querySelector(selector)?.addEventListener('click', callback) }
function bind() {
  document.querySelectorAll('.add-group').forEach(button => button.addEventListener('click', () => openAddGroup(async profile => { snapshot = await window.studio.save(profile); setDraft(profile.id); render(); toast('软件组已创建');openCalibration(profile,async()=>{snapshot=await window.studio.snapshot();setDraft(profile.id);render()}) })))
  document.querySelectorAll<HTMLElement>('[data-select]').forEach(button => button.addEventListener('click', () => { if (dirty && !confirm('当前修改尚未保存，要放弃并切换软件组吗？')) return; setDraft(button.dataset.select!); render() }))
  document.querySelector('#search')?.addEventListener('input', event => { search = (event.target as HTMLInputElement).value; const position = search.length; render(); const input = document.querySelector<HTMLInputElement>('#search')!; input.focus(); input.setSelectionRange(position, position) })
  document.querySelectorAll<HTMLElement>('[data-slot]').forEach(button => button.addEventListener('click', () => { slot = button.dataset.slot as Slot; render() }))
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(button => button.addEventListener('click', () => { tab = button.dataset.tab as 'design' | 'binding'; render() }))
  on('#nav-home', () => { tab = 'design'; render() })
  on('#data-folder', () => void action(() => window.studio.openData()))
  on('#guide', guide)
  on('#import-theme-pack', () => void action(async () => {
    const button = document.querySelector<HTMLButtonElement>('#import-theme-pack')!
    button.disabled = true
    button.textContent = '正在导入主题包…'
    try {
      const result = await window.studio.importThemePack()
      if (result) { snapshot = result; render(); toast('主题包已导入') }
    } finally {
      if (button.isConnected) render()
    }
  }))
  on('#save', () => void action(() => save()))
  on('#shortcut', () => void action(async () => { await save(false); await window.studio.shortcut(selected); toast('桌面快捷方式已创建，以后从这个入口启动即可') }))
  on('#launch', () => void action(async () => { await save(false); await window.studio.launch(selected) }))
  on('#preview', () => void action(async () => { await save(false); await window.studio.preview(selected, slot) }))
  on('#import-media', () => {
    if (!draft) return
    openMediaPicker({
      slot, assets: snapshot.database.assets, themes: availableCuratedThemes(snapshot.themePackInstalled), source: draft[slot].source, title: meta[slot].title,
      onGallery: () => document.querySelector<HTMLButtonElement>('#open-gallery')?.click(),
      onChoose: (source, durationMs) => {
        if (!draft) return
        draft[slot].source = source
        if (slot !== 'background' && durationMs) draft[slot].durationMs = Math.min(60000, Math.max(500, durationMs))
        modified()
        render()
      }
    })
  })
  on('#open-gallery', () => { if (!draft) return; openGallery(draft.id, slot, availableCuratedThemes(snapshot.themePackInstalled), (theme, all) => {
    if (!draft) return
    for (const key of (all ? ['cold','warm','background'] : [slot]) as Slot[]) {
      draft[key].source = curatedSource(theme, key)
      draft[key].durationMs = curatedDuration(theme,key)
      draft[key].fit = 'cover'
      draft[key].enabled = key !== 'background' || draft.adapter.capability === 'supported'
    }
    modified(); render(); toast(all ? '整套主题已选好，点击保存配置生效' : '当前画面已替换，点击保存配置生效')
  }, draft.adapter.capability === 'supported') })
  on('#reset-media', () => { if (draft) { draft[slot].source = curatedSource(defaultCuratedTheme, slot); draft[slot].durationMs = curatedDuration(defaultCuratedTheme, slot); modified(); render() } })
  document.querySelector('#enabled')?.addEventListener('change', event => { if (draft) { draft[slot].enabled = (event.target as HTMLInputElement).checked; modified(); render() } })
  document.querySelector('#duration')?.addEventListener('input', event => { if (draft) { draft[slot].durationMs = Number((event.target as HTMLInputElement).value) * 1000; modified() } })
  document.querySelector('#opacity')?.addEventListener('input', event => { if (draft) { draft.background.opacity = Number((event.target as HTMLInputElement).value); document.querySelector('#opacity-value')!.textContent = draft.background.opacity + '%'; modified() } })
  document.querySelector('#fit')?.addEventListener('change', event => { if (draft) { draft[slot].fit = (event.target as HTMLSelectElement).value as 'cover' | 'contain'; modified() } })
  for (const [selector, field] of [['#profile-name', 'name'], ['#window-title', 'title'], ['#page-prefix', 'pagePrefix'], ['#arguments', 'args'], ['#selectors', 'selectors']]) document.querySelector(selector)?.addEventListener('input', event => { if (!draft) return; const value = (event.target as HTMLInputElement).value; if (field === 'name') draft.name = value; else if (field === 'args' || field === 'selectors') draft.adapter[field] = value.split('\n').map(line => line.trim()).filter(Boolean); else if (field === 'title' || field === 'pagePrefix') draft.adapter[field] = value; modified() })
  on('#duplicate', () => void action(async () => { if (!draft) return; const copy = structuredClone(draft); copy.id = crypto.randomUUID(); copy.name = draft.name.slice(0, 58) + ' · 副本'; snapshot = await window.studio.save(copy); setDraft(copy.id); render(); toast('已复制，三个画面可以分别设置') }))
  document.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => void action(async () => {
    if (!draft) return
    const id = draft.id, next = await window.studio.remove(id)
    if (next.database.profiles.some(profile => profile.id === id)) return
    snapshot = next
    const remaining = snapshot.database.profiles.filter(profile => profile.name.toLowerCase().includes(search.toLowerCase()))
    setDraft(remaining[0]?.id ?? snapshot.database.profiles[0]?.id ?? '')
    if (!remaining.length) search = ''
    render(); toast('软件已从启幕移除；再次配置请添加软件并重新选择安装路径')
  })))
  on('#calibrate', () => void action(async () => { await save(false); openCalibration(draft!, async () => { snapshot=await window.studio.snapshot();setDraft(selected);render() }) }))
  on('#rebind', () => { if (!draft) return; const original = structuredClone(draft); openAddGroup(async replacement => {
    const updated = { ...original, name: replacement.name, adapter: replacement.adapter, background: { ...original.background, enabled: replacement.adapter.capability === 'supported' && (original.background.enabled || original.adapter.capability !== 'supported') } }
    snapshot = await window.studio.save(updated); setDraft(updated.id); render(); toast('主程序已重新绑定，原动画和快捷方式已保留')
  }, { title: '重新绑定主程序', submit: '保存绑定', path: original.adapter.executable.replace(/[\\/][^\\/]+$/, ''), name: original.name.replace(/\.exe$/i, '').toLowerCase() === original.adapter.executable.split(/[\\/]/).pop()?.replace(/\.exe$/i, '').toLowerCase() ? undefined : original.name }) })
  on('#export-adapter', () => void action(async () => { await save(false); const path = await window.studio.exportAdapter(selected); if (path) toast('适配配置已导出，可再次导入复用') }))
}
function guide() {
  const dialog = document.createElement('dialog'); dialog.className = 'guide-dialog'
  dialog.innerHTML = `<span class="eyebrow">QUICK START</span><h2>从一个目录开始</h2><ol><li><b>添加软件</b><p>选择安装目录，查看检测能力和主程序。多份 EXE 时可以选择正确的一项。</p></li><li><b>配置三个画面</b><p>冷启动、后台恢复和软件背景相互独立。导入素材后点击保存，可随时预览。</p></li><li><b>发送到桌面</b><p>快捷方式绑定软件组，之后修改素材不必重建快捷方式。软件窗口仍打开时只置前。</p></li></ol><div class="notice">Codex 已有背景适配。仅 Codex 和 WorkBuddy 已确认支持背景；其他软件统一禁用内部背景，启动动画与窗口校准仍可用。</div><p class="muted">首次接入背景时，如软件从原入口启动且已在后台运行，请保存工作并正常完整退出，再从启幕快捷方式启动。关闭启幕窗口会保留托盘服务；可从托盘菜单退出。</p><button class="button primary">明白了</button>`
  document.body.append(dialog); dialog.showModal(); dialog.querySelector('button')!.addEventListener('click', () => dialog.close()); dialog.addEventListener('close', () => dialog.remove())
}
window.studio.onLaunch(event => { const status = document.querySelector<HTMLElement>('#launch-state'); if (status && event.profileId === selected) { status.textContent = event.message; status.classList.toggle('error', !!event.error) } if (event.stage === 'done') toast(event.message); if (event.stage === 'partial') toast(event.message, true) })
window.studio.snapshot().then(value => { snapshot = value; setDraft(value.database.profiles[0]?.id ?? ''); render() }).catch(error => { app.innerHTML = `<div class="boot-message">无法载入配置：${e(error.message)}</div>` })

