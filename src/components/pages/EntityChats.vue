<template>
  <page-left-side-layout
    class="entity-chats"
    :class="{ 'chat-open': isChatOpen, 'no-chats': hasNoChats }"
  >
    <template #side>
      <div class="chat-column">
        <lines-loading-skeleton
          lead="thumbnail"
          :lines="3"
          v-if="isListLoading"
        />
        <div class="chat-list" v-else>
          <div
            :key="chat.id"
            class="chat-item"
            :class="{ selected: entity?.id === chat.object_id }"
            role="button"
            tabindex="0"
            @click="selectChat(chat)"
            @keydown.enter.prevent="selectChat(chat)"
            v-for="chat in chatList"
          >
            <div class="flexrow">
              <entity-thumbnail
                class="flexrow-item mr1"
                :height="40"
                :empty-height="40"
                :empty-width="60"
                :entity="{
                  id: chat.object_id,
                  preview_file_id: chat.preview_file_id
                }"
              />
              <div class="flexcolumn flexrow-item ml1">
                <div class="chat-item-project-name">
                  {{ getChatProjectName(chat) }}
                </div>
                <div class="chat-item-title">
                  {{ chat.entity_name }}
                </div>
                <div class="chat-item-subtitle">
                  {{ getChatDate(chat) }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #main>
      <div class="selected-entity-chat">
        <button-simple
          class="back-button"
          icon="left"
          :text="$t('main.back')"
          @click="router.push({ query: {} })"
          v-if="chats.length"
        />
        <entity-chat
          ref="entityChat"
          :entity="entity"
          :name="selectedChatName"
        />
      </div>
    </template>
  </page-left-side-layout>
</template>

<script setup>
// Imports
import { useHead } from '@unhead/vue'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useFormat } from '@/composables/format'
import { useIntroTour } from '@/composables/tours/intro'

import PageLeftSideLayout from '@/components/layouts/PageLeftSideLayout.vue'
import EntityChat from '@/components/pages/entities/EntityChat.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'

// Composables
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket
const { formatDate } = useFormat()

// State
// --------------------------------------------------------------------------
const chats = ref([])
const entity = ref(null)
const isListLoading = ref(false)

const entityChatRef = useTemplateRef('entityChat')

const isPhone = Boolean(window.matchMedia?.('(max-width: 768px)').matches)

// Computed
// --------------------------------------------------------------------------
const productionMap = computed(() => store.getters.productionMap)
const user = computed(() => store.getters.user)

// newest message first, chats without any message last; ISO timestamps
// compare fine as strings
const chatList = computed(() =>
  [...chats.value].sort((a, b) => {
    if (!a.last_message) return 1
    if (!b.last_message) return -1
    return (
      b.last_message.localeCompare(a.last_message) ||
      a.entity_name.localeCompare(b.entity_name)
    )
  })
)

// phones show either the list or a chat: the URL tells which, so the
// browser back goes to the list. Without chat, EntityChat explains why.
const hasNoChats = computed(
  () => !isListLoading.value && chats.value.length === 0
)

const isChatOpen = computed(
  () => Boolean(route.query.entity_id) || hasNoChats.value
)

const selectedChatName = computed(
  () =>
    chatList.value.find(chat => chat.object_id === entity.value?.id)
      ?.entity_name
)

// Functions
// --------------------------------------------------------------------------
const selectFirstChat = () => {
  const [chat] = chatList.value
  if (chat) {
    entity.value = { id: chat.object_id }
  }
}

// falls back to the first chat when the query has no (known) entity id
const selectFromQuery = () => {
  const chat = chats.value.find(
    chat => chat.object_id === route.query.entity_id
  )
  if (chat) {
    entity.value = { id: chat.object_id }
  } else {
    selectFirstChat()
  }
}

const selectChat = async chat => {
  entity.value = { id: chat.object_id }
  // the keyboard would cover a phone screen
  if (!isPhone) {
    await nextTick()
    entityChatRef.value.focusMessageBox()
  }
  router.push({ query: { entity_id: chat.object_id } })
}

const getChatProjectName = chat =>
  productionMap.value.get(chat.project_id)?.name

const getChatDate = chat =>
  chat.last_message ? formatDate(chat.last_message) : t('chats.no_message_yet')

const onChatJoined = async eventData => {
  if (
    !chats.value.some(chat => chat.id === eventData.chat_id) &&
    user.value.id === eventData.person_id
  ) {
    chats.value = await store.dispatch('getEntityChats')
  }
}

const onChatLeft = eventData => {
  if (
    chats.value.some(chat => chat.id === eventData.chat_id) &&
    user.value.id === eventData.person_id
  ) {
    chats.value = chats.value.filter(chat => chat.id !== eventData.chat_id)
  }
}

const onChatNewMessage = eventData => {
  const chat = chats.value.find(chat => chat.id === eventData.chat_id)
  if (chat) {
    chat.last_message = eventData.last_message
  }
}

// Watchers
// --------------------------------------------------------------------------
watch(() => route.query.entity_id, selectFromQuery)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  socket.on('chat:joined', onChatJoined)
  socket.on('chat:left', onChatLeft)
  socket.on('chat:new-message', onChatNewMessage)
  isListLoading.value = true
  chats.value = await store.dispatch('getEntityChats')
  selectFromQuery()
  isListLoading.value = false
})

onBeforeUnmount(() => {
  socket.off('chat:joined', onChatJoined)
  socket.off('chat:left', onChatLeft)
  socket.off('chat:new-message', onChatNewMessage)
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('chats.title')} - Kitsu`) })
useIntroTour('entity-chats')
</script>

<style lang="scss" scoped>
.chat-column {
  border: 1px solid var(--border);
  height: 100%;
  overflow-y: auto;
  padding-top: 60px;
}

.selected-entity-chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 100%;
  padding: var(--space-4);
  padding-top: 60px;
}

.back-button {
  display: none;
}

// a tablet gives the list of chats less of its width, and none when empty
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .entity-chats :deep(.left-side-column) {
    max-width: 240px;
    width: 240px;
  }

  .entity-chats.no-chats :deep(.left-side-column) {
    display: none;
  }
}

@media screen and (max-width: 768px) {
  .entity-chats {
    :deep(.left-side-column) {
      max-width: none;
      width: 100%;
    }

    &:not(.chat-open) :deep(.main-column),
    &.chat-open :deep(.left-side-column) {
      display: none;
    }
  }

  .back-button {
    align-self: flex-start;
    display: flex;
    margin-top: var(--space-4);
  }
}

.chat-item {
  border: 2px solid transparent;
  border-bottom: 2px solid var(--border-alt);
  color: var(--text);
  cursor: pointer;
  padding: var(--space-4);

  &:hover {
    border-color: var(--selectable-accent);
  }

  &.selected {
    border-color: var(--background-selected);
  }

  .chat-item-project-name {
    color: var(--text-alt);
    font-size: var(--font-size-3xs);
    font-weight: 600;
    text-transform: uppercase;
  }

  .chat-item-title {
    font-weight: 600;
  }

  .chat-item-subtitle {
    color: var(--text-alt);
    font-size: var(--font-size-2xs);
  }
}
</style>
