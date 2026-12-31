# CLAUDE.md for Kitsu

Kitsu is a production tracking web application for animation studios, built by CGWire.

## Quick reference

| Item | Value |
|------|-------|
| Stack | Vue 3.5, Vuex 4, Vue Router 5, vue-i18n 11, Vite 8, Vitest |
| Node | >= 22.22.2 |
| npm | >= 10 |
| Browser floor | Chrome 87, Edge 91, Firefox 79, Opera 73, Safari/iOS 14. Declared in `.browserslistrc`, enforced at runtime by the Bowser gate in `src/router/routes.js` (keep both in sync). No Web APIs newer than this floor unless polyfilled in `src/polyfills.js`; core-js has no polyfill for DOM APIs like `AbortSignal.timeout()` (Safari 15.4+), so those stay off limits. |
| ES level | Build ships ES2020 (Vite `build.target`); source syntax up to ES2021 (ESLint `ecmaVersion`). Bumping either is a coordinated change gated on the browser floor (ES2022 top-level await cannot be lowered to `es2020`, and static class blocks need Safari 16.4). |
| Default branch | `main` |
| Dev server | `npm run dev` |
| Tests | `npm run test:unit` (vitest) |
| Lint | `npm run lint` (src): ESLint, with Prettier as a rule (except on `src/locales/`). `npm run lint:test` (tests): ESLint only, since `.prettierignore` lists `tests/*`. Staged `.js`/`.vue` files are linted on commit (husky + lint-staged) |
| Build | `npm run build` |
| Commit style | `[scope] Short description` (e.g. `[widgets] Convert Combobox to composition API`). Comment, lint and dead-code cleanups take `[qa]`, whatever the area |
| PR format | C4 contract: `**Problem**` / `**Solution**` bold two-paragraph body (see below) |

## Architecture

```
src/
  components/
    cells/          # Table cell components (RowActionsCell, etc.)
    layouts/        # Page layouts (PanelLayout, PageLeftSideLayout)
    lists/          # List/table components (StudioList, etc.)
    modals/         # Modal dialogs (BaseModal, EditStudiosModal, etc.)
    pages/          # Page-level components (Studios, etc.)
    players/        # Preview/playlist player components (annotations, bars, viewers, ...)
    schedule/       # Schedule timeline widget and its row components
    sides/          # Sidebar components
    spinners/       # Loading spinners
    tops/           # Topbar components
    widgets/        # Reusable UI widgets (Combobox*, DateField, etc.)
  composables/
    players/        # Player-specific composables (annotation, comparison, playlistComparison, ...)
                    # Generic ones (modal, combobox, ...) stay at the root
    tours/          # Onboarding tour of each page (assets, shots, ...), on top of tour.js; shared steps in steps.js
  lib/              # Utility libraries (csv, string, sorting, etc.)
  locales/          # i18n translation files (en.js, fr.json, etc.)
  router/           # Vue Router configuration
  store/
    api/            # API client modules (studios.js, etc.)
    modules/        # Vuex store modules (studios.js, etc.)
  styles/           # Global styles (app.scss, loaded by App.vue), theme custom properties (theme.scss), shared SCSS partials
```

## Component conventions

### Composition API (`<script setup>`)

All components use `<script setup>`:

```vue
<script setup>
import { useHead } from '@unhead/vue'
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// Vuex getters → computed
const studios = computed(() => store.getters.studios)

// Vuex actions → store.dispatch (a top-level await would make the
// component async, which needs a <Suspense>)
onMounted(() => store.dispatch('loadStudios'))

// head() → useHead with reactive computed
useHead({ title: computed(() => `${t('studios.title')} - Kitsu`) })
</script>
```

#### `defineExpose` when a parent drives the component via a ref

A `<script setup>` component exposes nothing through a template ref (≠ Options API):

- Parent calls `this.$refs.child.method()` / `childRef.value.method()` → method throws `TypeError`, **property write is a silent no-op**.
- Fix: grep both ref styles and add the members to `defineExpose`.
- If the parent only *wrote* state, prefer a watcher on the child's props and delete the ref access.

#### Template bindings and ESLint

