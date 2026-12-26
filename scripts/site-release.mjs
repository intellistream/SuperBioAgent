import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import site from '../docs/site-preview.js'
import { patchNumber } from './release.mjs'

const api = 'https://api.github.com/repos/intellistream/SuperBioAgent/releases/latest'
const homepage = 'https://lab.sage.org.ai/SuperBioAgent/'
const dmg = 'SuperBioAgent-mac-arm64.dmg'
const windowsOnlyTags = new Set(['v0.1.0', 'v0.1.1'])
const sums = 'SHA256SUMS.txt'
const guide = 'SuperBioAgent-Quickstart.zh-CN.md'
const example = 'rna-lab.sba-model.json'
const sha256 = /^[a-f0-9]{64}$/

function requireValue(condition, message) {
  if (!condition) throw new Error(message)
}

// Only the metadata API gets a token. Installer URLs must also work for anonymous visitors.
export async function latestRelease(token, request = fetch) {
  const response = await request(api, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  requireValue(response.ok, 'Cannot read latest Release: HTTP ' + response.status)
  return response.json()
}

export function releaseAssets(release, expectedTag) {
  const tag = release.tag_name
  patchNumber(tag)
  requireValue(
    release.draft === false && release.prerelease === false && release.published_at,
    'Expected a published stable Release',
  )
  if (expectedTag) {
    patchNumber(expectedTag)
    requireValue(tag === expectedTag, 'Expected ' + expectedTag + ', latest is ' + tag)
  }
  const installer = 'SuperBioAgent-' + tag.slice(1) + '-win-x64-setup.exe'
  const names = [installer, guide, example]
  const hasMac = release.assets.some((asset) => asset.name === dmg)
  requireValue(hasMac || windowsOnlyTags.has(tag), 'Missing macOS DMG for ' + tag)
  if (hasMac) names.push(dmg)
  const assets = [...names, sums].map((name) => {
    const matches = release.assets.filter((file) => file.name === name)
    requireValue(matches.length === 1, 'Expected exactly one ' + name)
    const [asset] = matches
    requireValue(
      asset.state === 'uploaded' &&
        Number.isSafeInteger(asset.id) &&
        asset.id > 0 &&
        Number.isSafeInteger(asset.size) &&
        asset.size > 0,
      'Invalid upload or size for ' + name,
    )
    requireValue(
      asset.browser_download_url === site.repo + '/releases/download/' + tag + '/' + name,
      'Wrong download URL for ' + name,
    )
    return asset
  })
  const [setup] = assets
  const checksums = assets.at(-1)
  const mac = assets.find((asset) => asset.name === dmg)
  requireValue(checksums.size <= 65536, 'Checksum manifest is too large')
  const manifest = {
    tag,
    installer: setup.browser_download_url,
    bytes: setup.size,
    ...(mac && { mac: { installer: mac.browser_download_url, bytes: mac.size } }),
    // A same-name replacement must invalidate a previously tested build.
    assetIds: assets.map((asset) => asset.id),
  }
  return { manifest, assets }
}

async function readAsset(asset, request) {
  const response = await request(asset.browser_download_url, { signal: AbortSignal.timeout(180000) })
  requireValue(response.ok && response.body, 'Cannot download ' + asset.name + ': HTTP ' + response.status)
  const hash = createHash('sha256')
  const chunks = []
  let received = 0
  for await (const chunk of response.body) {
    received += chunk.byteLength
    requireValue(received <= asset.size, 'Size mismatch for ' + asset.name)
    hash.update(chunk)
    if (asset.name === sums) chunks.push(chunk)
  }
  requireValue(received === asset.size, 'Size mismatch for ' + asset.name)
  const digest = hash.digest('hex')
  requireValue(
    asset.digest == null || asset.digest === 'sha256:' + digest,
    'GitHub digest mismatch for ' + asset.name,
  )
  return { digest, contents: Buffer.concat(chunks).toString('utf8') }
}

export async function verifyRelease(release, expectedTag, request = fetch) {
  const { manifest, assets } = releaseAssets(release, expectedTag)
  const { contents } = await readAsset(assets.pop(), request)
  const records = new Map()
  for (const line of contents.trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line)
    requireValue(match && !records.has(match[2]), 'Malformed or duplicate entry in ' + sums)
    records.set(match[2], match[1])
  }
  requireValue(records.has(dmg) === Boolean(manifest.mac), 'DMG and checksum manifest disagree')
  for (const asset of assets) {
    requireValue(records.has(asset.name), 'Missing ' + asset.name + ' in ' + sums)
    const { digest } = await readAsset(asset, request)
    requireValue(records.get(asset.name) === digest, 'SHA-256 mismatch for ' + asset.name)
  }
  if (manifest.mac) manifest.mac.sha256 = records.get(dmg)
  return { ...manifest, sha256: records.get(assets[0].name) }
}

export function assertCurrent(release, expected, liveTag) {
  const { manifest, assets } = releaseAssets(release, expected.tag)
  requireValue(
    patchNumber(liveTag) <= patchNumber(manifest.tag),
    'Refusing to downgrade the website from ' + liveTag,
  )
  requireValue(
    manifest.bytes === expected.bytes &&
      manifest.installer === expected.installer &&
      manifest.assetIds.length === expected.assetIds.length &&
      manifest.mac?.bytes === expected.mac?.bytes &&
      manifest.mac?.installer === expected.mac?.installer &&
      (!manifest.mac || assets[3].digest == null || assets[3].digest === 'sha256:' + expected.mac.sha256) &&
      manifest.assetIds.every((id, i) => id === expected.assetIds[i]) &&
      (assets[0].digest == null || assets[0].digest === 'sha256:' + expected.sha256),
    'Release assets changed after verification',
  )
}

