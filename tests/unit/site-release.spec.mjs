import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  assertCurrent,
  assertPublished,
  latestRelease,
  releaseAssets,
  renderRelease,
  verifyRelease,
} from '../../scripts/site-release.mjs'

const template = readFileSync(new URL('../../docs/index.html', import.meta.url), 'utf8')
const tag = 'v0.1.2'
const prefix = 'https://github.com/intellistream/SuperBioAgent/releases/download/' + tag + '/'
const setup = 'SuperBioAgent-0.1.2-win-x64-setup.exe'
const sums = 'SHA256SUMS.txt'
const digest = (body) => createHash('sha256').update(body).digest('hex')

function fixture(withMac = true, version = tag) {
  const urlPrefix = prefix.replace(tag, version)
  const filename = setup.replace(tag.slice(1), version.slice(1))
  const files = new Map([
    [filename, Buffer.alloc(1310720, 73)],
    ['SuperBioAgent-Quickstart.zh-CN.md', Buffer.from('测试指南')],
    ['rna-lab.sba-model.json', Buffer.from('{}')],
  ])
  if (withMac) files.set('SuperBioAgent-mac-arm64.dmg', Buffer.from('macOS fixture'))
  const list = [...files].map(([name, data]) => digest(data) + '  ' + name).join('\r\n') + '\r\n'
  files.set(sums, Buffer.from(list))
  const release = {
    tag_name: version,
    published_at: '2026-12-25T00:00:00Z',
    draft: false,
    prerelease: false,
    assets: [...files].map(([name, data], index) => ({
      id: index + 1,
      name,
      size: data.length,
      state: 'uploaded',
      digest: 'sha256:' + digest(data),
      browser_download_url: urlPrefix + name,
    })),
  }
  function changeList(next) {
    const data = Buffer.from(next)
    files.set(sums, data)
    Object.assign(release.assets.at(-1), { size: data.length, digest: 'sha256:' + digest(data) })
  }
  const request = async (url, options) => {
    expect(url.startsWith(urlPrefix)).toBe(true)
    expect(options.headers).toBeUndefined()
    const contents = files.get(url.slice(urlPrefix.length))
    return contents ? new Response(contents) : new Response(null, { status: 404 })
  }
  return { release, files, request, list, changeList }
}