- ESLint sees the components a template uses: their imports need no `eslint-disable no-unused-vars` comment (older files still carry some).
- `vue/no-undef-properties` is on: a name the template reads and the `<script setup>` does not define fails the lint.

### Script setup organization

Group code by role with section comments, in this order:

```vue
<script setup>
// Imports
import { ref, computed, ... } from 'vue'
...

// Composables (useI18n, useStore, useRoute, ...)
const { t } = useI18n()
const store = useStore()

// Props / Emits
const props = defineProps({ ... })
const emit = defineEmits([...])

// State            (refs and reactive)
// Computed         (computed values, including Vuex getters)
// Functions        (event handlers and helpers)
// Watchers         (watch / watchEffect)
// Lifecycle        (onMounted, onBeforeUnmount, ...)
// Head             (useHead)
</script>
```

Skip sections that are not relevant. Order within each section is alphabetical.

Underline every section title with a dashed line padded to the 80-column limit:

```js
// State
// --------------------------------------------------------------------------
```

#### Import order

Within `<script setup>`, sort imports **alphabetically by source path** within each of these blocks (separate blocks with a blank line):

1. Third-party packages, alphabetical by package name (`@lucide/vue`, `@unhead/vue`, `moment`, `vue`, `vue-i18n`, `vue-router`, `vuex`, …).
2. Project libs and composables (`@/composables/...`, `@/lib/...`, `@/store/...`).
3. Vue components (`@/components/...`), alphabetical by path; named imports alphabetical too.

The same rule applies in `.js` files.

### Arrow functions

Arrow functions are preferred over classic function declarations:

```js
// Good
const onSelect = () => { ... }
const onSearchChange = s => { ... }

// Avoid
function onSelect() { ... }
```

### Functional style

Prefer functional array methods (`map`, `filter`, `some`, `reduce`, `forEach`) over imperative loops (`for`, `for...of`, `while`) when possible.

```js
// Good
const hasMatch = items.some(item => item.id === targetId)
const names = people.map(p => p.name)

// Avoid
let hasMatch = false
for (const item of items) {
  if (item.id === targetId) {
    hasMatch = true
    break
  }
}
```

Use imperative loops only when functional doesn't fit (side effects across iterations, performance-critical hot paths, or complex control flow). **No `continue` mid-loop**: structure skip conditions as `if (condition) { ...work... }` nested branches, not `if (!condition) continue`. Early `return` in functions is fine.

Keep comments minimal: only for the non-obvious *why* (library quirks, subtle ordering, data-format gotchas). Never restate what well-named code already says.

### Props

Always type props with defaults:

```js
// Good
defineProps({
  entries: { type: Array, default: () => [] },
  isLoading: { type: Boolean, default: false }
})

// Avoid
props: ['entries', 'isLoading', 'isError']
```

### Emits

Declare emits explicitly:

```js
const emit = defineEmits(['cancel', 'confirm'])
defineEmits(['delete-clicked', 'edit-clicked'])
```

## Composables

Composables live in `src/composables/`, the player ones in `src/composables/players/`. A few shared ones:

### `useModal(active, emit)`

Handles Escape, moves the focus into the dialog when it opens, keeps Tab and Shift+Tab inside it and gives the focus back to the opener on close or unmount. Only the top open modal answers the keyboard. The second click of a double click on `.modal-background` never reaches it: the first one opened the modal. The dialog is the optional third argument (`BaseModal` passes its `.modal-content`), else the component root element: keep the template on a single root, since a top-level comment makes it a fragment in dev builds and turns the trap off.

```js
import { toRef } from 'vue'
import { useModal } from '@/composables/modal'

const props = defineProps({ active: { type: Boolean, default: false } })
const emit = defineEmits(['cancel'])
useModal(toRef(props, 'active'), emit)
```

### `useCombobox(emit)`

Shared toggle/select logic for custom combobox components.

### `useFormat()`

Formatting that follows the user and organization settings: dates, durations and their unit, priorities. `src/composables/format.js` also exports pure helpers for the rest.

### `useTour({ id, steps, isReady })`

In-app onboarding tours (driver.js, loaded on the first tour). A tour starts by itself the first time its page is ready, for an account less than a week old. Any other time it starts from the help menu of the topbar (`TopbarHelpMenu`). Its state lives in localStorage only. Tours are off on phones.

