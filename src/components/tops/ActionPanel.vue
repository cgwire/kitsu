<template>
  <div>
    <div class="action-topbar unselectable">
      <div class="menu flexrow">
        <div
          class="menu-item status-item"
          :class="{
            active: selectedBar === 'change-status'
          }"
          :title="$t('menu.change_status')"
          role="button"
          tabindex="0"
          @click="selectBar('change-status')"
          @keydown.enter.prevent="selectBar('change-status')"
          @keydown.space.prevent="selectBar('change-status')"
          v-if="availableBars.has('change-status')"
        >
          {{ $t('main.status') }}
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'assignation'
          }"
          :title="$t('menu.assign_tasks')"
          role="button"
          tabindex="0"
          @click="selectBar('assignation')"
          @keydown.enter.prevent="selectBar('assignation')"
          @keydown.space.prevent="selectBar('assignation')"
          v-if="availableBars.has('assignation')"
        >
          <user-check-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'priorities'
          }"
          :title="$t('menu.change_priority')"
          v-if="availableBars.has('priorities')"
          role="button"
          tabindex="0"
          @click="selectBar('priorities')"
          @keydown.enter.prevent="selectBar('priorities')"
          @keydown.space.prevent="selectBar('priorities')"
        >
          <alert-circle-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'copy-client-comments'
          }"
          :title="$t('menu.copy_client_comments')"
          v-if="availableBars.has('copy-client-comments')"
          role="button"
          tabindex="0"
          @click="selectBar('copy-client-comments')"
          @keydown.enter.prevent="selectBar('copy-client-comments')"
          @keydown.space.prevent="selectBar('copy-client-comments')"
        >
          <message-square-quote-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'thumbnails'
          }"
          :title="$t('menu.set_thumbnails')"
          v-if="availableBars.has('thumbnails')"
          role="button"
          tabindex="0"
          @click="selectBar('thumbnails')"
          @keydown.enter.prevent="selectBar('thumbnails')"
          @keydown.space.prevent="selectBar('thumbnails')"
        >
          <kitsu-icon
            name="add-thumbnail"
            :active="selectedBar === 'thumbnails'"
            :title="$t('menu.set_thumbnails')"
          />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'edit-concepts'
          }"
          :title="$t('menu.edit_concepts')"
          role="button"
          tabindex="0"
          @click="selectBar('edit-concepts')"
          @keydown.enter.prevent="selectBar('edit-concepts')"
          @keydown.space.prevent="selectBar('edit-concepts')"
          v-if="availableBars.has('edit-concepts')"
        >
          <link-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'move-concepts'
          }"
          :title="$t('concepts.folders.move')"
          role="button"
          tabindex="0"
          @click="selectBar('move-concepts')"
          @keydown.enter.prevent="selectBar('move-concepts')"
          @keydown.space.prevent="selectBar('move-concepts')"
          v-if="availableBars.has('move-concepts')"
        >
          <folder-input-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'playlists'
          }"
          :title="$t('menu.generate_playlist')"
          v-if="availableBars.has('playlists')"
          role="button"
          tabindex="0"
          @click="selectBar('playlists')"
          @keydown.enter.prevent="selectBar('playlists')"
          @keydown.space.prevent="selectBar('playlists')"
        >
          <kitsu-icon
            class="playlist-icon"
            name="playlists"
            :active="selectedBar === 'playlists'"
            :title="$t('menu.generate_playlist')"
          />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'create-tasks'
          }"
          :title="$t('menu.create_tasks')"
          role="button"
          tabindex="0"
          @click="selectBar('create-tasks')"
          @keydown.enter.prevent="selectBar('create-tasks')"
          @keydown.space.prevent="selectBar('create-tasks')"
          v-if="availableBars.has('create-tasks')"
        >
          <check-square-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'delete-assets'
          }"
          :title="$t('menu.delete_assets')"
          role="button"
          tabindex="0"
          @click="selectBar('delete-assets')"
          @keydown.enter.prevent="selectBar('delete-assets')"
          @keydown.space.prevent="selectBar('delete-assets')"
          v-if="availableBars.has('delete-assets')"
        >
          <trash-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'delete-shots'
          }"
          :title="$t('menu.delete_shots')"
          role="button"
          tabindex="0"
          @click="selectBar('delete-shots')"
          @keydown.enter.prevent="selectBar('delete-shots')"
          @keydown.space.prevent="selectBar('delete-shots')"
          v-if="availableBars.has('delete-shots')"
        >
          <trash-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'delete-edits'
          }"
          :title="$t('menu.delete_edits')"
          role="button"
          tabindex="0"
          @click="selectBar('delete-edits')"
          @keydown.enter.prevent="selectBar('delete-edits')"
          @keydown.space.prevent="selectBar('delete-edits')"
          v-if="availableBars.has('delete-edits')"
        >
          <trash-icon />
        </div>

        <div
          class="menu-item"
          :class="{
            active: selectedBar === 'delete-concepts'
          }"
          :title="$t('menu.delete_concepts')"
          role="button"
          tabindex="0"
          @click="selectBar('delete-concepts')"
          @keydown.enter.prevent="selectBar('delete-concepts')"
          @keydown.space.prevent="selectBar('delete-concepts')"
          v-if="availableBars.has('delete-concepts')"
        >
          <trash-icon />
        </div>

        <div class="more-actions" v-if="moreActions.length">
          <div
            class="menu-item"
            ref="more-actions-button"
            :class="{ active: isMoreActionSelected }"
            :title="$t('menu.more_actions')"
            role="combobox"
            tabindex="0"
            aria-haspopup="listbox"
            :aria-expanded="isMoreActionsOpen"
            :aria-activedescendant="
              moreActionIndex > -1 ? moreActionId(moreActionIndex) : undefined
            "
            @click="toggleMoreActions"
            @keydown="onMoreActionsKeydown"
          >
            <ellipsis-icon />
          </div>
          <div
            class="more-actions-list"
            ref="more-actions-list"
            role="listbox"
            :style="moreActionsPosition"
            v-if="isMoreActionsOpen"
          >
            <div
              :id="moreActionId(index)"
              :key="action.bar"
              class="more-action flexrow"
              :class="{
                active: selectedBar === action.bar,
                focused: index === moreActionIndex
              }"
              role="option"
              :aria-selected="selectedBar === action.bar"
              @click="selectMoreAction(action)"
              v-for="(action, index) in moreActions"
            >
              <component :is="action.icon" :size="16" class="flexrow-item" />
              <span class="flexrow-item">{{ action.label }}</span>
            </div>
          </div>
          <div
            class="c-mask"
            :class="{ 'is-active': isMoreActionsOpen }"
            @click="toggleMoreActions"
          ></div>
        </div>

        <div class="filler"></div>

        <div
          class="menu-item"
          :title="$t('main.csv.export_file')"
          role="button"
          tabindex="0"
          @click="$emit('export-task')"
          @keydown.enter.prevent="$emit('export-task')"
          @keydown.space.prevent="$emit('export-task')"
          v-if="
            isTaskSelection &&
            !isEntitySelection &&
            nbSelectedTasks === 1 &&
            !isCurrentUserClient
          "
        >
          <file-down-icon />
        </div>

        <div
          class="menu-item clear-selection"
          :title="$t('main.clear_selection')"
          role="button"
          tabindex="0"
          @click="clearSelection"
          @keydown.enter.prevent="clearSelection"
          @keydown.space.prevent="clearSelection"
        >
          <x-icon />
        </div>
      </div>

      <div class="flexrow action-bar" v-if="selectedBar">
        <div class="flexcolumn is-wide" v-if="selectedBar === 'change-status'">
          <div class="flexrow mb05">
            <div class="flexrow-item change-status-item">
              <combobox-status
                :placeholder="$t('tasks.select_status')"
                :production-id="statusOrderProductionId"
                :with-margin="false"
                :task-status-list="availableTaskStatuses"
                v-model="taskStatusId"
              />
            </div>
            <div class="flexrow-item is-wide">
              <at-ta
                ref="comment-suggestions"
                :ats="['#', '@']"
                :members="mentionMembers"
                name-key="full_name"
                :filter-match="atOptionsFilter"
                @update:value="onAtTextChanged"
              >
                <template #item="{ item }">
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
                <textarea
                  class="comment-text input w100"
                  type="text"
                  :placeholder="$t('comments.add_comment')"
                  @keydown.enter="onCommentEnter"
                  v-model="statusComment"
                />
              </at-ta>
            </div>
          </div>

          <div class="flexrow-item is-wide">
            <button
              class="button confirm-button is-wide"
              :class="{
                'is-disabled': !isStatusChangeReady,
                'is-loading': loading.changeStatus
              }"
              :aria-disabled="!isStatusChangeReady"
              @click="confirmTaskStatusChange"
            >
              {{ statusChangeLabel }}
            </button>
          </div>
          <p
            class="is-danger has-text-centered mt05"
            v-if="errors.changeStatus"
          >
            {{
              $t('tasks.change_task_status_error', { count: nbSelectedTasks })
            }}
          </p>
        </div>

        <div
          class="flexcolumn flexrow-item is-wide"
          v-if="selectedBar === 'assignation'"
        >
          <div
            class="mb05"
            v-if="isCurrentUserManager || isCurrentUserSupervisor"
          >
            <people-field
              class="is-wide assignation-field"
              ref="assignation-field"
              :people="currentTeam"
              :placeholder="$t('tasks.assign_explanation')"
              wide
              v-model="person"
            />
          </div>
          <div
            class="flexrow-item assignation-status"
            :id="assignationStatusId"
            role="status"
          >
            <p
              class="mb05 has-text-centered assignation-inactive"
              v-if="isPersonInactive"
            >
              {{ $t('tasks.assign_inactive') }}
            </p>
          </div>

          <div class="flexrow-item mt1 mb1" v-if="loading.assignation">
            <spinner :size="20" class="spinner" />
          </div>
          <div class="flexrow-item is-wide" v-if="!loading.assignation">
            <button
              class="button confirm-button is-wide"
              :class="{ 'is-disabled': !person || isPersonInactive }"
              :aria-disabled="!person || isPersonInactive"
              :aria-describedby="
                isPersonInactive ? assignationStatusId : undefined
              "
              @click="confirmAssign"
            >
              {{
                $t('tasks.assign', { count: nbSelectedTasks, nbSelectedTasks })
              }}
            </button>
          </div>
          <div class="flexrow-item mb05 disclaimer">
            <router-link
              :to="{
                name: 'team',
                params: {
                  production_id: currentProduction.id
                }
              }"
              target="_blank"
            >
              {{ $t('tasks.assignation_disclaimer') }}
            </router-link>
          </div>
          <div
            class="flexrow-item mb05 assignation-error"
            v-if="errors.taskAssignation"
          >
            <p class="is-danger has-text-centered">
              {{ $t('tasks.assignation_error') }}
            </p>
          </div>
          <div
            class="flexrow-item is-wide flexrow"
            v-if="
              !loading.assignation &&
              (isCurrentUserManager || isSupervisorInDepartment)
            "
          >
            <div class="mauto flexrow">
              <button
                class="button is-link clear-assignation-button filler"
                @click="clearAssignation"
              >
                {{ $t('tasks.clear_assignations') }}
              </button>
              {{ $t('main.or') }}
              <button
                class="button is-link clear-assignation-button"
                @click="clearAllAssignations"
              >
                {{ $t('tasks.clear_all_assignations') }}
              </button>
            </div>
          </div>
          <div class="flexrow-item" v-if="!isShowAssignations">
            {{ $t('tasks.assignation_warning') }}
          </div>
        </div>

        <div class="flexcolumn filler" v-if="selectedBar === 'priorities'">
          <div class="flexrow-item flexrow priority-combobox mb05">
            <div class="flexrow-item">
              {{ $t('tasks.change_priority_to') }}
            </div>
            <combobox-styled
              class="flexrow-item"
              :aria-label="$t('tasks.change_priority_to')"
              :options="priorityOptions"
              v-model="priority"
            />
          </div>
          <div class="flexrow-item is-wide">
            <button
              class="button confirm-button is-wide"
              :class="{
                'is-loading': loading.changePriority
              }"
              @click="confirmPriorityChange"
            >
              {{
                $t('tasks.change_priority', {
                  count: nbSelectedTasks,
                  nbSelectedTasks
                })
              }}
            </button>
          </div>
        </div>

        <div
          class="flexcolumn is-wide copy-client-comments"
          v-if="selectedBar === 'copy-client-comments'"
        >
          <div class="flexrow-item prefix-field mb05">
            <input
              class="comment-text input"
              type="text"
              :placeholder="$t('tasks.copy_client_comments_prefix')"
              v-model="clientCommentsPrefix"
            />
          </div>
          <div class="flexrow-item is-wide">
            <button
              class="button confirm-button is-wide"
              :class="{
                'is-loading': loading.copyClientComments
              }"
              @click="confirmClientCommentsCopy"
            >
              {{
                $t('tasks.copy_client_comments', {
                  count: nbSelectedTasks,
                  nbSelectedTasks
                })
              }}
            </button>
          </div>
          <p class="result mt05" v-if="clientCommentsCopy">
            {{ $t('tasks.client_comments_copied', clientCommentsCopy) }}
          </p>
          <p
            class="is-danger has-text-centered mt05"
            v-if="errors.copyClientComments"
          >
            {{ $t('tasks.copy_client_comments_error') }}
          </p>
        </div>

        <div class="flexcolumn is-wide" v-if="selectedBar === 'create-tasks'">
          <button
            class="button confirm-button is-wide"
            :class="{
              'is-loading': loading.taskCreation
            }"
            @click="confirmTaskCreation"
            v-if="nbSelectedTasks !== 1"
          >
            {{ $t('tasks.create_for_selection') }}
          </button>
          <p
            class="is-danger has-text-centered mt05 task-creation-error"
            role="alert"
            v-if="errors.taskCreation"
          >
            {{ $t(`tasks.create_tasks_${currentEntityType}_failed`) }}
          </p>
        </div>

        <div class="flexrow-item is-wide" v-if="selectedBar === 'thumbnails'">
          <button
            class="button confirm-button is-wide"
            :class="{
              'is-loading': loading.setThumbnails
            }"
            @click="confirmSetThumbnailsFromTasks"
            v-if="nbSelectedTasks > 1"
          >
            {{
              $t('tasks.set_thumbnails_from_tasks', {
                count: nbSelectedTasks,
                nbSelectedTasks
              })
            }}
          </button>
          <div v-else>
            <button
              class="button confirm-button is-wide"
              :class="{
                'is-loading':
                  loading.setThumbnails || isSetFrameThumbnailLoading
              }"
              @click="confirmSetThumbnailsFromTasks"
            >
              {{ $t('tasks.set_preview') }}
            </button>
            <toggle-button
              class="current-frame-toggle"
              :label="$t('tasks.use_current_frame')"
              v-model="isUseCurrentFrame"
              v-if="isMoviePreview"
            />
          </div>
        </div>

        <div class="flexcolumn filler" v-if="selectedBar === 'subscribe'">
          <div v-if="loading.tasksSubscription">
            <div class="flexrow-item">
              <spinner :size="20" class="spinner" />
            </div>
            <div class="flexrow-item">&nbsp;</div>
          </div>

          <div class="flexrow-item is-wide" v-if="!loading.tasksSubscription">
            <button
              class="button confirm-button is-wide"
              @click="confirmTasksSubscription"
            >
              {{
                $t('tasks.subscribe_to_tasks', {
                  count: nbSelectedTasks,
                  nbSelectedTasks
                })
              }}
            </button>
          </div>
          <div class="has-text-centered" v-if="!loading.tasksSubscription">
            <button
              class="button is-link filler"
              @click="confirmTasksUnsubscription"
            >
              {{ $t('tasks.unsubscribe_notifications') }}
            </button>
          </div>
        </div>

        <div class="flexrow-item is-wide" v-if="selectedBar === 'playlists'">
          <button
            class="button confirm-button is-wide"
            @click="confirmPlaylistGeneration"
          >
            {{ $t('playlists.create_for_selection') }}
          </button>
        </div>

        <div
          class="flexrow-item is-wide"
          v-if="selectedBar === 'edit-concepts'"
        >
          <h3 class="mb05">{{ $t('concepts.actions.title') }}</h3>
          <ul class="tags mb05">
            <li v-if="!conceptLinkedEntities.length">
              <em>{{ $t('concepts.actions.empty') }}</em>
            </li>
            <template v-else>
              <li
                :key="entity.id"
                class="tag"
                role="button"
                tabindex="0"
                :title="$t('concepts.actions.remove_link')"
                @click="onRemoveLink(entity)"
                @keydown.enter.prevent="onRemoveLink(entity)"
                @keydown.space.prevent="onRemoveLink(entity)"
                v-for="entity in conceptLinkedEntities"
              >
                {{ getLinkLabel(entity) }}
              </li>
            </template>
          </ul>
        </div>

        <div
          class="flexrow-item is-wide"
          v-if="selectedBar === 'move-concepts'"
        >
          <h3 class="mb05">{{ $t('concepts.folders.move') }}</h3>
          <ul class="concept-folders mb05">
            <li
              :key="folder.id ?? 'none'"
              role="button"
              tabindex="0"
              @click="onMoveConcepts(folder)"
              @keydown.enter.prevent="onMoveConcepts(folder)"
              @keydown.space.prevent="onMoveConcepts(folder)"
              v-for="folder in conceptFolderTargets"
            >
              <concept-folder-tile :name="folder.name" />
            </li>
          </ul>
        </div>

        <div class="flexrow-item is-wide" v-if="selectedBar === 'delete-tasks'">
          <delete-entities
            :error-text="$t('tasks.delete_for_selection_error')"
            :is-loading="loading.taskDeletion"
            :is-error="errors.taskDeletion"
            :require-hard-delete-confirmation="true"
            :hard-delete-lock-text="
              $t('tasks.delete_for_selection_hard_lock_text')
            "
            :hard-delete-text="$t('tasks.delete_for_selection_hard_text')"
            :text="
              $t('tasks.delete_for_selection', {
                count: nbSelectedTasks,
                nbSelectedTasks
              })
            "
            @confirm="confirmTaskDeletion"
          />
        </div>

        <div class="flexcolumn filler" v-if="selectedBar === 'custom-actions'">
          <div class="flexrow-item custom-action-combobox is-wide">
            <combobox-model
              class="is-wide"
              :models="customActions"
              v-model="customAction"
            />
          </div>

          <div class="flexrow mt05">
            <div
              class="flexrow-item is-wide"
              v-if="customAction && !customAction.is_ajax"
            >
              <form target="_blank" method="POST" :action="customAction.url">
                <input
                  type="hidden"
                  id="personid"
                  name="personid"
                  :value="user.id"
                />
                <input
                  type="hidden"
                  id="personemail"
                  name="personemail"
                  :value="user.email"
                />
                <input
                  type="hidden"
                  id="projectid"
                  name="projectid"
                  :value="productionId"
                />
                <input
                  type="hidden"
                  id="currentpath"
                  name="currentpath"
                  :value="currentUrl"
                />
                <input
                  type="hidden"
                  id="currentserver"
                  name="currentserver"
                  :value="currentHost"
                />
                <input
                  type="hidden"
                  id="selection"
                  name="selection"
                  :value="selectedTaskIds"
                />
                <input
                  type="hidden"
                  id="entitytype"
                  name="entitytype"
                  :value="currentEntityType"
                />
                <button class="button is-wide" type="submit">
                  {{
                    $t('custom_actions.run_for_selection', {
                      count: nbSelectedTasks,
                      nbSelectedTasks
                    })
                  }}
                </button>
              </form>
            </div>
            <div class="flexrow-item is-wide" v-else>
              <button class="button is-wide" @click="runCustomAction">
                {{
                  $t('custom_actions.run_for_selection', {
                    count: nbSelectedTasks,
                    nbSelectedTasks
                  })
                }}
              </button>
            </div>
          </div>
        </div>

        <div
          class="flexrow-item is-wide"
          v-if="selectedBar === 'delete-assets'"
        >
          <delete-entities
            :error-text="$t('assets.multiple_delete_error')"
            :is-loading="loading.assetDeletion"
            :is-error="errors.assetDeletion"
            :text="
              $t('assets.delete_for_selection', {
                count: nbSelectedAssets,
                nbSelectedAssets
              })
            "
            :require-hard-delete-confirmation="allAssetsCanceled"
            :hard-delete-lock-text="
              $t('assets.delete_for_selection_hard_lock_text')
            "
            :hard-delete-text="$t('assets.delete_for_selection_hard_text')"
            @confirm="confirmAssetDeletion"
          />
        </div>

        <div class="flexrow-item is-wide" v-if="selectedBar === 'delete-shots'">
          <delete-entities
            :error-text="$t('shots.multiple_delete_error')"
            :is-loading="loading.shotDeletion"
            :is-error="errors.shotDeletion"
            :text="
              $t('shots.delete_for_selection', {
                count: nbSelectedShots,
                nbSelectedShots
              })
            "
            :require-hard-delete-confirmation="allShotsCanceled"
            :hard-delete-lock-text="
              $t('shots.delete_for_selection_hard_lock_text')
            "
            :hard-delete-text="$t('shots.delete_for_selection_hard_text')"
            @confirm="confirmShotDeletion"
          />
        </div>

        <div class="flexrow-item is-wide" v-if="selectedBar === 'delete-edits'">
          <delete-entities
            :error-text="$t('edits.multiple_delete_error')"
            :is-loading="loading.editDeletion"
            :is-error="errors.editDeletion"
            :text="
              $t('edits.delete_for_selection', {
                count: nbSelectedEdits,
                nbSelectedEdits
              })
            "
            :require-hard-delete-confirmation="allEditsCanceled"
            :hard-delete-lock-text="
              $t('edits.delete_for_selection_hard_lock_text')
            "
            :hard-delete-text="$t('edits.delete_for_selection_hard_text')"
            @confirm="confirmEditDeletion"
          />
        </div>

        <div
          class="flexrow-item is-wide"
          v-if="selectedBar === 'delete-concepts'"
        >
          <delete-entities
            :error-text="$t('concepts.multiple_delete_error')"
            :is-loading="loading.conceptDeletion"
            :is-error="errors.conceptDeletion"
            :text="
              $t('concepts.delete_for_selection', {
                count: nbSelectedConcepts,
                nbSelectedConcepts
              })
            "
            :require-hard-delete-confirmation="true"
            :hard-delete-lock-text="
              $t('concepts.delete_for_selection_hard_lock_text')
            "
            :hard-delete-text="$t('concepts.delete_for_selection_hard_text')"
            @confirm="confirmConceptDeletion"
          />
        </div>
      </div>
    </div>

    <div
      class="flexrow-item is-wide pa1"
      v-if="selectedBar === 'edit-concepts'"
    >
      <div class="concept-links">
        <h2 class="subtitle">{{ $t('concepts.add_links') }}</h2>
        <div class="flexrow mb2">
          <search-field
            ref="entity-search-field"
            @change="onEntitySearchChange"
          />
          <button-simple
            class="flexrow-item"
            :title="$t('entities.build_filter.title')"
            icon="funnel"
            @click="modals.buildFilter = true"
          />
        </div>
        <div class="link-list">
          <ul
            class="link-types"
            :key="`link-types-${index}`"
            v-for="(linkGroup, index) in availableLinksByType"
          >
            <li class="link-type">
              <h4 class="subtitle">
                {{ linkGroup.type }}
              </h4>
              <ul class="tags">
                <li
                  class="tag"
                  :key="link.id"
                  role="button"
                  tabindex="0"
                  @click="onSelectLink(link)"
                  @keydown.enter.prevent="onSelectLink(link)"
                  @keydown.space.prevent="onSelectLink(link)"
                  v-for="link in linkGroup.links"
                >
                  {{ link.name }}
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <confirm-modal
      :active="modals.statusChange"
      :confirm-button-text="
        taskStatusId
          ? $t('tasks.change_status_button')
          : $t('tasks.post_comment_button')
      "
      :error-text="
        $t('tasks.change_task_status_error', { count: nbSelectedTasks })
      "
      :is-error="errors.changeStatus"
      :is-loading="loading.changeStatus"
      :text="statusChangeText"
      @cancel="cancelStatusChange"
      @confirm="runTaskStatusChange"
    />

    <build-filter-modal
      :active="modals.buildFilter"
      @confirm="confirmBuildFilter"
      @cancel="modals.buildFilter = false"
      v-if="isCurrentViewConcept"
    />

    <view-playlist-modal
      active
      sort
      :task-ids="selectedTaskIds"
      @cancel="hidePlaylistModal"
      v-if="modals.playlist"
    />
  </div>
