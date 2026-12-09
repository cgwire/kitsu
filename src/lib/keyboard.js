// Inputs whose value is no typed text, like the 'on' of a checkbox.
const TEXTLESS_INPUT_TYPES = [
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit'
]

// Open layers that close on Escape after the page listener ran (window
// listeners run in the order they were added) or not at all: modals, lists
// and pickers behind their click mask, expanded comboboxes of any library.
const OPEN_LAYER_SELECTOR = [
  '.modal.is-active',
  '.c-mask.is-active',
  '[role="combobox"][aria-expanded="true"]'
].join(', ')

const ARROW_KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
const ARROW_KEY_CODES = [37, 38, 39, 40]

const isTextField = element =>
  element.tagName === 'TEXTAREA' ||
  (element.tagName === 'INPUT' && !TEXTLESS_INPUT_TYPES.includes(element.type))

export const isMacOS = () => /Mac|iPhone|iPad|iPod/.test(navigator.platform)

// A field keeps the Escape while it holds text that the page acting on the
// key could drop, like a comment draft. An empty field does not (the
// comment box of the task panel takes the focus by itself), nor does a
// read-only one.
const isHoldingText = element =>
  element.isContentEditable
    ? element.textContent !== ''
    : isTextField(element) && !element.readOnly && element.value !== ''

// An Escape the page may act on, like clearing a selection: no handler took
// it (a layer that closes on Escape before the page listener runs is gone by
// then, so it calls preventDefault), it is neither repeated by a held key
// nor typed in a field holding text, and no layer is left to close first.
export const isFreeEscape = event =>
  event.key === 'Escape' &&
  !event.repeat &&
  !event.defaultPrevented &&
  !isHoldingText(event.target) &&
  !document.querySelector(OPEN_LAYER_SELECTOR)

// On macOS, Option and an arrow move the caret of a field holding text (by
// word, or to an end of the line), and Alt and Left leaves no page: a list
// walked with Alt and the arrows leaves such a key to that field.
export const isCaretMoveOnMac = event =>
  event.altKey &&
  (ARROW_KEYS.includes(event.key) || ARROW_KEY_CODES.includes(event.keyCode)) &&
  isHoldingText(event.target) &&
  isMacOS()

// Ctrl+Alt+F, or Cmd+Alt+F on macOS. The f is read from the typed key so that
// layouts placing it elsewhere (bépo) work, falling back to the physical key
// when Alt turns it into another character, like the ƒ of macOS.
export const isSearchShortcut = event =>
  (event.ctrlKey || event.metaKey) &&
  event.altKey &&
  (event.key.toLowerCase() === 'f' ||
    (event.code === 'KeyF' && !/^[a-z]$/i.test(event.key)))

// The Enter that sends a form, read on keydown: the release of an Enter that
// opened a page lands on the field it focuses. A held key repeats its
// keydown, and the Enter that confirms an IME composition belongs to it:
// Chrome flags that one with isComposing, Safari with the keyCode 229.
export const isSendingEnter = event =>
  event.key === 'Enter' &&
  !event.repeat &&
  !event.isComposing &&
  event.keyCode !== 229

// Ctrl+Enter, or Cmd+Enter on macOS, that sends a text, read on keydown too:
// Safari and Firefox on macOS fire no keyup for a key pressed while Cmd is
// held.
export const isSendShortcut = event =>
  (event.ctrlKey || event.metaKey) && isSendingEnter(event)

// Ctrl/Cmd + Z or Y read as the browser's undo or redo command: 'undo',
// 'redo', or null. Both must be swallowed wherever a player, or a menu over
// the page, owns the keyboard: left alone, Chromium replays the last edit made
// in a text field of the page (its undo stack belongs to the frame, not to the
// focused element), which rewrites a list search field or a comment draft
// behind the user's back. Shift uppercases event.key, and Windows binds redo
// to Ctrl+Y as well; both are reported as redo so callers can swallow them
// without acting, redo living on Alt+R in the preview and playlist players.
// Letter matching follows isAltLetter of the player shortcuts: event.key
// first, so that the shortcut stays on the printed cap across Latin layouts
// (AZERTY, QWERTZ, BÉPO), event.code only when event.key is not a plain a-z
// letter, the non-Latin case where the physical position is the sole usable
// signal.
export const undoRedoCommand = event => {
  if (!event.ctrlKey && !event.metaKey) return null
  const typed = event.key?.length === 1 ? event.key.toLowerCase() : null
  const letter =
    typed && typed >= 'a' && typed <= 'z'
      ? typed
      : { KeyZ: 'z', KeyY: 'y' }[event.code]
  if (letter === 'z') return event.shiftKey ? 'redo' : 'undo'
  // Ctrl+Y is the Windows redo. Cmd+Y is not its macOS counterpart, it opens
  // the browser history, so it is left alone.
  return letter === 'y' && event.ctrlKey ? 'redo' : null
}
