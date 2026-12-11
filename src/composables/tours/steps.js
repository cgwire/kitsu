/**
 * Finds the edit and delete buttons of the first row of a list that has
 * some. They show on hover, and tour.scss shows them while highlighted.
 *
 * @param {string} listSelector - CSS selector of the list
 * @returns {Function} the element finder of the step
 */
export const findRowActions = listSelector => () =>
  document.querySelector(`${listSelector} td.actions .button`)?.closest('td')

/**
 * The dialog of an open modal, for the form step that follows the button
 * opening it.
 *
 * @param {string} modalSelector - CSS selector of the modal root
 * @returns {string} the selector of the step
 */
export const openModalContent = modalSelector =>
  `${modalSelector}.is-active .modal-content`

/**
 * Last step of a tour: the help menu, where the tour can be resumed or
 * taken again.
 *
 * @param {Function} t - t of vue-i18n
 */
export const buildBackStep = t => ({
  id: 'help',
  element: '[data-tour="help"]',
  title: t('tours.back.title'),
  description: t('tours.back.text'),
  align: 'end'
})
