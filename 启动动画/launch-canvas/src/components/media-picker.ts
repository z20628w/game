import { mediaURL, type Asset } from '../shared'
import { icon, toast } from '../ui'

interface MediaPickerOptions {
  assets: Asset[]
  source: string
  title: string
  onGallery: () => void
  onChoose: (asset: Asset, durationMs?: number) => void
}

export function openMediaPicker(options: MediaPickerOptions) {
  const dialog = document.createElement('dialog')
  dialog.className = 'media-picker'
  dialog.setAttribute('aria-labelledby', 'media-picker-title')
  dialog.innerHTML = `<div class="dialog-top"><h2 id="media-picker-title"></h2>
    <button class="icon-button" data-close aria-label="关闭素材选择器">${icon('close')}</button></div>
    <div class="picker-tools"><button class="button secondary" data-gallery>${icon('grid', 16)} 内置主题</button>
    <button class="button secondary" data-import>${icon('upload', 16)} 从电脑导入</button></div>
    <div class="picker-content"><div class="picker-library"><label for="picker-search">本机素材库</label>
    <input id="picker-search" type="search" placeholder="按素材名称搜索"><div class="picker-list"></div></div>
    <div class="picker-preview"><div class="picker-stage"></div><strong class="picker-name"></strong></div></div>
    <footer class="dialog-footer"><button class="button subtle" data-close>取消</button>
    <button class="button primary" data-apply disabled>使用此素材</button></footer>`
  document.body.append(dialog)
  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  const list = find('.picker-list'), stage = find('.picker-stage')
  const search = find<HTMLInputElement>('#picker-search')
  const apply = find<HTMLButtonElement>('[data-apply]')
  const importButton = find<HTMLButtonElement>('[data-import]')
  let selected: Asset | undefined
  find('#media-picker-title').textContent = '选择' + options.title

  function renderList() {
    const query = search.value.trim().toLowerCase()
    list.replaceChildren()
    for (const asset of options.assets.filter(item => item.name.toLowerCase().includes(query))) {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.asset = asset.id
      button.setAttribute('aria-pressed', String(asset.id === selected?.id))
      button.textContent = asset.name
      button.addEventListener('click', () => show(asset))
      list.append(button)
    }
    if (!list.childElementCount) list.textContent = options.assets.length ? '没有匹配的素材' : '暂无本机素材，可从电脑导入。'
  }

  function show(asset?: Asset) {
    selected = asset
    stage.replaceChildren()
    find('.picker-name').textContent = asset?.name ?? ''
    apply.disabled = !asset
    if (asset) {
      const media = document.createElement(asset.kind === 'video' ? 'video' : 'img')
      if (media instanceof HTMLVideoElement) {
        media.controls = true
        media.preload = 'metadata'
      } else {
        media.alt = asset.name
      }
      media.addEventListener('error', () => {
        if (media.parentElement !== stage) return
        stage.textContent = '无法读取此素材，请重新导入文件。'
        apply.disabled = true
      })
      media.src = mediaURL('asset:' + asset.id)
      stage.append(media)
    } else {
      stage.textContent = '选择素材以预览'
    }
    list.querySelectorAll<HTMLButtonElement>('[data-asset]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.asset === asset?.id))
    })
  }

  search.addEventListener('input', renderList)
  find('[data-gallery]').addEventListener('click', () => { dialog.close(); options.onGallery() })
  importButton.addEventListener('click', async () => {
    importButton.disabled = true
    try {
      const asset = await window.studio.importMedia()
      if (asset) {
        options.assets.push(asset)
        if (dialog.open) {
          search.value = ''
          renderList()
          show(asset)
          list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
        }
      }
    } catch (error) { toast((error as Error).message, true) }
    finally { importButton.disabled = false }
  })
  apply.addEventListener('click', () => {
    if (!selected) return
    const seconds = stage.querySelector('video')?.duration
    options.onChoose(selected, seconds && Number.isFinite(seconds) ? Math.round(seconds * 1000) : undefined)
    dialog.close()
  })
  dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()))
  dialog.addEventListener('close', () => { stage.replaceChildren(); dialog.remove() }, { once: true })
  renderList()
  show(options.assets.find(asset => 'asset:' + asset.id === options.source) ?? options.assets[0])
  dialog.showModal()
  search.focus()
}