</template>

<script setup>
import {
  AlertCircleIcon,
  CheckSquareIcon,
  EllipsisIcon,
  EyeIcon,
  FileDownIcon,
  FolderInputIcon,
  LinkIcon,
  MessageSquareQuoteIcon,
  PlayCircleIcon,
  TrashIcon,
  UserCheckIcon,
  XIcon
} from '@lucide/vue'
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  toRaw,
  useId,
  useTemplateRef,
  watch
} from 'vue'
import AtTa from 'vue-at/dist/vue-at-textarea'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import {
  useAtMentionsMembers,
  useAtSuggestions
} from '@/composables/atMentions'
import { useComboboxKeyboard } from '@/composables/comboboxKeyboard'
import { intersection } from '@/lib/array'
import { logRequestFailure } from '@/lib/errors'
import func from '@/lib/func'
import { isFreeEscape, isSendShortcut } from '@/lib/keyboard'
import { filterTaskStatusesForTask } from '@/lib/productions'
import { replaceTimeWithTimecode } from '@/lib/render'
import { sortByName, sortPeople } from '@/lib/sorting'
import assetsStore from '@/store/modules/assets.js'

import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import DeleteEntities from '@/components/tops/actions/DeleteEntities.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxModel from '@/components/widgets/ComboboxModel.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ConceptFolderTile from '@/components/widgets/ConceptFolderTile.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import Spinner from '@/components/widgets/Spinner.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import ToggleButton from '@/components/widgets/ToggleButton.vue'

