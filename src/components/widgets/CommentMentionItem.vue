<template>
  <template v-if="item.isTime"> ⏱️ frame </template>
  <template v-else-if="item.isDepartment">
    <span
      class="mr05"
      :style="{
        background: item.color,
        width: '10px',
        height: '10px',
        'border-radius': '50%',
        'flex-shrink': 0
      }"
    >
      &nbsp;
    </span>
    <span>{{ item.full_name }}</span>
  </template>
  <template v-else-if="item.isTaskType">
    <task-type-name
      :task-type="{
        color: item.color,
        name: item.full_name
      }"
      :is-link="false"
      thin
    />
  </template>
  <template v-else>
    <div class="flexrow">
      <people-avatar
        class="flexrow-item"
        :person="item"
        :size="20"
        :is-lazy="false"
        :is-link="false"
      />
      <span class="flexrow-item">
        {{ item.full_name }}
      </span>
    </div>
  </template>
</template>

<script setup>
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

defineProps({
  item: { type: Object, default: () => ({}) }
})
</script>
