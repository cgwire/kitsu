import { marked } from 'marked'
import { markedEmoji } from 'marked-emoji'
import sanitizeHTML from 'sanitize-html'

import emojis from '@/lib/emojis'
import { formatToTimecode } from '@/lib/video'

const markedEmojiOptions = {
  emojis,
  renderer: token => token.emoji
}
marked.use(markedEmoji(markedEmojiOptions))

export const TIME_CODE_REGEX = /v(\d+) (\d+:)?(\d+):(\d+)(\.|:)(\d+) \((\d+)\)/g

export const sanitize = (html, options) => {
  options = {
    allowedLinkTag: true,
    allowedImageTag: true,
    ...options
  }
  // Allow <del>, which marked emits for ~~strikethrough~~.
  let allowedTags = [...sanitizeHTML.defaults.allowedTags, 'del']
  if (!options.allowedLinkTag) {
    allowedTags = allowedTags.filter(tag => tag !== 'a')
  }
  if (options.allowedImageTag) {
    allowedTags.push('img')
  }
  const allowedAttributes = {
    a: ['class', 'href'],
    img: ['src', 'alt', 'title'],
    td: ['align'],
    th: ['align']
  }
  // GFM task-list checkboxes are inert disabled inputs; allow them where a
  // full document is rendered (file preview) so done/todo state survives.
  if (options.allowChecklist) {
    allowedTags.push('input')
    allowedAttributes.input = ['type', 'checked', 'disabled']
  }
  return sanitizeHTML(html, {
    allowedTags,
    allowedAttributes
  })
}

// The picture or the initials PeopleAvatar shows, which a text cannot hold.
const renderChipAvatar = person => {
  if (person.has_avatar) {
    const src = encodeHtmlEntities(person.avatarPath)
    return `<img class="chip-avatar" alt="" src="${src}">`
  }
  if (!person.initials) return ''
  const color = encodeHtmlEntities(person.color)
  const initials = encodeHtmlText(person.initials)
  return `<span class="chip-avatar" style="background: ${color}">${initials}</span>`
}

// The mentions show as the chips of the comment editor (.mention-chip).
export const renderComment = (
  input,
  mentions,
  departmentMentions,
  personMap,
  departmentMap,
  taskTypes = [],
  className = ''
) => {
  let html = renderMarkdown(input)

  const replacements = new Map()

  if (mentions) {
    for (const personId of mentions) {
      const person = personMap.get(personId)
      if (!person) continue
      const fullName = encodeHtmlText(person.full_name)
      const avatar = renderChipAvatar(person)
      const classes =
        'mention mention-chip' +
        (avatar ? ' with-avatar' : '') +
        (person.is_bot ? ' bot' : '')
      replacements.set(
        `@${fullName}`,
        `<a class="${classes}" href="/people/${person.id}">${avatar}@${fullName}</a>`
      )
    }
  }

  if (departmentMentions) {
    for (const departmentId of departmentMentions) {
      const department = departmentMap.get(departmentId)
      if (!department) continue
      const departmentName = encodeHtmlText(department.name)
      const departmentColor = encodeHtmlEntities(department.color)
      replacements.set(
        `@${departmentName}`,
        `<span class="mention-chip" style="--chip-color: ${departmentColor}"><span class="dot"></span>@${departmentName}</span>`
      )
    }
  }

  if (taskTypes) {
    taskTypes.forEach(taskType => {
      const task_name = encodeHtmlText(taskType.name)
      if (taskType.url && isSafeHref(taskType.url)) {
        const style = taskType.color
          ? ` style="--chip-color: ${encodeHtmlEntities(taskType.color)}"`
          : ''
        replacements.set(
          `#${task_name}`,
          `<a class="mention mention-task mention-chip task-type"${style} href="${encodeHtmlEntities(taskType.url)}">#${task_name}</a>`
        )
      }
    })
    replacements.set(
      '#All',
      `<a class="mention mention-task mention-chip" href="#">#All</a>`
    )
  }

  if (replacements.size > 0) {
    const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = [...replacements.keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join('|')
    html = html.replace(new RegExp(pattern, 'g'), match =>
      replacements.get(match)
    )
  }

  return html.replaceAll(
    TIME_CODE_REGEX,
    (match, version, hours, minutes, seconds, sep, subframes, frame) => {
      return `<span
        class="timecode mention-chip ${className}"
        data-version-revision="${version}"
        data-frame="${frame}"
      >${match}</span>`
    }
  )
}

export const renderMarkdown = (input, options = {}) => {
  if (!input?.length) return ''
  const html = marked.parse(input)
  return sanitize(html, options)
}

const removeFollowingNodes = (node, root) => {
  let current = node
  while (current !== root) {
    while (current.nextSibling) {
      current.nextSibling.remove()
    }
    current = current.parentNode
  }
}

// Images and table rows hold little or no text: without a weight, a comment
// made of them would show all of them.
const TAG_WEIGHTS = { IMG: 20, TR: 20 }
// Each new line after the first counts like the "- " and the line break of
// its Markdown: a comment of short or empty lines stays short. The lists and
// tables count their items and rows instead.
const LINE_TAGS = (
  'ADDRESS ARTICLE ASIDE BLOCKQUOTE BR CAPTION DD DIV DT FIGCAPTION FIGURE ' +
  'FOOTER H1 H2 H3 H4 H5 H6 HEADER HGROUP HR LI MAIN NAV P PRE SECTION'
).split(' ')
const LINE_WEIGHT = 3

const cutAfter = (node, root) => {
  if (node.nodeType === Node.TEXT_NODE) {
    node.data = node.data.trimEnd() + '...'
    removeFollowingNodes(node, root)
  } else {
    const dots = document.createTextNode('...')
    node.after(dots)
    removeFollowingNodes(dots, root)
  }
}

const cutBefore = (element, root) => {
  // Text right inside a table would leave it when v-html parses the output.
  const anchor = element.closest('table') || element
  const dots = document.createTextNode('...')
  anchor.before(dots)
  removeFollowingNodes(dots, root)
}

/**
 * Cut rendered HTML after maxLength characters of text and add "...". The
 * tags keep their attributes, so a link cut in its text keeps its address.
 * The white space between tags does not count, a new line after the first
 * counts as 3 characters, an image or a table row as 20 on top of its text.
 * Parsed in a template, where images do not load.
 * @param {string} html - sanitized HTML
 * @param {number} maxLength - characters of text to keep
 * @returns {string} - the HTML, cut if its text is longer
 */
export const truncateHtml = (html, maxLength) => {
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  )
  let remaining = maxLength
  let lastKept = null
  let isFirstLine = true
  const cutAt = element => {
    if (lastKept) {
      cutAfter(lastKept, root)
    } else {
      cutBefore(element, root)
    }
    return template.innerHTML
  }
  let node = walker.nextNode()
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      // Only HTML white space is skipped: a non-breaking space shows.
      if (/[^ \t\n\f\r]/.test(node.data)) {
        const chars = Array.from(node.data)
        if (chars.length > remaining) {
          const kept = chars.slice(0, remaining).join('').trimEnd()
          if (!kept && lastKept) {
            cutAfter(lastKept, root)
          } else {
            node.data = kept + '...'
            removeFollowingNodes(node, root)
          }
          return template.innerHTML
        }
        remaining -= chars.length
        // A text of spaces alone never takes the dots, unless nothing is
        // kept yet.
        if (node.data.trim() || !lastKept) {
          lastKept = node
        }
      } else if (node.parentElement?.closest('pre')) {
        // Blank lines of a code block have no text to count: each is a line.
        const weight = (node.data.match(/\n/g) || []).length * LINE_WEIGHT
        if (weight > remaining) {
          return cutAt(node.parentElement.closest('pre'))
        }
        remaining -= weight
      }
    } else {
      let weight = TAG_WEIGHTS[node.nodeName] || 0
      if (LINE_TAGS.includes(node.nodeName)) {
        weight = isFirstLine ? 0 : LINE_WEIGHT
        isFirstLine = false
      }
      if (weight > remaining) {
        return cutAt(node)
      }
      remaining -= weight
      // Dots after a row would sit right inside the table: never after a TR.
      if (node.nodeName === 'IMG') {
        lastKept = node
      }
    }
    node = walker.nextNode()
  }
  return html
}