// The playlist player weighs more than the rest of the panel, which every
// task panel shows: it loads after the first page (see Main.vue).
const ViewPlaylistModal = defineAsyncComponent(
  () => import('@/components/modals/ViewPlaylistModal.vue')
)

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------

// fps, getFrame, and revision: the preview of the task panel. The frame comes
// through a function, read once @frame is typed: a prop would render the panel
// again at each frame of the player.
const props = defineProps({
  fps: { type: Number, default: 25 },
  getFrame: { type: Function, default: () => 0 },
  isMoviePreview: { type: Boolean, default: false },
  isSetFrameThumbnailLoading: { type: Boolean, default: false },
  productionId: { type: String, default: null },
  revision: { type: Number, default: 1 },
  team: { type: Array, default: () => [] }
})

const emit = defineEmits(['export-task', 'set-frame-thumbnail'])

const CLIENT_COMMENTS_PREFIX_KEY = 'action-panel:client-comments-prefix'

// State
// --------------------------------------------------------------------------

const assignationFieldRef = useTemplateRef('assignation-field')
const commentSuggestionsRef = useTemplateRef('comment-suggestions')
const entitySearchFieldRef = useTemplateRef('entity-search-field')

const assignationStatusId = useId()
const availableTaskStatuses = ref([])
const customAction = ref({})
const customActions = ref([])
const clientCommentsCopy = ref(null)
const clientCommentsPrefix = ref(
  localStorage.getItem(CLIENT_COMMENTS_PREFIX_KEY) || ''
)
const isMoreActionsOpen = ref(false)
const moreActionsPosition = ref({})
const isUseCurrentFrame = ref(false)
const person = ref(null)
const priority = ref('0')
const selectedBar = ref('')
const statusComment = ref('')
const taskStatusId = ref('')