describe('Website release source', () => {
  it('does not substitute a preview when GitHub is unavailable', async () => {
    await expect(latestRelease(undefined, async () => new Response(null, { status: 503 }))).rejects.toThrow(
      '503',
    )
  })

  it('derives all four values from the verified installer regardless of asset order', async () => {
    const { release, request, files } = fixture()
    release.assets.reverse()
    const manifest = await verifyRelease(release, tag, request)
    expect(manifest).toEqual({
      tag,
      installer: prefix + setup,
      bytes: files.get(setup).length,
      sha256: digest(files.get(setup)),
      mac: {
        installer: prefix + 'SuperBioAgent-mac-arm64.dmg',
        bytes: files.get('SuperBioAgent-mac-arm64.dmg').length,
        sha256: digest(files.get('SuperBioAgent-mac-arm64.dmg')),
      },
      assetIds: [1, 2, 3, 4, 5],
    })
  })

  it('preserves the Windows-only historical release without a Mac button', async () => {
    const { release, request } = fixture(false, 'v0.1.1')
    const manifest = await verifyRelease(release, 'v0.1.1', request)
    const html = renderRelease(template, manifest)
    expect(html).toContain(manifest.installer)
    expect(html).not.toContain('data-mac-download')
    expect(html).not.toContain('id="mac-dialog"')
    assertPublished(html, manifest)
  })

  it.each(['v0.1.2', 'v0.1.10'])(
    'blocks %s when both the DMG and its checksum are missing',
    async (version) => {
      const { release, request } = fixture(false, version)
      await expect(verifyRelease(release, version, request)).rejects.toThrow('DMG')
    },
  )

  it('binds both Mac buttons, dialog and checksum to one verified DMG', async () => {
    const { release, request, files, list, changeList } = fixture(true)
    const name = 'SuperBioAgent-mac-arm64.dmg'
    const manifest = await verifyRelease(release, tag, request)
    expect(manifest.mac).toEqual({
      installer: prefix + name,
      bytes: files.get(name).length,
      sha256: digest(files.get(name)),
    })
    const html = renderRelease(template, manifest)
    expect(html.split(prefix + name)).toHaveLength(4)
    expect(() => renderRelease(template, { ...manifest, mac: undefined })).toThrow('DMG')
    assertPublished(html, manifest)
    expect(() => assertPublished(html.replace(manifest.mac.sha256, 'a'.repeat(64)), manifest)).toThrow()
    const mac = release.assets.find((asset) => asset.name === name)
    mac.id++
    expect(() => assertCurrent(release, manifest, tag)).toThrow('changed')
    release.assets.push(mac)
    expect(() => releaseAssets(release)).toThrow('exactly one')
    release.assets.pop()
    changeList(list.replace(name, name + '.other'))
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('DMG')
    changeList(list)
    release.assets = release.assets.filter((asset) => asset.name !== name)
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('DMG')
  })

  it('accepts a missing optional GitHub digest only after checking downloaded bytes', async () => {
    const { release, request, files } = fixture()
    release.assets[0].digest = null
    await expect(verifyRelease(release, undefined, request)).resolves.toMatchObject({ tag })
    files.get(setup)[1] ^= 1
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('SHA-256 mismatch')
  })

  it.each([
    { draft: true },
    { prerelease: true },
    { published_at: null },
    { tag_name: 'v0.2.0' },
    { tag_name: 'v0.1.02' },
    { tag_name: 'v0.1.2-rc.1' },
  ])('rejects incomplete or non-production metadata %o', (changes) => {
    const { release } = fixture()
    expect(() => releaseAssets({ ...release, ...changes })).toThrow()
  })

  it('rejects obsolete dispatches and wrong, missing, duplicate or untrusted attachments', () => {
    const { release } = fixture()
    expect(() => releaseAssets(release, 'v0.1.1')).toThrow('latest')
    const [asset, ...rest] = release.assets
    for (const assets of [
      rest,
      release.assets.slice(0, -1),
      [...release.assets, asset],
      [{ ...asset, name: 'other.exe' }, ...rest],
      [{ ...asset, state: 'open' }, ...rest],
      [{ ...asset, size: 0 }, ...rest],
      [{ ...asset, browser_download_url: prefix.replace(tag, 'v0.1.1') + setup }, ...rest],
      [{ ...asset, browser_download_url: 'https://example.org/' + setup }, ...rest],
    ])
      expect(() => releaseAssets({ ...release, assets })).toThrow()
  })

  it('blocks truncated downloads, extra bytes, untrusted digests and missing files', async () => {
    const { release, request, files } = fixture()
    const [asset] = release.assets
    asset.size++
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('Size mismatch')
    asset.size -= 2
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('Size mismatch')
    asset.size++
    asset.digest = 'sha256:' + '0'.repeat(64)
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('GitHub digest')
    files.delete(setup)
    await expect(verifyRelease(release, tag, request)).rejects.toThrow('404')
  })

  it('requires an exact, unique checksum for each published file', async () => {
    const { release, request, changeList, list } = fixture()
    for (const invalid of [
      list + list,
      list.slice(1),
      list.replace(setup, setup + '.bak'),
      list.replace(/^[a-f0-9]{64}/, '0'.repeat(64)),
      list.replace('rna-lab', 'wrong'),
    ]) {
      changeList(invalid)
      await expect(verifyRelease(release, tag, request)).rejects.toThrow()
    }
  })

  it('protects against downgrades and asset replacement after testing', async () => {
    const { release, request } = fixture()
    const manifest = await verifyRelease(release, tag, request)
    assertCurrent(release, manifest, 'v0.1.1')
    assertCurrent(release, manifest, tag)
    expect(() => assertCurrent(release, manifest, 'v0.1.10')).toThrow('downgrade')
    expect(() => assertCurrent({ ...release, tag_name: 'v0.1.3' }, manifest, tag)).toThrow('latest')
    release.assets[0].id++
    expect(() => assertCurrent(release, manifest, tag)).toThrow('changed')
  })
})

describe('Static release fields', () => {
  it('updates download fields without rewriting historical claims or including preview code', async () => {
    const { release, request } = fixture()
    const manifest = await verifyRelease(release, tag, request)
    const history = '<p>Release history · v0.1.1</p>'
    const html = renderRelease(template.replace('</body>', history + '</body>'), manifest)
    expect(html.match(/1\.3 MiB/g)).toHaveLength(3)
    expect(html.split(prefix + setup)).toHaveLength(4)
    expect(html).toContain(manifest.sha256)
    expect(html).not.toContain('site-preview.js')
    expect(html).not.toContain('/download/v0.1.1/')
    expect(html).toContain(history)
    assertPublished(html, manifest)
    for (const wrong of [
      html.replace(manifest.sha256, 'f'.repeat(64)),
      html.replace(prefix + setup, 'https://example.org/other.exe'),
      html.replace('1.3 MiB', '0.1 MiB'),
      html.replace('>v0.1.2<', '>v0.1.1<'),
      html.replace('data-release-text="sha256"', ''),
      html.replace('data-release-link="installer"', ''),
    ])
      expect(() => assertPublished(wrong, manifest)).toThrow()
    expect(() => renderRelease(template, { ...manifest, installer: 'javascript:void(0)' })).toThrow()
    expect(() =>
      renderRelease(template.replace('data-release-text="tag"', 'data-release-text="bad"'), manifest),
    ).toThrow()
  })
})
