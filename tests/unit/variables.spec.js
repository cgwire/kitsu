// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { compile } from 'sass'
import { describe, expect, it } from 'vitest'

// vite.config.js injects variables.scss into every <style lang="scss"> block,
// so a CSS rule written there ships once per component, in nearly every CSS
// chunk. The theme custom properties live in src/styles/theme.scss.
describe('variables.scss', () => {
  it('declares Sass variables only', () => {
    const path = fileURLToPath(new URL('../../src/variables.scss', import.meta.url))
    expect(compile(path).css).toBe('')
  })
})

// Vite compiles only the <style lang="scss"> blocks: in a CSS one, a Sass
// variable reaches the browser as is, which drops the whole declaration.
describe('component style blocks', () => {
  it('use Sass variables only in SCSS', () => {
    const root = fileURLToPath(new URL('../../src/', import.meta.url))
    const offenders = readdirSync(root, { recursive: true })
      .filter(file => file.endsWith('.vue'))
      .flatMap(file =>
        [
          ...readFileSync(root + file, 'utf8').matchAll(
            /<style(?![^>]*lang="scss")[^>]*>([\s\S]*?)<\/style>/g
          )
        ]
          .filter(([, css]) => /\$[a-z]/i.test(css))
          .map(() => file)
      )
    expect(offenders).toEqual([])
  })
})