- **Every in-app page has a tour**, except the login, error, shared-playlist and plugin pages. A page with nothing to create takes `useIntroTour('<id>')` (`tours/intro.js`), a plain list page `useListTour` (`tours/list.js`), any other one a composable of its own in `src/composables/tours/`.
- **Steps point at `data-tour="..."` attributes.** Move them along in a redesign: a step whose element is missing is skipped in silence (`tests/unit/composables/tours/markers.spec.js` fails on a lost marker).
- A step with an `instruction` waits for its action (`advanceOn: 'click'` or a reactive `advanceWhen`). The step the action opens sets `waitForElement`. A step without one only shows its element, unless it sets `isInteractive`.
- A tour opens on a centered `intro` step and ends on the help menu (`buildBackStep`).
- The copy lives under `tours.`, in every locale. An instruction takes the label of its button from the key of that button (`t('tours.click', { button: t('assets.create') })`).
- `tests/unit.setup.js` mocks `@/composables/tour` in every spec. The spec of a tour calls `vi.unmock` on it.

### `BaseModal` component

`BaseModal.vue` wraps the modal markup (background, content box, title, slot) and uses `useModal` internally. Prefer using `BaseModal` over reimplementing the modal structure:

```vue
<base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
  <!-- form content goes in the slot -->
  <modal-footer
    :confirm-label="isEditing ? $t('main.save_changes') : $t('shots.create')"
    @confirm="onConfirm"
    @cancel="$emit('cancel')"
  />
</base-modal>
```

### Confirm buttons name the action

The button that validates a modal says what it does, verb then object, never "Confirm", "OK" or "Yes":

- **Creation**: "Create a shot" for a new entity, "Add a milestone" for an item added to an existing set. The key lives in the entity namespace (`shots.create`).
- **Edit**: `main.save_changes`, one label for every form.
- **Deletion**: `DeleteModal` and `HardDeleteModal` say "Delete" by default. Pass `delete-button-text` when the action is something else ("Remove", "Archive").
- **Any other confirmation**: name the action of the question asked ("Archive the guest", "Apply to the production"). A non-destructive one goes in `ConfirmModal`, not in the red `DeleteModal`.

`confirm-label` on `ModalFooter` and `confirm-button-text` on `ConfirmModal` are required props: there is no generic fallback.

## i18n

- `src/locales/en.js` is the **source of truth**. Add the key there, then translate it into **every** `<lang>.json` in the same change: vue-i18n falls back to `en`, so a key missing from a locale renders in English without warning. The JSON files nest their messages under a top-level `default` key. `tests/unit/locales/parity.spec.js` fails on any drift, in either direction. The English overlays have no such spec: after any change to `en.js`, run `node scripts/check-locale-overlays.js` (see the overlays below). POEditor was dropped (2026-05): non-English locales are LLM-translated directly in the JSON files.
- **An `en.js` change that alters what a sentence says is retranslated in every `<lang>.json` in the same commit**, placeholders included (a new or renamed `{name}`). `parity.spec.js` only compares the keys and the plural segments: a locale left alone keeps the old meaning, and nothing warns. A typo, punctuation, or casing fix needs no retranslation.
- Use `$t()` (or `t()` in `<script setup>`), never `$tc()` (removed in vue-i18n 11).
- Pluralization with pipe format (`"studio | studios"`): pass a **named object**, `$t('key', { count })`. Every locale picks between the singular and the plural only (`src/lib/i18n.js`, see below), so keep the **same number of `|` segments as en.js** and don't add a language's extra grammatical plural forms. Where a Russian or Polish noun changes after 2, 5, or 21, the plural segment ends on the number, as a label or in parentheses (`Выбрано файлов: {count}`, `Удалить выбранные задачи ({nbSelectedTasks})`).
- **A number goes inside its message**, as `{count}`, with a plural whenever a noun goes with it: `'{count} file selected | {count} files selected'`. A single form reads "Cast in 1 shots", and a number written next to `$t()` in the template (`{{ n }} {{ $t('key') }}`) leaves no language a way to move it or agree with it (Korean counts `파일 2개`). Some older templates, such as `TaskListNumbers.vue`, still concatenate: don't copy them.
- For animation/VFX domain terms (shot, frame, onion skin, edit/montage, …), align translations with Blender's official terminology (`blender/blender-translations` `po/<lang>.po`, or the translated manual at `docs.blender.org/manual/<lang>/`).

