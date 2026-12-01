const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { resolve } = require('node:path')
const { build } = require('esbuild')

const launcherBundle = build({
  entryPoints: ['src/launcher.ts'], bundle: true, write: false, platform: 'node', format: 'cjs', external: ['electron', 'original-fs'],
  plugins: [{ name: 'legacy-media-fixture', setup(builder) {
    builder.onResolve({ filter: /^\.\/video-catalog$/ }, () => ({ path: 'empty-video-catalog', namespace: 'test' }))
    builder.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export function resolveVideoSource(){return null} export function getVideoTheme(){return null}', loader: 'js' }))
  } }]
})

async function fixture() {
  let windows = 0
  const electron = { BrowserWindow: class { constructor() { windows++ } }, app: {}, screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1200, height: 800 } }) } }
  const module = { exports: {} }
  vm.runInNewContext((await launcherBundle).outputFiles[0].text, { module, require: name => name === 'electron' ? electron : require(name), process, console, Buffer, URL, setTimeout, clearTimeout, structuredClone, __dirname: resolve('dist') })
  const launcher = new module.exports.Launcher({ data: { assets: [] } }, resolve('.test-data/missing-player-media'), () => {})
  return { launcher, windows: () => windows }
}

test('缺失旧主题素材时不留下隐藏窗口或就绪计时器', async () => {
  const { launcher, windows } = await fixture()
  const profile = { name: '缺失素材', cold: { source: 'gallery:claude-anime:cold', durationMs: 8000, fit: 'cover' }, background: { enabled: false } }
  await assert.rejects(launcher.createPlayer(profile, 'cold', true), /ENOENT/)
  assert.equal(windows(), 0)
  assert.equal(launcher.players.size, 0)
})

test('预览播放中断仍然关闭播放器窗口', async () => {
  const { launcher } = await fixture()
  let closed = false
  launcher.createPlayer = async () => ({ window: { show() {}, webContents: { send() {} }, isDestroyed: () => false, close: () => { closed = true } }, finish: Promise.reject(Error('解码中断')) })
  await assert.rejects(launcher.preview({}, 'cold'), /解码中断/)
  assert.equal(closed, true)
})

const handoffBundle = build({
  entryPoints: ['src/workbuddy-handoff.ts'], bundle: true, write: false, platform: 'node', format: 'cjs'
})

async function handoffFixture() {
  const module = { exports: {} }
  vm.runInNewContext((await handoffBundle).outputFiles[0].text, { module, require, AbortSignal })
  let reads = 0, closed = 0
  const state = { mounted: true, skeleton: true, visibility: 'visible', opacity: '1' }
  const page = {
    async call(_method, { expression }) {
      reads++
      const document = {
        readyState: 'complete', visibilityState: 'hidden',
        getElementById: id => id === 'root' ? { firstElementChild: state.mounted ? {} : null }
          : state.skeleton ? { getClientRects: () => [{}] } : null
      }
      const value = vm.runInNewContext(expression, { document, getComputedStyle: () => state })
      return { result: { value } }
    },
    close() { closed++ }
  }
  return { wait: module.exports.waitForWorkBuddyPage, state, page, counts: () => ({ reads, closed }) }
}

test('WorkBuddy 骨架屏消失并稳定就绪后交接，窗口隐藏时也能就绪', async () => {
  const { wait, state, page, counts } = await handoffFixture()
  const result = await wait(async () => page, new AbortController().signal, () => { state.skeleton = false }, 2000)
  assert.equal(result, 'ready')
  assert.deepEqual(counts(), { reads: 3, closed: 1 })
})

test('骨架屏隐藏但应用根节点未挂载时继续等，超过上限则释放窗口', async () => {
  const { wait, state, page, counts } = await handoffFixture()
  state.mounted = false
  state.opacity = '0'
  const result = await wait(async () => page, new AbortController().signal, () => {}, 80)
  assert.equal(result, 'timed-out')
  assert.equal(counts().closed, 1)
})

test('WorkBuddy 首页等待支持跳过，无可验证页面时走正常交接', async () => {
  const { wait, page, counts } = await handoffFixture()
  const skip = new AbortController()
  assert.equal(await wait(async () => page, skip.signal, () => skip.abort()), 'skipped')
  assert.deepEqual(counts(), { reads: 1, closed: 1 })
  assert.equal(await wait(async () => undefined, new AbortController().signal, () => assert.fail('无接口不应等待')), 'unavailable')
})
