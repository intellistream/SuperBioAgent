// Shared by the file:// preview and the static renderer. Not shipped to Pages.
;(function () {
  const repo = 'https://github.com/intellistream/SuperBioAgent'
  const preview = {
    tag: 'v0.1.1',
    bytes: 122927169,
    sha256: '34901ebc39149ac2ba8d19629e08a767a265670fcbe04f9fcbc4c90f1b25f4ba',
    installer: repo + '/releases/download/v0.1.1/SuperBioAgent-0.1.1-win-x64-setup.exe',
  }

  function fields({ tag, bytes, sha256, installer, mac }) {
    return {
      text: {
        tag,
        size: (bytes / 1048576).toFixed(1) + ' MiB',
        sha256,
        ...(mac && { macSize: (mac.bytes / 1048576).toFixed(1) + ' MiB', macSha256: mac.sha256 }),
      },
      links: {
        installer,
        ...(mac && {
          macInstaller: mac.installer,
          macRelease: mac.installer.replace(/\/download\/([^/]+)\/[^/]+$/, '/tag/$1'),
        }),
        release: repo + '/releases/tag/' + tag,
        guide: repo + '/blob/' + tag + '/docs/SuperBioAgent-Quickstart.zh-CN.md',
        example: repo + '/releases/download/' + tag + '/rna-lab.sba-model.json',
        tasks: repo + '/tree/' + tag + '/src/renderer/src/tasks',
        provider: repo + '/blob/' + tag + '/src/main/providers/analysis.ts',
        upstream: repo + '/blob/' + tag + '/docs/UPSTREAM.zh-CN.md',
      },
    }
  }

  if (typeof module !== 'undefined') {
    module.exports = { repo, preview, fields }
    return
  }
  if (!preview.mac)
    for (const node of document.querySelectorAll('[data-mac], [data-mac-download]')) node.remove()
  const { text, links } = fields(preview)
  for (const node of document.querySelectorAll('[data-release-text]'))
    node.textContent = text[node.dataset.releaseText]
  for (const node of document.querySelectorAll('[data-release-link]'))
    node.href = links[node.dataset.releaseLink]
})()