const modals = reactive({
  buildFilter: false,
  playlist: false,
  statusChange: false
})

const loading = reactive({
  assignation: false,
  assetDeletion: false,
  changePriority: false,
  changeStatus: false,
  conceptDeletion: false,
  copyClientComments: false,
  editDeletion: false,
  taskCreation: false,
  taskDeletion: false,
  setThumbnails: false,
  shotDeletion: false,
  tasksSubscription: false
})

const errors = reactive({
  assetDeletion: false,
  changeStatus: false,
  conceptDeletion: false,
  copyClientComments: false,
  editDeletion: false,
  shotDeletion: false,
  taskAssignation: false,
  taskCreation: false,
  taskDeletion: false
})

const currentHost = window.location.host

let linkQueue = Promise.resolve()

// Computed
// --------------------------------------------------------------------------

const assetsByType = computed(() => store.getters.assetsByType)
const conceptFolders = computed(() => store.getters.conceptFolders)
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isShowAssignations = computed(() => store.getters.isShowAssignations)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const nbSelectedValidations = computed(
  () => store.getters.nbSelectedValidations
)
const personMap = computed(() => store.getters.personMap)
const productionMap = computed(() => store.getters.productionMap)
const selectedAssets = computed(() => store.getters.selectedAssets)
const selectedConcepts = computed(() => store.getters.selectedConcepts)
const selectedEdits = computed(() => store.getters.selectedEdits)
const selectedShots = computed(() => store.getters.selectedShots)
const selectedTasks = computed(() => store.getters.selectedTasks)
const selectedValidations = computed(() => store.getters.selectedValidations)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskStatusForCurrentUser = computed(
  () => store.getters.taskStatusForCurrentUser
)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)

// Role gating follows the production of the displayed tasks, not the
// globally selected one: this panel also serves My Tasks, which spans
// productions.
const currentUserProductionRole = computed(() =>
  store.getters.currentUserRoleForProduction(props.productionId)
)

const isCurrentUserManager = computed(
  () =>
    store.getters.isCurrentUserAdmin ||
    currentUserProductionRole.value === 'manager'
)

const isCurrentUserSupervisor = computed(
  () => currentUserProductionRole.value === 'supervisor'
)

const currentUrl = computed(() => route.path)

const isCurrentViewSingleEntity = computed(() =>
  [
    'asset',
    'shot',
    'edit',
    'episode',
    'sequence',
    'episode-asset',
    'episode-shot',
    'episode-edit',
    'episode-sequence'
  ].includes(route.name)
)

const isCurrentViewAsset = computed(
  () => route.path.includes('asset') && !route.params.shot_id
)

const isCurrentViewShot = computed(
  () => route.path.includes('shot') && !route.params.shot_id
)

const isCurrentViewEdit = computed(
  () => route.path.includes('edit') && !route.params.edit_id
)

const isCurrentViewConcept = computed(() => route.path.includes('concept'))

const isCurrentViewTodos = computed(() => route.path.includes('my-tasks'))

const isCurrentViewTaskType = computed(() => route.path.includes('task-type'))

const isCurrentViewAssetShotOrEdit = computed(
  () =>
    isCurrentViewAsset.value ||
    isCurrentViewShot.value ||
    isCurrentViewEdit.value
)

const isCurrentViewEpisode = computed(
  () => !isCurrentViewAssetShotOrEdit.value && route.path.includes('episodes')
)

const isCurrentViewSequence = computed(
  () => !isCurrentViewAssetShotOrEdit.value && route.path.includes('sequences')
)

const isCurrentViewEntity = computed(
  () =>
    isCurrentViewAssetShotOrEdit.value ||
    isCurrentViewSequence.value ||
    isCurrentViewEpisode.value
)

const currentEntityType = computed(() => {
  if (isCurrentViewAsset.value) return 'asset'
  if (isCurrentViewShot.value) return 'shot'
  if (isCurrentViewSequence.value) return 'sequence'
  if (isCurrentViewEdit.value) return 'edit'
  return 'episode'
})

const selectedConceptList = computed(() => [...selectedConcepts.value.values()])

const isConceptPublisher = computed(
  () =>
    selectedConceptList.value.length > 0 &&
    selectedConceptList.value.every(
      concept => concept.created_by === user.value.id
    )
)

// Where the selection can go: out of its folder when a concept sits in
// one, and to every folder that does not already hold it all.
const conceptFolderTargets = computed(() => [
  ...(selectedConceptList.value.some(concept => concept.parent_id)
    ? [{ id: null, name: t('concepts.folders.none') }]
    : []),
  ...conceptFolders.value.filter(folder =>
    selectedConceptList.value.some(concept => concept.parent_id !== folder.id)
  )
])

// The assets at least one selected concept is linked to.
const conceptLinkedEntities = computed(() =>
  [
    ...new Set(
      selectedConceptList.value.flatMap(
        concept => concept.entity_concept_links ?? []
      )
    )
  ]
    .map(id => assetsStore.cache.assetMap.get(id))
    .filter(Boolean)
)

const availableLinksByType = computed(() =>
  assetsByType.value
    .filter(assets => assets.length)
    .map(assets => ({
      type: assets[0].asset_type_name,
      links: assets
        .filter(asset => nbLinkedConcepts(asset) < nbSelectedConcepts.value)
        .map(asset => ({ id: asset.id, name: asset.name }))
    }))
)

