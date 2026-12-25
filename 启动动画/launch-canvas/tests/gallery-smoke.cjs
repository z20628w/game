const { _electron } = require('playwright')
const { mkdtemp, readFile, writeFile } = require('node:fs/promises')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')

async function run() {
  const directory = await mkdtemp(resolve('.test-data/themes-ui-'))
  const env = {...process.env, LAUNCHCANVAS_DATA_DIR:directory}
  delete env.ELECTRON_RUN_AS_NODE
  const packaged = process.argv.includes('--packaged')
  const executablePath = packaged ? resolve('release',require('../package.json').version,'win-unpacked/LaunchCanvas.exe') : require('electron')
  const app = await _electron.launch({executablePath,args:packaged ? [] : ['.'],env})
  try {
    const page = await app.firstWindow()
    const manifest = JSON.parse(await readFile('resources/curated/themes.json','utf8'))
    await page.waitForSelector('#open-gallery')
    const chooseImportFile = file => app.evaluate(({dialog},path) => {
      dialog.showOpenDialog = async (_parent, options) => {
        globalThis.mediaExtensions = options.filters[0].extensions
        return {canceled:false,filePaths:[path]}
      }
    },file)
    if (packaged) {
      const version = require('../package.json').version
      assert.equal((await page.evaluate(() => window.studio.snapshot())).themePackInstalled, false)
      assert.match(await page.locator('#open-gallery').innerText(), /7 套/)
      const initial = (await page.evaluate(() => window.studio.snapshot())).database.profiles[0]
      for (const slot of ['cold','warm','background']) assert.equal(initial[slot].source, 'curated:dsh-833718610216:' + slot)
      await page.click('#open-gallery')
      assert.equal(await page.locator('[data-theme][aria-pressed="true"] strong').innerText(), '水墨丹青')
      const names = await page.locator('[data-theme] strong').allInnerTexts()
      assert.deepEqual(names, ['水墨丹青', 'DeepSeek 品牌', 'DeepSeek 4K 开屏', '月下持剑少女', '星空塔罗龙娘', 'Gemini 双剑少女', '深海弓手'])
      await page.keyboard.press('Escape')
      await chooseImportFile(resolve('release', version, `LaunchCanvas-Themes-Local-${version}.zip`))
      await page.click('#import-theme-pack')
      await page.locator('#import-theme-pack').waitFor({ state: 'detached', timeout: 120000 })
    }
    const videoFile = resolve('resources/curated/dragon-original/cold.mp4')
    const gifFile = resolve('resources/curated/dragon-original/background.gif')
    await chooseImportFile(videoFile)
    const storedVideo = await page.evaluate(() => window.studio.importMedia('cold'))
    await page.reload()
    await page.click('[data-slot="background"]')
    await page.click('#import-media')
    assert.equal(await page.locator(`[data-asset="${storedVideo.id}"]`).count(),0)
    assert.equal(await page.locator('.picker-stage video').count(),0)
    assert.equal(await page.locator('[data-source="curated:dsh-833718610216:background"]').innerText(), '水墨丹青')
    assert.equal(await page.locator('[data-source^="curated:"]').count(),manifest.length)
    await page.fill('#picker-search','cold.mp4')
    assert.equal(await page.locator('.picker-list button').count(),0)
    await assert.rejects(page.evaluate(() => window.studio.importMedia('background')), /软件背景请选择 GIF 或静态图片/)
    const extensions = await app.evaluate(() => globalThis.mediaExtensions)
    assert.deepEqual(extensions,['gif','png','jpg','jpeg','webp'])
    await chooseImportFile(gifFile)
    await page.click('[data-import]')
    await page.waitForSelector('[data-source^="asset:"][aria-pressed="true"]')
    await page.click('[data-source="curated:dragon-original:background"]')
    await page.click('[data-apply]')
    await page.click('#save')
    await page.waitForFunction(() => document.querySelector('#save-state')?.textContent === '配置已保存在本机')
    const backgroundProfile = (await page.evaluate(() => window.studio.snapshot())).database.profiles[0]
    assert.equal(backgroundProfile.background.source,'curated:dragon-original:background')
    for (const slot of ['cold','warm']) {
      await page.click(`[data-slot="${slot}"]`)
      await page.click('#import-media')
      assert.equal(await page.locator(`[data-asset="${storedVideo.id}"]`).count(),1)
      await page.keyboard.press('Escape')
      await page.waitForSelector('.media-picker',{state:'detached'})
    }
    assert.ok(manifest.every(theme => theme.warmMs === 3000))
    assert.match(await page.locator('#open-gallery').innerText(), /默认 7 套/)
    await page.click('#open-gallery')
    assert.equal(await page.locator('[data-theme]').count(),7)
    assert.equal(await page.locator('[data-theme][aria-pressed="true"] strong').innerText(),'水墨丹青')
    assert.ok((await page.locator('[data-theme] strong').allInnerTexts()).every(name=>!name.includes('·')))
    await page.fill('#gallery-search','星海之心')
    assert.equal(await page.locator('[data-theme] strong').innerText(),'星海之心')
    assert.equal(await page.locator('[data-filter="全部"]').getAttribute('aria-pressed'),'true')
    await page.fill('#gallery-search','')
    await page.click('[data-filter="全部"]')
    assert.equal(await page.locator('[data-theme]').count(),manifest.length)
    for (const category of new Set(manifest.map(theme => theme.category))) {
      const count = manifest.filter(theme => theme.category === category).length
      await page.click('[data-filter="'+category+'"]')
      assert.equal(await page.locator('[data-theme]').count(),count)
    }
    await page.click('[data-filter="全部"]')
    await page.click('[data-theme="dragon-original"]')
    assert.match(await page.locator('.gallery-detail').innerText(), /第 3\.25 至 4 秒/)
    const dragonPreview = app.waitForEvent('window')
    await page.click('[data-preview="background"]')
    const dragon = await dragonPreview
    const dragonClosed = dragon.waitForEvent('close')
    const media = dragon.locator('#scene img')
    await media.evaluate(async image => image.decode())
    const shots = []
    for (let i = 0; i < 8; i++) {
      shots.push(await media.screenshot({animations:'allow'}))
      await new Promise(resolve=>setTimeout(resolve,140))
    }
    assert.ok(shots.some(frame=>!frame.equals(shots[0])), '银白龙娘 GIF 应在预览中持续更新画面')
    await dragonClosed

    await page.fill('#gallery-search','PZEHONG')
    const webmPreview = app.waitForEvent('window')
    await page.click('[data-preview="cold"]')
    const webmPlayer = await webmPreview
    const webmClosed = webmPlayer.waitForEvent('close')
    await webmPlayer.waitForFunction(() => {
      const video = document.querySelector('#scene video')
      return video?.videoWidth === 3840 && Math.abs(video.duration-4)<.1 && video.currentTime > 3.5
    })
    await webmClosed

    await page.fill('#gallery-search','星海')
    const theme = manifest.find(t=>t.name.includes('星海之心'))
    await page.click('[data-theme="'+theme.id+'"]')
    for (const slot of ['cold','warm','background']) {
      const next = app.waitForEvent('window')
      await page.click('[data-preview="'+slot+'"]')
      const player = await next
      await player.waitForSelector(slot === 'background' ? '#scene img' : '#scene video')
      if (slot === 'background') {
        assert.ok(await player.locator('#scene img').evaluate(async img=>{
          await img.decode()
          const r=await fetch(img.src)
          return img.naturalWidth>0 && r.headers.get('content-type').includes('image/gif')
        }))
      } else {
        const seconds = (slot === 'cold' || theme.warmFromCold ? theme.coldMs : theme.warmMs)/1000
        await player.waitForFunction(expected => {
          const video = document.querySelector('#scene video')
          return video && Math.abs(video.duration-expected)<.06 && video.currentTime>expected-.5
        }, seconds)
      }
      const finished=player.waitForEvent('close')
      // 等待片段自然结束，同时验证播放器的自动交接。
      await finished
    }
    await page.click('#apply-all')
    await page.click('#save')
    await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='配置已保存在本机')
    assert.match(await page.locator('.asset-row').innerText(), /补充主题 · 已导入/)
    assert.match(await page.locator('[data-slot="warm"]').innerText(), /3\.0 秒/)
    const {profiles}=JSON.parse(await readFile(resolve(directory,'profiles.json'),'utf8'))
    for(const slot of ['cold','warm','background']) {
      assert.equal(profiles[0][slot].source,'curated:'+theme.id+':'+slot)
      assert.equal(profiles[0][slot].fit,'cover')
    }
    await page.reload()
    await page.click('#open-gallery')
    await page.fill('#gallery-search','不存在的主题名字')
    assert.equal(await page.locator('[data-theme]').count(),0)
    assert.equal(await page.locator('#apply-all').isDisabled(),true)
    const dbFile = resolve(directory,'profiles.json')
    await app.close()
    for (const slot of ['cold','warm']) profiles[0][slot].durationMs = 1000
    const db = JSON.parse(await readFile(dbFile,'utf8'))
    await writeFile(dbFile,JSON.stringify({...db, profiles}),'utf8')
    const reopened = await _electron.launch({executablePath,args:packaged ? [] : ['.'],env})
    try {
      const manager = await reopened.firstWindow()
      await manager.waitForSelector('#open-gallery')
      const saved = JSON.parse(await readFile(dbFile,'utf8')).profiles[0]
      assert.equal(saved.cold.durationMs,theme.coldMs)
      assert.equal(saved.warm.durationMs,theme.warmMs)
    } finally { await reopened.close() }
    if (packaged) console.log(resolve(directory, 'theme-pack-v2'))
    console.log(`通过：${manifest.length} 套主题、4K 原版 WebM 播放、MP4 播放至末尾、GIF 解码、整套保存及旧时长迁移`)
  } finally { await app.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