```vue
<template>
  <!-- Plural takes an object, never a bare number -->
  {{ $t('main.files_selected', { count: files.length }) }}
</template>

<script setup>
const title = computed(() => t('studios.title'))
</script>
```

### Composition mode

vue-i18n runs in **Composition mode** (`src/lib/i18n.js`, `legacy: false`): the global locale is a ref (`i18n.global.locale.value`), and `$t` reaches templates through the default `globalInjection`. `vite.config.js` compiles out its legacy API and the global registration of `<i18n-t>`, `<i18n-d>`, `<i18n-n>` and `v-t`, all unused. Two calls go wrong without a warning:

- **A `t()` at setup top level does not follow a locale change.** It resolves once, in the language of that moment. Call `t()` inside a `computed` or a handler (template `$t()` is unaffected).
- **A string second argument is a default message, not a locale.** `t('main.cancel', 'fr')` returns "Cancel" to an English user. Pass the locale as an option: `t(key, {}, { locale: 'fr' })`.

To test real translations rather than the global `$t` mock, mount with `mountWithI18n` or `shallowMountWithI18n` from `tests/unit/fixtures/i18n.js`.

### Plural calls

Pass plurals as `{ count }`: that key drives both branch selection and `{count}` interpolation, so the object form is right whether or not the message embeds the number (vue-i18n 9 ignored a bare number, so older code never relies on `$t(key, 3)`).

```js
$t('studios.number', { count: 5 }) // "studios", message has no {count}
$t('logs.nb_events', { count: 5 }) // "5 events listed"
```

`count` must be a **number**: `{ count: '5' }` renders the singular. An integer count is singular at 1 only, so 0 goes plural, in every locale. A decimal count follows the grammar of its language through `Intl.PluralRules`: "0.5 days" in English, but "0,5 jour" and "1,5 jour" in French. vue-i18n 11 alone makes every decimal plural: `src/lib/i18n.js` registers this rule for every locale, a locale added to `src/locales/index.js` included.

### Production-type terminology overlays

`en.js` is the English source of truth. Two **partial overlays** are merged on top of it for specific production types:

- `en_nft.js` (NFT productions): remaps the *shot* concept to **NFT** (`shot/shots/Shot/Shots → NFT/NFTs`). Sequence, episode, asset and edit are unchanged.
- `en_video-game.js` (video-game productions): `shot → map`, `sequence → level`, `episode → chapter` (asset and edit unchanged).

Rules:

- These files contain **only** the keys whose wording differs from `en.js`: never copy a key whose value is identical to the base.
- Key names must **mirror `en.js` exactly**. When a key is renamed in `en.js` (e.g. `creation_explaination → creation_explanation`), rename it in the overlays too: a stale key becomes a dead override and the new base key then leaks untranslated vocabulary (English "shot" showing in an NFT/map UI).
- **Every change to `en.js` or to an overlay ends with `node scripts/check-locale-overlays.js`**, rerun until it prints nothing. It lists the keys the remap changes (a shot / sequence / episode word, or a code such as `SH01`) with no override, the dead and identical overrides, and the overrides that no longer read like `en.js` once remapped, each with the expected value: a new key needs its overrides, and a copy edit of an `en.js` sentence goes to its overrides, in the same commit. Its remap table and its list of deliberate wordings are the reference.
- Only English has these overlays. The other locales (`fr.json`, …) translate `en.js` and have no production-type variant.

## CSS / SCSS

### Scoped styles

All component styles are `<style lang="scss" scoped>`.

### Dark mode

Use CSS custom properties for theme-aware values, not hardcoded colors:

```scss
// Good
background: var(--background);
color: var(--text);
border-color: var(--border);

// Avoid
background: $white;    // breaks dark mode
background: #ffffff;   // breaks dark mode
```