const currentTeam = computed(() => {
  const isSupervisorWithDepartments =
    isCurrentUserSupervisor.value && user.value.departments.length > 0
  return props.team.filter(
    member =>
      !member?.is_bot &&
      (!isSupervisorWithDepartments ||
        member.departments.length === 0 ||
        member.departments.some(department =>
          user.value.departments.includes(department)
        ))
  )
})

const priorityOptions = computed(() =>
  ['normal', 'high', 'very_high', 'emergency'].map((name, index) => ({
    label: t(`tasks.priority.${name}`),
    value: String(index)
  }))
)

const isTaskSelection = computed(() => nbSelectedTasks.value > 0)

// The panel shows the task with its comment form: the menu opens no bar by
// itself there. A concept has its actions in the bar only.
const isSingleTask = computed(
  () =>
    nbSelectedTasks.value === 1 &&
    nbSelectedValidations.value === 0 &&
    !isCurrentViewConcept.value
)

const nbSelectedAssets = computed(() => selectedAssets.value.size)
const nbSelectedShots = computed(() => selectedShots.value.size)
const nbSelectedEdits = computed(() => selectedEdits.value.size)
const nbSelectedConcepts = computed(() => selectedConcepts.value.size)

const isEntitySelection = computed(
  () =>
    nbSelectedAssets.value > 0 ||
    nbSelectedShots.value > 0 ||
    nbSelectedEdits.value > 0
)

const isTaskCreationAvailable = computed(
  () =>
    isCurrentViewEntity.value &&
    !isCurrentViewTaskType.value &&
    isCurrentUserManager.value &&
    !isEntitySelection.value &&
    nbSelectedValidations.value > 0 &&
    nbSelectedTasks.value !== 1
)

const isCustomActionAvailable = computed(
  () =>
    !isEntitySelection.value &&
    isTaskSelection.value &&
    !isCurrentViewConcept.value &&
    customActions.value.length > 0
)

// Secondary actions, listed in the more actions menu instead of the bar
const moreActions = computed(() =>
  [
    {
      bar: 'subscribe',
      icon: EyeIcon,
      label: t('menu.subscribe'),
      isAvailable:
        isTaskSelection.value &&
        !isCurrentViewSingleEntity.value &&
        !isCurrentViewTodos.value &&
        !isCurrentViewConcept.value
    },
    {
      bar: 'custom-actions',
      icon: PlayCircleIcon,
      label: t('menu.run_custom_action'),
      isAvailable: isCustomActionAvailable.value
    },
    {
      bar: 'delete-tasks',
      icon: TrashIcon,
      label: t('menu.delete_tasks'),
      isAvailable:
        isCurrentViewEntity.value &&
        isCurrentUserManager.value &&
        !isEntitySelection.value &&
        !isCurrentViewSingleEntity.value &&
        isTaskSelection.value
    }
  ].filter(action => action.isAvailable)
)

const isMoreActionSelected = computed(() =>
  moreActions.value.some(action => action.bar === selectedBar.value)
)

const allAssetsCanceled = computed(() =>
  Array.from(selectedAssets.value.values()).every(asset => asset.canceled)
)

const allShotsCanceled = computed(() =>
  Array.from(selectedShots.value.values()).every(shot => shot.canceled)
)

const allEditsCanceled = computed(() =>
  Array.from(selectedEdits.value.values()).every(edit => edit.canceled)
)

const isHidden = computed(
  () =>
    (nbSelectedTasks.value === 0 &&
      nbSelectedValidations.value === 0 &&
      nbSelectedAssets.value === 0 &&
      nbSelectedShots.value === 0 &&
      nbSelectedEdits.value === 0 &&
      nbSelectedConcepts.value === 0) ||
    !(
      isCurrentViewEntity.value ||
      isCurrentViewSingleEntity.value ||
      isCurrentViewTodos.value ||
      isCurrentViewConcept.value
    )
)

const selectedTaskIds = computed(() => Array.from(selectedTasks.value.keys()))
const selectedValidationKeys = computed(() =>
  Array.from(selectedValidations.value.keys())
)

// One production on the pages of a production, maybe several on My Tasks.
const selectionProductionIds = computed(() => [
  ...new Set(
    Array.from(selectedTasks.value.values()).map(task => task.project_id)
  )
])

// The statuses follow the order of the production, as in the comment form of
// a task, when the selection has a single one.
const statusOrderProductionId = computed(() =>
  selectionProductionIds.value.length === 1
    ? selectionProductionIds.value[0]
    : ''
)

const mentionProductions = computed(() =>
  selectionProductionIds.value
    .map(productionId => productionMap.value.get(productionId))
    .filter(Boolean)
)

// Zou finds a name after @ in the team of the production of each task: with
// several productions, the list holds the people of every team, each one
// notified on the tasks of their own productions.
const mentionTeam = computed(() => {
  if (mentionProductions.value.length < 2) return props.team
  return sortPeople(
    [
      ...new Set(
        mentionProductions.value.flatMap(production => production.team ?? [])
      )
    ]
      .map(personId => personMap.value.get(personId))
      .filter(Boolean)
  )
})

// The task types a # can name: the ones of the tasks of the selected
// entities, in the order of the productions, as in the comment form of a
// task. Zou copies a hashtag comment only to the tasks an entity has. The raw
// map keeps this list from following every change of every task.
const mentionTaskTypes = computed(() => {
  const entityIds = new Set(
    Array.from(selectedTasks.value.values()).map(task => task.entity_id)
  )
  if (entityIds.size === 0) return []
  const taskTypeIds = new Set(
    Array.from(toRaw(taskMap.value).values())
      .filter(task => entityIds.has(task.entity_id))
      .map(task => task.task_type_id)
  )
  return [
    ...new Set(
      mentionProductions.value.flatMap(
        production => production.task_types ?? []
      )
    )
  ]
    .filter(taskTypeId => taskTypeIds.has(taskTypeId))
    .map(taskTypeId => taskTypeMap.value.get(taskTypeId))
    .filter(Boolean)
})

// As in the comment form of a task, the departments come from the task types
// of each production, or from all of them when it lists none. Sorted by task
// type name.
const mentionDepartmentIds = computed(() => [
  ...new Set(
    sortByName(
      mentionProductions.value.flatMap(production =>
        store.getters.getProductionTaskTypes(production.id)
      )
    )
      .map(taskType => taskType.department_id)
      .filter(Boolean)
  )
])

// Its watchers run at once: the values they read come first.
const { membersForAts, atOptionsFilter } = useAtMentionsMembers(
  () => mentionTeam.value,
  () => mentionTaskTypes.value,
  () => mentionDepartmentIds.value
)
// The frame points at the movie of one task. Zou copies an #All comment to
// every other task of each selected entity: for several tasks, All is only
// typed on purpose.
const isFrameOffered = computed(
  () => nbSelectedTasks.value === 1 && props.isMoviePreview
)
const { members: mentionMembers, closeSuggestions: closeCommentSuggestions } =
  useAtSuggestions(commentSuggestionsRef, () => [
    ...membersForAts['@'].filter(
      member => !member.isTime || isFrameOffered.value
    ),
    ...membersForAts['#'].filter(
      member => !member.isAll || nbSelectedTasks.value === 1
    )
  ])

const isInDepartment = computed(() =>
  selectedTaskIds.value.every(taskId => {
    const task = taskMap.value.get(taskId)
    // A task that is not loaded must not block the action here.
    if (!task) return true
    const taskType = taskTypeMap.value.get(task.task_type_id)
    return (
      taskType?.department_id &&
      user.value.departments.includes(taskType.department_id)
    )
  })
)

// Only the assignment is refused: unassigning someone who left still
// goes through the same field. The field keeps the object of the pick, so
// the state comes from the store, which follows an account change.
const isPersonInactive = computed(() => {
  const chosen = person.value
  return (store.getters.getPerson(chosen?.id) ?? chosen)?.active === false
})

const isSupervisorInDepartment = computed(
  () =>
    isCurrentUserSupervisor.value &&
    (user.value.departments.length === 0 || isInDepartment.value)
)