// Update only named fields, never historical statements or screenshot captions.
export function renderRelease(template, manifest) {
  const { tag, bytes, installer } = manifest
  patchNumber(tag)
  requireValue(
    sha256.test(manifest.sha256) &&
      Number.isSafeInteger(bytes) &&
      bytes > 0 &&
      installer ===
        site.repo + '/releases/download/' + tag + '/SuperBioAgent-' + tag.slice(1) + '-win-x64-setup.exe',
    'Invalid website release data',
  )
  const { mac } = manifest
  if (mac) {
    requireValue(
      sha256.test(mac.sha256) &&
        Number.isSafeInteger(mac.bytes) &&
        mac.bytes > 0 &&
        mac.installer === site.repo + '/releases/download/' + tag + '/' + dmg,
      'Invalid macOS release data',
    )
  } else {
    requireValue(windowsOnlyTags.has(tag), 'Missing macOS DMG for ' + tag)
    template = template.replace(/<!-- mac -->[\s\S]*?<!-- \/mac -->/g, '')
  }
  const { text, links } = site.fields(manifest)
  const missing = new Set([...Object.keys(text), ...Object.keys(links)])
  function field(map, key) {
    requireValue(Object.hasOwn(map, key), 'Unknown website release field: ' + key)
    missing.delete(key)
    return map[key]
  }
  const html = template
    .replace(/ *<script src="site-preview\.js" defer><\/script>\r?\n?/, '')
    .replace(/(data-release-text="(\w+)"\s*>)[^<]*/g, (_, prefix, key) => prefix + field(text, key))
    .replace(/(data-release-link="(\w+)"\s+href=")[^"]*/g, (_, prefix, key) => prefix + field(links, key))
  requireValue(!missing.size, 'Missing website release fields: ' + [...missing].join(', '))
  requireValue(!html.includes('site-preview.js'), 'Preview code in production HTML')
  return html
}

export function assertPublished(html, manifest) {
  // An edge proxy may add markup. Compare every marked field, including repeated buttons.
  const template = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8')
  const bindings = (source) => source.match(/data-release-(?:text|link)="\w+"/g)?.join(' ')
  requireValue(
    bindings(html) === bindings(renderRelease(template, manifest)) &&
      renderRelease(html, manifest) === html,
    'Published release information differs from the tested build',
  )
}

async function readHomepage() {
  const response = await fetch(homepage + '?check=' + Date.now(), {
    headers: { 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(15000),
  })
  requireValue(response.ok, 'Cannot read website: HTTP ' + response.status)
  return response.text()
}

async function checkOnline(manifest) {
  for (let attempt = 1; ; attempt++) {
    try {
      assertPublished(await readHomepage(), manifest)
      break
    } catch (error) {
      if (attempt >= 12) throw error
      console.warn(error.message + '. Waiting for Pages propagation.')
      await delay(10000)
    }
  }
  // Fetch anonymously from the visitor's URL. Matching Content-Length alone cannot detect replacement.
  await readAsset(
    {
      name: 'public installer',
      browser_download_url: manifest.installer,
      size: manifest.bytes,
      digest: 'sha256:' + manifest.sha256,
    },
    fetch,
  )
  if (manifest.mac) {
    const { installer, bytes, sha256 } = manifest.mac
    await readAsset(
      { name: dmg, browser_download_url: installer, size: bytes, digest: 'sha256:' + sha256 },
      fetch,
    )
  }
  const releaseUrl = site.fields(manifest).links.release
  const lines = [
    '### Verified website and desktop downloads',
    `[Website](${homepage}) · [Release ${manifest.tag}](${releaseUrl})`,
    '[Windows x64](' + manifest.installer + ') · ' + manifest.bytes + ' bytes',
    'SHA-256: `' + manifest.sha256 + '`',
  ]
  if (manifest.mac)
    lines.push(
      '[macOS arm64](' + manifest.mac.installer + ') · ' + manifest.mac.bytes + ' bytes',
      'SHA-256: `' + manifest.mac.sha256 + '`',
    )
  console.log(lines.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n\n') + '\n')
}

if (import.meta.main) {
  const manifest = JSON.parse(process.env.SITE_RELEASE)
  const command = process.argv[2]
  if (command === 'preflight') {
    const html = await readHomepage()
    // The first deployment also needs to recognize the previous, unmarked HTML.
    const liveTag =
      html.match(/data-release-text="tag"\s*>(v[\d.]+)</)?.[1] ??
      html.match(/\/releases\/download\/(v[\d.]+)\/SuperBioAgent-[\d.]+-win-x64-setup\.exe"/)?.[1]
    requireValue(liveTag, 'Cannot establish current public website version')
    assertCurrent(await latestRelease(process.env.GH_TOKEN), manifest, liveTag)
    console.log('Confirmed latest assets for ' + manifest.tag)
  } else if (command === 'verify') {
    await checkOnline(manifest)
  } else {
    throw new Error('Expected preflight or verify')
  }
}
