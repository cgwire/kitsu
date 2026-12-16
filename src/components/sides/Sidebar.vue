<template>
  <div class="navbar">
    <aside :class="{ 'hidden-bar': isSidebarHidden, smallfont: isLongLocale }">
      <div>
        <router-link class="home-link" to="/" @click="toggleSidebar()">
          <div
            class="company-logo has-text-centered"
            :title="organisation.name"
          >
            <img
              :src="organisationLogoPath"
              :alt="organisation.name"
              v-if="organisation.has_avatar"
            />
            <img
              src="../../assets/kitsu-text-dark.svg"
              width="180"
              alt="Kitsu"
              v-else-if="isDarkTheme"
            />
            <img
              src="../../assets/kitsu-text.svg"
              width="180"
              alt="Kitsu"
              v-else
            />
          </div>
        </router-link>

        <section>
          <div v-if="!isCurrentUserClient">
            <h2>{{ $t('main.workspace') }}</h2>

            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'todos' }">
                <clipboard-check-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('tasks.my_tasks') }}
              </router-link>
            </p>
            <p
              @click="toggleSidebar()"
              v-if="isCurrentUserSupervisor || isCurrentUserManager"
            >
              <router-link :to="{ name: 'checks' }">
                <check-circle-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('tasks.my_checks') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'entity-chats' }">
                <message-square-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('chats.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'open-productions' }">
                <kitsu-icon class="nav-icon" name="my-productions" />
                {{ $t('productions.open_productions') }}
              </router-link>
            </p>
          </div>

          <div v-if="!isCurrentUserClient && !isCurrentUserVendor">
            <h2>{{ $t('main.studio') }}</h2>

            <p @click="toggleSidebar()" v-if="isCurrentUserAdmin">
              <router-link :to="{ name: 'productions' }">
                <square-play-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('productions.title') }}
              </router-link>
            </p>

            <p @click="toggleSidebar()" v-if="isCurrentUserAdmin">
              <router-link :to="{ name: 'people' }">
                <users-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('people.title') }}
              </router-link>
            </p>

            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'timesheets' }">
                <file-clock-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('timesheets.title') }}
              </router-link>
            </p>

            <p @click="toggleSidebar()" v-if="isCurrentUserAdmin">
              <router-link :to="{ name: 'main-schedule' }">
                <calendar-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('schedule.title_main') }}
              </router-link>
            </p>

            <p @click="toggleSidebar()" v-if="canOpenTeamSchedule">
              <router-link :to="{ name: 'team-schedule' }">
                <kitsu-icon class="nav-icon" name="team-schedule" />
                {{ $t('team_schedule.title_main') }}
              </router-link>
            </p>
            <p
              @click="toggleSidebar()"
              v-if="isCurrentUserSupervisor || isCurrentUserManager"
            >
              <router-link :to="{ name: 'all-tasks' }">
                <check-square-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('tasks.all_tasks') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()" v-if="isStudioManager">
              <router-link :to="{ name: 'newsfeed' }">
                <kitsu-icon class="nav-icon" name="newsFeed" />
                {{ $t('news.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()" v-if="mainConfig.indexer_configured">
              <router-link :to="{ name: 'entity-search' }">
                <kitsu-icon class="nav-icon" name="search" />
                {{ $t('search.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'asset-library' }">
                <boxes-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('library.asset_library') }}
              </router-link>
            </p>
          </div>
          <div v-for="plugin in studioPlugins" :key="plugin.id">
            <p @click="toggleSidebar()">
              <router-link
                :to="{
                  name: 'plugin',
                  params: { plugin_id: plugin.plugin_id }
                }"
              >
                <icon
                  class="nav-icon"
                  :name="plugin.icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ plugin.name }}
              </router-link>
            </p>
          </div>

          <div v-if="isCurrentUserAdmin">
            <h2>{{ $t('main.admin') }}</h2>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'departments' }">
                <network-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('departments.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'studios' }">
                <building-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('studios.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'task-types' }">
                <kitsu-icon class="nav-icon" name="task-types" />
                {{ $t('task_types.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'task-status' }">
                <kitsu-icon class="nav-icon" name="task-status" />
                {{ $t('task_status.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'asset-types' }">
                <boxes-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('asset_types.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'salary-scale' }">
                <rows-4-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('budget.salary_scale_title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'software-licenses' }">
                <egg-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('software_licenses.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'hardware-items' }">
                <computer-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('hardware_items.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'custom-actions' }">
                <sliders-vertical-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('custom_actions.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'status-automations' }">
                <kitsu-icon class="nav-icon" name="automations" />
                {{ $t('status_automations.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'project-templates' }">
                <layers-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('project_templates.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'backgrounds' }">
                <globe-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('backgrounds.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'bots' }">
                <bot-icon class="nav-icon" :size="20" :stroke-width="1.5" />
                {{ $t('bots.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'closures' }">
                <calendar-off-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('closures.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'settings' }">
                <settings-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('settings.title') }}
              </router-link>
            </p>
            <p @click="toggleSidebar()">
              <router-link :to="{ name: 'logs' }">
                <file-code-icon
                  class="nav-icon"
                  :size="20"
                  :stroke-width="1.5"
                />
                {{ $t('logs.title') }}
              </router-link>
            </p>
          </div>
        </section>
      </div>
    </aside>
    <div
      id="c-mask"
      @click="toggleSidebar()"
      :class="{ 'is-active': !isSidebarHidden }"
    ></div>
  </div>
</template>

<script setup>
import {
  BotIcon,
  BoxesIcon,
  BuildingIcon,
  CalendarIcon,
  CalendarOffIcon,
  CheckCircleIcon,
  CheckSquareIcon,
  ClipboardCheckIcon,
  ComputerIcon,
  EggIcon,
  FileClockIcon,
  FileCodeIcon,
  GlobeIcon,
  LayersIcon,
  MessageSquareIcon,
  NetworkIcon,
  Rows4Icon,
  SettingsIcon,
  SlidersVerticalIcon,
  SquarePlayIcon,
  UsersIcon
} from '@lucide/vue'
import { computed, defineAsyncComponent } from 'vue'
import { useStore } from 'vuex'

import { localeCode } from '@/lib/lang'

import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

const Icon = defineAsyncComponent(() => import('@/components/widgets/Icon.vue'))

const store = useStore()

// Computed
// --------------------------------------------------------------------------

// The team schedule spans the productions: the link follows the rule of its
// route, not the role held on the production shown.
const canOpenTeamSchedule = computed(() => store.getters.canOpenTeamSchedule)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserSupervisor
)
const isCurrentUserVendor = computed(() => store.getters.isCurrentUserVendor)
const isDarkTheme = computed(() => store.getters.isDarkTheme)
// The studio feed follows the global role, as its route does, not the role
// held on the production shown.
const isStudioManager = computed(() =>
  ['admin', 'manager'].includes(store.getters.user?.role)
)
const isSidebarHidden = computed(() => store.getters.isSidebarHidden)
const mainConfig = computed(() => store.getters.mainConfig)
const organisation = computed(() => store.getters.organisation)
const organisationLogoPath = computed(() => store.getters.organisationLogoPath)
const studioPlugins = computed(() => store.getters.studioPlugins)

const isLongLocale = computed(() => ['fr', 'ja'].includes(localeCode.value))

// Functions
// --------------------------------------------------------------------------

const toggleSidebar = () => store.dispatch('toggleSidebar')
</script>

<style lang="scss" scoped>
.dark aside {
  background-color: #22232a;
  color: $white-grey;

  a {
    color: $white-grey;
  }

  p a.router-link-active {
    color: $white;
  }
}

aside {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  // As wide as its longest label, to keep each one on a line in every
  // language: 404px in Russian. A phone wraps them instead.
  max-width: min(440px, calc(100vw - var(--space-10)));
  min-width: 230px;
  width: max-content;
  background-color: white;
  padding: 15px;
  overflow-y: auto;
  z-index: $z-sidebar;
  box-shadow: var(--shadow-md);
  transition: transform var(--duration-slow) ease;

  h2 {
    border: 0;
    text-transform: uppercase;
    font-size: 1em;
    color: var(--text-alt);
  }
}

// out of sight whatever its width, its shadow too
aside.hidden-bar {
  transform: translateX(calc(-100% - var(--space-5)));
}

aside p a {
  align-items: center;
  border-radius: var(--radius-sm);
  color: $grey-strong;
  display: flex;
  font-size: var(--font-size-xl);
  font-weight: 400;
  // Fills its paragraph, for the background of the current page to cover
  // the one the paragraph takes on hover.
  margin-left: calc(var(--space-1) * -1);
  padding-left: var(--space-1);

  &.router-link-active {
    background: var(--background-selectable);
    color: $dark-purple;
  }

  svg {
    margin-right: var(--space-3);
  }
}

aside section {
  margin-bottom: var(--space-7);
}

.company-logo {
  margin: 0 auto;
  width: 200px;
  img {
    border-radius: var(--radius-sm);
  }
}

#c-mask {
  position: fixed;
  z-index: $z-topbar;
  top: 0;
  left: 0;
  overflow: hidden;
  width: 0;
  height: 0;
  background-color: #000;
  opacity: 0;
}

#c-mask.is-active {
  width: 100%;
  height: 100%;
}

h2 {
  margin-top: var(--space-10);
  margin-bottom: var(--space-2);
}

p {
  padding-left: var(--space-1);
}

p:hover {
  cursor: pointer;
  background: var(--background-hover);
  border-radius: var(--radius-sm);
  transform: scale(1.05);
  transition: var(--duration-fast) ease transform;
}

.nav-icon {
  height: 20px;
  margin-left: 0;
  margin-right: var(--space-2);
  width: 20px;
}

.smallfont p {
  font-size: var(--font-size-xs);
}

@media screen and (max-width: 768px) {
  .company-logo {
    width: auto;
  }

  .company-logo img {
    max-width: 100%;
    margin: 0;
  }

  .home-link {
    display: flex;
    flex-direction: row;
    align-items: center;
  }
}
</style>
