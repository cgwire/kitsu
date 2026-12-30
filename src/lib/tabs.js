/*
 * Scrolls a tab bar sideways to show the whole of one of its tabs: Chromium
 * does not scroll to a focused tab that already shows in part.
 * Not with scrollIntoView, which moves the page too: the focused tab gets a
 * new focusin each time the user comes back to the window.
 */
export const showWholeTab = tab => {
  const bar = tab.closest('.tabs')
  const barBox = bar.getBoundingClientRect()
  const tabBox = tab.getBoundingClientRect()
  if (tabBox.left < barBox.left) {
    bar.scrollLeft -= Math.ceil(barBox.left - tabBox.left)
  } else if (tabBox.right > barBox.right) {
    bar.scrollLeft += Math.ceil(tabBox.right - barBox.right)
  }
}