/**
 * Encode HTML entities in JavaScript
 * example attribute value: "/tasks?a=1&b=2" => "/tasks?a=1&amp;b=2"
 * @param {string} str - string to encode
 * @returns {string} - encoded string
 */
const encodeHtmlEntities = str => {
  return str.replace(
    /[&<>'"]/g,
    tag =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
      })[tag]
  )
}

// The text of a mention as the sanitized comment holds it: sanitize-html
// writes quotes and apostrophes back raw, so encoding them too would miss
// the mentions of a name like O'Brien.
const encodeHtmlText = str => {
  return str.replace(
    /[&<>]/g,
    tag =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;'
      })[tag]
  )
}

// Allow relative URLs and http(s) only; block javascript:, data:, vbscript:…
// Like the browser, skip the tabs and line breaks anywhere, and the spaces
// and control characters in front of the scheme.
const isSafeHref = url => {
  const href = String(url)
    .replace(/[\t\n\r]/g, '')
    .replace(/^[\s\p{Cc}]+/u, '')
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)
  return !scheme || ['http', 'https'].includes(scheme[1].toLowerCase())
}

// For :href bindings on user-provided URLs: null when the scheme is unsafe
// (Vue drops the attribute entirely on null).
export const safeUrl = url => (url && isSafeHref(url) ? url : null)

export const replaceTimeWithTimecode = (
  comment,
  currentPreviewRevision,
  frame,
  fps
) => {
  if (comment) {
    const formatedTime = formatToTimecode(frame - 1, fps)
    return comment.replaceAll(
      '@frame',
      `v${currentPreviewRevision} ${formatedTime} (${frame})`
    )
  } else {
    return ''
  }
}

// Zou writes the path of a file from the mount point of its production, a
// folder of the machine it is mounted on: the tree under it is the same for
// everyone.
export const renderFilePath = (path, mountpoint) => {
  if (!path) return ''
  const mount = (mountpoint || '').replace(/\/+$/, '')
  return mount && path.startsWith(`${mount}/`)
    ? path.slice(mount.length).replace(/^\/+/, '')
    : path
}

export const renderFileSize = size => {
  if (!size) return ''
  let renderedSize
  if (size > 1000000000) {
    renderedSize = (size / 1000000000).toFixed(1) + 'G'
  } else if (size > 1000000) {
    renderedSize = (size / 1000000).toFixed(1) + 'M'
  } else if (size > 1000) {
    renderedSize = (size / 1000).toFixed(0) + 'K'
  } else {
    renderedSize = size + ''
  }
  return renderedSize
}
