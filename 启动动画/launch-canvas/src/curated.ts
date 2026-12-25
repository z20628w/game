import manifest from '../resources/curated/themes.json'
import defaults from '../resources/curated/defaults.json'
import type { Slot } from './shared'

export type CuratedTheme = typeof manifest[number] & { warmFromCold?: boolean }
export const curatedThemes: CuratedTheme[] = manifest
const bundledIds = new Set(defaults.included)
export const defaultCuratedTheme = curatedThemes.find(theme => theme.id === defaults.selected)!

export function isBundledTheme(theme: CuratedTheme) { return bundledIds.has(theme.id) }

export function materialName(name: string) {
  const separator = name.indexOf('·')
  return separator < 0 ? name : name.slice(separator + 1).trim() || name
}

export function availableCuratedThemes(hasPack: boolean) {
  return hasPack ? curatedThemes : defaults.included.map(id => themesById.get(id)!)
}

export function requiresThemePack(source: string) {
  const item = resolveCurated(source)
  return item ? !isBundledTheme(item.theme) : source.startsWith('gallery:') && !source.startsWith('gallery:silver-dragon-classic:')
}
export type ThemePart = Slot | 'poster'
const themesById = new Map(curatedThemes.map(theme => [theme.id, theme]))
const files = {warm:'warm.mp4',background:'background.gif',poster:'poster.jpg'} as const
export const slotNames = {cold:'冷启动动画',warm:'恢复动画',background:'软件背景'}
export function curatedSource(theme: CuratedTheme, part: ThemePart) { return `curated:${theme.id}:${part}` }
export function curatedDuration(theme: CuratedTheme, slot: Slot) { return slot === 'cold' ? theme.coldMs : slot === 'warm' ? theme.warmMs : 0 }
export function resolveCurated(source: string) {
  const match = /^curated:([a-z0-9-]+):(cold|warm|background|poster)$/.exec(source)
  if (!match) return
  const theme = themesById.get(match[1])
  if (!theme) return
  const part = match[2] as ThemePart
  const file = part === 'cold' || (part === 'warm' && theme.warmFromCold) ? theme.coldFile : files[part]
  return {theme, part, file:`curated/${theme.id}/${file}`}
}
