// No bundler, external scripts or network requests are required to view this site.
;(function () {
  'use strict'
  const root = document.documentElement
  const $ = (selector, scope = document) => scope.querySelector(selector)
  const all = (selector, scope = document) => Array.from(scope.querySelectorAll(selector))
  function preference(name, next) {
    try {
      const key = 'superbioagent.site.' + name
      if (next !== undefined) localStorage.setItem(key, next)
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  const scheme = matchMedia('(prefers-color-scheme: dark)')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let theme = preference('theme')
  let en = preference('language') === 'en'
  const t = (zh, english) => (en ? english : zh)
  root.dataset.theme = theme || (scheme.matches ? 'dark' : 'light')
  root.lang = t('zh-CN', 'en')
  root.classList.add('js')
  document.addEventListener('DOMContentLoaded', init, { once: true })
  function init() {
    const themeBtn = $('#theme')
    const language = $('#language')
    const menu = $('#nav-toggle')
    function setTheme(value) {
      const dark = value === 'dark'
      root.dataset.theme = value
      const title = dark
        ? t('切换到浅色模式', 'Switch to light mode')
        : t('切换到深色模式', 'Switch to dark mode')
      themeBtn.title = title
      themeBtn.setAttribute('aria-label', title)
      $('meta[name="theme-color"]').content = dark ? '#090d18' : '#ffffff'
    }
    setTheme(root.dataset.theme)
    themeBtn.addEventListener('click', () => {
      theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
      preference('theme', theme)
      setTheme(theme)
    })
    scheme.addEventListener('change', (event) => {
      if (!theme) setTheme(event.matches ? 'dark' : 'light')
    })
    for (const btn of [language, themeBtn, menu]) btn.hidden = false
    setupNavigation(menu)
    setupDialogs()
    setupDownload($('#download-dialog'), '[data-download]')
    if ($('#mac-dialog')) setupDownload($('#mac-dialog'), '[data-mac-download]')
    const openGallery = setupViewer()
    const refreshTools = setupTools(openGallery)
    const languageContent = all('[data-en]').map((el) => [el, el.textContent.trim(), el.dataset.en])
    const labels = all('[data-aria-en]').map((el) => [el, el.getAttribute('aria-label'), el.dataset.ariaEn])
    const originalTitle = document.title
    const description = $('meta[name="description"]')
    const originalDescription = description.content
    function renderLanguage() {
      root.lang = t('zh-CN', 'en')
      document.title = t(originalTitle, 'SuperBioAgent · A bioinformatics workbench')
      description.content = t(
        originalDescription,
        'Explore SuperBioAgent’s nine desktop tools, model profiles and AI chat. Learn how the Scientist-vLLM inference backend works.',
      )
      for (const [element, zh, english] of languageContent) element.textContent = t(zh, english)
      for (const [element, zh, english] of labels) element.setAttribute('aria-label', t(zh, english))
      $('span', language).textContent = t('EN', '中文')
      language.title = t('Switch to English', '切换至中文')
      language.setAttribute('aria-label', t('EN', '中文') + ' · ' + language.title)
      setTheme(root.dataset.theme)
      refreshTools()
    }
    renderLanguage()
    language.addEventListener('click', () => {
      en = !en
      preference('language', t('zh-CN', 'en'))
      renderLanguage()
    })
  }

  function setupNavigation(menu) {
    const nav = $('#site-nav')
    const links = all('a', nav)
    const sections = links.map((link) => $(link.hash))
    const head = $('.site-head')
    function toggle(show) {
      nav.classList.toggle('open', show)
      menu.setAttribute('aria-expanded', String(show))
    }
    menu.addEventListener('click', () => {
      const show = !nav.classList.contains('open')
      toggle(show)
      if (show) ($('[aria-current]', nav) || links[0]).focus()
    })
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('open')) {
        toggle(false)
        menu.focus()
      }
    })
    document.addEventListener('click', (event) => {
      if (!menu.contains(event.target)) toggle(false)
    })
    document.addEventListener('focusin', (event) => {
      if (!menu.contains(event.target) && !nav.contains(event.target)) toggle(false)
    })
    matchMedia('(max-width: 1040px)').addEventListener('change', () => toggle(false))
    let pending = false
    function highlight() {
      pending = false
      const threshold = head.offsetHeight + Math.min(innerHeight * 0.22, 170)
      const atBottom = scrollY + innerHeight >= root.scrollHeight - 2
      const active = atBottom
        ? links.at(-1)
        : links[sections.findLastIndex((section) => section.getBoundingClientRect().top <= threshold)] ||
          links[0]
      if (active.hasAttribute('aria-current')) return
      for (const link of links) link.removeAttribute('aria-current')
      active.setAttribute('aria-current', 'location')
    }
    function measure() {
      if (pending) return
      pending = true
      requestAnimationFrame(highlight)
    }
    document.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    new ResizeObserver(measure).observe(document.body)
    measure()
  }

  // Both tab groups use a single keyboard focus stop and wrap at the ends.
  function tabs(container, onSelect) {
    const items = all('[role="tab"]', container)
    const vertical = container.getAttribute('aria-orientation') === 'vertical'
    const next = vertical ? 'ArrowDown' : 'ArrowRight'
    const prev = vertical ? 'ArrowUp' : 'ArrowLeft'
    const select = (index) => {
      const current = items[(index + items.length) % items.length]
      for (const item of items) {
        item.tabIndex = item === current ? 0 : -1
        item.setAttribute('aria-selected', String(item === current))
      }
      onSelect(current)
      return current
    }
    items.forEach((item, index) => {
      item.addEventListener('click', () => select(index).focus({ preventScroll: true }))
      item.addEventListener('keydown', (event) => {
        const destination = { Home: 0, End: items.length - 1, [prev]: index - 1, [next]: index + 1 }[
          event.key
        ]
        if (typeof destination !== 'number') return
        event.preventDefault()
        select(destination).focus()
      })
    })
    return select
  }

  function setupTools(openGallery) {
    const tools = all('.task-choice button')
    const picker = $('#tool-picker')
    const image = $('#tool-shot')
    let current = tools.findIndex((item) => item.getAttribute('aria-selected') === 'true')
    function slide(item) {
      return {
        shot: item.dataset.shot,
        title: $('span', item).textContent.trim(),
        note: t(item.dataset.info, item.dataset.infoEn),
        model: item.dataset.model,
      }
    }
    function display(item) {
      current = tools.indexOf(item)
      const { shot, title, note, model } = slide(item)
      picker.selectedIndex = current
      const src = 'screenshots/' + shot + '.png'
      if (image.getAttribute('src') !== src) image.src = src
      image.alt = title + ' · ' + model
      $('#tool-model').textContent = model
      $('#tool-detail').textContent = note
      $('#tool-view').setAttribute('aria-labelledby', item.id)
    }
    const select = tabs($('.task-choice'), display)
    picker.addEventListener('change', () => select(picker.selectedIndex))
    $('#tool-prev').addEventListener('click', () => select(current - 1))
    $('#tool-next').addEventListener('click', () => select(current + 1))
    $('#zoom-tool').addEventListener('click', () =>
      openGallery(tools.map(slide), current, false, t('分析工具', 'Tools')),
    )
    tabs($('.route-switch'), (item) => {
      for (const panel of all('.pathway')) panel.hidden = panel.id !== item.getAttribute('aria-controls')
    })
    return () => {
      picker.replaceChildren(...tools.map((item) => new Option(slide(item).title, item.dataset.shot)))
      display(tools[current])
    }
  }

  function setupDialogs() {
    // WebKit may leave focus on the previous control after a pointer click.
    // Give the native dialog a reliable target to restore when it closes.
    for (const opener of all('[aria-haspopup="dialog"]')) {
      opener.addEventListener('click', () => opener.focus({ preventScroll: true }))
    }
    for (const dialog of all('dialog')) {
      $('[data-close]', dialog).addEventListener('click', () => dialog.close())
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return
        const box = dialog.getBoundingClientRect()
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          dialog.close()
      })
    }
  }
  function setupDownload(dialog, selector) {
    const copy = $('.copy', dialog)
    const label = $('span', copy)
    const digest = $('code', dialog)
    let timer
    function reset() {
      clearTimeout(timer)
      label.textContent = t('复制校验值', 'Copy checksum')
      $('use', copy).setAttribute('href', '#s-Copy')
    }
    for (const link of all(selector))
      link.addEventListener('click', (event) => {
        if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        reset()
        dialog.showModal()
      })
    dialog.addEventListener('close', reset)
    copy.addEventListener('click', async () => {
      clearTimeout(timer)
      try {
        await navigator.clipboard.writeText(digest.textContent.trim())
        if (!dialog.open) return
        label.textContent = t('已复制', 'Copied')
        $('use', copy).setAttribute('href', '#s-Check')
      } catch {
        if (!dialog.open) return
        const range = document.createRange()
        range.selectNodeContents(digest)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        label.textContent = t('已选中，请复制', 'Selected · Copy manually')
      }
      timer = setTimeout(reset, 2800)
    })
  }

  // These frames come from the Windows build and use only local files.
  function tour() {
    return [
      {
        shot: 'workbench',
        title: t('从工作台开始', 'Start at the workbench'),
        note: t(
          '工作台集中展示常用工具与最近任务，选择一项工具即可进入对应页面。',
          'Open a tool from the workbench, or pick up where you left off in recent tasks.',
        ),
      },
      {
        shot: 'models',
        title: t('查看模型库', 'Browse model profiles'),
        note: t(
          '安装包内含 16 份模型描述文件。可按工具查看关联模型，也可打开自己的描述文件。',
          'Inspect 16 bundled profiles and their associated tools, or open a local profile of your own.',
        ),
      },
      {
        shot: 'embedding',
        title: t('设置任务参数', 'Set up a task'),
        note: t(
          '选择序列表征后，页面默认打开 RNA-FM。可以拖入模型描述文件并调整输出格式。',
          'Sequence embedding opens with the RNA-FM profile. Drop in a different profile or change the output format.',
        ),
      },
      {
        shot: 'workflow',
        title: t('跟踪任务进度', 'Follow each step'),
        note: t(
          '流程图标出当前阶段和已完成的步骤。离开页面后也能在任务记录中跟踪进度。',
          'The progress diagram highlights the active step. You can follow the task from history after leaving the page.',
        ),
      },
      {
        shot: 'vectors',
        title: t('查看分析结果', 'Inspect a result'),
        note: t(
          '移动指针查看热图中的示例数值，也可以从分析页面导出结果。',
          'Point to an example value in the heatmap or export the result from the tool.',
        ),
      },
      {
        shot: 'chat',
        title: t('在侧栏中对话', 'Chat in the side panel'),
        note: t(
          '配置模型与服务地址后即可提问。图中使用本机测试服务，对话与分析任务相互独立。',
          'Configure your model and service URL to chat. This capture uses a local test service, independent of analysis jobs.',
        ),
      },
    ]
  }

  function setupViewer() {
    const dialog = $('#viewer')
    const stage = $('.view-stage', dialog)
    const image = $('#big-shot')
    const play = $('#autoplay')
    const magnify = $('#magnify')
    const progress = $('.time-track span')
    const delay = 5500
    let frames = []
    let index = 0
    let timer
    let animation
    let playing = false
    let zoomed = false

    function control(button, icon, label) {
      $('use', button).setAttribute('href', '#s-' + icon)
      button.setAttribute('aria-label', label)
      button.title = label
    }
    function playback(active) {
      clearTimeout(timer)
      animation?.cancel()
      playing = active
      control(play, active ? 'Pause' : 'Play', active ? t('暂停', 'Pause') : t('播放', 'Play'))
      $('.caption', dialog).setAttribute('aria-live', active ? 'off' : 'polite')
      if (!active) return
      if (!motion.matches)
        animation = progress.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
          duration: delay,
          fill: 'forwards',
        })
      timer = setTimeout(() => {
        if (index === frames.length - 1) playback(false)
        else show(index + 1, true)
      }, delay)
    }
    function zoom(value, position = { x: 0.5, y: 0.5 }) {
      zoomed = value
      dialog.dataset.zoom = String(value)
      control(
        magnify,
        value ? 'ZoomOut' : 'ZoomIn',
        value ? t('缩小截图', 'Zoom out') : t('放大截图', 'Zoom in'),
      )
      if (value) {
        playback(false)
        stage.scrollLeft = position.x * stage.scrollWidth - stage.clientWidth / 2
        stage.scrollTop = position.y * stage.scrollHeight - stage.clientHeight / 2
      } else stage.scrollTo(0, 0)
    }
    function show(next, auto = false) {
      index = (next + frames.length) % frames.length
      const frame = frames[index]
      zoom(false)
      playback(auto)
      image.src = 'screenshots/' + frame.shot + '.png'
      image.alt = frame.title + ' · SuperBioAgent'
      $('#count').textContent = index + 1 + ' / ' + frames.length
      $('#slide-title').textContent = frame.title + (frame.model ? ' · ' + frame.model : '')
      $('#slide-note').textContent = frame.note
    }
    function open(items, start, auto, title) {
      frames = items
      $('#group-name').textContent = title
      show(start, auto && !motion.matches)
      dialog.showModal()
    }
    function openTour(start, auto = false) {
      open(tour(), start, auto, t('桌面导览', 'App tour'))
    }
    $('#tour-launch').addEventListener('click', (event) => {
      if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      openTour(0, true)
    })
    for (const button of all('[data-tour]')) {
      button.addEventListener('click', () => openTour(Number(button.dataset.tour)))
    }
    $('#previous').addEventListener('click', () => show(index - 1))
    $('#next').addEventListener('click', () => show(index + 1))
    function togglePlayback() {
      if (!playing && index === frames.length - 1) show(0, true)
      else {
        if (zoomed) zoom(false)
        playback(!playing)
      }
    }
    play.addEventListener('click', togglePlayback)
    magnify.addEventListener('click', () => zoom(!zoomed))
    dialog.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (zoomed && event.target === stage) return
      if (event.key === 'ArrowLeft') show(index - 1)
      else if (event.key === 'ArrowRight') show(index + 1)
      else if (event.key === 'Home') show(0)
      else if (event.key === 'End') show(frames.length - 1)
      else if (event.code === 'Space' && event.target === stage) togglePlayback()
      else return
      event.preventDefault()
    })
    // The fitted image accepts swipes. Once enlarged, native touch scrolling takes over.
    let gesture
    let moved = false
    image.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return
      moved = false
      gesture = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop }
      if (event.pointerType === 'mouse') image.setPointerCapture(event.pointerId)
    })
    image.addEventListener('pointermove', (event) => {
      if (!gesture || !event.isPrimary) return
      const dx = event.clientX - gesture.x
      const dy = event.clientY - gesture.y
      if (Math.hypot(dx, dy) < 7) return
      moved = true
      if (zoomed && event.pointerType === 'mouse') {
        stage.scrollTo(gesture.left - dx, gesture.top - dy)
      }
    })
    image.addEventListener('pointerup', (event) => {
      if (!gesture || !event.isPrimary) return
      const dx = event.clientX - gesture.x
      const dy = event.clientY - gesture.y
      gesture = null
      if (!zoomed && Math.abs(dx) > 42 && Math.abs(dx) > 1.35 * Math.abs(dy)) {
        moved = true
        show(index + (dx > 0 ? -1 : 1))
      }
    })
    image.addEventListener('pointercancel', () => {
      gesture = null
    })
    image.addEventListener('click', (event) => {
      if (moved) return
      const bounds = image.getBoundingClientRect()
      const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight)
      if (!Number.isFinite(scale)) return
      zoom(!zoomed, {
        x: 0.5 + (event.clientX - bounds.left - bounds.width / 2) / (scale * image.naturalWidth),
        y: 0.5 + (event.clientY - bounds.top - bounds.height / 2) / (scale * image.naturalHeight),
      })
    })
    dialog.addEventListener('close', () => {
      playback(false)
      zoom(false)
      gesture = null
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && playing) playback(false)
    })
    motion.addEventListener('change', () => {
      if (motion.matches && playing) playback(false)
    })
    return open
  }
})()
