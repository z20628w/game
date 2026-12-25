import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { availableCuratedThemes } from './curated'

const run = promisify(execFile)
const packDirectory = (data: string) => join(data, 'theme-pack-v2')
const readyMarker = '.ready'

export function themePackInstalled(resources: string, data: string) {
  return existsSync(join(resources, 'curated', 'dragon-original', 'background.gif')) ||
    existsSync(join(packDirectory(data), readyMarker))
}

export function themeAssetPath(resources: string, data: string, relative: string) {
  const bundled = join(resources, relative)
  return existsSync(bundled) ? bundled : join(packDirectory(data), relative)
}

export async function importThemePack(file: string, resources: string, data: string) {
  if (themePackInstalled(resources, data)) return
  const index = JSON.parse(await readFile(join(resources, 'theme-pack.json'), 'utf8')) as { size: number; sha256: string }
  const info = await stat(file)
  if (!info.isFile() || info.size !== index.size) throw Error('请选择与当前启幕配套的离线主题包。')
  await mkdir(data, { recursive: true })
  const temporary = await mkdtemp(join(data, 'theme-pack-import-'))
  if (dirname(temporary) !== resolve(data)) throw Error('无法准备主题包文件夹。')
  try {
    const archive = join(temporary, 'verified.zip')
    await copyFile(file, archive)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(archive)) hash.update(chunk)
    if (hash.digest('hex') !== index.sha256) throw Error('主题包与当前版本不匹配或文件已损坏。')
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    await run(tar, ['-xf', archive, '-C', temporary], { windowsHide: true, timeout: 180_000 })
    await unlink(archive)
    if (!existsSync(join(temporary, 'curated', 'dragon-original', 'background.gif')) ||
        availableCuratedThemes(false).some(theme => existsSync(join(temporary, 'curated', theme.id)))) throw Error('主题包的目录结构无效。')
    await writeFile(join(temporary, readyMarker), '1\n')
    await rename(temporary, packDirectory(data))
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}
