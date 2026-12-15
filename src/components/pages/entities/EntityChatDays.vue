<template>
  <div class="messages" ref="messages-wrapper">
    <div class="day-messages" :key="day.title" v-for="day in messageList">
      <div class="day-title">
        <span>
          {{ day.title }}
        </span>
      </div>
      <div
        class="message"
        :key="chatMessage.id"
        v-for="chatMessage in day.messages"
      >
        <people-avatar
          class="message-avatar flexrow-item"
          :person="personMap.get(chatMessage.data.person_id)"
          :size="30"
        />
        <div class="message-content">
          <div class="message-header-wrapper flexrow">
            <div class="message-sender mr05">
              {{ personMap.get(chatMessage.data.person_id)?.name }}
            </div>
            <div class="message-date">
              {{ renderDate(chatMessage.data.created_at) }}
            </div>
          </div>

          <div
            class="message-text"
            :key="'submessage-' + messageText.id"
            v-for="messageText in chatMessage.texts"
          >
            <div
              v-html="
                renderComment(
                  messageText.text,
                  [],
                  [],
                  personMap,
                  departmentMap
                )
              "
            ></div>
            <div class="attachments">
              <img
                class="attachment-thumbnail"
                :key="attachment.id"
                :src="getAttachmentThumbnailPath(attachment)"
                role="button"
                tabindex="0"
                :alt="attachment.name"
                @click="currentAttachment = attachment"
                @keydown.enter.prevent="currentAttachment = attachment"
                v-for="attachment in pictureAttachments(
                  messageText.attachment_files
                )"
              />
              <a
                class="attachment"
                target="_blank"
                :key="attachment.id"
                :href="getDownloadAttachmentPath(attachment)"
                v-for="attachment in fileAttachments(
                  messageText.attachment_files
                )"
              >
                {{ attachment.name }}
              </a>
            </div>
            <div
              class="delete-message-button"
              :title="$t('chats.delete_message_confirm')"
              role="button"
              tabindex="0"
              @click="$emit('delete-message', chatMessage.data.id)"
              @keydown.enter.prevent="
                $emit('delete-message', chatMessage.data.id)
              "
              @keydown.space.prevent="
                $emit('delete-message', chatMessage.data.id)
              "
              v-if="chatMessage.data.person_id === user.id"
            >
              <x-icon :size="12" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <preview-modal
      :active="currentAttachment != null"
      :attachment="currentAttachment"
      @cancel="currentAttachment = null"
    />
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { XIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed, ref, useTemplateRef } from 'vue'
import { useStore } from 'vuex'

import files from '@/lib/files'
import {
  getAttachmentThumbnailPath,
  getDownloadAttachmentPath
} from '@/lib/path'
import { renderComment } from '@/lib/render'
import { formatTimeOfDay, formatVerboseDate, parseDate } from '@/lib/time'

import PreviewModal from '@/components/modals/PreviewModal.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  messages: { type: Array, default: () => [] }
})

defineEmits(['delete-message'])

// State
// --------------------------------------------------------------------------
const messagesWrapperRef = useTemplateRef('messages-wrapper')

const currentAttachment = ref(null)

// Computed
// --------------------------------------------------------------------------
const dateFormat = computed(() => store.getters.dateFormat)
const departmentMap = computed(() => store.getters.departmentMap)
const personMap = computed(() => store.getters.personMap)
const use12HourClock = computed(() => store.getters.use12HourClock)
const user = computed(() => store.getters.user)

// Messages are grouped by day, then consecutive messages of one sender sent
// less than 5 minutes apart share a single header.
const messageList = computed(() => {
  const messages = [...props.messages].sort((a, b) =>
    moment(a.created_at).diff(b.created_at)
  )
  const dayList = []
  let lastMessage = null
  let lastDay = null

  messages.forEach(message => {
    const messageDate = moment(message.created_at).tz(user.value.timezone)
    const date = messageDate.format('YYYY-MM-DD')
    const element = { data: message, texts: [message] }
    if (lastDay?.date !== date) {
      lastDay = {
        title: formatVerboseDate(messageDate, dateFormat.value),
        date,
        messages: [element]
      }
      lastMessage = element
      dayList.push(lastDay)
    } else if (
      message.person_id === lastMessage.data.person_id &&
      moment(message.created_at).diff(lastMessage.data.created_at, 'm') < 5
    ) {
      lastMessage.texts.push(message)
    } else {
      lastMessage = element
      lastDay.messages.push(element)
    }
  })

  return dayList.reverse()
})

// Functions
// --------------------------------------------------------------------------
const renderDate = date =>
  formatTimeOfDay(
    moment(parseDate(date)).tz(user.value.timezone),
    use12HourClock.value
  )

const byName = (a, b) =>
  a.name.localeCompare(b.name, undefined, { numeric: true })

const isPicture = attachment =>
  files.IMG_EXTENSIONS.includes(attachment.extension)

const pictureAttachments = (attachments = []) =>
  attachments.filter(isPicture).sort(byName)

const fileAttachments = (attachments = []) =>
  attachments.filter(attachment => !isPicture(attachment)).sort(byName)

const scrollToBottom = () => {
  messagesWrapperRef.value.scrollTop = messagesWrapperRef.value.offsetHeight
}

defineExpose({ scrollToBottom })
</script>

<style lang="scss" scoped>
.day-messages {
  width: 100%;
}

.day-title {
  border-bottom: 1px solid var(--border-alt);
  margin-top: var(--space-7);
  margin-bottom: var(--space-7);
  position: relative;

  span {
    background: var(--background-alt);
    left: 50%;
    padding: 0 var(--space-4);
    position: absolute;
    top: -10px;
    top: 50%;
    transform: translate(-50%, -50%);
  }
}

.messages {
  align-items: flex-end;
  background-color: var(--background-alt);
  color: var(--text);
  display: flex;
  flex: 1;
  flex-direction: column-reverse;
  overflow: auto;
  padding-bottom: var(--space-4);

  .message {
    align-items: flex-start;
    display: flex;
    background: transparent;
    margin-bottom: var(--space-2);
    width: 100%;

    .message-avatar {
      margin-left: 10px;
      margin-top: 6px;

      &.flexrow-item {
        margin-right: var(--space-1);
      }
    }

    .message-header-wrapper {
      align-items: flex-end;
      display: flex;
      margin-left: var(--space-2);
      margin-top: var(--space-1);

      .message-date {
        font-size: var(--font-size-3xs);
        line-height: 20px;
      }
    }

    .message-sender {
      font-weight: 600;
    }

    .message-content {
      margin-left: var(--space-1);
      width: 100%;
    }

    .attachment-thumbnail {
      border-radius: var(--radius-md);
      cursor: pointer;
      height: 100px;
      margin-right: 5px;
      margin-top: 10px;
      overflow: hidden;
      width: 100px;
    }

    .message-text {
      border-radius: var(--radius-sm);
      margin-right: 10px;
      padding: 0.1em var(--space-2);
      position: relative;

      .delete-message-button {
        cursor: pointer;
        display: none;
        position: absolute;
        right: 5px;
        top: 0;
      }

      &:hover {
        background-color: var(--background-alt);
        .delete-message-button {
          display: block;
        }
      }
    }
  }
}
</style>