SCSS variables (`$red`, `$green`, `$dark-grey-light`, etc.) are fine for non-theme values like accents and are defined in `src/variables.scss`. For colors that must differ between light/dark, always use `var(--*)`.

Define a new custom property in `src/styles/theme.scss` (light value on `:root`, dark one under `.dark`), never in `src/variables.scss`: Vite injects that file into every style block, so a CSS rule there ships once per component (`tests/unit/variables.spec.js` fails on one).

### Design scales

Sizes, spacings and motion come from shared scales, defined as custom properties in `src/styles/theme.scss`. Use a step of the scale, never a value written by hand:

| Property | Tokens | Notes |
|----------|--------|-------|
| `font-size` | `--font-size-3xs` to `--font-size-3xl` (10, 11, 12, 13, 14, 16, 20, 28, 42px) | `--font-size-md` is the body text. |
| `font-weight` | `400`, `500`, `600` | As numbers, not `normal` or `bold`. `700` is kept for the name of a table row. |
| `margin`, `padding`, `gap` | `--space-1` to `--space-14` (`--space-N` is N times 4px) | No `em` or `rem`: they follow the font size of the element, and a class that changes it (`.is-medium`) moves the layout. A negative step is `calc(var(--space-2) * -1)`. A `px` value stays for a retouch under 3px or an exact fit with a measured size. |
| `border-radius` | `--radius-xs`, `-sm`, `-md`, `-lg`, `-pill` | `0` and `50%` are fine. |
| `box-shadow` | `--shadow-sm` (a control), `--shadow-md` (a menu, a card), `--shadow-lg` (a modal) | |
| `transition` | `--duration-fast` (a hover, a press), `--duration-slow` (a panel that moves) | Name the properties: `transition: color var(--duration-fast) ease`, never `transition: all`. |
| `z-index` | `$z-sticky`, `$z-mask`, `$z-topbar`, `$z-sidebar`, `$z-dropdown`, `$z-popover`, `$z-modal`, `$z-over-modal`, `$z-tooltip` (`src/variables.scss`) | For a layer of the page. A stacking order local to a component (a player, the schedule, a list cell) stays a number. |
| Icon and its label | `--icon-gap` (8px) | In buttons, menus and dropdowns. |
| Height of a header control | `--control-height` (42px) | A select, a field or a button of a page header. |
| State colors | `--danger`, `--success`, `--warning`, `--info` | Dark enough for a text, in both themes. `--text-selected` is the brand accent: a selected item, the current page, the focus ring. |

- **Text colors**: `--text` for the content, `--text-alt` for secondary text (dates, subtitles, hints), `--text-placeholder` for placeholders. No `$grey` or hex grey on text: it reads on one theme only.
- **Icons**: Lucide icons get a constant 1.5px line from `src/main.js`. Pass no `stroke-width`, except on a dense icon that reads heavy. `KitsuIcon` is a mask over `currentColor`: color it through the text color of its parent.
- **Center an icon in a control with flex or `top: 50%`**, not with an offset computed from the font size (`.control.has-icon .icon` in `src/styles/app.scss`).
- **No entrance animation on what a click opens** (modals, menus, dropdown lists): it opens at once. Transitions are for hover, focus and state changes.
- **Keep the focus ring**: no `outline: none` on a control without a visible replacement.
- **Avatars without a picture** go through `PeopleAvatar`, which sizes the initials from the avatar. Colors come from `fromString` in `src/lib/colors.js`, which keeps white initials readable.
- **Lists show their state through `TableInfo`**: loading skeletons, error, and the "no results" line with `:is-empty="!entries.length"`.
- **Labels are in sentence case** ("Task types", not "Task Types"), in `en.js` and every locale. Names, acronyms, keyboard keys and units keep their capital. Don't capitalize a label with `text-transform`.

### Datatable pattern

Tables use `.data-list > .datatable-wrapper > table.datatable`. The wrapper handles `overflow: auto` and `border-radius` globally from `src/styles/app.scss`.

Beware: global `.datatable-row` styles in `src/styles/app.scss` paint backgrounds on `td` directly, so mobile overrides need `!important` at the `td` level.

### Responsive

