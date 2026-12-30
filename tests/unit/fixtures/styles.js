import { readFileSync } from 'node:fs'

import { compileStyle, parse } from '@vue/compiler-sfc'
import { compileString } from 'sass'

// vite.config.js injects variables.scss before every style.
const compile = scss =>
  compileString(readFileSync('src/variables.scss', 'utf8') + scss).css

const compileFile = path => compile(readFileSync(path, 'utf8'))

const compileComponent = (component, path) =>
  parse(readFileSync(path, 'utf8'))
    .descriptor.styles.map(
      ({ content, scoped }) =>
        compileStyle({
          filename: path,
          id: component.__scopeId,
          scoped,
          source: compile(content)
        }).code
    )
    .join('\n')

/*
 * Puts the global styles in the document, after the ones of a component: a
 * production build can load a shared component first, and app.scss then wins
 * the ties of specificity that it loses on the dev server.
 * Returns the function that takes them out.
 */
export const applyStyles = (component, path) => {
  const sheet = document.createElement('style')
  sheet.textContent = [
    component ? compileComponent(component, path) : '',
    compileFile('src/styles/theme.scss'),
    compileFile('src/styles/app.scss')
  ].join('\n')
  document.head.append(sheet)
  return () => sheet.remove()
}