// The bars the menu offers to this selection. The bar used last comes back
// only when offered: several pages share it, and it may come from a
// selection of lines or of empty cells.
const availableBars = computed(() => {
  const menuBars = {
    'change-status':
      (isCurrentUserManager.value ||
        isSupervisorInDepartment.value ||
        isInDepartment.value ||
        isCurrentViewTodos.value) &&
      !isEntitySelection.value &&
      !isCurrentViewConcept.value &&
      isTaskSelection.value,
    assignation:
      (isCurrentViewSingleEntity.value || isCurrentViewEntity.value) &&
      (isCurrentUserManager.value ||
        isSupervisorInDepartment.value ||
        isCurrentViewSingleEntity.value) &&
      !isEntitySelection.value &&
      isTaskSelection.value &&
      !isCurrentUserArtist.value,
    priorities:
      (isCurrentViewSingleEntity.value || isCurrentViewEntity.value) &&
      (isCurrentUserManager.value || isSupervisorInDepartment.value) &&
      !isEntitySelection.value &&
      isTaskSelection.value,
    'copy-client-comments':
      isCurrentUserManager.value &&
      isTaskSelection.value &&
      !isEntitySelection.value &&
      !isCurrentViewConcept.value,
    thumbnails:
      isTaskSelection.value &&
      !isCurrentUserArtist.value &&
      !isCurrentViewConcept.value,
    'edit-concepts':
      isCurrentViewConcept.value &&
      (isCurrentUserManager.value || isConceptPublisher.value) &&
      nbSelectedConcepts.value > 0,
    'move-concepts':
      isCurrentViewConcept.value &&
      (isCurrentUserManager.value || isCurrentUserSupervisor.value) &&
      nbSelectedConcepts.value > 0 &&
      conceptFolders.value.length > 0,
    playlists:
      (isCurrentViewAsset.value ||
        isCurrentViewShot.value ||
        isCurrentViewSequence.value ||
        isCurrentViewTodos.value ||
        isCurrentViewTaskType.value) &&
      !isEntitySelection.value &&
      !isCurrentViewSingleEntity.value &&
      isTaskSelection.value &&
      nbSelectedTasks.value > 0,
    'create-tasks': isTaskCreationAvailable.value,
    'delete-assets':
      isCurrentViewAsset.value &&
      isCurrentUserManager.value &&
      nbSelectedAssets.value > 0 &&
      !isTaskSelection.value,
    'delete-shots':
      isCurrentViewShot.value &&
      isCurrentUserManager.value &&
      nbSelectedShots.value > 0 &&
      !isTaskSelection.value,
    'delete-edits':
      isCurrentViewEdit.value &&
      isCurrentUserManager.value &&
      nbSelectedEdits.value > 0 &&
      !isTaskSelection.value,
    'delete-concepts':
      isCurrentViewConcept.value &&
      (isCurrentUserManager.value || isConceptPublisher.value)
  }
  return new Set([
    ...Object.keys(menuBars).filter(bar => menuBars[bar]),
    ...moreActions.value.map(action => action.bar)
  ])
})

// Zou refuses an artist or a client a status they cannot use, even the one a
// task holds: a comment of theirs cannot leave it on such a task. The role is
// the one on the production of each task, user for an artist: Zou restricts
// neither a vendor nor an admin.
const canKeepStatus = computed(() => {
  const {
    currentUserRoleForProduction,
    isCurrentUserAdmin,
    isTaskStatusAllowedForCurrentUser
  } = store.getters
  return (
    isCurrentUserAdmin ||
    selectedTaskIds.value.every(taskId => {
      const task = taskMap.value.get(taskId)
      return (
        !task ||
        !['user', 'client'].includes(
          currentUserRoleForProduction(task.project_id)
        ) ||
        isTaskStatusAllowedForCurrentUser(
          task.project_id,
          taskStatusMap.value.get(task.task_status_id)
        )
      )
    })
  )
})

const isCommentOnly = computed(
  () =>
    !taskStatusId.value &&
    canKeepStatus.value &&
    statusComment.value.trim().length > 0
)

const isStatusChangeReady = computed(
  () => Boolean(taskStatusId.value) || isCommentOnly.value
)

const statusChangeLabel = computed(() =>
  isCommentOnly.value
    ? t('tasks.post_comment_on_tasks', { count: nbSelectedTasks.value })
    : t('tasks.change_task_status', {
        count: nbSelectedTasks.value,
        nbSelectedTasks: nbSelectedTasks.value
      })
)

const statusChangeText = computed(() =>
  taskStatusId.value
    ? t('tasks.confirm_change_task_status', {
        count: nbSelectedTasks.value,
        status: taskStatusMap.value.get(taskStatusId.value)?.name ?? ''
      })
    : t('tasks.confirm_post_comment', { count: nbSelectedTasks.value })
)

const storagePrefix = computed(() => {
  if (isCurrentViewTaskType.value) return 'tasks-'
  if (isCurrentViewConcept.value) return 'concepts-'
  if (isCurrentViewAssetShotOrEdit.value) return 'entities-'
  return 'todos-'
})

// Functions
// --------------------------------------------------------------------------

const onAtTextChanged = input => {
  if (isFrameOffered.value && input.includes('@frame')) {
    statusComment.value = replaceTimeWithTimecode(
      input,
      props.revision,
      props.getFrame() + 1,
      props.fps
    )
  }
}

// A change once sent cannot be called back: closing the modal now would read as
// a cancel.
const cancelStatusChange = () => {
  if (!loading.changeStatus) modals.statusChange = false
}

const runTaskStatusChange = async () => {
  loading.changeStatus = true
  errors.changeStatus = false
  try {
    await store.dispatch('changeSelectedTaskStatus', {
      taskStatusId: taskStatusId.value,
      comment: statusComment.value
    })
    // Only the comment goes: the next tasks often get the same status.
    statusComment.value = ''
    modals.statusChange = false
  } catch (err) {
    errors.changeStatus = true
    logRequestFailure(err)
  } finally {
    loading.changeStatus = false
  }
}

// The list of statuses lies over the button: the second click of a double click
// on a status lands here. The loading look only stops the mouse: Ctrl+Enter
// still gets here.
const confirmTaskStatusChange = async event => {
  closeCommentSuggestions()
  if (event.detail > 1 || loading.changeStatus || !isStatusChangeReady.value) {
    return
  }
  if (nbSelectedTasks.value > 1) {
    errors.changeStatus = false
    modals.statusChange = true
  } else {
    await runTaskStatusChange()
  }
}

const onCommentEnter = event => {
  if (isSendShortcut(event)) {
    confirmTaskStatusChange(event)
  }
}

const confirmAssign = async () => {
  const personId = person.value?.id
  if (!personId || isPersonInactive.value) return
  loading.assignation = true
  errors.taskAssignation = false
  try {
    await store.dispatch('assignSelectedTasks', { personId })
    assignationFieldRef.value?.clear()
  } catch (err) {
    errors.taskAssignation = true
    console.error(err)
  } finally {
    loading.assignation = false
  }
}

const runUnassignation = async (action, payload) => {
  loading.assignation = true
  try {
    await store.dispatch(action, payload)
  } catch (err) {
    console.error(err)
  }
  loading.assignation = false
}

const clearAssignation = () => {
  if (person.value) {
    runUnassignation('unassignPersonFromTasks', {
      tasks: Array.from(selectedTasks.value.values()),
      person: person.value
    })
  }
}

const clearAllAssignations = () => runUnassignation('unassignSelectedTasks', {})

const confirmPriorityChange = async () => {
  loading.changePriority = true
  try {
    await store.dispatch('changeSelectedPriorities', {
      priority: Number(priority.value)
    })
  } catch (err) {
    console.error(err)
  }
  loading.changePriority = false
}

const confirmClientCommentsCopy = async () => {
  loading.copyClientComments = true
  errors.copyClientComments = false
  clientCommentsCopy.value = null
  localStorage.setItem(CLIENT_COMMENTS_PREFIX_KEY, clientCommentsPrefix.value)
  try {
    clientCommentsCopy.value = await store.dispatch('copyLastClientComments', {
      prefix: clientCommentsPrefix.value
    })
  } catch (err) {
    console.error(err)
    errors.copyClientComments = true
  }
  loading.copyClientComments = false
}

const confirmTaskCreation = async () => {
  loading.taskCreation = true
  errors.taskCreation = false
  try {
    await store.dispatch('createSelectedTasks', {
      type: `${currentEntityType.value}s`,
      projectId: props.productionId
    })
  } catch (err) {
    console.error(err)
    errors.taskCreation = true
  }
  loading.taskCreation = false
}

