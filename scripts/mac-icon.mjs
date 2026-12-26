import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
await mkdir('out', { recursive: true })
await sharp('src/renderer/src/assets/logo.svg', { density: 384 })
  .resize(840, 840)
  .extend({ top: 92, bottom: 92, left: 92, right: 92, background: '#00000000' })
  .png()
  .toFile('out/mac-icon.png')