Desktop-first approach. The primary users are on large screens; tablet (768px-1024px) is the secondary target for production managers on the studio floor; mobile is occasional.

Breakpoints used in the project:

- `768px`: primary mobile/tablet breakpoint
- `1000px`: secondary desktop breakpoint

**Mobile (≤768px) is read-only and card-based:**

1. **Read-only**: hide all editing affordances, that is page-header action buttons (new, export), in-row edit/delete actions and any "click to edit" hint. Keep detail navigation (router-links on names).
2. **Cards over rows**: render list entries as cards, not table rows, via pure CSS (table + `display: block` overrides on `tr`/`td`, hidden `<thead>`, badges for compact attributes). Don't duplicate markup with a separate mobile view.

Apply with a `@media (max-width: 768px)` block: `:deep()` on the page header and `:deep(.actions) { display: none }` on rows, then flip the table to a flex card layout.

## Store (Vuex)

Store modules are in `src/store/modules/`. API client functions are in `src/store/api/`.

Pattern:

- API module exports functions that call `client.pget/ppost/pput/pdel`
- Store actions call the API, then commit mutations
- Mutations update state and maintain caches (often a `Map` outside reactive state)
- Use `sortByName()` from `@/lib/sorting` after loading collections

When editing/adding items, re-sort the list to maintain order (some mutations miss this).

### Getters over the module cache

Big lists and maps live in a module-level `cache` object, out of the reactive state. Vuex wraps every getter in a `computed`, and a getter that reads only `cache` depends on nothing that ever changes: it runs once per tab and keeps its first value.

- A getter over `cache` also reads a reactive value of the state that changes with that data (`readPeople` in `people.js` reads `personMapVersion`), and returns a new value when the data changes. One that hands back the same `Map` object notifies no `computed`.
- A `computed` over such a `Map` freezes the same way: read the `Map` in an event handler instead (`onSearchTyped` in `Edits.vue`).
- Mutate a cached `Map` in place (`clear()`, then `set()`), never reassign it: consumers keep the instance of their first read.
- Test such a getter with a real `createStore` and a `computed` over it: a mutation-only test passes on a frozen getter.

### No direct `fetch` from components

Components must never call `fetch()` (or any HTTP client) directly. All network calls go through:

1. an API method in `src/store/api/<entity>.js` using the shared `client.*` helpers (`pget`, `ppost`, `pput`, `pdel`),
2. a Vuex action in `src/store/modules/<entity>.js` that wraps it and commits the resulting mutations.

This keeps auth/error handling, retries and store updates centralized. If you find yourself reaching for `fetch` in a `.vue` file, add the missing API method and action instead.

## Testing

- Test files go in `tests/unit/` with `.spec.js` extension
- Framework: Vitest with jsdom
- Run: `npm run test:unit`
- **Keep the console silent**: a spec must print nothing, even when all its tests pass. Before committing, run `npx vitest related --run --reporter=default <files>` on every file the commit changes or adds: it runs those specs and every spec that imports one of those files. Keep `--reporter=default`: in an agent session Vitest otherwise picks its `minimal` reporter, which hides the console output of passing tests. Fix every `stderr |` or `stdout |` block, and every line jsdom prints outside those blocks (`Not implemented: ...`, `Could not parse CSS stylesheet`, ...). Usual causes:
  - A component mounted without a router: stub the link, `stubs: { RouterLink: RouterLinkStub }`.
  - A fixture missing a required prop or a getter the component reads.
  - An expected error path: `vi.spyOn(console, 'error').mockImplementation(() => {})`, then assert the call.
  - A media method jsdom lacks (`play()`, `pause()`, `load()`): spy on the prototype (`mockResolvedValue()` for `play()`, `mockImplementation(() => {})` for the others), call `vi.restoreAllMocks()` in `afterEach`, and assert the calls the component relies on.