const runDeletion = async (key, deleteAction, clearAction) => {
  loading[key] = true
  errors[key] = false
  try {
    await store.dispatch(deleteAction)
    store.dispatch(clearAction)
  } catch (err) {
    console.error(err)
    errors[key] = true
  }
  loading[key] = false
}

const confirmTaskDeletion = () =>
  runDeletion('taskDeletion', 'deleteSelectedTasks', 'clearSelectedTasks')

const confirmAssetDeletion = () =>
  runDeletion('assetDeletion', 'deleteSelectedAssets', 'clearSelectedAssets')

const confirmShotDeletion = () =>
  runDeletion('shotDeletion', 'deleteSelectedShots', 'clearSelectedShots')

const confirmEditDeletion = () =>
  runDeletion('editDeletion', 'deleteSelectedEdits', 'clearSelectedEdits')

const confirmConceptDeletion = () =>
  runDeletion(
    'conceptDeletion',
    'deleteSelectedConcepts',
    'clearSelectedConcepts'
  )

const confirmPlaylistGeneration = () => {
  modals.playlist = true
  selectedBar.value = ''
}

const hidePlaylistModal = () => {
  modals.playlist = false
}

const runSubscription = async action => {
  loading.tasksSubscription = true
  try {
    await store.dispatch(action, selectedTaskIds.value)
  } catch (err) {
    console.error(err)
  }
  loading.tasksSubscription = false
}

const confirmTasksSubscription = () => runSubscription('subscribeToTasks')

const confirmTasksUnsubscription = () => runSubscription('unsubscribeFromTasks')

const confirmSetThumbnailsFromTasks = async () => {
  if (nbSelectedTasks.value === 1) {
    emit('set-frame-thumbnail', props.isMoviePreview && isUseCurrentFrame.value)
  } else {
    loading.setThumbnails = true
    try {
      await store.dispatch('setTasksMainPreview', selectedTaskIds.value)
    } catch (err) {
      console.error(err)
    }
    loading.setThumbnails = false
  }
}

const runCustomAction = () => {
  store.dispatch('postCustomAction', {
    data: {
      entitytype: currentEntityType.value,
      originurl: currentUrl.value,
      originserver: currentHost,
      selection: selectedTaskIds.value,
      productionid: props.productionId,
      userid: user.value.id,
      useremail: user.value.email
    },
    url: customAction.value.url
  })
}

const onKeyDown = event => {
  if (isFreeEscape(event)) store.commit('CLEAR_SELECTED_TASKS')
}

const clearSelection = () => {
  store.dispatch('clearSelectedAssets')
  store.dispatch('clearSelectedShots')
  store.dispatch('clearSelectedTasks')
  store.dispatch('clearSelectedEdits')
  store.dispatch('clearSelectedConcepts')
}

const selectBar = barName => {
  localStorage.setItem(`${storagePrefix.value}-selected-bar`, barName)
  selectedBar.value = selectedBar.value !== barName ? barName : ''
}

// The menu bar scrolls horizontally, which clips any absolute child: the
// list is fixed, under the button and opening leftwards.
const moreActionsButtonRef = useTemplateRef('more-actions-button')
const toggleMoreActions = () => {
  isMoreActionsOpen.value = !isMoreActionsOpen.value
  if (isMoreActionsOpen.value) {
    const rect = moreActionsButtonRef.value.getBoundingClientRect()
    moreActionsPosition.value = {
      top: `${rect.bottom}px`,
      right: `${document.documentElement.clientWidth - rect.right}px`
    }
  }
}

const selectMoreAction = action => {
  isMoreActionsOpen.value = false
  selectBar(action.bar)
}

const {
  activeIndex: moreActionIndex,
  onKeydown: onMoreActionsKeydown,
  optionId: moreActionId
} = useComboboxKeyboard({
  isOpen: isMoreActionsOpen,
  toggle: toggleMoreActions,
  optionsLength: () => moreActions.value.length,
  onSelect: index => selectMoreAction(moreActions.value[index]),
  listRef: useTemplateRef('more-actions-list')
})

const autoChooseSelectBar = () => {
  if (isHidden.value) {
    window.removeEventListener('keydown', onKeyDown)
    return
  }
  window.addEventListener('keydown', onKeyDown)
  // The watcher of the selection may run after this choice.
  refreshSelectionActions()
  if (isCurrentViewAsset.value && nbSelectedAssets.value > 0) {
    selectedBar.value = 'delete-assets'
  } else if (isCurrentViewShot.value && nbSelectedShots.value > 0) {
    selectedBar.value = 'delete-shots'
  } else if (isCurrentViewEdit.value && nbSelectedEdits.value > 0) {
    selectedBar.value = 'delete-edits'
  } else if (isCurrentViewConcept.value && nbSelectedConcepts.value > 1) {
    if (!['edit-concepts', 'move-concepts'].includes(selectedBar.value)) {
      selectedBar.value = 'delete-concepts'
    }
  } else if (!isTaskSelection.value && nbSelectedValidations.value > 0) {
    // Empty cells only: the task bars would have no task to act on.
    selectedBar.value = isTaskCreationAvailable.value ? 'create-tasks' : ''
  } else if (isSingleTask.value) {
    selectedBar.value = ''
  } else {
    const lastSelection = localStorage.getItem(
      `${storagePrefix.value}-selected-bar`
    )
    if (availableBars.value.has(lastSelection)) {
      selectedBar.value = lastSelection
    } else if (isCurrentViewAssetShotOrEdit.value) {
      selectedBar.value = 'change-status'
    } else if (!availableBars.value.has(selectedBar.value)) {
      selectedBar.value = ''
    }
  }
}

// A status is offered when every selected task can take it: its task type
// may restrict the statuses of its production.
const isAllowedForSelection = status =>
  Array.from(selectedTasks.value.values()).every(
    task =>
      filterTaskStatusesForTask(
        [status],
        productionMap.value.get(task.project_id),
        task
      ).length > 0
  )

const getAvailableStatuses = () => {
  if (selectedTasks.value.size === 0) return []
  const isForCurrentView = status =>
    Boolean(status.for_concept) === isCurrentViewConcept.value
  if (!isCurrentViewTodos.value) {
    return taskStatusForCurrentUser.value.filter(
      status => isForCurrentView(status) && isAllowedForSelection(status)
    )
  }
  // Each production of the selection has its own statuses, and the role of
  // the user there decides which ones they may use.
  const statusLists = selectionProductionIds.value.map(productionId =>
    store.getters.getTaskStatusForCurrentUser(productionId)
  )
  const availableStatus = new Set(
    intersection(statusLists.map(statuses => statuses.map(({ id }) => id)))
  )
  return statusLists[0].filter(
    status =>
      availableStatus.has(status.id) &&
      isForCurrentView(status) &&
      isAllowedForSelection(status)
  )
}

const getSelectionCustomActions = () => {
  const selectedTypes = new Set(
    Array.from(selectedTasks.value.values()).map(
      task => taskTypeMap.value.get(task.task_type_id)?.for_entity
    )
  )
  return store.getters.getCustomActionsByType(
    ...['Asset', 'Shot', 'Sequence', 'Edit', 'Episode'].map(type =>
      selectedTypes.has(type)
    )
  )
}

// The bars offered to a selection of tasks depend on its statuses and custom
// actions. A chosen status leaves when the list no longer offers it.
const refreshSelectionActions = () => {
  if (nbSelectedTasks.value === 0) return
  availableTaskStatuses.value = getAvailableStatuses()
  const isStatusAvailable = availableTaskStatuses.value.some(
    status => status.id === taskStatusId.value
  )
  if (!isStatusAvailable) taskStatusId.value = ''
  customActions.value = getSelectionCustomActions()
  const isActionStillAvailable =
    customAction.value.url &&
    customActions.value.some(action => action.id === customAction.value.id)
  if (customActions.value.length > 0 && !isActionStillAvailable) {
    customAction.value = customActions.value[0]
  }
}

const isLinkedTo = (concept, entity) =>
  (concept.entity_concept_links ?? []).includes(entity.id)

const nbLinkedConcepts = entity =>
  selectedConceptList.value.filter(concept => isLinkedTo(concept, entity))
    .length

const getLinkLabel = entity => {
  const count = nbLinkedConcepts(entity)
  const total = nbSelectedConcepts.value
  return count < total ? `${entity.name} (${count}/${total})` : entity.name
}

