import { availableCuratedThemes, curatedSource, defaultCuratedTheme, materialName, slotNames, type CuratedTheme } from '../curated'
import { mediaURL, slots, type Slot } from '../shared'
import { escapeHTML as e, icon, toast } from '../ui'

export function openGallery(profileId: string, currentSlot: Slot, curatedThemes: CuratedTheme[], onApply: (theme: CuratedTheme, all: boolean) => void, backgroundAllowed = true) {
  const dialog = document.createElement('dialog')
  dialog.className = 'gallery-dialog'
  dialog.setAttribute('aria-labelledby', 'theme-gallery-title')
  const defaultThemes = availableCuratedThemes(false)
  const categories = ['默认', ...(curatedThemes.length > defaultThemes.length ? ['全部'] : []), ...new Set(curatedThemes.map(theme => theme.category))]
  dialog.innerHTML = `<div class="dialog-top"><h2 id="theme-gallery-title">主题图库</h2><button class="icon-button" data-close aria-label="关闭图库">${icon('close')}</button></div>
    <div class="gallery-tools"><input id="gallery-search" type="search" placeholder="搜索主题" aria-label="搜索主题"><div class="gallery-filters">
    ${categories.map(category => `<button class="button subtle" data-filter="${e(category)}">${e(category)}</button>`).join('')}</div></div>
    <div class="gallery-grid"></div><div class="gallery-detail"></div><footer class="dialog-footer">
    <button class="button subtle" data-close>取消</button><button class="button secondary" id="apply-one">只替换${slotNames[currentSlot]}</button>
    <button class="button primary" id="apply-all">应用整套</button></footer>`
  const list = dialog.querySelector<HTMLElement>('.gallery-grid')!
  const detail = dialog.querySelector<HTMLElement>('.gallery-detail')!
  const search = dialog.querySelector<HTMLInputElement>('#gallery-search')!
  const applyOne = dialog.querySelector<HTMLButtonElement>('#apply-one')!
  const applyAll = dialog.querySelector<HTMLButtonElement>('#apply-all')!
  let category = '默认', selected: CuratedTheme | undefined = defaultCuratedTheme, playing = false
  function renderDetail() {
    applyOne.disabled = !selected || playing || (currentSlot === 'background' && !backgroundAllowed)
    applyAll.disabled = !selected || playing
    if (!selected) { detail.replaceChildren(); return }
    detail.innerHTML = `<div><strong>${e(materialName(selected.name))}</strong><p>冷启动原片 ${(selected.coldMs/1000).toFixed(1)} 秒 · 恢复 ${(selected.warmMs/1000).toFixed(1)} 秒 · ${e(selected.backgroundLabel)}</p></div>
      <div class="gallery-preview-buttons">${slots.map(slot => `<button class="button secondary" data-preview="${slot}" ${playing || (slot === 'background' && !backgroundAllowed) ? 'disabled' : ''}>${icon('play',14)}${slotNames[slot]}</button>`).join('')}</div>`
    detail.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach(button => button.onclick = async () => {
      if (!selected || playing) return
      playing = true
      renderDetail()
      try { await window.studio.previewTheme(profileId, selected.id, button.dataset.preview as Slot) }
      catch (error) { toast((error as Error).message,true) }
      finally { playing = false; if (dialog.open) renderDetail() }
    })
  }
  function renderList() {
    const query = search.value.trim().toLowerCase()
    const choices = category === '默认' ? defaultThemes : curatedThemes.filter(theme => category === '全部' || theme.category === category)
    const visible = choices.filter(theme => theme.name.toLowerCase().includes(query))
    if (!visible.some(theme => theme.id === selected?.id)) selected = visible[0]
    list.innerHTML = visible.map(theme => `<button class="gallery-card ${theme === selected ? 'selected' : ''}" data-theme="${e(theme.id)}" aria-pressed="${theme === selected}">
      <img src="${e(mediaURL(curatedSource(theme,'poster')))}" loading="lazy" alt=""><span class="gallery-style">${e(theme.category)}</span><strong>${e(materialName(theme.name))}</strong></button>`).join('') || '<p class="muted">没有匹配的主题</p>'
    list.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach(button => button.onclick = () => {
      selected = visible.find(theme => theme.id === button.dataset.theme)
      renderList()
      list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true})
    })
    dialog.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(button => {
      const active = button.dataset.filter === category
      button.classList.toggle('active', active)
      button.setAttribute('aria-pressed', String(active))
    })
    renderDetail()
  }
  search.oninput = () => {
    if (search.value.trim() && category === '默认' && categories.includes('全部')) category = '全部'
    renderList()
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(button => button.onclick = () => { category = button.dataset.filter!; if (category === '默认') selected = defaultCuratedTheme; renderList() })
  dialog.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(button => button.onclick = () => dialog.close())
  function apply(all: boolean) { if (selected) { onApply(selected, all); dialog.close() } }
  applyOne.onclick = () => apply(false)
  applyAll.onclick = () => apply(true)
  dialog.addEventListener('close', () => dialog.remove(), { once:true })
  document.body.append(dialog)
  renderList()
  dialog.showModal()
}
