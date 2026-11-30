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
    await page.click('#open-gallery')
    const manifest = JSON.parse(await readFile('resources/curated/themes.json','utf8'))
    assert.equal(await page.locator('[data-theme]').count(),24)
    for (const [category,count] of [['开屏',10],['屏保',7],['背景',6],['原龙娘',1]]) {
      await page.click('[data-filter="'+category+'"]')
      assert.equal(await page.locator('[data-theme]').count(),count)
    }
    await page.click('[data-filter="全部"]')
    await page.click('[data-theme="dragon-original"]')
    assert.match(await page.locator('.gallery-detail').innerText(), /第 3 至 4 秒/)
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
        const seconds = (slot === 'cold' ? theme.coldMs : theme.warmMs)/1000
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
    console.log('通过：24 套主题、4K 原版 WebM 播放、MP4 播放至末尾、GIF 解码、整套保存及旧时长迁移')
  } finally { await app.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