// A request sends the whole link list of a concept: they all go through one
// queue, so each one builds on the answer to the previous one.
const editConceptLinks = (concepts, getLinks) => {
  linkQueue = linkQueue
    .then(() =>
      func.runPromiseMapAsSeries(concepts, concept =>
        store.dispatch('editConcept', {
          id: concept.id,
          entity_concept_links: getLinks(concept.entity_concept_links ?? [])
        })
      )
    )
    .catch(console.error)
}

const onRemoveLink = link =>
  editConceptLinks(
    selectedConceptList.value.filter(concept => isLinkedTo(concept, link)),
    links => links.filter(id => id !== link.id)
  )

const onSelectLink = link =>
  editConceptLinks(
    selectedConceptList.value.filter(concept => !isLinkedTo(concept, link)),
    links => [...new Set([...links, link.id])]
  )

const onMoveConcepts = async folder => {
  try {
    await store.dispatch('moveConcepts', {
      conceptIds: selectedConceptList.value.map(concept => concept.id),
      folderId: folder.id
    })
    clearSelection()
  } catch (err) {
    console.error(err)
  }
}

const onEntitySearchChange = searchQuery => {
  store.dispatch('setAssetSearch', searchQuery)
}

const confirmBuildFilter = query => {
  modals.buildFilter = false
  entitySearchFieldRef.value.setValue(query)
  onEntitySearchChange(query)
}

// Watchers
// --------------------------------------------------------------------------

const watchEntitySelection = (count, threshold = 0) => {
  watch(count, () => {
    autoChooseSelectBar()
    if (count.value > threshold) store.dispatch('clearSelectedTasks')
  })
}

watchEntitySelection(nbSelectedAssets)
watchEntitySelection(nbSelectedShots)
watchEntitySelection(nbSelectedEdits)
watchEntitySelection(nbSelectedConcepts, 1)

watch([isHidden, isSingleTask, isTaskSelection], autoChooseSelectBar)

// A selection change can take the open bar out of the menu, such as the task
// creation once its cells hold the created tasks.
watch(availableBars, bars => {
  if (selectedBar.value && !bars.has(selectedBar.value)) autoChooseSelectBar()
})

// A click on a task replaces the selection: its size stays, not its
// productions.
watch(selectedTaskIds, refreshSelectionActions, { immediate: true })

watch(selectedTaskIds, () => {
  errors.changeStatus = false
})

// A failed creation is about the cells it was tried on. The cells of the
// created tasks leave the selection before the error shows, so it stays.
watch(selectedValidationKeys, () => {
  errors.taskCreation = false
})

watch(
  () => route.name,
  () => {
    if (nbSelectedTasks.value > 0) store.dispatch('clearSelectedTasks')
  }
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  customAction.value = customActions.value[0] ?? {}
  // The task panel shows this one with its selection already made: the
  // watchers only see the changes that follow.
  autoChooseSelectBar()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<style lang="scss" scoped>
.menu {
  font-size: var(--font-size-md);
}

.dark {
  .action-topbar {
    background: $dark-grey-light;

    .menu {
      background: $black;
      border-bottom: 1px solid $dark-grey-light;
    }

    .action-bar {
      border-bottom: 1px solid $dark-grey-light;
    }
  }

  .concept-links {
    background: $dark-grey-light;
    border: 1px solid #222;
    box-shadow: var(--shadow-md);
  }
}

.action-topbar {
  background: #f4f4ff;
  color: $grey;
  z-index: 1000;
}

.clear-assignation-button {
  margin: auto;
}
.clear-assignation-button:focus,
.clear-assignation-button:active,
.clear-assignation-button:hover {
  box-shadow: none;
  background: transparent;
}

.menu {
  color: var(--text);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-2);
  border-bottom: 1px solid $light-grey-light;
  background: #fcfcff;
  overflow-x: auto;
  overflow-y: hidden;
}
.is-danger {
  color: $red;
  font-style: italic;
}

.menu-item {
  align-items: center;
  border-radius: var(--radius-md);
  cursor: pointer;
  display: flex;
  flex: none;
  height: 36px;
  justify-content: center;
  min-width: 36px;
  transition: background-color var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
  }

  svg,
  .kitsu-icon {
    height: 20px;
    width: 20px;
  }

  // These two fill less of their box than the other icons.
  .playlist-icon {
    height: 22px;
    width: 22px;
  }

  &.clear-selection svg {
    height: 24px;
    width: 24px;
  }

  &.active {
    color: var(--text-selected);

    &:hover {
      color: var(--text-selected);
    }
  }
}

.action-bar {
  padding: var(--space-3);
  border-bottom: 1px solid $light-grey-light;
}

.button {
  border-radius: var(--radius-sm);
}

// The fields of every action share the look of the comboboxes: 42px high,
// same background, text 12px from the border, green border on hover.
.comment-text {
  border-radius: var(--radius-md);
  box-shadow: none;
  height: var(--control-height);
  min-height: var(--control-height);
  // one line of text centered in the 42px
  padding: 9px var(--space-3);

  &:hover {
    border-color: $green;
  }

  &::placeholder {
    color: var(--text-placeholder);
  }
}

.action-topbar .action-bar {
  :deep(.status-combo),
  :deep(.combo) {
    margin-top: 0;
  }

  // their dark background is the one of the bar
  :deep(.combo),
  :deep(.multiselect__tags) {
    background: var(--background);
  }

  :deep(.selected-line) {
    background: none;
  }
}

// The suggestions open above the caret, where the top bar covers them, and
// past the right edge they scroll the panel sideways: here they open under
// the field, from its left edge.
.action-bar :deep(.atwho-panel) {
  left: 0 !important;
  top: 100% !important;
}

.action-bar :deep(.atwho-view) {
  bottom: auto;
  left: 0;
  top: 4px;
}

.prefix-field,
.prefix-field .input {
  width: 100%;
}

.current-frame-toggle {
  color: var(--text);
  display: flex;
  justify-content: center;
  margin-top: var(--space-3);
}

.priority-combobox {
  color: var(--text);
  margin-left: var(--space-1);
}

.more-actions-list {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  color: var(--text);
  min-width: 200px;
  overflow: hidden;
  position: fixed;
  z-index: 1001;
}

.more-action {
  cursor: pointer;
  padding: var(--space-2) var(--space-3);
  white-space: nowrap;

  svg {
    margin-right: var(--icon-gap);
  }

  &:hover,
  &.focused {
    background: var(--background-hover);
  }

  &.active {
    color: var(--text-selected);
  }
}

.is-wide {
  margin: 0;
  flex: 1;
  width: 100%;
}

.is-link {
  color: var(--text);
}

.change-status-item {
  margin-right: var(--space-2);
}

.status-item {
  border: 2px solid var(--text);
  border-radius: var(--radius-lg);
  color: var(--text);
  font-weight: 600;
  font-size: var(--font-size-3xs);
  height: 24px;
  margin-right: var(--space-1);
  padding: 0 var(--space-2);
  text-transform: uppercase;

  &.active {
    border: 2px solid var(--text-selected);
    color: var(--text-selected);
  }
}

.spinner {
  margin: auto;
  margin-top: var(--space-2);
}

.assignation-inactive {
  font-size: var(--font-size-sm);
}

.disclaimer {
  font-size: var(--font-size-2xs);
  font-style: italic;
  text-align: center;
}

.tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-left: 0;
  min-height: 21px;
  font-weight: 500;
  letter-spacing: 1px;

  .tag {
    cursor: pointer;
    display: inline-flex;
    gap: var(--space-4);
    border: 1px solid $light-green;
    transition: transform var(--duration-fast) linear;

    &:hover {
      transform: scale(1.1);
    }
  }
}

.concept-links {
  overflow-y: auto;
  padding: var(--space-4);
  background: $white;
  border: 1px solid $white-grey;
  box-shadow: var(--shadow-md);
  border-radius: var(--radius-lg);

  .subtitle {
    margin-top: 0;
    border-bottom: 0;
  }

  .link-types {
    list-style: none;
    margin-left: 0;
  }

  .link-list {
    height: 300px;
    overflow-y: auto;
  }

  .link-type {
    .subtitle {
      color: var(--text-alt);
      border-bottom: 1px solid $light-grey;
      font-size: var(--font-size-lg);
      margin-top: var(--space-4);
      margin-bottom: var(--space-4);
    }

    .tag {
      border-color: $light-grey;
    }
  }
}

.concept-folders {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  list-style: none;
  margin-left: 0;
}
</style>
