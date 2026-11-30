import manifest from '../resources/curated/themes.json'
import type { Slot } from './shared'

export const curatedThemes = manifest
export type CuratedTheme = typeof curatedThemes[number]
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
  const file = part === 'cold' ? (theme.coldFile === 'cold.webm' ? 'cold.webm' : 'cold.mp4') : files[part]
  return {theme, part, file:`curated/${theme.id}/${file}`}
}
