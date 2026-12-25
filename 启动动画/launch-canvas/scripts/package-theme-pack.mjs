import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const resources = resolve('resources')
const defaults = JSON.parse(await readFile(join(resources, 'curated/defaults.json'), 'utf8'))
const output = resolve('release', version)
const packageFile = join(output, `LaunchCanvas-Themes-Local-${version}.zip`)
const temporary = await mkdtemp(join(tmpdir(), 'launchcanvas-pack-'))

async function list(folder) {
  const entries = await readdir(join(resources, folder), { withFileTypes: true })
  const nested = await Promise.all(entries.map(entry => {
    const relative = `${folder}/${entry.name}`
    return entry.isDirectory() ? list(relative) : entry.isFile() ? relative : []
  }))
  return nested.flat()
}

try {
  await mkdir(output, { recursive: true })
  const files = (await Promise.all([list('curated'), list('gallery')])).flat().filter(file =>
    file !== 'curated/themes.json' && file !== 'curated/defaults.json' &&
    !defaults.included.some(id => file.startsWith(`curated/${id}/`)) && !/^curated\/[^/]+\/anchor\.png$/.test(file) &&
    file !== 'gallery/engine.js' && file !== 'gallery/video-manifest.json' &&
    !file.startsWith('gallery/video/silver-dragon-classic/'))
  const fileList = join(temporary, 'files.txt')
  const staged = join(output, `LaunchCanvas-Themes-Local-${version}.partial.zip`)
  await writeFile(fileList, files.sort().join('\n') + '\n', 'utf8')
  await run('tar.exe', ['-a', '-cf', staged, '-C', resources, '-T', fileList], { windowsHide: true })
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(staged)) hash.update(chunk)
  const index = { size: (await stat(staged)).size, sha256: hash.digest('hex') }
  await rename(staged, packageFile)
  await writeFile(join(resources, 'theme-pack.json'), JSON.stringify(index, null, 2) + '\n', 'utf8')
  console.log(`离线主题包已生成 ${index.size} bytes`)
} finally {
  await rm(temporary, { recursive: true, force: true })
}