- **Transform cache** (`fsModuleCache`): entries ignore how imports resolve. When an extensionless import starts resolving to another file (module turned into `dir/index.js` or back, new extension, same-named file added), run `npx vitest --clearCache` after committing, pulling, or checking out across that change. Symptom: a missing module on an unchanged import. In that change and in its revert, delete the old path and set `VITEST_CACHE_VERSION` in `.github/workflows/ci.yml` to a unique value (date and module).
- **Use jsdom only when a spec needs the DOM**: its setup is the largest share of suite time. A spec that mounts nothing and never touches `document`/`window` starts with `// @vitest-environment node` on line 1. Test a `ref`/`computed`/`watch`-only composable inside an `effectScope()`, not a mounted host.
  - Node 22 and 24 lack DOM globals Node 26 has, such as `Storage`: a node spec can pass on Node 26 (locally or on the `current` CI job), then fail on 22 and 24. `localStorage`/`sessionStorage` are plain objects from `tests/storage.setup.js`: spy on the global, never on `Storage.prototype`. Stub any other DOM global on `globalThis`.
  - Vitest matches the pragma anywhere in the file: never quote it elsewhere in a spec.
- **A mounted component lives for one test**: `tests/unit.setup.js` unmounts what a test leaves mounted, after the `afterEach` hooks of its spec. Mount in the test or in `beforeEach`, never in `beforeAll`, and call `unmount()` only to test what it does. A spec that calls `enableAutoUnmount` fails: Vue Test Utils takes one call.
- **No real-timer waits**: a spec that sleeps through a debounce pays it in every test. Fake `setTimeout`/`clearTimeout` and advance the clock (`waitForLoad` in `tests/unit/pages/productionschedule.spec.js`).
- **The suite has its own clock**: `tests/clock.setup.js` starts every spec file on November 14, 2029 at 23:30 UTC, already the next day in Paris. A spec that needs a future date or a given day sets its own time, at a local hour (`vi.setSystemTime(new Date(2026, 0, 5, 12))`), and gives the clock back in `afterEach` (`vi.useRealTimers()`). Each test job of the CI has its own time zone and start date (`.github/workflows/ci.yml`): when a test is red there and green locally, run it with the `TZ` and the `TEST_NOW` of its job (`TZ=America/Los_Angeles TEST_NOW=2029-01-01T07:30:00Z npx vitest run <file>`), then with its Node version.
- **Stub async children explicitly**: the default stub of `shallowMount` imports a `defineAsyncComponent` child to stub its resolved form, and an import still running when the spec file ends fails the run (`EnvironmentTeardownError`, seen under coverage). Pass an explicit stub (`TaskInfo` in `tests/unit/players/previewplayer.spec.js`).
- A green unit test is NOT proof a UI/player bug is fixed: reproduce against the running dev app (localhost:8080) before claiming success.
- **Strict Red/Green TDD Cycle:** To prevent shallow or fake tests, you must write the test or assertion first, run `npx vitest run <file>` to verify that it **fails (Red)**, write the minimal code to make it **pass (Green)**, and then refactor. Never mock internal module logic that can be tested through public component interfaces.

## Migration status

The Composition API migration is done: every component uses `<script setup>`, and no mixin is left.

Vue/Vuex/vue-router stay **deliberately pinned** to their current majors until the Vuex → Pinia migration, the next step. Do not propose major upgrades (Pinia, router majors) as fixes, and don't frame the pins as tech debt.

## PR body format

```markdown
**Problem**
- Concise bullet per issue

**Solution**
- Concise bullet per fix
```

Bold headers, no `## Problems` / `## Solutions` sections (harmonized across cgwire repos 2026-07). Bullets short and factual; no `🤖 Generated with` footer.

## Key dependencies

- **fabric.js** v7 (official npm package): annotation canvas, wrapped by `src/composables/players/annotation.js` and `src/components/players/annotations/AnnotationCanvas.vue`
- **fabricjs-psbrush** (cgwire fork): pressure-sensitive brush on top of fabric
- **socket.io-client**: real-time events, through the `$socket` global property that `src/main.js` sets
- **moment / moment-timezone**: date handling (used throughout schedule and timesheet components)
- **vue-multiselect**: people/entity selection dropdowns

## AI features

Kitsu integrates AI **without forcing**: no dedicated AI styling, opt-in activation (disabled by default on self-hosted), no anthropomorphization, full transparency on models and data flows, and features only built for validated studio pain points. Check every AI feature against these rules before adding or reviewing it.
