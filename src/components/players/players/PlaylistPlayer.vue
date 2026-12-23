<template>
  <div
    ref="container"
    :class="{
      dark: true,
      'full-height': !isAddingEntity || isLoading,
      'movie-full-screen': isMediaFullScreen,
      phone: isPhone,
      'phone-full-screen': isPhoneFullScreen,
      'phone-landscape': isPhoneLandscape,
      'playlist-player': true
    }"
    tabindex="-1"
  >
    <div ref="header" class="playlist-header flexrow" v-if="!tempMode">
      <slot name="header-start"></slot>
      <div
        class="flexrow-item for-client"
        v-if="playlist && playlist.for_client && !isCurrentUserClient"
      >
        {{ $t('playlists.client_playlist') }}
      </div>
      <span class="flexrow-item playlist-name">
        {{ playlist.name || '&nbsp;' }}
      </span>
      <span
        class="flexrow-item time-indicator"
        :title="$t('playlists.actions.entity_index')"
      >
        {{ entityList.length > 0 ? playingEntityIndex + 1 : 0 }}
      </span>
      <span class="flexrow-item time-indicator"> / </span>
      <span
        class="flexrow-item time-indicator mr1"
        :title="$t('playlists.actions.entities_number')"
      >
        {{ entityList.length }}
      </span>

      <button-simple
        class="button playlist-button flexrow-item"
        icon="back"
        :title="$t('playlists.actions.previous_shot')"
        @click="onPlayPreviousEntityClicked"
        v-if="!isFullMode"
      />
      <button-simple
        class="playlist-button flexrow-item"
        icon="forward"
        :title="$t('playlists.actions.next_shot')"
        @click="onPlayNextEntityClicked"
        v-if="!isFullMode"
      />

      <div class="filler"></div>
      <!-- The client has no download menu: the zip, its one download, is
           offered up front. Zou builds it while it answers, so a new tab
           shows the wait. -->
      <a
        class="button playlist-button topbar-button flexrow-item full-button client-download"
        :href="zipDlPath"
        target="_blank"
        rel="noopener noreferrer"
        v-if="isCurrentUserClient && !isLoading && !isFullMode"
      >
        <download-icon class="icon" />
        {{ $t('playlists.download_zip') }}
      </a>
      <button-simple
        class="playlist-button topbar-button flexrow-item"
        :text="$t('playlists.actions.exit_play_full')"
        :title="$t('playlists.actions.exit_play_full')"
        @click="isFullMode = false"
        v-if="isFullMode"
      />

      <preview-room
        :room="room"
        @open-room="openRoom"
        @join-room="joinRoom"
        @leave-room="leaveRoom"
        v-if="isValidRoomId(playlist) && !isFullMode"
      />
      <!-- During a load, the playlist is still the one shown before, or an
           empty one: these buttons would act on it. -->
      <button-simple
        class="playlist-button topbar-button flexrow-item full-button is-hidden-mobile"
        icon="bell"
        :text="$t('playlists.notify_clients')"
        @click="onNotifyClientsClicked"
        :disabled="isLoading"
        v-if="isCurrentUserManager && playlist.for_client"
      />
      <button-simple
        class="playlist-button topbar-button flexrow-item full-button is-hidden-mobile"
        :class="{ 'has-active-links': hasActiveShareLinks }"
        icon="link"
        :text="$t('playlists.share')"
        @click="modals.share = true"
        :disabled="isLoading"
        v-if="isCurrentUserManager"
      />

      <template v-if="isAllowToEdit">
        <button-simple
          class="playlist-button topbar-button flexrow-item full-button is-hidden-mobile"
          icon="plus"
          :text="addEntitiesText"
          @click="onAddEntitiesClicked"
          :active="!isLoading && (isAddingEntity || isFullMode)"
          :disabled="isLoading"
        />
        <button-simple
          @click="$emit('edit-clicked')"
          class="edit-button playlist-button flexrow-item is-hidden-mobile"
          data-tour="playlist-actions"
          :title="$t('playlists.actions.edit')"
          icon="edit"
          :disabled="isLoading"
        />
        <button-simple
          @click="showDeleteModal"
          class="delete-button playlist-button flexrow-item is-hidden-mobile"
          :title="$t('playlists.actions.delete')"
          icon="trash"
          :disabled="isLoading"
        />
      </template>
    </div>

    <div class="flexrow filler" v-show="!isAddingEntity || isLoading">
      <div
        :class="{
          filler: true,
          flexrow: true,
          'video-container': true,
          'flexrow-reverse': !isComparisonOverlay,
          'touch-navigation': isTouchNavigationEnabled
        }"
        :style="{ cursor: annotationCursor || null }"
        ref="video-container"
      >
        <video
          ref="full-playlist-player"
          class="raw-player"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'relative'
          }"
          v-show="isFullMode"
        />

        <multi-video-viewer
          ref="raw-player-comparison"
          class="raw-player"
          name="comparison"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'relative'
          }"
          :entities="comparisonViewerEntities"
          :is-hd="isHd"
          :is-repeating="isRepeating"
          :muted="true"
          :next-handle-in="nextEntityHandleIn"
          :panzoom="true"
          :handle-in="isTrimmedPlaylist ? handleIn : -1"
          :handle-out="isTrimmedPlaylist ? handleOut : -1"
          @metadata-loaded="updateComparisonAnchor"
          @panzoom-ready="onResetZoomClicked"
          v-show="
            isComparing &&
            isCurrentPreviewMovie &&
            isMovieComparison &&
            !isFullMode &&
            !isLoading
          "
        />

        <div
          ref="comparison-content-anchor"
          class="comparison-content-anchor"
          v-show="
            isComparing &&
            isCurrentPreviewMovie &&
            isMovieComparison &&
            !isComparisonOverlay &&
            !isFullMode &&
            !isLoading
          "
        />

        <div
          class="annotation-slot comparison-slot"
          v-if="
            isComparing &&
            isCurrentPreviewMovie &&
            isMovieComparison &&
            !isComparisonOverlay &&
            !isFullMode
          "
        >
          <annotation-canvas
            ref="comparison-annotation-canvas"
            canvas-id="playlist-annotation-canvas-comparison"
            :media-element="comparisonContentAnchorEl"
            :panzoom-transform="panzoomTransform"
            :interactive="false"
            :static="true"
            @resized="onComparisonCanvasResized"
            v-show="
              isAnnotationsDisplayed && currentRevisionToCompare && !isLoading
            "
          />
        </div>

        <div
          class="picture-preview-comparison-wrapper"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'static',
            left: 0,
            right: 0
          }"
          v-show="
            isComparing &&
            !isLoading &&
            !isCurrentPreviewFile &&
            ((isCurrentPreviewMovie && !isMovieComparison) ||
              !isCurrentPreviewMovie)
          "
        >
          <picture-viewer
            ref="picture-player-comparison"
            class="picture-preview"
            :background-color="pictureBackgroundColor"
            :big="true"
            :default-height="mediaHeight"
            :full-screen="fullScreen"
            :light="false"
            :margin-bottom="0"
            :preview="currentPreviewToCompare"
            :is-comparing="isComparing"
            @panzoom-changed="onComparisonPanZoomChanged"
            @panzoom-ready="onResetZoomClicked"
            @loaded="onPictureLoaded"
            high-quality
            v-show="isComparing && isPictureComparison"
          />

          <video
            ref="picture-video-player-comparison"
            class="picture-preview"
            :src="currentComparisonPreviewPath"
            @panzoom-changed="onComparisonPanZoomChanged"
            controls
            loop
            muted
            v-if="
              isComparing &&
              isMovieComparison &&
              !isCurrentPreviewMovie &&
              !isCurrentPreviewFile
            "
          />
          <span
            class="picture-preview"
            v-show="isComparing && !isPictureComparison && !isMovieComparison"
          >
            It's not a picture preview
          </span>
        </div>

        <multi-video-viewer
          ref="raw-player"
          class="raw-player"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'relative',
            opacity: overlayOpacity
          }"
          :entities="entityList"
          :handle-in="handleIn"
          :handle-out="handleOut"
          :is-hd="isHd"
          :is-repeating="isRepeating"
          :current-preview-index="currentPreviewIndex"
          :muted="isMuted"
          :next-handle-in="nextEntityHandleIn"
          :panzoom="true"
          @entity-change="onPlayerPlayingEntityChange"
          @frame-update="onRawPlayerFrameUpdate"
          @time-update="onRawPlayerTimeUpdate"
          @max-duration-update="onMaxDurationUpdate"
          @metadata-loaded="onMetadataLoaded"
          @panzoom-changed="onPanZoomChanged"
          @panzoom-ready="isCurrentPreviewMovie && onMainPanZoomReady()"
          @play-failed="onMoviePlayFailed"
          @play-next="onPlayNext"
          @repeat="onVideoRepeated"
          @video-loaded="onVideoLoaded"
          v-show="isCurrentPreviewMovie && !isFullMode && !isLoading"
        />

        <object-viewer
          ref="object-player"
          class="object-player"
          :background-url="backgroundUrl"
          :is-environment-skybox="isEnvironmentSkybox"
          :is-wireframe="isWireframe"
          :preview-url="isCurrentPreviewModel ? currentPreviewDlPath : null"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'static',
            opacity: overlayOpacity
          }"
          @model-loaded="onModelLoaded"
          v-show="isCurrentPreviewModel && !isLoading"
        />

        <sound-viewer
          ref="sound-player"
          class="sound-player"
          :file-name="currentPreviewFileName"
          :is-muted="isMuted"
          :preview-url="currentPreviewDlPath"
          :volume="volume"
          @duration-changed="onSoundDurationChanged"
          @play-ended="onSoundEnded"
          @play-failed="onSoundPlayFailed"
          @time-update="onSoundTimeUpdate"
          v-if="isCurrentPreviewSound && !isLoading"
        />

        <pdf-viewer
          ref="pdf-player"
          :preview="currentPreview"
          :default-height="mediaHeight"
          v-if="isCurrentPreviewPdf && !isLoading"
        />

        <markdown-viewer
          :preview="currentPreview"
          :default-height="mediaHeight"
          v-if="isCurrentPreviewMarkdown && !isLoading"
        />

        <diff-viewer
          :preview="currentPreview"
          :default-height="mediaHeight"
          v-if="isCurrentPreviewDiff && !isLoading"
        />

        <p
          :style="{ width: '100%' }"
          class="preview-standard-file has-text-centered"
          v-show="isCurrentPreviewFile && !isLoading && !loadingError"
        >
          <a
            class="button"
            ref="preview-file"
            :href="currentPreviewDlPath"
            download
            v-if="extension && extension.length > 0"
          >
            <download-icon class="icon" />
            <span class="text">
              {{ $t('tasks.download_pdf_file', { extension: extension }) }}
            </span>
          </a>
        </p>

        <div
          class="picture-preview-wrapper flexrow"
          ref="picture-player-wrapper"
          :style="{
            position: isComparisonOverlay ? 'absolute' : 'static',
            opacity: overlayOpacity,
            left: 0,
            right: 0,
            'z-index': 1
          }"
          v-show="isCurrentPreviewPicture && !isLoading"
        >
          <multi-picture-viewer
            ref="picture-player"
            :background-color="pictureBackgroundColor"
            :default-height="mediaHeight"
            :full-screen="fullScreen"
            :light="false"
            :margin-bottom="0"
            :current-preview="{
              ...currentPreview,
              entry: playingEntityIndex,
              position: currentPreviewIndex + 1
            }"
            :previews="picturePreviews"
            @loaded="onPictureLoaded"
            @panzoom-changed="onPanZoomChanged"
            @panzoom-ready="isCurrentPreviewPicture && onMainPanZoomReady()"
            high-quality
          />
        </div>

        <div class="loading-wrapper" v-if="isLoading || loadingError">
          <spinner v-if="isLoading" />
          <p class="error" v-else>{{ loadingError }}</p>
        </div>

        <div
          ref="main-content-anchor"
          class="main-content-anchor"
          v-show="!isCurrentPreviewFile && !isCurrentPreviewModel && !isLoading"
        />

        <div
          class="annotation-slot"
          :class="{ 'side-by-side': isSideBySideComparison }"
        >
          <annotation-canvas
            ref="onion-annotation-canvas"
            canvas-id="playlist-annotation-canvas-onion"
            :media-element="mainContentAnchorEl"
            :panzoom-transform="panzoomTransform"
            :interactive="false"
            :static="true"
            @resized="refreshOnionSkin"
            v-show="
              isCurrentPreviewMovie && isAnnotationsDisplayed && isOnionSkinOn
            "
          />
          <annotation-canvas
            ref="main-annotation-canvas"
            canvas-id="playlist-annotation-canvas"
            :cursor="annotationCursor"
            :media-element="mainContentAnchorEl"
            :panzoom-transform="panzoomTransform"
            :interactive="isOverlayInteractive"
            :wheel-target="mainMediaElement"
            @resized="onMainCanvasResized"
            v-show="isCurrentPreviewAnnotatable && isAnnotationsDisplayed"
          />
        </div>
      </div>

      <task-info
        ref="task-info"
        class="flexrow-item task-info-column"
        :current-frame="taskInfoFrame"
        :current-parent-preview="currentPreview"
        :extendable="false"
        :in-playlist="true"
        :is-preview="false"
        :silent="isCommentsHidden"
        :task="task"
        :player="playerProxy"
        :show-assignees="
          !isPhone && (isCurrentTaskManager || isCurrentTaskSupervisor)
        "
        :style="mediaHeight ? { height: `${mediaHeight}px` } : null"
        @comment-added="onCommentAdded"
        @time-code-clicked="onTimeCodeClicked"
        v-show="!isCommentsHidden"
      />
    </div>

    <video-progress
      ref="video-progress"
      class="video-progress pull-bottom"
      :annotations="annotations"
      :comparison-annotations="comparisonAnnotations"
      :empty="!isCurrentPreviewMovie"
      :frame-duration="frameDuration"
      :frame-start="frameStart"
      :is-full-mode="isFullMode"
      :is-full-screen="fullScreen || isEntitiesHidden"
      :movie-dimensions="movieDimensions"
      :nb-frames="entityProgressNbFrames"
      :handle-in="hasTrimHandles && currentPreviewIndex === 0 ? handleIn : -1"
      :handle-out="hasTrimHandles && currentPreviewIndex === 0 ? handleOut : -1"
      :preview-id="currentPreview ? currentPreview.id : ''"
      :read-only="areHandlesReadOnly"
      @start-scrub="onScrubStart"
      @end-scrub="onScrubEnd"
      @progress-changed="onProgressChanged"
      @handle-in-changed="onHandleInChanged"
      @handle-out-changed="onHandleOutChanged"
      v-show="playlist.id && !isAddingEntity"
    />

    <div
      id="sound-container"
      :style="{
        height: isWaveformShown ? '60px' : '0px',
        width: '100%'
      }"
      v-show="isWaveformShown"
    >
      <div class="waveform-loading" v-show="isWaveformLoading">
        <spinner />
      </div>
      <div id="waveform"></div>
    </div>

    <!-- useBarRoom adds its classes to this element by hand: a :class on it
         would drop them at its next change. -->
    <div
      ref="button-bar"
      class="playlist-footer flexrow"
      v-if="playlist.id && !isAddingEntity"
    >
      <div class="flexrow flexrow-item comparison-buttons" v-if="tempMode">
        <template v-if="!isPhone">
          <span
            class="flexrow-item time-indicator"
            :class="{ 'narrow-hidden': isPositionNarrowHidden }"
            :title="$t('playlists.actions.entity_index')"
          >
            {{ entityList.length > 0 ? playingEntityIndex + 1 : 0 }}
          </span>
          <span
            class="flexrow-item time-indicator"
            :class="{ 'narrow-hidden': isPositionNarrowHidden }"
          >
            /
          </span>
          <span
            class="flexrow-item time-indicator mr1"
            :class="{ 'narrow-hidden': isPositionNarrowHidden }"
            :title="$t('playlists.actions.entities_number')"
          >
            {{ entityList.length }}
          </span>
        </template>

        <button-simple
          class="button playlist-button flexrow-item"
          @click="onPlayPreviousEntityClicked"
          :title="$t('playlists.actions.previous_shot')"
          icon="back"
        />
        <button-simple
          class="playlist-button flexrow-item"
          @click="onPlayNextEntityClicked"
          :title="$t('playlists.actions.next_shot')"
          icon="forward"
        />
      </div>

      <player-playback-bar
        :available-3-d-animations="objectModel.availableAnimations"
        :compact="isFullMode"
        :current-frame-label="currentFrame"
        :current-time="currentTime"
        :frame-start="frameStart"
        :full-screen="fullScreen"
        :is-3-d-animation="objectModel.isAnimation"
        :is-3-d-model="isCurrentPreviewModel"
        :is-movie="isCurrentPreviewMovie"
        :is-picture="isCurrentPreviewPicture"
        :is-playing="isPlaying"
        :is-repeating="isRepeating"
        :is-sound="isCurrentPreviewSound"
        :max-duration="playbackMaxDuration"
        :nb-frames="nbFrames"
        :phone="isPhone"
        :current-3-d-animation="objectModel.currentAnimation"
        @update:current-3-d-animation="onAnimationSelected"
        v-model:is-hd="isHd"
        v-model:is-muted="isMuted"
        :is-show-annotations-while-playing="
          isTablet ? undefined : isShowAnnotationsWhilePlaying
        "
        @update:is-show-annotations-while-playing="
          isShowAnnotationsWhilePlaying = $event
        "
        :is-waveform-displayed="isLightBar ? undefined : isWaveformDisplayed"
        @update:is-waveform-displayed="isWaveformDisplayed = $event"
        v-model:speed="speed"
        v-model:volume="volume"
        @play-pause-clicked="onPlayPauseClicked"
        @repeat-clicked="onRepeatClicked"
      >
        <template #extra-controls>
          <div
            class="separator"
            v-if="
              !isPhone &&
              (isCurrentPreviewPicture || currentEntityPreviewLength > 1)
            "
          ></div>

          <div
            class="flexrow-item"
            :title="$t('playlists.actions.frame_number')"
            v-if="isCurrentPreviewPicture"
          >
            {{ (framesSeenOfPicture + '').padStart(2, '0') }} /
            {{
              currentEntity.preview_nb_frames
                ? currentEntity.preview_nb_frames
                : Math.round(2 * fps)
            }}
          </div>

          <div
            class="flexrow flexrow-item"
            :class="{ mr0: isCurrentPreviewPicture }"
            v-if="currentEntityPreviewLength > 1"
          >
            <button-simple
              class="button playlist-button flexrow-item"
              icon="left"
              :title="$t('playlists.actions.files_previous')"
              :disabled="isPlaying"
              @click="onPreviousPreviewClicked"
            />
            <span
              class="ml05 mr05 nowrap"
              :title="$t('playlists.actions.files_position')"
            >
              {{ currentPreviewIndex + 1 }} / {{ currentEntityPreviewLength }}
            </span>
            <button-simple
              class="button playlist-button flexrow-item"
              icon="right"
              :title="$t('playlists.actions.files_next')"
              :disabled="isPlaying"
              @click="onNextPreviewClicked"
            />
            <a
              class="button playlist-button flexrow-item"
              :href="currentPreviewPath"
              :title="$t('playlists.actions.see_original_file')"
              target="blank"
            >
              <arrow-up-right-icon class="icon is-small" />
            </a>
            <div
              class="separator"
              v-if="!isPhone && !isCurrentPreviewPicture"
            ></div>
          </div>

          <div
            class="separator"
            v-if="!isFullMode && !isPhone && !isTablet"
          ></div>
          <button-simple
            class="playlist-button flexrow-item"
            :title="$t('playlists.actions.change_task_type')"
            icon="check"
            @click="showTaskTypeModal"
            :disabled="isLoading"
            v-if="!tempMode && !isFullMode && !isPhone && !isLightBar"
          />
        </template>
      </player-playback-bar>
      <div
        class="flexrow flexrow-item comparison-buttons"
        v-if="
          (isCurrentPreviewMovie || isCurrentPreviewPicture) &&
          !isFullMode &&
          !isPhone &&
          !isLightBar
        "
      >
        <player-comparison-bar
          :comparison-mode-options="comparisonModeOptions"
          :comparison-preview-index="currentComparisonPreviewIndex"
          :comparison-preview-length="currentComparisonPreviewLength"
          :is-comparing="isComparing"
          :is-comparison-enabled="true"
          :preview-file-options="revisionOptions"
          :task-type-options="taskTypeOptions"
          v-model:comparison-mode="comparisonMode"
          v-model:preview-to-compare-id="revisionToCompare"
          v-model:task-type-id="taskTypeToCompare"
          @compare-clicked="onCompareClicked"
          @previous-comparison-clicked="onPreviousComparisonPictureClicked"
          @next-comparison-clicked="onNextComparisonPictureClicked"
        >
          <template #missing>
            <div
              class="flexrow flexrow-item comparison-missing"
              v-if="isComparing && comparisonEntityMissing"
            >
              ⚠️ {{ $t('playlists.comparing_missing_plan') }}
            </div>
          </template>
        </player-comparison-bar>
      </div>

      <span ref="bar-filler" class="filler"></span>

      <template
        v-if="
          (isCurrentUserManager || isCurrentUserSupervisor) &&
          tempMode &&
          canSave &&
          !isPhone
        "
      >
        <div class="separator"></div>
        <button-simple
          @click="$emit('save-clicked')"
          class="playlist-button flexrow-item"
          :title="$t('playlists.actions.save_playlist')"
          icon="save"
          :disabled="isLoading || Boolean(loadingError)"
        />
      </template>

      <player-annotation-bar
        v-if="!isFullMode"
        :background-options="backgroundOptions"
        :can-comment="canComment"
        :full-screen="fullScreen"
        :is-3-d-model="isCurrentPreviewModel"
        :is-annotations-displayed="
          isLightBar ? undefined : isAnnotationsDisplayed
        "
        :is-comments-hidden="isCommentsHidden"
        :is-concept="false"
        :is-drawing="isDrawing"
        :is-movie="isCurrentPreviewMovie"
        :is-object-background="isObjectBackground"
        :is-picture="isCurrentPreviewPicture"
        :is-transparent-picture="isCurrentPreviewTransparentPicture"
        :is-typing="isTyping"
        :is-zoom-pan="false"
        :object-background-url="objectBackgroundUrl"
        :pencil-color="pencilColor"
        :phone="isPhone"
        :pencil-palette="pencilPalette"
        :pencil-width="pencilWidth"
        :production-backgrounds="productionBackgrounds"
        :read-only="readOnly"
        :show-comments-button="!(tempMode && isPhone)"
        :text-color="textColor"
        :text-size="textSize"
        v-model:current-background="currentBackground"
        v-model:current-shape="currentShape"
        v-model:is-environment-skybox="isEnvironmentSkybox"
        v-model:is-eraser-mode-on="isEraserModeOn"
        :is-laser-mode-on="isLaserModeOn"
        @update:is-laser-mode-on="pickTool(() => (isLaserModeOn = $event))"
        :is-onion-skin-on="isLightBar ? undefined : isOnionSkinOn"
        @update:is-onion-skin-on="isOnionSkinOn = $event"
        v-model:onion-skin-frames="onionSkinFrames"
        v-model:picture-background-color="pictureBackgroundColor"
        v-model:is-shape-mode="isShapeMode"
        v-model:is-wireframe="isWireframe"
        @annotation-displayed-clicked="
          isAnnotationsDisplayed = !isAnnotationsDisplayed
        "
        @change-pencil-color="onChangePencilColor"
        @change-pencil-width="onChangePencilWidth"
        @change-shape="setShapeTool"
        @change-text-color="onChangeTextColor"
        @change-text-size="onChangeTextSize"
        @comment-clicked="onCommentClicked"
        @delete-clicked="onDeleteClicked"
        @erase-clicked="pickTool(onEraseClicked)"
        @object-background-selected="onObjectBackgroundSelected"
        @pencil-annotate-clicked="pickTool(onAnnotateClicked)"
        @redo="redoLastAction"
        @shape-mode-clicked="pickTool(onShapeModeClicked)"
        @type-clicked="pickTool(onTypeClicked)"
        @undo="undoLastAction"
        @zoom-pan-clicked="onResetZoomClicked"
      />
      <button-simple
        class="playlist-button flexrow-item"
        :title="$t('playlists.actions.entity_list')"
        :active="!isEntitiesHidden"
        @click="onFilmClicked"
        icon="film"
        v-if="!isPhone || isPhoneLandscape"
      />
      <div
        class="flexrow-item playlist-button"
        style="position: relative"
        v-if="!tempMode && !isPhone"
      >
        <div
          :class="{
            'build-options': true,
            hidden: isDlButtonsHidden
          }"
        >
          <!-- Zou builds the zip while it answers: a new tab shows the wait
               and keeps the player tab out of the navigation. -->
          <a
            class="dl-button zip-button"
            :href="zipDlPath"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ $t('playlists.download_zip') }}
          </a>
          <a class="dl-button zip-button" :href="csvDlPath" download>
            {{ $t('playlists.download_csv') }}
          </a>
          <span
            :class="{
              'dl-button': true,
              'mp4-button': true,
              disabled: isBuildDisabled,
              hidden: isDlButtonsHidden
            }"
            @click="onBuildClicked"
          >
            {{ $t('playlists.build_mp4') }}
          </span>
        </div>
        <div
          :class="{
            'build-list': true,
            hidden: isDlButtonsHidden
          }"
        >
          <span v-if="!playlist.build_jobs || playlist.build_jobs.length === 0">
            {{ $t('playlists.no_build') }}
          </span>
          <div v-else>
            <div class="build-title">
              {{ $t('playlists.available_build') }}
            </div>
            <div
              class="flexrow"
              :key="job.id"
              v-for="job in playlist.build_jobs"
            >
              <spinner class="build-spinner" v-if="job.status === 'running'" />
              <span v-if="job.status === 'running'">
                {{ $t('playlists.building') }}
              </span>
              <span v-else-if="job.status === 'failed'">
                {{ $t('playlists.failed') }}
              </span>
              <template v-else>
                <button
                  class="job-button mr05"
                  :title="$t('playlists.actions.play')"
                  v-if="!joinedRoom"
                  @click="playBuild(job)"
                >
                  <play-icon :size="12" />
                </button>
                <a class="flexrow-item" :href="getBuildPath(job)" download>
                  {{ formatDate(job.created_at) }}
                </a>
              </template>
              <span class="filler"></span>
              <button
                class="job-button"
                @click="onRemoveBuildJob(job)"
                v-if="isCurrentUserManager"
              >
                x
              </button>
            </div>
          </div>
        </div>
        <button-simple
          class="playlist-button"
          :title="$t('playlists.actions.download')"
          icon="download"
          :disabled="isLoading"
          @click="toggleDlButtons"
          v-if="!isCurrentUserArtist && !isCurrentUserClient"
        />
      </div>

      <button-simple
        class="button playlist-button flexrow-item"
        :title="$t('playlists.actions.fullscreen')"
        @click="onFullscreenClicked"
        icon="maximize"
        v-if="isPhone || isFullScreenEnabled"
      />
    </div>

    <playlist-progress
      ref="playlist-progress"
      class="video-progress pull-bottom"
      :entity-list="entityList"
      :fps="fps"
      :frame-duration="frameDuration"
      :is-full-screen="fullScreen || isEntitiesHidden"
      :nb-frames="isCurrentPreviewMovie ? nbFrames : 0"
      :playlist-duration="playlistDuration"
      :playlist-progress="playlistProgress"
      :playlist-shot-position="playlistShotPosition"
      @start-scrub="onScrubStart"
      @end-scrub="onScrubEnd"
      @progress-playlist-changed="onProgressPlaylistChanged"
      v-show="playlist.id && !isAddingEntity"
    />

    <div
      :class="{
        'playlisted-entities': true,
        flexrow: true,
        hidden: isEntitiesHidden
      }"
      ref="playlisted-entities"
      @wheel="onEntitiesWheel"
      v-if="playlist.id"
    >
      <spinner class="spinner" v-if="isLoading" />
      <template v-else>
        <div
          class="flexrow-item has-text-centered playlisted-wrapper"
          :key="`${entity.id}-${entity.preview_file_id}`"
          v-for="(entity, index) in renderedEntities"
        >
          <playlisted-entity
            :ref="'entity-' + index"
            :entity="entity"
            :index="index"
            :is-playing="playingEntityIndex === index"
            draggable="true"
            @dragstart="onEntityDragStart($event, entity)"
            @entity-to-add="$emit('entity-to-add', $event)"
            @entity-dropped="onEntityDropped"
            @play-click="entityListClicked"
            @preview-changed="onPreviewChanged"
            @remove-entity="removeEntity"
          />
        </div>
      </template>
    </div>

    <notify-client-modal
      active
      :is-loading="loading.notifyClients"
      :is-error="errors.notifyClients"
      :is-success="success.notifyClients"
      @confirm="confirmNotifyClients"
      @cancel="modals.notifyClients = false"
      v-if="modals.notifyClients"
    />

    <delete-modal
      :active="modals.delete"
      :is-loading="loading.deletePlaylist"
      :is-error="errors.deletePlaylist"
      :text="deleteText"
      :error-text="$t('playlists.delete_error')"
      @confirm="confirmRemovePlaylist"
      @cancel="hideDeleteModal"
    />

    <select-task-type-modal
      :active="modals.taskType"
      :task-type-list="entityTaskTypes"
      @confirm="confirmChangeTaskType"
      @update-latest="confirmUpdateToLatestVersion"
      @cancel="hideTaskTypeModal"
    />

    <share-playlist-modal
      :active="modals.share"
      :playlist="playlist"
      @cancel="modals.share = false"
      @links-updated="onShareLinksUpdated"
      v-if="modals.share"
    />

    <!-- used only for picture saving purpose, it is not displayed -->
    <canvas id="annotation-snapshot" ref="annotation-snapshot"> </canvas>
    <!-- end -->
  </div>
</template>

<script setup>
/*
 * This modules manages all the options available while playing a playlist.
 * It is made to work with a single playlist.
 */
import { ArrowUpRightIcon, DownloadIcon, PlayIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { v4 as uuidv4 } from 'uuid'
import {
  computed,
  defineAsyncComponent,
  getCurrentInstance,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import WaveSurfer from 'wavesurfer.js'

import { getFullScreenElement, useFullScreen } from '@/composables/fullScreen'
import { isBehindModal } from '@/composables/modal'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useAnnotation } from '@/composables/players/annotation'
import { useAnnotationBroadcast } from '@/composables/players/annotationBroadcast'
import { useAnnotationCursor } from '@/composables/players/annotationCursor'
import { useBarRoom } from '@/composables/players/barRoom'
import { useMediaKind } from '@/composables/players/mediaKind'
import { useOnionSkin } from '@/composables/players/onionSkin'
import { usePlaylistComparison } from '@/composables/players/playlistComparison'
import { usePreviewShortcuts } from '@/composables/players/previewShortcuts'
import { useTouchNavigation } from '@/composables/players/touchNavigation'
import { usePlayerTransport } from '@/composables/players/transport'
import { usePreviewRoom } from '@/composables/previewRoom'
import { isSupervisorInDepartments } from '@/lib/descriptors'
import { logRequestFailure } from '@/lib/errors'
import { isValidRoomId } from '@/lib/players/events'
import { pointOnMainMedia } from '@/lib/players/panzoom'
import { scrubFrame } from '@/lib/players/scrub'
import { warmPlaylistMovies } from '@/lib/playlist'
import preferences from '@/lib/preferences'
import {
  buildAnnotationSnapshotFilename,
  buildAnnotationSnapshotTitle,
  drawSnapshotTitle,
  isModelPreview,
  isMoviePreview,
  isPicturePreview,
  isSoundPreview,
  waitForPicture
} from '@/lib/preview'
import { formatDisplayDate, formatTimeOfDay } from '@/lib/time'
import {
  floorToFrame,
  formatFrame,
  formatTime,
  formatToTimecode,
  frameStartTime,
  getEntityFrameStart,
  roundToFrame
} from '@/lib/video'

import DeleteModal from '@/components/modals/DeleteModal.vue'
import NotifyClientModal from '@/components/modals/NotifyClientModal.vue'
import SelectTaskTypeModal from '@/components/modals/SelectTaskTypeModal.vue'
import SharePlaylistModal from '@/components/modals/SharePlaylistModal.vue'

import AnnotationCanvas from '@/components/players/annotations/AnnotationCanvas.vue'
import PlayerAnnotationBar from '@/components/players/bars/PlayerAnnotationBar.vue'
import PlayerComparisonBar from '@/components/players/bars/PlayerComparisonBar.vue'
import PlayerPlaybackBar from '@/components/players/bars/PlayerPlaybackBar.vue'
import PlaylistedEntity from '@/components/players/players/PlaylistedEntity.vue'
import PlaylistProgress from '@/components/players/progress/PlaylistProgress.vue'
import VideoProgress from '@/components/players/progress/VideoProgress.vue'
import DiffViewer from '@/components/players/viewers/DiffViewer.vue'
import MarkdownViewer from '@/components/players/viewers/MarkdownViewer.vue'
import MultiPictureViewer from '@/components/players/viewers/MultiPictureViewer.vue'
import MultiVideoViewer from '@/components/players/viewers/MultiVideoViewer.vue'
import ObjectViewer from '@/components/players/viewers/ObjectViewer.vue'
import PdfViewer from '@/components/players/viewers/PdfViewer.vue'
import PictureViewer from '@/components/players/viewers/PictureViewer.vue'
import SoundViewer from '@/components/players/viewers/SoundViewer.vue'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import PreviewRoom from '@/components/widgets/PreviewRoom.vue'
import Spinner from '@/components/widgets/Spinner.vue'

const TaskInfo = defineAsyncComponent(
  () => import('@/components/sides/TaskInfo.vue')
)

const FRAME_DELAY = 100
const RESIZE_DELAY = 300

const store = useStore()
const $socket = store.$socket
const { t } = useI18n()
const instance = getCurrentInstance()

// Props

const props = defineProps({
  canSave: {
    type: Boolean,
    default: true
  },
  currentEntityType: {
    type: String,
    default: 'shot'
  },
  entities: {
    type: Array,
    default: () => []
  },
  initialShareLinksCount: {
    type: Number,
    default: 0
  },
  isAddingEntity: {
    type: Boolean,
    default: false
  },
  isLoading: {
    type: Boolean,
    default: false
  },
  // shown where the spinner was when the entities could not be loaded
  loadingError: {
    type: String,
    default: ''
  },
  playlist: {
    type: Object,
    default: () => ({})
  },
  tempMode: {
    type: Boolean,
    default: false
  }
})

// Emits

const emit = defineEmits([
  'annotation-changed',
  'edit-clicked',
  'entity-to-add',
  'new-entity-dropped',
  'order-change',
  'playlist-deleted',
  'preview-changed',
  'remove-entity',
  'save-clicked',
  'show-add-entities',
  'task-type-changed',
  'update-to-latest-version'
])

// State

// — Template refs
const container = useTemplateRef('container')
const header = useTemplateRef('header')
const buttonBar = useTemplateRef('button-bar')
const barFiller = useTemplateRef('bar-filler')
const videoContainer = useTemplateRef('video-container')
const mainAnnotationCanvas = useTemplateRef('main-annotation-canvas')
const onionAnnotationCanvas = useTemplateRef('onion-annotation-canvas')
const mainContentAnchor = useTemplateRef('main-content-anchor')
// canvasWrapper points to the AnnotationCanvas's overlay div so the
// composable's legacy paths (addText, showCanvas) keep working with the
// new component-based API.
const canvasWrapper = computed(() => mainAnnotationCanvas.value?.overlay)
const fullPlaylistPlayer = useTemplateRef('full-playlist-player')
const rawPlayer = useTemplateRef('raw-player')
const rawPlayerComparison = useTemplateRef('raw-player-comparison')
const picturePlayer = useTemplateRef('picture-player')
const picturePlayerComparison = useTemplateRef('picture-player-comparison')
const soundPlayer = useTemplateRef('sound-player')
const modelPlayer = useTemplateRef('object-player')
const progress = useTemplateRef('video-progress')
const playlistProgressRef = useTemplateRef('playlist-progress')
const playlistedEntities = useTemplateRef('playlisted-entities')
const taskInfoRef = useTemplateRef('task-info')
const comparisonAnnotationCanvas = useTemplateRef(
  'comparison-annotation-canvas'
)
const comparisonContentAnchor = useTemplateRef('comparison-content-anchor')

// — Non-reactive (instance state)
let isMounted = false
let scrubStartX = 0
let scrubStartFrame = 0
let scrubWidth = 0
let isRoomSilent = false
let silentMode = false
let fullPlayingPath = ''
let playLoop = null
let lastResizeCall = 0
let playingPictureTimeout = null
let autoHideTimer = null
const playerTimeouts = new Set()
let wavesurfer = null
let waveformLoadTimeout = null
// Frame clicked on the playlist bar for a sound not decoded yet.
let pendingSoundFrame = null
// Annotation painted by the show-annotations-while-playing path; reset
// wherever the canvas is cleared outside that path.
let lastShownWhilePlaying = null
let lastWaveformSeek = 0

// — Reactive
const annotations = ref([])
const entityList = ref([])
// Progressive mounting of the entity strip: only `renderedEntityCount`
// PlaylistedEntity components are mounted at once, the rest are added on idle
// frames so opening a large playlist no longer freezes the main thread.
const renderedEntityCount = ref(0)
const framesPerImage = ref([])
const framesSeenOfPicture = ref(1)

const currentBackground = ref(null)
const currentPreviewIndex = ref(0)
const currentTime = ref('00:00:00:00')
const { currentTimeRaw, isHd, isMuted, isPlaying, isRepeating, speed, volume } =
  usePlayerTransport()
// Set before the watchers: a quality change warms the movies again.
isHd.value = Boolean(store.getters.organisation?.hd_by_default)
// The playlist page folds at 768px (see Playlist.vue): wider, a phone held
// in landscape gets the desktop page there, and the desktop player with it.
const phoneLayout = usePhoneLayout()
const isPhone = computed(() =>
  props.tempMode ? phoneLayout.isPhone.value : phoneLayout.isPhoneWidth.value
)
const isPhoneLandscape = computed(
  () => props.tempMode && phoneLayout.isPhoneLandscape.value
)
// A tablet has no room for the whole bar: it takes the one of a client
// (see isLightBar), without the comparison, the waveform, the onion skin and
// the annotation toggles, and keeps the drawing tools.
const isTablet = computed(
  () => phoneLayout.isTabletWidth.value && !isPhone.value
)
const handleIn = ref(0)
const handleOut = ref(0)
const hasActiveShareLinks = ref(false)
const isAnnotationsDisplayed = ref(true)
const isBarsHidden = ref(false)
const isBuildLaunched = ref(false)
const isCommentsHidden = ref(true)
const isDlButtonsHidden = ref(true)
const isDrawing = ref(false)
const isEntitiesHidden = ref(false)
const isEnvironmentSkybox = ref(false)
const isFullMode = ref(false)
const isPhoneFullScreen = ref(false)
const isLaserModeOn = ref(false)
const isObjectBackground = ref(false)
const isShowAnnotationsWhilePlaying = ref(false)
const isTyping = ref(false)
const isWaveformDisplayed = ref(false)
const isWaveformLoading = ref(false)
const isWireframe = ref(false)
const maxDuration = ref('00:00:00:00')
const maxDurationRaw = ref(0)
const movieDimensions = ref({ width: 0, height: 0 })
const objectBackgroundUrl = ref(null)
const objectModel = ref({
  availableAnimations: [],
  currentAnimation: null,
  isAnimation: null
})
const onNextTimeUpdateActions = ref([])
const pencilPalette = ref(['huge', 'big', 'medium', 'small', 'tiny'])
const pictureBackgroundColor = ref('#000000')
const mediaHeight = ref(0)
const playingEntityIndex = ref(0)
const playlistDuration = ref(0)
const playlistProgress = ref(0)
// Zou keeps no duration for a sound: it comes from the decoded file.
const soundDuration = ref(0)
// Frame -> entity lookup for the strip. Non-reactive on purpose: one
// entry per frame of the whole playlist made Vue proxy tens of
// thousands of objects; consumers re-render on the shallowRef swap.
const playlistShotPosition = shallowRef({})
const room = ref({
  people: [],
  newComer: true
})

const modals = ref({
  delete: false,
  notifyClients: false,
  share: false,
  taskType: false
})
const loading = ref({
  deletePlaylist: false,
  notifyClients: false
})
const errors = ref({
  deletePlaylist: false,
  notifyClients: false
})
const success = ref({
  notifyClients: false
})

// Vuex getters

const assetMap = computed(() => store.getters.assetMap)
const currentProduction = computed(() => store.getters.currentProduction)
const editMap = computed(() => store.getters.editMap)
const episodeMap = computed(() => store.getters.episodeMap)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isLightBar = computed(() => isCurrentUserClient.value || isTablet.value)
// Playlist-wide actions (share, notify clients, save, build) keep the
// global role: playlists are read-only apart from comments/annotations,
// and a temp playlist can mix entities from several productions.
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserSupervisor
)
const personMap = computed(() => store.getters.personMap)
const previewFileMap = computed(() => store.getters.previewFileMap)
const previewFileStatusMap = computed(() => store.getters.previewFileStatusMap)
const productionAssetTaskTypes = computed(
  () => store.getters.productionAssetTaskTypes
)
const productionBackgrounds = computed(
  () => store.getters.productionBackgrounds
)
const productionEditTaskTypes = computed(
  () => store.getters.productionEditTaskTypes
)
const productionEpisodeTaskTypes = computed(
  () => store.getters.productionEpisodeTaskTypes
)
const productionSequenceTaskTypes = computed(
  () => store.getters.productionSequenceTaskTypes
)
const productionShotTaskTypes = computed(
  () => store.getters.productionShotTaskTypes
)
const shotMap = computed(() => store.getters.shotMap)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)
const userId = computed(() => store.getters.user?.id)

// Computed — file type helpers

const extension = computed(() => currentPreview.value?.extension || '')
const {
  isDiff: isCurrentPreviewDiff,
  isFile: isCurrentPreviewFile,
  isMarkdown: isCurrentPreviewMarkdown,
  isModel: isCurrentPreviewModel,
  isMovie: isCurrentPreviewMovie,
  isPdf: isCurrentPreviewPdf,
  isPicture: isCurrentPreviewPicture,
  isSound: isCurrentPreviewSound,
  isTransparentPicture: isCurrentPreviewTransparentPicture
} = useMediaKind(extension)
// A crowded bar hides the position of the entity only next to a time: a
// picture, a 3D model or another file keeps it.
const isPositionNarrowHidden = computed(
  () => isCurrentPreviewMovie.value || isCurrentPreviewSound.value
)
// Annotations go on movies and pictures only, as in the task panel.
const isCurrentPreviewAnnotatable = computed(
  () => isCurrentPreviewMovie.value || isCurrentPreviewPicture.value
)
// The toggle stays on through the files that are not movies. A build plays
// them all in one video, which the waveform would resize at each one.
const isWaveformShown = computed(
  () =>
    isWaveformDisplayed.value &&
    isCurrentPreviewMovie.value &&
    !isFullMode.value
)

// Computed — entity & preview state

const currentEntity = computed(() => entityList.value[playingEntityIndex.value])

// Slice mounted in the strip template. Sliced from 0 so indices stay aligned
// with entityList (refs, :index, playingEntityIndex comparisons).
const renderedEntities = computed(() =>
  entityList.value.slice(0, renderedEntityCount.value)
)

// Derived from currentEntity + the store's taskMap so the right panel
// fills in as soon as both are available, no matter the order in
// which they arrive (entity-list watcher / mount / async task fetch).
// Replaces the previous imperative updateTaskPanel() calls — on
// Firefox those callers were racing the taskMap fetch and leaving
// the TaskInfo panel stuck on "no task selected".
const task = computed(() => {
  const entity = currentEntity.value
  if (!entity) return null
  return taskMap.value.get(entity.preview_file_task_id) || null
})

// Assignee visibility on the embedded TaskInfo/comment panel must resolve
// against the currently displayed entity's own task, not the store's
// currentProduction: a temp playlist (ViewPlaylistModal) can mix entities
// from several productions in one player instance.
const isCurrentTaskManager = computed(() =>
  task.value?.project_id
    ? isCurrentUserAdmin.value ||
      store.getters.currentUserRoleForProduction(task.value.project_id) ===
        'manager'
    : isCurrentUserManager.value
)
const isCurrentTaskSupervisor = computed(() =>
  task.value?.project_id
    ? store.getters.currentUserRoleForProduction(task.value.project_id) ===
      'supervisor'
    : isCurrentUserSupervisor.value
)
const isCurrentTaskClient = computed(() =>
  task.value?.project_id
    ? store.getters.currentUserRoleForProduction(task.value.project_id) ===
      'client'
    : isCurrentUserClient.value
)

// The task type of the preview shown: its group in the playlist, as the
// thumbnails read it, else its task once loaded.
const currentPreviewTaskTypeId = computed(() => {
  const entity = currentEntity.value
  const groups = entity?.preview_files || {}
  return (
    Object.keys(groups).find(taskTypeId =>
      groups[taskTypeId].some(
        previewFile => previewFile.id === entity.preview_file_id
      )
    ) || task.value?.task_type_id
  )
})

// The right to annotate, as in the task panel and in zou: managers, clients,
// and the supervisors of the department of the task type. Artists watch.
const readOnly = computed(
  () =>
    !(
      isCurrentTaskManager.value ||
      isCurrentTaskClient.value ||
      isSupervisorInDepartments(
        user.value,
        isCurrentTaskSupervisor.value,
        taskTypeMap.value.get(currentPreviewTaskTypeId.value)?.department_id
      )
    )
)

// Commenting is a right of its own, which artists do not get here.
const canComment = computed(() => !isCurrentUserArtist.value)

// A tool draws on a movie or a picture, for a user who may annotate it.
const canAnnotateCurrentPreview = computed(
  () => isCurrentPreviewAnnotatable.value && !readOnly.value
)

// The laser of a review room turns the pencil on for everyone and saves
// nothing: on a movie or a picture, the pencil stays until the laser stops.
const canKeepTools = computed(
  () =>
    canAnnotateCurrentPreview.value ||
    (isLaserModeOn.value && isCurrentPreviewAnnotatable.value)
)

// Zou refuses the trim to artists, clients and department supervisors: their
// handles stay visible but frozen, as in the preview player.
const areHandlesReadOnly = computed(
  () => !store.getters.canEditTrim(task.value)
)

const currentPreview = computed(() => {
  const entity = currentEntity.value
  if (!entity) return null
  if (currentPreviewIndex.value === 0) {
    return {
      id: entity.preview_file_id,
      extension: entity.preview_file_extension,
      task_id: entity.preview_file_task_id,
      revision: entity.preview_file_revision,
      width: entity.preview_file_width,
      height: entity.preview_file_height,
      annotations: entity.preview_file_annotations || [],
      duration: entity.preview_file_duration || 0
    }
  }
  return entity.preview_file_previews?.[currentPreviewIndex.value - 1]
})

// The main preview entity fields don't carry original_name: look it up in
// the full preview_files payload so reviewers see which file is playing.
const currentPreviewFileName = computed(() => {
  const preview = currentPreview.value
  if (!preview) return ''
  const originalName =
    preview.original_name ||
    Object.values(currentEntity.value?.preview_files || {})
      .flat()
      .find(previewFile => previewFile.id === preview.id)?.original_name
  return originalName ? `${originalName}.${preview.extension}` : ''
})

const currentEntityPreviewLength = computed(() => {
  const entity = currentEntity.value
  if (!entity || !entity.preview_file_previews) return 0
  return entity.preview_file_previews.length + 1
})

const previousEntityIndex = computed(() => {
  let index = playingEntityIndex.value - 1
  if (index < 0) index = entityList.value.length - 1
  return index
})

const nextEntityIndex = computed(() => {
  let index = playingEntityIndex.value + 1
  if (index > entityList.value.length - 1) index = 0
  return index
})

// Next entity's handle-in, so the viewers can park their preloaded decoder
// past the slate before the players switch (#1019).
const nextEntityHandleIn = computed(
  () => getEntityHandles(entityList.value[nextEntityIndex.value]).handleIn
)

// `entry` is the rank of the playlist entry, `position` the rank of the
// preview inside it. The couple identifies a viewer: the preview file id
// can't, the same entity repeated in a playlist may point at the same one.
// The statuses come from the registry: the socket turns a processing
// preview ready there, never in the playlist payload.
const picturePreviews = computed(() =>
  entityList.value.flatMap((e, entry) => [
    {
      id: e.preview_file_id,
      height: e.preview_file_height,
      width: e.preview_file_width,
      extension: e.preview_file_extension,
      revision: e.preview_file_revision,
      status: previewFileStatusMap.value?.get(e.preview_file_id),
      entry,
      position: 1
    },
    ...(e.preview_file_previews || []).map((p, index) => ({
      id: p.id,
      height: p.height,
      width: p.width,
      extension: p.extension,
      revision: p.revision,
      status: previewFileStatusMap.value?.get(p.id),
      entry,
      position: index + 2
    }))
  ])
)

// Every revision the entries can play, with the status the playlist was
// read with: the processing ones join the registry the socket keeps.
const entryPreviewFiles = computed(() =>
  entityList.value.flatMap(entity =>
    Object.values(entity.preview_files || {})
      .flat()
      .flatMap(previewFile => [previewFile, ...(previewFile.previews || [])])
  )
)

const currentPreviewPath = computed(() => {
  if (!currentPreview.value) return ''
  let previewId = currentPreview.value.id
  let ext = currentPreview.value.extension
  if (currentPreviewIndex.value > 0 && currentEntity.value) {
    const index = currentPreviewIndex.value - 1
    const preview = currentEntity.value.preview_file_previews[index]
    previewId = preview.id
    ext = preview.extension
  }
  return `/api/pictures/originals/preview-files/${previewId}.${ext}`
})

const currentComparisonPreviewPath = computed(() => {
  if (!currentPreviewToCompare.value) return ''
  if (!isPictureComparison.value && !isMovieComparison.value) return ''
  const ext = currentPreviewToCompare.value.extension
  const previewId = currentPreviewToCompare.value.id
  if (isPictureComparison.value) {
    return `/api/pictures/originals/preview-files/${previewId}.${ext}`
  }
  return `/api/movies/originals/preview-files/${previewId}.${ext}`
})

const currentPreviewDlPath = computed(() => {
  if (!currentPreview.value) return ''
  const previewId = currentPreview.value.id
  return `/api/pictures/originals/preview-files/${previewId}/download`
})

// Computed — frames

const fps = computed(
  () =>
    parseFloat(currentEntity.value?.fps) ||
    parseFloat(currentProduction.value?.fps) ||
    25
)
const frameDuration = computed(
  () => Math.round((1 / fps.value) * 10000) / 10000
)

const nbFrames = computed(() => {
  const isChromium = !!window.chrome
  const change = isChromium ? frameDuration.value : 0
  const duration =
    currentPreview.value && currentPreview.value.duration
      ? currentPreview.value.duration
      : maxDurationRaw.value + change
  return Math.round(duration * fps.value)
})

const entityProgressNbFrames = computed(() => {
  if (isCurrentPreviewMovie.value) return nbFrames.value
  if (isCurrentPreviewSound.value && soundDuration.value) {
    return Math.round(soundDuration.value * fps.value)
  }
  if (isCurrentPreviewPicture.value && currentEntity.value?.preview_nb_frames) {
    return currentEntity.value.preview_nb_frames
  }
  return Math.round(2 * fps.value)
})

// The duration of a movie stays for the way back to it: the decoder that
// holds the movie does not send it again.
const playbackMaxDuration = computed(() =>
  isCurrentPreviewSound.value
    ? formatTime(soundDuration.value, fps.value)
    : maxDuration.value
)

const frameNumber = computed(() => {
  if (isCurrentPreviewPicture.value) {
    return framesSeenOfPicture.value - 1
  }
  let n = currentTimeRaw.value / frameDuration.value
  if (n >= nbFrames.value) n = nbFrames.value
  return Math.round(n) - 1
})

// Production start frame of the playing shot (data.frame_in, e.g. 1001).
// Forwarded to the playback bar / progress bar as a display-only offset —
// currentFrame stays 1-based.
// Opt-in through the production option; a missing field means disabled.
const frameStart = computed(() =>
  currentProduction.value?.is_frame_in_numbering
    ? getEntityFrameStart(shotMap.value.get(currentEntity.value?.id))
    : undefined
)

const currentFrame = computed(() => formatFrame(frameNumber.value + 2))

const currentFrameMovieOrPicture = computed(() => {
  if (isCurrentPreviewMovie.value) return parseInt(currentFrame.value)
  if (isCurrentPreviewPicture.value) return framesSeenOfPicture.value
  return 0
})

// TaskInfo renders the frame chip in its template: feeding it the live
// frame re-rendered the whole comments panel dozens of times a second
// during playback, even while hidden (v-show). Freeze the prop while
// playing or hidden; it refreshes on pause and when the panel opens.
const taskInfoFrame = ref(-1)
watch(
  [currentFrame, isPlaying, isCommentsHidden],
  () => {
    if (!isPlaying.value && !isCommentsHidden.value) {
      taskInfoFrame.value = parseInt(currentFrame.value) - 1
    }
  },
  { immediate: true }
)

// Computed — comparison

const isMovieComparison = computed(
  () => currentPreviewToCompare.value?.extension === 'mp4'
)

const isPictureComparison = computed(() =>
  isPicturePreview(currentPreviewToCompare.value?.extension)
)

// Closed, the comparison viewer gets no entities: hidden, it would go on
// downloading its movies, and load others on an HD switch or in the next
// playlist.
const comparisonViewerEntities = computed(() =>
  isComparing.value ? entityListToCompare.value : []
)

// True when the two viewers are laid out side-by-side in the
// container. Drives the per-viewer annotation slots so a panned
// overlay can't spill from one viewer into the other.
const isSideBySideComparison = computed(
  () =>
    isComparing.value &&
    !isComparisonOverlay.value &&
    !isFullMode.value &&
    (isMovieComparison.value || isPictureComparison.value)
)

// AnnotationCanvas overlays this anchor div instead of the comparison
// <video> element. Its size and position are computed in
// updateComparisonAnchor from `rawPlayerComparison.getVideoRatio()`, so
// the canvas matches the rendered video content rect rather than the
// element box (the <video> takes the full container height with the
// content letterboxed inside).
const comparisonContentAnchorEl = computed(
  () => comparisonContentAnchor.value || null
)
const mainContentAnchorEl = computed(() => mainContentAnchor.value || null)

// Where wheel events forwarded by the main AnnotationCanvas should
// land. Must be the element panzoom is bound to, so the user can zoom
// the main viewer through the overlay. For movies that's the inner
// <video>; for pictures it's the visible <img> resolved by
// MultiPictureViewer's getPictureElement() (a plain function, not an
// exposed ref — Vue's auto-unwrap was handing back the wrong slot).
// `currentPreview` is read so the computed re-runs whenever the
// active picture switches (entity change, revision change, …).
const mainMediaElement = computed(() => {
  if (isCurrentPreviewMovie.value) {
    // Use the visible canvas surface so wheel events reach the painted element.
    return rawPlayer.value?.getDisplaySurface?.() || null
  }
  if (isCurrentPreviewPicture.value) {
    currentPreview.value // dependency trigger
    return picturePlayer.value?.getPictureElement?.() || null
  }
  return null
})

// Main viewer's panzoom transform. Drives both the comparison
// annotation overlay (via the annotation-canvas prop) and the
// comparison <video>'s own panzoom (via the watcher below). Mirrors
// PreviewPlayer's usePanzoomSync: main is the source of truth, the
// comparison side just follows.
const panzoomTransform = ref({ x: 0, y: 0, scale: 1 })

// Computed — playlist meta

const isAssetPlaylist = computed(() => props.currentEntityType === 'asset')
const isSequencePlaylist = computed(
  () => props.currentEntityType === 'sequence'
)

// Playback follows the trim saved on the entities of these playlists. The
// progress bar shows and moves the handles of the shots and assets only.
const isTrimmedPlaylist = computed(() =>
  ['asset', 'edit', 'episode', 'shot'].includes(props.playlist?.for_entity)
)
const hasTrimHandles = computed(() =>
  ['asset', 'shot'].includes(props.playlist?.for_entity)
)

const isAllowToEdit = computed(() => {
  if (isCurrentUserManager.value) return true
  if (isCurrentUserSupervisor.value) {
    const creator = personMap.value.get(props.playlist?.created_by)
    return !creator || creator.id === user.value?.id
  }
  return false
})

const isJobRunning = computed(
  () =>
    props.playlist?.build_jobs?.filter(job => job.status === 'running')
      .length !== 0
)

// During a load, the footer still belongs to the playlist shown before.
const isBuildDisabled = computed(
  () =>
    !(isCurrentUserManager.value || isCurrentUserSupervisor.value) ||
    isJobRunning.value ||
    props.isLoading
)

const csvDlPath = computed(
  () => `/api/export/csv/playlists/${props.playlist?.id}`
)
const zipDlPath = computed(
  () => `/api/data/playlists/${props.playlist?.id}/download/zip`
)

const deleteText = computed(() => {
  if (props.playlist) {
    return t('playlists.delete_text', { name: props.playlist.name })
  }
  return ''
})

const timezone = computed(() => user.value?.timezone || moment.tz.guess())
const dateFormat = computed(() => store.getters.dateFormat)
const use12HourClock = computed(() => store.getters.use12HourClock)

const entityTaskTypes = computed(() => {
  switch (props.playlist?.for_entity) {
    case 'asset':
      return productionAssetTaskTypes.value
    case 'edit':
      return productionEditTaskTypes.value
    case 'episode':
      return productionEpisodeTaskTypes.value
    case 'sequence':
      return productionSequenceTaskTypes.value
    case 'shot':
    default:
      return productionShotTaskTypes.value
  }
})

const addEntitiesText = computed(() => {
  if (isAssetPlaylist.value) return t('playlists.add_assets')
  if (isSequencePlaylist.value) return t('playlists.add_sequences')
  return t('playlists.add_shots')
})

const backgroundOptions = computed(() => {
  const defaultFlag = t('playlists.actions.default')
  return [
    {
      label: t('playlists.actions.select_background'),
      value: null,
      placeholder: true
    },
    ...productionBackgrounds.value.map(background => ({
      value: background,
      label: background.name,
      optionLabel:
        background.name +
        (isDefaultBackground(background) ? ` (${defaultFlag})` : '')
    }))
  ]
})

const backgroundUrl = computed(() =>
  isObjectBackground.value ? objectBackgroundUrl.value : undefined
)

const isFullScreenEnabled = computed(() =>
  Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled)
)

// Comparison composable

const {
  isComparing,
  taskTypeId: taskTypeToCompare,
  comparisonMode,
  comparisonModeOptions,
  isComparisonOverlay,
  overlayOpacity,
  toggleFullOverlay: toggleFullOverlayComparison,
  revisionToCompare,
  entityListToCompare,
  comparisonEntityMissing,
  currentComparisonPreviewIndex,
  savedTaskTypeToCompare,
  taskTypeOptions,
  revisionOptions,
  currentRevisionToCompare,
  currentPreviewToCompare,
  currentComparisonPreviewLength,
  comparisonAnnotations,
  toggleComparison,
  clampComparisonPreviewIndex,
  goToPreviousComparisonPicture,
  goToNextComparisonPicture
} = usePlaylistComparison({
  currentEntity,
  entityList,
  taskTypeMap,
  t
})

// Annotation broadcast (must be defined before useAnnotation)

const { postAnnotationAddition, postAnnotationDeletion, postAnnotationUpdate } =
  useAnnotationBroadcast({
    room,
    userId,
    socket: $socket
  })

// Annotation composable

const annotation = useAnnotation({
  mainCanvasComponent: mainAnnotationCanvas,
  comparisonCanvasComponent: comparisonAnnotationCanvas,
  onionCanvasComponent: onionAnnotationCanvas,
  canvasWrapper,
  annotations,
  isReadOnly: computed(() => !canAnnotateCurrentPreview.value),
  userId,
  store,
  emit,
  getCurrentTime: () => getCurrentTime(),
  getCurrentFrame: () => getCurrentFrame(),
  saveAnnotationsCb: () => saveAnnotations(),
  // The fabric-canvas mouse:move / mouse:up scrub path was retired in
  // favour of the document-level Shift+drag scrub (onShiftScrubMove /
  // onShiftScrubEnd). These Cbs stay as no-ops only because useAnnotation
  // binds them to fabric unconditionally.
  onCanvasMouseMovedCb: () => {},
  onCanvasReleasedCb: () => {},
  isLaserModeOn,
  postAnnotationAddition,
  postAnnotationDeletion,
  postAnnotationUpdate,
  getAdditionalPreviews: () => getAdditionalPreviews()
})

annotation.setCurrentPreviewGetter(() => currentPreview.value)

const {
  fabricCanvas,
  notSaved,
  pencilColor,
  pencilWidth,
  textColor,
  textSize,
  getObjectById,
  addText,
  addTypeArea,
  removeTypeArea,
  deleteSelection,
  addObjectToCanvas,
  removeObjectFromCanvas,
  updateObjectInCanvas,
  isWriting,
  isTypingText,
  getNewAnnotations,
  loadSingleAnnotation,
  loadSingleAnnotationComparison,
  clearComparisonCanvas,
  loadOnionSkin,
  clearOnionCanvas,
  currentShape,
  isShapeMode,
  isEraserModeOn,
  onChangePencilColor,
  onChangePencilWidth,
  onChangeTextColor,
  onChangeTextSize,
  _resetColor,
  _resetPencil,
  resetPencilConfiguration,
  finishStroke,
  pickTool,
  dropStroke,
  onWindowsClosed,
  resetUndoStacks,
  undoLastAction,
  redoLastAction,
  setAnnotationDrawingMode,
  setShapeTool,
  toggleShapeMode,
  clearCanvas,
  leaveFrame,
  copyAnnotations,
  pasteAnnotations,
  fadeObject,
  startAnnotationSaving,
  endAnnotationSaving,
  restoreFailedAnnotations,
  confirmAnnotationsSaved,
  copyAnnotationCanvas,
  compositeLiveAnnotationsOntoCanvas
} = annotation

// Onion skin: ghost the annotations of nearby frames. Persisted like the
// other player preferences.
const isOnionSkinOn = ref(
  preferences.getBoolPreference('player:onionSkinEnabled')
)
const onionSkinFrames = ref(
  Number(preferences.getPreference('player:onionSkinFrames')) || 2
)
watch(isOnionSkinOn, value =>
  preferences.setPreference('player:onionSkinEnabled', value)
)
watch(onionSkinFrames, value =>
  preferences.setPreference('player:onionSkinFrames', value)
)

// FullScreen composable

const {
  fullScreen,
  exit: exitFullScreen,
  toggle: toggleFullScreen
} = useFullScreen({
  container,
  onChange: () => {
    resetHeight()
    setPlayerTimeout(() => {
      if (isCurrentPreviewPicture.value) {
        triggerResize()
        resetHeight()
        resetPictureCanvas()
      }
    }, 300)
  }
})

// Parts a crowded bar hides change without resizing it: the duration comes
// and goes with full screen, the position changes digits.
useBarRoom(buttonBar, barFiller, [
  fullScreen,
  playingEntityIndex,
  () => entityList.value.length
])

// Full screen with the entity strip and the comments folded: the bars
// auto-hide, and once gone they leave the flow so the media fills the
// player. They take their room back as soon as they show again.
const isMovieFullScreen = computed(
  () => fullScreen.value && isEntitiesHidden.value && isCommentsHidden.value
)
const isMediaFullScreen = computed(
  () => isMovieFullScreen.value && isBarsHidden.value
)

// Computed — joinedRoom (needed before usePreviewRoom binds it)

const joinedRoom = computed(() => {
  const r = room.value
  if (!r?.people) return undefined
  return r.people.find(id => id === user.value?.id)
})

// PreviewRoom composable

const previewRoom = usePreviewRoom({
  room,
  userId,
  socket: $socket,
  isPlaying,
  playingEntityIndex,
  currentEntity,
  currentPreview,
  currentPreviewIndex,
  currentFrame: currentFrameMovieOrPicture,
  isRepeating,
  isLaserModeOn,
  isAnnotationsDisplayed,
  isWaveformDisplayed,
  handleIn,
  handleOut,
  speed,
  isComparing,
  taskTypeToCompare,
  revisionToCompare,
  comparisonMode,
  currentComparisonPreviewIndex,
  playEntity: (...args) => playEntity(...args),
  pause: () => pause(),
  play: () => play(),
  setPlayerSpeed: rate => setPlayerSpeed(rate),
  syncComparisonPlayer: () => syncComparisonPlayer(),
  updateProgressBar: f => updateProgressBar(f),
  onWindowResize: () => onWindowResize(),
  findEntity: info => findEntity(info),
  findEntityIndex: info => findEntityIndex(info),
  // Remote version change: the entity still holds the previous preview
  // file id locally. Silent so the receiver does not re-persist the
  // change already saved by the sender.
  changePreviewFile: (entity, previewFile) =>
    changePreviewFile(entity, previewFile, entity.preview_file_id, true),
  setRawPlayerFrame: f => {
    finishStroke()
    rawPlayer.value?.setCurrentFrame(f)
  },
  setCurrentPreviewIndex: index => {
    finishStroke()
    currentPreviewIndex.value = index
  },
  setCurrentTimeRaw: t => setCurrentTimeRaw(t),
  exists: v => v !== null && v !== undefined,
  frameDuration,
  taskMap,
  isCurrentPreviewPicture,
  framesSeenOfPicture,
  getAnnotation: time => getAnnotation(time),
  getObjectById,
  loadAnnotation: a => loadAnnotation(a),
  addObjectToCanvas,
  removeObjectFromCanvas,
  updateObjectInCanvas,
  fadeObject,
  clearCanvas,
  setPanZoom: (x, y, scale) => setPanZoom(x, y, scale),
  setComparisonPanZoom: (x, y, scale) => setComparisonPanZoom(x, y, scale)
})

const {
  openRoom,
  closeRoom,
  joinRoom,
  leaveRoom,
  updateRoomStatus,
  postPanZoomChanged,
  postComparisonPanZoomChanged
} = previewRoom

// Keyboard shortcuts: the common subset goes through this composable;
// PlaylistPlayer-specific keys are handled below in onKeyDown (event.code:
// arrows, Home/End, plus the playlist entity logic). See usePreviewShortcuts
// / isAltLetter for how letter shortcuts are matched.

const { isAltHeld } = usePreviewShortcuts({
  onDelete: () => deleteSelection(),
  onPlayPause: () => togglePlayPause(),
  onPrevAnnotation: () => onPreviousDrawingClicked(),
  onNextAnnotation: () => onNextDrawingClicked(),
  // A tool the user may not use still turns off.
  onAnnotate: () => {
    if (isDrawing.value || canAnnotateCurrentPreview.value) {
      pickTool(onAnnotateClicked)
    }
  },
  onErase: () => {
    if (isEraserModeOn.value || canAnnotateCurrentPreview.value) {
      pickTool(onEraseClicked)
    }
  },
  onUndo: () => {
    if (canAnnotateCurrentPreview.value) undoLastAction()
  },
  onRedo: () => {
    if (canAnnotateCurrentPreview.value) redoLastAction()
  },
  onPrevPreview: () => onPlayPreviousEntityClicked(),
  onNextPreview: () => onPlayNextEntityClicked(),
  onCopy: () => copyAnnotations(),
  onPaste: () => {
    if (canAnnotateCurrentPreview.value) pasteAnnotations()
  },
  onToggleOverlay: () => toggleFullOverlayComparison()
})

// True while a Shift+drag scrub is in progress. Used to make the
// annotation overlay non-interactive so fabric (v6, mouse events on its
// upper-canvas) never sees the gesture — otherwise its per-move hover
// re-render fights the video seek (jerky scrub) and a stray click lands
// on the canvas.
const isScrubbing = ref(false)

// Holding Alt makes the overlay transparent to pointer events so the
// user can pan/drag the underlying media (panzoom captures the events
// directly). The overlay is also made transparent while scrubbing (see
// isScrubbing). Shift stays free for fabric's straight-line constraint,
// and wheel always reaches the media via wheel-target.
const isOverlayInteractive = computed(
  () => !isAltHeld.value && !isScrubbing.value
)

// Two fingers pan and zoom the media, over the annotations too. One finger
// uses the annotation tool turned on (the laser draws), or pans when none
// is.
const isTouchNavigationEnabled = computed(
  () => isCurrentPreviewMovie.value || isCurrentPreviewPicture.value
)
const isAnnotationToolOn = computed(
  () =>
    isDrawing.value ||
    isShapeMode.value ||
    isEraserModeOn.value ||
    isTyping.value
)

const getMainViewer = () => {
  if (isCurrentPreviewMovie.value) return rawPlayer.value
  if (isCurrentPreviewPicture.value) return picturePlayer.value
  return null
}

// A compared movie or picture follows the main media: the fingers on either
// side move the main one. A movie compared with a picture plays in a plain
// video, with its controls.
const getComparisonViewer = () => {
  if (isCurrentPreviewMovie.value && isMovieComparison.value) {
    return rawPlayerComparison.value
  }
  return isPictureComparison.value ? picturePlayerComparison.value : null
}

const getComparisonMedia = () => {
  const viewer = getComparisonViewer()
  return viewer?.getDisplaySurface?.() || viewer?.getPictureElement?.() || null
}

useTouchNavigation({
  container: videoContainer,
  surfaces: () => [
    mainAnnotationCanvas.value?.overlay,
    getMainViewer()?.$el,
    getComparisonViewer()?.$el
  ],
  overlay: () => mainAnnotationCanvas.value?.overlay,
  isAnnotating: isAnnotationToolOn,
  isEnabled: isTouchNavigationEnabled,
  panBy: (dx, dy) => getMainViewer()?.panBy(dx, dy),
  zoomAt: (clientX, clientY, ratio) => {
    const { x, y } = pointOnMainMedia(clientX, clientY, {
      mainArea: getMainViewer()?.$el?.getBoundingClientRect(),
      comparisonArea: getComparisonViewer()?.$el?.getBoundingClientRect(),
      main: mainMediaElement.value?.getBoundingClientRect(),
      compared: getComparisonMedia()?.getBoundingClientRect()
    })
    getMainViewer()?.zoomAt(x, y, ratio)
  }
})

const { cursor: annotationCursor } = useAnnotationCursor({
  isAltHeld,
  isDrawing,
  isTyping,
  isShapeMode,
  isLaserModeOn,
  isEraserModeOn,
  pencilWidth
})

// DOM utility helpers (inlined from domMixin)

const clearFocus = () => {
  document.activeElement?.blur()
}

// Helpers

const isDefaultBackground = background => {
  const defaultId = currentProduction.value?.default_preview_background_file_id
  return defaultId ? background.id === defaultId : background.is_default
}

const triggerResize = () => {
  window.dispatchEvent(new Event('resize'))
}

// Timeouts for the work the player does on itself a little later, like a
// new layout: a closed player has nothing left to work on, so the unmount
// clears them.
const setPlayerTimeout = (callback, delay) => {
  const timeout = setTimeout(() => {
    playerTimeouts.delete(timeout)
    callback()
  }, delay)
  playerTimeouts.add(timeout)
}

const displayBars = () => {
  if (!buttonBar.value) return
  isBarsHidden.value = false
  if (header.value) header.value.style.opacity = 1
  buttonBar.value.style.opacity = 1
  if (progress.value?.$el) progress.value.$el.style.opacity = 1
  if (playlistProgressRef.value?.$el) {
    playlistProgressRef.value.$el.style.opacity = 1
  }
  if (container.value) container.value.style.cursor = 'default'
}

const hideBars = () => {
  isBarsHidden.value = true
  if (header.value) header.value.style.opacity = 0
  if (buttonBar.value) buttonBar.value.style.opacity = 0
  if (progress.value?.$el) progress.value.$el.style.opacity = 0
  if (playlistProgressRef.value?.$el) {
    playlistProgressRef.value.$el.style.opacity = 0
  }
}

// Modal handling

// The panel to add entities belongs to the page, outside the full screen.
const onAddEntitiesClicked = () => {
  if (fullScreen.value) {
    exitFullScreen()
    if (props.isAddingEntity) return
  }
  emit('show-add-entities')
}

const showDeleteModal = () => {
  modals.value.delete = true
}

const hideDeleteModal = () => {
  modals.value.delete = false
}

const closeModals = () => {
  Object.keys(modals.value).forEach(modal => {
    modals.value[modal] = false
  })
}

const showTaskTypeModal = () => {
  modals.value.taskType = true
}

const hideTaskTypeModal = () => {
  modals.value.taskType = false
}

const confirmChangeTaskType = taskTypeId => {
  emit('task-type-changed', taskTypeId)
  modals.value.taskType = false
}

const confirmUpdateToLatestVersion = () => {
  emit('update-to-latest-version')
  modals.value.taskType = false
}

const onNotifyClientsClicked = () => {
  modals.value.notifyClients = true
  success.value.notifyClients = false
  errors.value.notifyClients = false
}

const onShareLinksUpdated = count => {
  hasActiveShareLinks.value = count > 0
}

const confirmNotifyClients = async ({ studioId, departmentId }) => {
  loading.value.notifyClients = true
  errors.value.notifyClients = false
  success.value.notifyClients = false
  try {
    await store.dispatch('notifyClients', {
      playlist: props.playlist,
      studioId,
      departmentId
    })
    success.value.notifyClients = true
  } catch (err) {
    console.error(err)
    errors.value.notifyClients = true
  } finally {
    loading.value.notifyClients = false
  }
}

const confirmRemovePlaylist = async () => {
  loading.value.deletePlaylist = true
  errors.value.deletePlaylist = false
  try {
    await store.dispatch('deletePlaylist', { playlist: props.playlist })
    emit('playlist-deleted')
    modals.value.delete = false
  } catch (err) {
    console.error(err)
    errors.value.deletePlaylist = true
  } finally {
    loading.value.deletePlaylist = false
  }
}

// Entity helpers

const findEntity = entityInfo => {
  const entityId = entityInfo.entity_id
  const previewFileId = entityInfo.preview_file_id
  return entityList.value.find(
    s => s.id === entityId && s.preview_file_id === previewFileId
  )
}

const findEntityIndex = entityInfo => {
  const entityId = entityInfo.entity_id
  const previewFileId = entityInfo.preview_file_id
  return entityList.value.findIndex(
    s => s.id === entityId && s.preview_file_id === previewFileId
  )
}

// — Progressive mounting of the entity strip
const RENDER_BATCH_SIZE = 40
let renderHandle = null
let renderHandleIsIdle = false

const cancelProgressiveRender = () => {
  if (renderHandle === null) return
  if (renderHandleIsIdle && window.cancelIdleCallback) {
    window.cancelIdleCallback(renderHandle)
  } else {
    clearTimeout(renderHandle)
  }
  renderHandle = null
}

const scheduleRenderStep = step => {
  if (window.requestIdleCallback) {
    renderHandleIsIdle = true
    renderHandle = window.requestIdleCallback(step, { timeout: 200 })
  } else {
    renderHandleIsIdle = false
    renderHandle = setTimeout(step, 0)
  }
}

const startProgressiveRender = () => {
  cancelProgressiveRender()
  const total = entityList.value.length
  // Keep whatever is already mounted: a same-content list replacement
  // (reorder) must not unmount the strip beyond the first batch. Fresh
  // playlists reset the count through resetPlaylist.
  renderedEntityCount.value = Math.min(
    Math.max(RENDER_BATCH_SIZE, renderedEntityCount.value),
    total
  )
  const step = () => {
    renderHandle = null
    const total = entityList.value.length
    if (renderedEntityCount.value >= total) return
    renderedEntityCount.value = Math.min(
      renderedEntityCount.value + RENDER_BATCH_SIZE,
      total
    )
    if (renderedEntityCount.value < total) scheduleRenderStep(step)
  }
  if (renderedEntityCount.value < total) scheduleRenderStep(step)
}

// Make sure a given entity is mounted before we try to scroll to or play it,
// even if the progressive filler has not reached it yet (e.g. jump ahead).
const ensureEntityRendered = index => {
  if (index < 0) return
  const target = Math.min(index + RENDER_BATCH_SIZE, entityList.value.length)
  if (target > renderedEntityCount.value) renderedEntityCount.value = target
}

const scrollToEntity = (index, retry = true) => {
  // Template uses `:ref="'entity-' + index"` inside a v-for; Vue 3
  // registers each on the parent's refs object. We have to reach into
  // the instance because `<script setup>` has no implicit `$refs`.
  const refs = instance.refs
  const entry = refs?.[`entity-${index}`]
  const entityRef = Array.isArray(entry) ? entry[0] : entry
  const playlistEl = playlistedEntities.value
  if (!entityRef) {
    // Not mounted yet (progressive render): mount it then scroll once.
    if (retry && index >= 0 && index < entityList.value.length) {
      ensureEntityRendered(index)
      nextTick(() => scrollToEntity(index, false))
    }
    return
  }
  if (!playlistEl) return
  const entityWidget = entityRef.$el
  const entity = entityList.value[index]
  annotations.value = entity?.preview_file_annotations || []
  if (!entityWidget) return
  const margin = 30
  const rect = entityWidget.getBoundingClientRect()
  const listRect = playlistEl.getBoundingClientRect()
  const isRight = rect.right > listRect.right - margin
  const isLeft = rect.left < listRect.left - margin
  if (isLeft) {
    const scrollingRequired = rect.left - listRect.left - margin
    playlistEl.scrollLeft = playlistEl.scrollLeft + scrollingRequired
  } else if (isRight) {
    const scrollingRequired = rect.right - listRect.right + margin
    playlistEl.scrollLeft = playlistEl.scrollLeft + scrollingRequired
  }
}

const scrollToRight = () => {
  if (entityList.value.length > 0) {
    scrollToEntity(entityList.value.length - 1)
  }
}

const entityListClicked = entityIndex => {
  playEntity(entityIndex)
  currentPreviewIndex.value = 0
  updateRoomStatus()
}

const removeEntity = ({ entity, previewFileId }) => {
  emit('remove-entity', { entity, previewFileId })
}

// Playback controls (delegating to underlying players)

const playClicked = () => {
  play()
  updateRoomStatus()
}

const pauseClicked = () => {
  pause()
  updateRoomStatus()
}

const play = () => {
  finishStroke()
  if (playingPictureTimeout) clearTimeout(playingPictureTimeout)
  if (isFullMode.value) {
    if (
      fullPlaylistPlayer.value.currentTime >=
      fullPlaylistPlayer.value.duration - frameDuration.value
    ) {
      setPlaylistProgress(0)
      progress.value.updateProgressBar(0)
      nextTick(playFullBuild)
    } else {
      playFullBuild()
    }
  } else if (isCurrentPreviewPicture.value) {
    playPicture()
  } else if (isCurrentPreviewSound.value) {
    playSound()
  } else if (isCurrentPreviewModel.value) {
    playModel()
  } else {
    if (!rawPlayer.value) return
    _setCurrentTimeOnHandleIn()
    rawPlayer.value.play()
    if (isComparing.value) rawPlayerComparison.value?.play()
    isPlaying.value = rawPlayer.value.isPlaying
  }
  lastShownWhilePlaying = null
  clearCanvas()
}

const playFullBuild = () => {
  fullPlaylistPlayer.value.play()
  isPlaying.value = true
  _runPlaylistProgressUpdateLoop()
}

const _setCurrentTimeOnHandleIn = () => {
  if (handleIn.value > 1 && frameNumber.value < handleIn.value) {
    rawPlayer.value.setCurrentTimeRaw(frameStartTime(handleIn.value, fps.value))
    syncComparisonPlayer()
  }
}

const _runPlaylistProgressUpdateLoop = () => {
  cancelAnimationFrame(playLoop)
  // Sample the real player time each animation frame so the progress bar stays
  // smooth, instead of a coarse setInterval(1000 / fps) tick.
  const update = () => {
    const player = fullPlaylistPlayer.value
    if (!player) return
    setPlaylistProgress(player.currentTime)
    if (currentEntity.value) {
      const entityTime = player.currentTime - currentEntity.value.start_duration
      const frame = entityTime * fps.value
      progress.value?.updateProgressBar(frame)
    }
    playLoop = requestAnimationFrame(update)
  }
  playLoop = requestAnimationFrame(update)
}

const _stopPlaylistProgressUpdateLoop = () => {
  cancelAnimationFrame(playLoop)
}

const pause = () => {
  resetCanvasVisibility()
  if (isFullMode.value) {
    fullPlaylistPlayer.value.pause()
    isPlaying.value = false
    _stopPlaylistProgressUpdateLoop()
  } else if (isCurrentPreviewMovie.value) {
    // The viewer pauses on the frame on screen. The comparison viewer is
    // mounted even when not comparing: seeking the movie again for it
    // moved the picture off that frame.
    rawPlayer.value?.pause()
    if (isComparing.value) {
      rawPlayerComparison.value?.pause(rawPlayer.value?.getCurrentFrame())
    }
  } else if (isCurrentPreviewSound.value) {
    soundPlayer.value?.pause()
  } else if (isCurrentPreviewModel.value) {
    modelPlayer.value?.pause()
  }
  isPlaying.value = false
}

const playEntity = (entityIndex, updateFullPlaylist = true, frame = -1) => {
  ensureEntityRendered(entityIndex)
  const entity = entityList.value[entityIndex]
  const wasDrawing = isDrawing.value === true
  lastShownWhilePlaying = null
  leaveFrame()
  framesSeenOfPicture.value = 1
  playingEntityIndex.value = entityIndex
  // A frame clicked on the playlist bar waits for the sound's duration.
  pendingSoundFrame =
    entity && isSoundPreview(entity.preview_file_extension) && frame > 0
      ? frame
      : null
  if (entity && isMoviePreview(entity.preview_file_extension)) {
    // The handles otherwise stay those of the previous entity until its
    // metadata loads, and a playing switch seeked on them.
    resetHandles(entity)
    nextTick(() => {
      scrollToEntity(playingEntityIndex.value)
      rawPlayer.value?.loadEntity(entityIndex)
      annotations.value = entity.preview_file_annotations || []
      onProgressChanged(frame + 1, false)
      if (isComparing.value) {
        rawPlayerComparison.value?.loadEntity(entityIndex)
      }
      if (isPlaying.value) {
        if (!isFullMode.value) {
          rawPlayer.value.play()
          if (isComparing.value) rawPlayerComparison.value?.play()
        }
      } else {
        if (updateFullPlaylist) {
          if (isFullMode.value && !isPlaying.value) {
            fullPlaylistPlayer.value.currentTime = entity.start_duration
            playlistProgress.value = entity.start_duration
          } else if (!isFullMode.value) {
            playlistProgress.value = entity.start_duration
          }
        }
        resetCanvasVisibility()
      }
    })
  } else {
    // Keep the video decoder on the selected entity even when its main
    // preview is not a movie: switching to a video sub-element of a
    // multi-element revision reloads from the decoder's current index.
    nextTick(() => {
      rawPlayer.value?.loadEntity(entityIndex, 0, true)
    })
    // The comparison shows movies only: its movie would play on, hidden.
    rawPlayerComparison.value?.pause()
    // Unlike movies, pictures have no time-update channel driving the
    // playlist playhead: jump it to the entity's slot here, even while
    // playing. Strip clicks/drags pass updateFullPlaylist=false and keep
    // their exact clicked position.
    if (updateFullPlaylist && entity) {
      if (isFullMode.value && !isPlaying.value) {
        fullPlaylistPlayer.value.currentTime = entity.start_duration
        playlistProgress.value = entity.start_duration
      } else if (!isFullMode.value) {
        playlistProgress.value = entity.start_duration
      }
    }
    const ann = getAnnotation(0)
    if (!isPlaying.value) loadAnnotation(ann)
    // Only a picture takes the pencil back: past a sound or a document, it
    // stays off.
    if (wasDrawing && isPicturePreview(entity?.preview_file_extension)) {
      setPlayerTimeout(() => {
        if (!canAnnotateCurrentPreview.value) return
        isDrawing.value = true
        setAnnotationDrawingMode(true)
      }, 100)
    }
    if (isPlaying.value && entity) {
      if (isSoundPreview(entity.preview_file_extension)) {
        // A build holds the movies only, and plays its own sound.
        if (!isFullMode.value) playSound()
      } else if (
        // Entities without any preview borrow the picture timer so
        // continuous playback holds their slot and then moves on instead
        // of stalling.
        isPicturePreview(entity.preview_file_extension) ||
        !entity.preview_file_id
      ) {
        playPicture()
      } else if (isModelPreview(entity.preview_file_extension)) {
        // The viewer gets the model on the next render. One that landed
        // while hidden fires no load then: nothing else starts its animation.
        // Back on the same entry, another of its files can still be on screen.
        nextTick(() => {
          if (isPlaying.value && isCurrentPreviewModel.value) playModel()
        })
      }
    }
  }
  scrollToEntity(playingEntityIndex.value)
}

const syncComparisonPlayer = () => {
  if (
    rawPlayer.value &&
    rawPlayerComparison.value &&
    isComparing.value &&
    rawPlayerComparison.value.currentPlayer
  ) {
    const t = rawPlayer.value.getCurrentTimeRaw()
    rawPlayerComparison.value.setCurrentTimeRaw(t)
  }
}

// Size the anchor div to the aspect-fitted content rect of the
// comparison <video>. The video element itself takes the full container
// height with the actual content letterboxed inside, so we can't pass it
// straight to AnnotationCanvas. Mirrors the math used in resetCanvasSize
// for the main canvas wrapper.
const updateComparisonAnchor = () => {
  const player = rawPlayerComparison.value
  const anchor = comparisonContentAnchor.value
  const container = videoContainer.value
  if (!player || !anchor || !container) return
  // The display canvas is already aspect-fitted, so the ratio math mostly no-ops.
  const playerEl = player.getDisplaySurface?.() || player.$el
  const ratio = player.getVideoRatio()
  const fullWidth = playerEl.offsetWidth
  const fullHeight = playerEl.offsetHeight
  const playerRect = playerEl.getBoundingClientRect()
  const containerRect = container.getBoundingClientRect()
  let width, height, leftOffset, topOffset
  if (!ratio) {
    width = fullWidth
    height = fullHeight
    leftOffset = 0
    topOffset = 0
  } else if (fullWidth > fullHeight * ratio) {
    width = fullHeight * ratio
    height = fullHeight
    leftOffset = (fullWidth - width) / 2
    topOffset = 0
  } else {
    width = fullWidth
    height = fullWidth / ratio
    leftOffset = 0
    topOffset = (fullHeight - height) / 2
  }
  anchor.style.left = `${playerRect.left - containerRect.left + leftOffset}px`
  anchor.style.top = `${playerRect.top - containerRect.top + topOffset}px`
  anchor.style.width = `${width}px`
  anchor.style.height = `${height}px`
}

// A sound has no frames of its own: the keys step it by a frame of the
// playlist, up to the start of its last frame like a movie.
const seekSoundFrame = frame => {
  const lastFrame = Math.round(soundDuration.value * fps.value) - 1
  if (lastFrame < 0) return
  const target = Math.min(Math.max(frame, 0), lastFrame)
  soundPlayer.value?.setCurrentTime(target / fps.value)
}

// The tolerance keeps a time read back from a frame seek on that frame.
const currentSoundFrame = () =>
  Math.floor(currentTimeRaw.value * fps.value + 0.001)

const goPreviousFrame = () => {
  leaveFrame()
  if (isFullMode.value) {
    let previousFrameTime =
      fullPlaylistPlayer.value.currentTime - frameDuration.value
    const previousFrame = Math.round(previousFrameTime * fps.value)
    const entityPosition = playlistShotPosition.value[previousFrame]
    if (!entityPosition) return
    const entityIndex = entityPosition.index
    const entity = entityList.value[entityIndex]
    if (entityIndex !== playingEntityIndex.value) {
      const shotTime = entity.preview_file_duration
      const endFrame = Math.round(shotTime * fps.value)
      playEntity(entityIndex, false, endFrame)
      onProgressChanged(endFrame, false)
    }
    previousFrameTime = previousFrame / fps.value
    setFullPlayerTime(previousFrameTime)
  } else if (isCurrentPreviewSound.value) {
    seekSoundFrame(currentSoundFrame() - 1)
  } else {
    if (!rawPlayer.value) return
    rawPlayer.value.goPreviousFrame()
    if (isComparing.value) syncComparisonPlayer()
    // The time of the frame the step sent, as drawings are saved: the
    // movie time runs ahead of frame * frameDuration along the movie.
    const time = currentTimeRaw.value
    const ann = getAnnotation(time)
    if (ann) loadSingleAnnotation(ann)
    if (isComparing.value && !isComparisonOverlay.value) {
      loadComparisonAnnotation(time)
    }
  }
}

const goNextFrame = () => {
  if (isFullMode.value) {
    leaveFrame()
    let nextFrameTime =
      fullPlaylistPlayer.value.currentTime + frameDuration.value
    const nextFrame = Math.round(nextFrameTime * fps.value)
    const entityIndex = playlistShotPosition.value[nextFrame]?.index
    if (entityIndex !== undefined && entityIndex !== playingEntityIndex.value) {
      playEntity(entityIndex, false)
    }
    nextFrameTime = nextFrame / fps.value
    setFullPlayerTime(nextFrameTime)
  } else if (isCurrentPreviewSound.value) {
    seekSoundFrame(currentSoundFrame() + 1)
  } else {
    if (!rawPlayer.value) return
    const nextFrameTime =
      rawPlayer.value.getCurrentTimeRaw() + frameDuration.value + 0.0001
    const nextFrame = Math.round(nextFrameTime * fps.value)
    // On the last frame the movie does not move and no frame reloads the
    // drawing: the canvas keeps it.
    if (nextFrame >= nbFrames.value) return
    leaveFrame()
    rawPlayer.value.goNextFrame()
    if (isComparing.value) syncComparisonPlayer()
    // The time of the frame the step sent, as drawings are saved: the
    // movie time runs ahead of frame * frameDuration along the movie.
    const time = currentTimeRaw.value
    const ann = getAnnotation(time)
    if (ann) loadSingleAnnotation(ann)
    if (isComparing.value && !isComparisonOverlay.value) {
      loadComparisonAnnotation(time)
    }
  }
}

// Like a click on the progress bar, which also shows the drawing of the
// frame reached. A playing movie only jumps, as in the preview player:
// loading the drawing would pause it. A picture and the movie of the full
// mode stay as they are.
const goToFrame = frame => {
  if (isFullMode.value) return
  if (isCurrentPreviewSound.value) {
    seekSoundFrame(frame)
    return
  }
  if (!isCurrentPreviewMovie.value) return
  if (isPlaying.value) rawPlayer.value?.setCurrentFrame(frame)
  else onProgressChanged(frame)
}

const goPreviousDrawing = () => {
  try {
    const previous = getPreviousAnnotationTime(currentTimeRaw.value)
    // Without a drawing to go to, the one on screen stays.
    if (!previous) return
    leaveFrame()
    // Seek by the annotation's time, not its stored frame: .frame can be
    // stale (off by one, or a zero-padded string) and lands on the wrong
    // frame. See PreviewPlayer.jumpToAnnotationFrame.
    const annotationTime = Math.round(previous.time / frameDuration.value)
    if (isFullMode.value) {
      setFullPlayerTime(annotationTime / fps.value)
    } else {
      // It seeks with the nudge of setCurrentFrame: an exact seek on the
      // start of the last frame can land Chromium on the very end.
      onProgressChanged(annotationTime, true)
    }
    if (isComparing.value) syncComparisonPlayer()
  } catch (err) {
    console.error('wrong call from unexpected player', err)
  }
}

const goNextDrawing = () => {
  try {
    const next = getNextAnnotationTime(currentTimeRaw.value)
    if (!next) return
    leaveFrame()
    // Seek by time, not the stale .frame — see goPreviousDrawing.
    const annotationTime = Math.round(next.time / frameDuration.value)
    if (isFullMode.value) {
      setFullPlayerTime(annotationTime / fps.value)
    } else {
      onProgressChanged(annotationTime, true)
    }
    if (isComparing.value) syncComparisonPlayer()
  } catch (err) {
    console.error('wrong call from unexpected player', err)
  }
}

const setFullPlayerTime = newTime => {
  if (!currentEntity.value) return
  fullPlaylistPlayer.value.currentTime = newTime
  setPlaylistProgress(newTime)
  const entityTime = newTime - currentEntity.value.start_duration
  const frame = entityTime * fps.value
  progress.value.updateProgressBar(frame + 1)
}

const onScrubStart = () => {
  buttonBar.value?.classList.add('unselectable')
}

const onScrubEnd = () => {
  buttonBar.value?.classList.remove('unselectable')
}

const onProgressChanged = (frame, updatePlaylistProgress = true) => {
  // The sound tells its new time back, and onSoundTimeUpdate moves the bars.
  if (isCurrentPreviewSound.value) {
    soundPlayer.value?.setCurrentTime(frame * frameDuration.value)
    return
  }
  leaveFrame()
  if (isCurrentPreviewPicture.value) {
    framesSeenOfPicture.value = frame + 1
    // The timer counts from the frame it starts on.
    if (isPlaying.value) playPicture()
  } else {
    rawPlayer.value.setCurrentFrame(frame)
    syncComparisonPlayer()
  }
  const time = frame * frameDuration.value
  const ann = getAnnotation(time)
  if (ann) {
    loadAnnotation(ann)
  } else if (isComparing.value && !isComparisonOverlay.value) {
    loadComparisonAnnotation(time)
  }
  sendUpdatePlayingStatus()
  onFrameUpdate(frame)
  if (updatePlaylistProgress && currentEntity.value) {
    const start = currentEntity.value.start_duration
    const time = (frame - 1) / fps.value + start
    // Keep the playlist cursor in sync on scrub/seek in every mode, not only
    // full mode; the concatenated player only exists in full mode.
    if (isFullMode.value) {
      fullPlaylistPlayer.value.currentTime = time
    }
    playlistProgress.value = time
  }
}

// Only the moved handle is saved: the other one shows either the clip
// bound of the revision on screen, or a trim set on another revision.
const _saveHandles = handles => {
  const action = { asset: 'editAsset', shot: 'editShot' }[
    props.playlist?.for_entity
  ]
  const source = getTrimSource(currentEntity.value)
  if (!action || !source) return
  store
    .dispatch(action, {
      id: source.id,
      data: { ...source.data, ...handles }
    })
    .catch(console.error)
}

// The progress bar still ends a drag started before the handles froze.
const onHandleInChanged = ({ frameNumber: f, save }) => {
  if (areHandlesReadOnly.value) return
  handleIn.value = f
  if (save) _saveHandles({ handle_in: f })
  updateRoomStatus()
}

const onHandleOutChanged = ({ frameNumber: f, save }) => {
  if (areHandlesReadOnly.value) return
  handleOut.value = f
  // An end handle at the clip end is no trim: saving that frame would
  // stop a longer revision at the length of the one on screen.
  if (save) _saveHandles({ handle_out: f < nbFrames.value ? f : null })
  updateRoomStatus()
}

const onPreviousFrameClicked = () => {
  clearFocus()
  goPreviousFrame()
  sendUpdatePlayingStatus()
}

const onNextFrameClicked = () => {
  clearFocus()
  goNextFrame()
  sendUpdatePlayingStatus()
}

const onPreviousDrawingClicked = () => {
  clearFocus()
  goPreviousDrawing()
  sendUpdatePlayingStatus()
}

const onNextDrawingClicked = () => {
  clearFocus()
  goNextDrawing()
  sendUpdatePlayingStatus()
}

// Toggle play/pause without touching focus, so the Alt+P shortcut
// can fire from inside the comment textarea without losing the
// caret. The click handler below adds the focus reset.
const togglePlayPause = () => {
  if (!isPlaying.value) {
    playClicked()
  } else {
    pauseClicked()
    // The frame the viewer paused on, as drawings are saved.
    const ann = getAnnotation(currentTimeRaw.value)
    if (ann) loadAnnotation(ann)
    updateRoomStatus()
  }
}

const onPlayPauseClicked = () => {
  clearFocus()
  togglePlayPause()
}

const onVideoRepeated = () => {
  if (!isCommentsHidden.value) clearFocus()
  if (isComparing.value) {
    syncComparisonPlayer()
    rawPlayerComparison.value?.play()
  }
}

const onRepeatClicked = () => {
  clearFocus()
  isRepeating.value = !isRepeating.value
  updateRoomStatus()
}

// phones review on the go: low definition whatever the studio default, and
// no entity strip next to the media in landscape. The temporary playlist
// opens its comments; the page reads first, and keeps them behind the button
// of the bar.
const applyPhoneDefaults = () => {
  if (props.tempMode) isCommentsHidden.value = false
  isHd.value = false
  if (isPhoneLandscape.value) isEntitiesHidden.value = true
}

// iPhones cannot put an element full screen: phones fill the modal, or the
// player of the page, with the media instead, and get their panels back on
// the way out.
let panelsBeforePhoneFullScreen = null
const togglePhoneFullScreen = () => {
  if (isPhoneFullScreen.value) {
    isCommentsHidden.value = panelsBeforePhoneFullScreen.isCommentsHidden
    isEntitiesHidden.value = panelsBeforePhoneFullScreen.isEntitiesHidden
    isPhoneFullScreen.value = false
  } else {
    panelsBeforePhoneFullScreen = {
      isCommentsHidden: isCommentsHidden.value,
      isEntitiesHidden: isEntitiesHidden.value
    }
    isCommentsHidden.value = true
    isEntitiesHidden.value = true
    isPhoneFullScreen.value = true
  }
}

const onFullscreenClicked = () => {
  if (isPhone.value) {
    togglePhoneFullScreen()
    return
  }
  if (fullScreen.value) {
    removeTypeArea()
  } else {
    addTypeArea()
  }
  toggleFullScreen()
}

const reloadAnnotations = (current = true) => {
  if (!annotations.value) return
  annotations.value = annotations.value.map(a => ({ ...a }))
  if (current) reloadCurrentAnnotation()
}

const reloadCurrentAnnotation = () => {
  let time = roundToFrame(currentTimeRaw.value, fps.value) || 0
  if (isCurrentPreviewPicture.value) time = 0
  const ann = getAnnotation(time)
  if (ann) {
    loadAnnotation(ann)
  } else if (
    isComparing.value &&
    !isComparisonOverlay.value &&
    !isPlaying.value
  ) {
    loadComparisonAnnotation(time)
  }
}

const onFilmClicked = () => {
  isEntitiesHidden.value = !isEntitiesHidden.value
  triggerResize()
  nextTick(() => {
    resetHeight()
    scrollToEntity(playingEntityIndex.value)
  })
}

const getCurrentTime = () => {
  // A picture / model / pdf preview has a single canonical time (0),
  // so pin annotations to frame 0 there. Without this the playlist
  // scrub position leaks into the annotation key and strokes drawn
  // mid-shot disappear when the user comes back to the start.
  if (!isCurrentPreviewMovie.value) return 0
  // 4-decimal rounding only: toPrecision(4) keeps 4 significant digits and
  // quantized times past 100s, landing annotations on neighbouring frames.
  // Chromium can stand a new list a frame before its start: a stroke drawn
  // then belongs to the first frame.
  return Math.max(roundToFrame(currentTimeRaw.value, fps.value) || 0, 0)
}

const getCurrentFrame = () => {
  // Persist the 1-based frame of the movie (currentFrame; a production can
  // start the counter at the shot's frame_in instead), as a number. It was
  // stored as the zero-padded display string from formatFrame. Before the
  // start, as for the time, the first frame.
  return Math.max(parseInt(currentFrame.value), 1)
}

const setCurrentTimeRaw = time => {
  const roundedTime = roundToFrame(time, fps.value) || 0
  const frame = roundedTime / frameDuration.value
  if (rawPlayer.value) {
    rawPlayer.value.setCurrentFrame(frame)
    syncComparisonPlayer()
    const isChromium = !!window.chrome
    const change = isChromium ? 0.0001 : 0
    currentTimeRaw.value = roundedTime + change
    updateProgressBar()
  }
  return roundedTime
}

const getSortedAnnotations = () => {
  const anns = annotations.value
  anns.sort((a, b) => a.time - b.time)
  return anns
}

const getNextAnnotationTime = time => {
  const anns = getSortedAnnotations()
  if (isCurrentPreviewMovie.value) {
    time = roundToFrame(time, fps.value)
    return anns.find(a => roundToFrame(a.time, fps.value) > time + 0.0001)
  } else if (isCurrentPreviewPicture.value) {
    return anns.find(a => a.time === 0)
  }
}

const getPreviousAnnotationTime = time => {
  const anns = getSortedAnnotations()
  if (isCurrentPreviewMovie.value) {
    time = roundToFrame(time, fps.value)
    return anns.findLast(
      a => roundToFrame(a.time, fps.value) < time - 1 / fps.value + 0.0001
    )
  } else if (isCurrentPreviewPicture.value) {
    return anns.find(a => a.time === 0)
  }
}

const onCommentClicked = () => {
  isCommentsHidden.value = !isCommentsHidden.value
  triggerResize()
  nextTick(() => {
    taskInfoRef.value?.focusCommentTextarea()
    resetHeight()
  })
}

// Refresh the current entity's task status so the playlist progress bar
// reflects the new status right after the comment is posted (otherwise the
// fields stay the ones captured when the playlist was loaded).
const onCommentAdded = () => {
  const entity = currentEntity.value
  if (!entity) return
  const task = taskMap.value.get(entity.preview_file_task_id)
  if (!task) return
  const taskStatus = taskStatusMap.value.get(task.task_status_id)
  if (!taskStatus) return
  entity.task_status_id = task.task_status_id
  entity.task_status_color = taskStatus.color
}

const setPlayerSpeed = rate => {
  rawPlayer.value?.setSpeed(rate)
  rawPlayerComparison.value?.setSpeed(rate)
}

const onFrameUpdate = frame => {
  const isChromium = !!window.chrome
  const change = isChromium ? 0.0001 : 0
  currentTimeRaw.value = frame * frameDuration.value + change
  currentTime.value = formatToTimecode(frame, fps.value)
  updateProgressBar()
  if (isShowAnnotationsWhilePlaying.value) {
    const ann = getAnnotation(currentTimeRaw.value)
    // Repaint only when the displayed annotation changes: clearing and
    // rebuilding fabric objects (async PSStroke deserialization) on
    // EVERY frame tick churned constantly with the option enabled.
    if (ann !== lastShownWhilePlaying) {
      lastShownWhilePlaying = ann || null
      clearCanvas()
      if (ann) loadSingleAnnotation(ann)
      if (isComparing.value && !isComparisonOverlay.value) {
        loadComparisonAnnotation(currentTimeRaw.value)
      }
    }
  }
  // A picture moves on with its own timer, not on the frame count of a
  // movie, and so does a movie of no length, which cannot be read.
  if (
    props.playlist &&
    isPlaying.value &&
    isCurrentPreviewMovie.value &&
    nbFrames.value > 0
  ) {
    const hasHandles =
      isTrimmedPlaylist.value &&
      currentPreviewIndex.value === 0 &&
      handleOut.value < nbFrames.value
    // With rVFC the trim loop is enforced inside MultiVideoViewer at the
    // paint decision; this detection only remains the fallback for the
    // rAF pipeline and the entity-chaining (non-repeat) path.
    const reachedEnd = hasHandles
      ? frameNumber.value >= handleOut.value
      : frameNumber.value >= nbFrames.value - 1
    if (reachedEnd) {
      if (isRepeating.value) {
        const startFrame = hasHandles ? handleIn.value : 0
        // Raw frame-start seek: setCurrentFrame goes through
        // runSetCurrentTime, whose re-entrancy gate can drop the loop
        // seek and let the clip play through to its real end.
        const startTime = frameStartTime(startFrame, fps.value)
        rawPlayer.value?.setCurrentTimeRaw(startTime)
        rawPlayerComparison.value?.setCurrentTimeRaw(startTime)
      } else {
        onPlayNext()
      }
    }
  }
  if (
    isCurrentPreviewMovie.value &&
    wavesurfer &&
    isWaveformDisplayed.value &&
    maxDurationRaw.value > 0
  ) {
    // Guard the divisor: while a playlist reset is in flight the next
    // media's duration isn't known yet (maxDurationRaw is 0), and seeking
    // to a non-finite position throws in WaveSurfer's currentTime setter.
    // Throttled: seekTo repaints wavesurfer internals, and a per-frame
    // call is invisible on a 60px strip.
    const now = performance.now()
    if (now - lastWaveformSeek > 200) {
      lastWaveformSeek = now
      wavesurfer.seekTo(currentTimeRaw.value / maxDurationRaw.value)
    }
  }
  nextTick(() => {
    const actions = onNextTimeUpdateActions.value
    actions.forEach(action => action())
    onNextTimeUpdateActions.value = []
  })
}

const onMaxDurationUpdate = duration => {
  // Chromium reports Infinity for duration-less/fragmented mp4s; treat a
  // non-finite duration as unknown so it can't reach the seek path.
  if (Number.isFinite(duration) && duration > 0) {
    duration = floorToFrame(duration, fps.value)
    maxDurationRaw.value = duration
    maxDuration.value = formatToTimecode(nbFrames.value, fps.value)
    resetHandles()
  } else {
    maxDurationRaw.value = 0
    maxDuration.value = '00:00:00:00'
  }
}

const onMouseMove = () => {
  if (buttonBar.value && buttonBar.value.style.opacity !== '1') {
    displayBars()
  }
  if (isMovieFullScreen.value) {
    if (autoHideTimer) clearTimeout(autoHideTimer)
    autoHideTimer = setTimeout(() => {
      if (isMovieFullScreen.value) hideBars()
    }, 2000)
  }
}

// A movie that cannot be read keeps its slot on the strip.
const getHeldFrames = entityIndex =>
  isCurrentPreviewMovie.value
    ? entityList.value[entityIndex]?.playlist_nb_frames
    : framesPerImage.value[entityIndex]

// Play goes on from the frame shown, like a movie, unless it is the last.
const playPicture = () => {
  if (playingPictureTimeout) clearTimeout(playingPictureTimeout)
  if (framesSeenOfPicture.value >= getHeldFrames(playingEntityIndex.value)) {
    framesSeenOfPicture.value = 1
  }
  isPlaying.value = true
  playingPictureTimeout = setTimeout(() => {
    continuePlayingPlaylist(
      playingEntityIndex.value,
      Date.now() - (1000 * framesSeenOfPicture.value) / fps.value
    )
  }, 100)
}

// After a move to a sound, the viewer shows up, or gets the new file, on the
// next render.
const playSound = () => {
  if (playingPictureTimeout) clearTimeout(playingPictureTimeout)
  isPlaying.value = true
  nextTick(() => {
    if (isPlaying.value && isCurrentPreviewSound.value) {
      soundPlayer.value?.play()
    }
  })
}

// A sound has no time update to chain the playlist on, like a movie does:
// its end does it.
const onSoundEnded = () => {
  if (!isPlaying.value) return
  if (isRepeating.value) playSound()
  else onPlayNextEntity()
}

// A sound that cannot be read keeps its slot like an entity without
// preview, then the playlist moves on.
const onSoundPlayFailed = () => {
  if (isPlaying.value) playPicture()
}

// The viewer tells it only for a movie it plays, before the playlist knows it
// plays.
const onMoviePlayFailed = () => {
  if (isCurrentPreviewMovie.value) playPicture()
}

// The playlist bar gives a sound the fixed slot of an entity without
// duration: the sound is spread over it.
const slotFrameToSoundTime = frame => {
  const slotFrames = currentEntity.value?.playlist_nb_frames
  return slotFrames ? (frame / slotFrames) * soundDuration.value : 0
}

const soundTimeToSlotTime = time => {
  const slotFrames = currentEntity.value?.playlist_nb_frames || 0
  return soundDuration.value
    ? ((time / soundDuration.value) * slotFrames) / fps.value
    : 0
}

// A duration of 0 starts each load: the time restarts with the sound.
const onSoundDurationChanged = duration => {
  soundDuration.value = duration
  if (!duration) {
    currentTimeRaw.value = 0
    currentTime.value = formatTime(0, fps.value)
  }
  if (duration && pendingSoundFrame !== null) {
    soundPlayer.value?.setCurrentTime(slotFrameToSoundTime(pendingSoundFrame))
    pendingSoundFrame = null
  }
}

const onSoundTimeUpdate = time => {
  if (!isCurrentPreviewSound.value) return
  currentTimeRaw.value = time
  currentTime.value = formatTime(time, fps.value)
  progress.value?.updateProgressBar(time * fps.value)
  if (!isFullMode.value && currentEntity.value) {
    playlistProgress.value =
      currentEntity.value.start_duration + soundTimeToSlotTime(time)
  }
}

const playModel = () => {
  if (playingPictureTimeout) clearTimeout(playingPictureTimeout)
  isPlaying.value = true
  modelPlayer.value?.play(objectModel.value.currentAnimation)
}

// Size the main anchor div to the aspect-fit content rect of the
// current main preview. AnnotationCanvas reads it as `mediaElement` and
// overlays the matching area. Movies use the comparison-style math
// (rawPlayer.$el + getVideoRatio), pictures use natural dimensions and
// the video-container minus any comparison space.
const updateMainAnchor = () => {
  const anchor = mainContentAnchor.value
  if (!anchor) return

  if (isCurrentPreviewMovie.value && rawPlayer.value) {
    const playerEl = rawPlayer.value.$el
    const containerRect = videoContainer.value?.getBoundingClientRect()
    if (!containerRect) return
    const playerRect = playerEl.getBoundingClientRect()
    const ratio = rawPlayer.value.getVideoRatio()
    const fullWidth = playerEl.offsetWidth
    const fullHeight = playerEl.offsetHeight
    let width, height, leftOffset, topOffset
    if (!ratio) {
      width = fullWidth
      height = fullHeight
      leftOffset = 0
      topOffset = 0
    } else if (fullWidth > fullHeight * ratio) {
      width = fullHeight * ratio
      height = fullHeight
      leftOffset = (fullWidth - width) / 2
      topOffset = 0
    } else {
      width = fullWidth
      height = fullWidth / ratio
      leftOffset = 0
      topOffset = (fullHeight - height) / 2
    }
    anchor.style.left = `${playerRect.left - containerRect.left + leftOffset}px`
    anchor.style.top = `${playerRect.top - containerRect.top + topOffset}px`
    anchor.style.width = `${width}px`
    anchor.style.height = `${height}px`
    return
  }

  if (isCurrentPreviewPicture.value && videoContainer.value) {
    const naturalDimensions = currentPreview.value?.width
      ? {
          width: currentPreview.value.width,
          height: currentPreview.value.height
        }
      : picturePlayer.value?.getNaturalDimensions?.()
    if (!naturalDimensions?.width || !naturalDimensions?.height) return
    const naturalWidth = naturalDimensions.width
    const naturalHeight = naturalDimensions.height

    let fullWidth = videoContainer.value.offsetWidth
    const fullHeight = videoContainer.value.offsetHeight
    if (isComparing.value && !isComparisonOverlay.value) {
      fullWidth = Math.round(fullWidth / 2)
    }

    // Contain fit, never upscaled: one uniform scale keeps the anchor at
    // the image's aspect ratio in every container shape. The previous
    // independent width/height clamps produced a wrong-aspect box when
    // the container was narrower but taller than the image, misaligning
    // the annotation canvas.
    const scale = Math.min(
      fullWidth / naturalWidth,
      fullHeight / naturalHeight,
      1
    )
    const width = Math.round(naturalWidth * scale)
    const height = Math.round(naturalHeight * scale)

    anchor.style.left = `${Math.round((fullWidth - width) / 2)}px`
    anchor.style.top = `${Math.round((fullHeight - height) / 2)}px`
    anchor.style.width = `${width}px`
    anchor.style.height = `${height}px`
  }
}

const resetCanvasSize = () => {
  return nextTick().then(() => {
    updateMainAnchor()
    updateComparisonAnchor()
  })
}

const onMainCanvasResized = () => {
  // Wipe the canvas before reloading: addObjectToCanvas skips
  // objects that already have a fabric instance, so without this
  // the wrongly-scaled strokes drawn at mount-time (when the anchor
  // had no size yet) would stay on screen forever.
  lastShownWhilePlaying = null
  clearCanvas()
  reloadAnnotations(false)
  const ann = getAnnotation(currentTimeRaw.value)
  if (ann) loadSingleAnnotation(ann)
}

const showCanvas = () => {
  if (canvasWrapper.value) canvasWrapper.value.style.display = 'block'
}

const hideCanvas = () => {
  if (canvasWrapper.value) canvasWrapper.value.style.display = 'none'
}

const loadAnnotation = ann => {
  if (!ann) return
  pause()
  // A stroke saved before the start belongs to the first frame.
  const time = Math.max(ann.time || 0, 0)
  if (rawPlayer.value || picturePlayer.value) {
    if (rawPlayer.value) {
      const frame = time / frameDuration.value
      rawPlayer.value.setCurrentFrame(frame)
      syncComparisonPlayer()
      currentTimeRaw.value = time
      updateProgressBar()
    }
    clearCanvas()
    loadSingleAnnotation(ann)
    if (isComparing.value && !isComparisonOverlay.value) {
      loadComparisonAnnotation(time)
    }
  }
}

const loadComparisonAnnotation = time => {
  clearComparisonCanvas()
  if (!isMovieComparison.value) return
  const compared = currentRevisionToCompare.value
  const anns = compared?.annotations || []
  // Tolerant match like getAnnotation: `time` can be a raw rVFC media
  // time while stored times are rounded (legacy ones not even that), so
  // strict float equality mostly missed and the overlay stayed empty.
  const target = roundToFrame(time, fps.value)
  const annotation = anns.find(
    a => Math.abs(roundToFrame(a.time, fps.value) - target) < 0.0001
  )
  if (annotation) loadSingleAnnotationComparison(annotation)
}

// The revisions of a playlist come without their annotations.
const ensureComparisonAnnotations = () => {
  const revision = currentRevisionToCompare.value
  if (!isComparing.value || !revision?.id) return
  if (revision.annotations !== undefined) return
  store
    .dispatch('loadPreviewFileAnnotations', revision.id)
    .then(loaded => {
      if (revision.annotations === undefined) {
        revision.annotations = loaded || []
      }
      if (isComparing.value && !isComparisonOverlay.value && !isPlaying.value) {
        loadComparisonAnnotation(currentTimeRaw.value)
      }
    })
    .catch(logRequestFailure)
}

// Triggered when AnnotationCanvas's internal canvas has been resized to
// match the comparison video bounds. We re-load the annotation here so
// the scale multipliers in addObjectToCanvas are computed against the
// final canvas width (otherwise paths and PSStrokes land at stale
// coordinates — same pattern as PreviewPlayer.onMainCanvasResized).
const onComparisonCanvasResized = () => {
  if (isComparing.value && !isComparisonOverlay.value) {
    loadComparisonAnnotation(currentTimeRaw.value)
  }
}

// — Lazy annotation loading
// Annotations are no longer shipped in the playlist payload; they are fetched
// for the current preview and a small sliding window around it.
const ANNOTATION_PREFETCH_RADIUS = 2

const ensureEntityAnnotationsLoaded = entity => {
  if (!entity || !entity.preview_file_id) return Promise.resolve([])
  if (entity.preview_file_annotations !== undefined) {
    return Promise.resolve(entity.preview_file_annotations)
  }
  return store
    .dispatch('loadPreviewFileAnnotations', entity.preview_file_id)
    .then(loaded => {
      if (entity.preview_file_annotations === undefined) {
        entity.preview_file_annotations = loaded || []
      }
      return entity.preview_file_annotations
    })
    .catch(() => {
      if (entity.preview_file_annotations === undefined) {
        entity.preview_file_annotations = []
      }
      return entity.preview_file_annotations
    })
}

// Load annotations for the *current* preview, whether it is the entity's
// main preview (index 0) or one of its sub-previews (index > 0). Annotations
// live on the entity for the main preview and on the sub-preview object
// otherwise; both are stripped from the playlist payload and fetched here.
const ensureCurrentPreviewAnnotations = () => {
  const entity = currentEntity.value
  const preview = currentPreview.value
  if (!entity || !preview?.id) return Promise.resolve([])
  const index = currentPreviewIndex.value
  const target =
    index === 0 ? entity : entity.preview_file_previews?.[index - 1]
  const key = index === 0 ? 'preview_file_annotations' : 'annotations'
  if (!target) return Promise.resolve([])
  if (target[key] !== undefined) return Promise.resolve(target[key])
  return store
    .dispatch('loadPreviewFileAnnotations', preview.id)
    .then(loaded => {
      if (target[key] === undefined) target[key] = loaded || []
      return target[key]
    })
    .catch(() => {
      if (target[key] === undefined) target[key] = []
      return target[key]
    })
}

const prefetchAnnotationsAround = index => {
  const start = Math.max(0, index - ANNOTATION_PREFETCH_RADIUS)
  const end = Math.min(
    entityList.value.length - 1,
    index + ANNOTATION_PREFETCH_RADIUS
  )
  for (let i = start; i <= end; i++) {
    ensureEntityAnnotationsLoaded(entityList.value[i])
  }
}

// Store copies of the current preview kept under entity.preview_files (one
// group per task type in the playlist payload). The annotation composable
// hands them to the updatePreviewAnnotations action so its store write also
// refreshes the revision copies — saveAnnotations no longer commits itself.
const getAdditionalPreviews = () => {
  if (readOnly.value) return []
  const entity = entityList.value[playingEntityIndex.value]
  if (!entity) return []

  let previewId = entity.preview_file_id
  if (currentPreviewIndex.value > 0) {
    const index = currentPreviewIndex.value - 1
    const previewFile = currentEntity.value?.preview_file_previews?.[index]
    if (previewFile) previewId = previewFile.id
  }

  const taskId = entity.preview_file_task_id
  const pairs = []
  Object.keys(entity.preview_files || {}).forEach(taskTypeId => {
    let revPreview = null
    entity.preview_files[taskTypeId].forEach(p => {
      if (p.id === previewId) revPreview = p
      if (!revPreview && p.previews) {
        p.previews.forEach(sub => {
          if (sub.id === previewId) revPreview = p
        })
      }
    })
    if (revPreview) pairs.push({ taskId, preview: revPreview })
  })
  return pairs
}

const saveAnnotations = () => {
  let time = roundToFrame(currentTimeRaw.value, fps.value) || 0
  if (time < 0) time = 0
  if (isCurrentPreviewPicture.value) time = 0
  if (!annotations.value) return

  const frame = time / frameDuration.value
  const ann = getAnnotation(time)
  const newAnnotations = getNewAnnotations(time, frame, ann)
  const entity = entityList.value[playingEntityIndex.value]
  if (!entity) return

  let preview = {
    id: entity.preview_file_id,
    task_id: entity.preview_file_task_id,
    annotations: entity.preview_file_annotations || []
  }
  if (currentPreviewIndex.value > 0) {
    const index = currentPreviewIndex.value - 1
    const previewFile = currentEntity.value?.preview_file_previews?.[index]
    if (previewFile) {
      preview = {
        id: previewFile.id,
        task_id: entity.preview_file_task_id,
        annotations: previewFile.annotations || []
      }
    }
  }

  if (!readOnly.value) {
    if (!notSaved.value) {
      startAnnotationSaving(preview, newAnnotations)
    }

    entity.preview_file_annotations = newAnnotations
  }
}

const onDeleteClicked = () => {
  deleteSelection()
}

const getAnnotation = time => {
  if (!annotations.value) {
    annotations.value = currentEntity.value?.preview_file_annotations || []
  }
  // Nothing comes before the first frame: Chromium can stand a new list a
  // frame before it, and strokes drawn then were saved on that time.
  time = roundToFrame(Math.max(time, 0), fps.value)
  if (annotations.value?.find) {
    let ann = annotations.value.find(a => a.time === time)
    if (!ann) {
      // Compare frames: an older drawing can hold an unrounded time, and a
      // window in seconds reaches the next frame at 60 fps.
      ann = annotations.value.find(
        a =>
          Math.abs(roundToFrame(Math.max(a.time, 0), fps.value) - time) < 0.0001
      )
    }
    if (!ann && isCurrentPreviewPicture.value && annotations.value.length > 0) {
      ann = annotations.value[0]
      store.commit('UPDATE_ANNOTATION', {
        annotation: ann,
        data: { time: 0 }
      })
    }
    return ann
  }
  annotations.value = []
  return null
}

// frameNumber is round(currentTimeRaw / frameDuration) - 1, but the
// annotation lookup (getAnnotation(frame * frameDuration)) works on the raw
// frame index — so the onion must be centred one frame higher, matching the
// frame the current annotation actually sits on.
const onionCurrentFrame = computed(() => frameNumber.value + 1)

const { refresh: refreshOnionSkin } = useOnionSkin({
  isOn: isOnionSkinOn,
  frames: onionSkinFrames,
  currentFrame: onionCurrentFrame,
  nbFrames,
  annotations,
  getAnnotationAtFrame: frame => getAnnotation(frame * frameDuration.value),
  loadOnionSkin,
  clearOnionCanvas
})

const onMetadataLoaded = () => {
  nextTick(() => {
    resetCanvasSize()
    resetHeight()
  })
}

const clearPlayer = () => {
  rawPlayer.value?.clear()
  if (isComparing.value) rawPlayerComparison.value?.clear()
  maxDurationRaw.value = 0
  maxDuration.value = '00:00:00:00'
}

const resetPictureCanvas = async () => {
  if (!currentPreview.value) return
  annotations.value = currentPreview.value.annotations || []
  await resetCanvas()
  resetCanvasVisibility()
  if (isCurrentPreviewPicture.value && !isPlaying.value) {
    loadAnnotation(getAnnotation(0))
  }
}

// Shift+drag scrub. We listen on *pointer* events, not mouse events:
// fabric runs with enablePointerEvents (for stylus pressure), so it
// reacts to pointerdown — which the browser dispatches before mousedown.
// Intercepting pointerdown in the capture phase on the video-container
// lets stopPropagation actually reach fabric before it starts a marquee
// / selection. Move / up listen on the document so the drag survives a
// cursor that leaves the player area. Positional-relative mapping: the
// full video width spans the whole clip, anchored on the frame where the
// drag started (see scrubFrame), so the gesture means the same thing on
// a 24-frame and a 2000-frame clip — no more "too fast / too slow".
const onShiftScrubMove = event => {
  if (!isScrubbing.value) return
  const newFrame = scrubFrame({
    startFrame: scrubStartFrame,
    deltaPx: event.clientX - scrubStartX,
    width: scrubWidth,
    frameCount: nbFrames.value
  })
  if (newFrame !== parseInt(currentFrame.value)) {
    rawPlayer.value?.setCurrentFrame(newFrame)
    if (isComparing.value) syncComparisonPlayer()
  }
}

const onShiftScrubEnd = () => {
  isScrubbing.value = false
  document.removeEventListener('pointermove', onShiftScrubMove)
  document.removeEventListener('pointerup', onShiftScrubEnd)
}

const onContainerPointerDown = event => {
  // A click anywhere in the player area pulls focus to the root
  // (tabindex=-1). Canvas / video aren't focusable by default, so
  // without this nudge the activeElement stays on the previously
  // focused textarea — Shift+Tab then thinks the user is "in the
  // comment block" and ping-pongs them back to the player.
  if (event.button === 0) container.value?.focus()
  const isDrawingTool =
    isDrawing.value || isShapeMode.value || isEraserModeOn.value
  if (
    !isCurrentPreviewMovie.value ||
    !event.shiftKey ||
    event.button !== 0 ||
    isDrawingTool
  ) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  isScrubbing.value = true
  scrubStartX = event.clientX
  scrubStartFrame = parseInt(currentFrame.value) || 0
  scrubWidth = videoContainer.value?.clientWidth || 0
  document.addEventListener('pointermove', onShiftScrubMove)
  document.addEventListener('pointerup', onShiftScrubEnd)
}

// Shift+Tab toggles focus between the player area and the comment
// textarea so reviewers can switch from drawing / playback to typing
// (and back) without leaving the keyboard.
const onFocusToggle = event => {
  if (!event.shiftKey || event.key !== 'Tab') return
  // When this PlaylistPlayer is shown inside a ViewPlaylistModal on
  // top of a task page, the page's PreviewPlayer also registers this
  // listener on document. Skip if the event's closest player
  // ancestor isn't us — the innermost player wins.
  const closestPlayer = event.target?.closest?.(
    '.preview-player, .playlist-player'
  )
  if (closestPlayer && closestPlayer !== container.value) return
  // An open modal keeps its own Shift+Tab, unless it holds the player, like
  // the temporary playlist one.
  if (isBehindModal(container.value)) return
  const active = document.activeElement
  // Walk up from active to find an .add-comment ancestor — handles
  // multiple AddComment instances cleanly. If active is inside any
  // add-comment, jump back to the player; otherwise focus the
  // first add-comment textarea.
  if (active?.closest?.('.add-comment')) {
    event.preventDefault()
    container.value?.focus()
    return
  }
  // Multiple AddComment instances can co-exist in the DOM (a hidden
  // one in a collapsed side panel, another in the visible one). Pick
  // the first visible & enabled textarea — focus on a hidden one is a
  // no-op and leaves the user stuck where they were.
  // The browser shows the element in full screen alone: a box of the page
  // behind it would take the keys out of sight.
  const root = getFullScreenElement() ?? document
  const commentTextarea = Array.from(
    root.querySelectorAll('.add-comment textarea')
  ).find(ta => ta.offsetParent !== null && !ta.disabled)
  if (!commentTextarea) {
    // As the comments button, which the annotation bar shows.
    if (
      fullScreen.value &&
      isCommentsHidden.value &&
      (!readOnly.value || canComment.value) &&
      !isFullMode.value
    ) {
      event.preventDefault()
      event.stopPropagation()
      onCommentClicked()
    }
    return
  }
  event.preventDefault()
  event.stopPropagation()
  // Focus synchronously and once more on the next tick to outlast
  // any focus-restoration that fires after our keydown returns.
  commentTextarea.focus()
  setTimeout(() => commentTextarea.focus(), 0)
}

const onTimeCodeClicked = ({ versionRevision, frame }) => {
  const previews =
    currentEntity.value?.preview_files?.[task.value?.task_type_id]
  if (!previews) return
  const previewFile = previews.find(
    p => p.revision === parseInt(versionRevision)
  )
  if (!previewFile) return
  onPreviewChanged({ entity: currentEntity.value, previewFile })
  setPlayerTimeout(() => {
    // A timecode may point outside the movie shown: the player then goes to
    // its first or last frame, and shows the drawing of that frame. Without a
    // duration from Zou, the length is unknown until the movie loads.
    frame = Math.max(frame, 0)
    const isLengthKnown =
      currentPreview.value?.duration > 0 || maxDurationRaw.value > 0
    if (isLengthKnown) {
      frame = Math.min(frame, nbFrames.value - 1)
    }
    // The frame to come may hold no drawing, and nothing would wipe the one
    // of the frame left.
    leaveFrame()
    rawPlayer.value.setCurrentFrame(frame)
    onFrameUpdate(frame)
    syncComparisonPlayer()
    nextTick(() => reloadCurrentAnnotation())
  }, FRAME_DELAY)
}

// Annotation snapshot extraction

const extractFrame = (canvas, frame) => {
  rawPlayer.value.setCurrentFrame(frame)
  const video = rawPlayer.value.currentPlayer
  const context = canvas.getContext('2d')
  const dimensions = rawPlayer.value.getNaturalDimensions()
  canvas.width = dimensions.width
  canvas.height = dimensions.height
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.drawImage(video, 0, 0, canvas.width, canvas.height)
}

// Resolves false once the player is closed: no video is left to read the
// frame from, and the snapshots are of no use anymore.
const extractVideoFrame = (canvas, f) => {
  return new Promise(resolve => {
    if (!rawPlayer.value) {
      resolve(false)
      return
    }
    rawPlayer.value.setCurrentFrame(f)
    nextTick(() => {
      setTimeout(() => {
        if (rawPlayer.value) extractFrame(canvas, f)
        resolve(Boolean(rawPlayer.value))
      }, 500)
    })
  })
}

const extractPicture = canvas => {
  if (!picturePlayer.value) return
  const image = picturePlayer.value.getPictureElement()
  if (!image) return
  const { width, height } = picturePlayer.value.getNaturalDimensions()
  const context = canvas.getContext('2d')
  canvas.width = width
  canvas.height = height
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
}

// signal: aborted once the attachment dialog closes or goes away
const extractAnnotationSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  if (isCurrentPreviewPicture.value) {
    return extractPicturePreviewSnapshots({ withLabel, signal })
  }
  return extractVideoAnnotationSnapshots({ withLabel, signal })
}

const snapshotIdentity = ({ revision, frame, index } = {}) => ({
  production: currentProduction.value?.name,
  entity: task.value?.entity_name,
  taskType: taskTypeMap.value.get(task.value?.task_type_id)?.name,
  revision,
  frame,
  index
})

const snapshotFilename = identity =>
  buildAnnotationSnapshotFilename(snapshotIdentity(identity))

const snapshotTitle = identity =>
  buildAnnotationSnapshotTitle(snapshotIdentity(identity))

// Video preview: one PNG per annotation, each captured at the
// annotation's frame with its drawing composited on top.
const extractVideoAnnotationSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  const cur = currentFrame.value
  // The loop below repaints the live canvas annotation by annotation, so
  // grab the one being displayed now: currentTimeRaw has drifted by the
  // time the loop ends and cannot be used to resolve it afterwards.
  const displayedAnnotation = getAnnotation(currentTimeRaw.value)
  const sorted = annotations.value.sort((a, b) => a.time - b.time)
  const files = []
  const revision = currentPreview.value?.revision
  // The user can move the player to another file meanwhile: its frames do
  // not go with these annotations.
  const previewId = currentPreview.value?.id
  const isMoved = () => currentPreview.value?.id !== previewId
  for (const ann of sorted) {
    // Stopped once the user closes the dialog or moves the player
    if (!signal?.aborted && !isMoved()) {
      const canvas = document.getElementById('annotation-snapshot')
      const frame = Math.round(
        roundToFrame(ann.time, fps.value) / frameDuration.value
      )
      if (!(await extractVideoFrame(canvas, frame))) return []
      await copyAnnotationCanvas(canvas, ann)
      if (withLabel) {
        drawSnapshotTitle(canvas, snapshotTitle({ revision, frame }))
      }
      files.push(
        await getFileFromCanvas(canvas, snapshotFilename({ revision, frame }))
      )
    }
  }
  if (!rawPlayer.value) return []
  if (isMoved()) {
    // The player stays where the user moved it, without the drawing the
    // loop may have left on the live canvas.
    nextTick(() => {
      clearCanvas()
      reloadCurrentAnnotation()
    })
    return []
  }
  rawPlayer.value.setCurrentFrame(cur - 1)
  nextTick(() => {
    clearCanvas()
    if (displayedAnnotation) loadSingleAnnotation(displayedAnnotation)
  })
  return signal?.aborted ? [] : files
}

// Picture revisions can hold several preview files (main + extras).
// Walk them all and emit one PNG per picture preview, with that
// preview's annotations composited on top. Switches the displayed
// picture in turn to reuse the live extract/composite pipeline.
const extractPicturePreviewSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  const entity = currentEntity.value
  if (!entity) return []
  const savedIndex = currentPreviewIndex.value
  // The file the snapshots have the player show: the user can move the
  // player to another one meanwhile.
  const shown = { id: currentPreview.value?.id }
  try {
    return await snapshotPicturePreviews(entity, shown, { withLabel, signal })
  } finally {
    // Back to the file of the user, even after a failed snapshot. A closed
    // player has nothing left to show, and one the user moved stays there.
    if (picturePlayer.value && currentPreview.value?.id === shown.id) {
      await showPreviewFile(savedIndex)
    }
  }
}

const snapshotPicturePreviews = async (
  entity,
  shown,
  { withLabel, signal }
) => {
  const picturePreviews = [
    {
      id: entity.preview_file_id,
      extension: entity.preview_file_extension,
      revision: entity.preview_file_revision,
      annotations: entity.preview_file_annotations || []
    },
    ...(entity.preview_file_previews || [])
  ]
    .map((preview, index) => ({ preview, index }))
    .filter(({ preview }) => isPicturePreview(preview.extension))
  // The snapshots stop once the user closes the dialog, or moves the player
  // to another file.
  const isLeft = () =>
    Boolean(signal?.aborted) || currentPreview.value?.id !== shown.id

  const files = []
  let fileIndex = 1
  for (const { preview, index } of picturePreviews) {
    if (isLeft()) return []
    if (currentPreviewIndex.value !== index) {
      currentPreviewIndex.value = index
    }
    shown.id = preview.id
    // The viewer takes the new file at the next render: read before it,
    // the state is still the one of the previous picture.
    await nextTick()
    const isInTime = await waitForPicture(
      () =>
        isLeft() ||
        !picturePlayer.value ||
        picturePlayer.value.isPictureReady() ||
        picturePlayer.value.isPictureUnavailable()
    )
    // Then let the live canvas settle before compositing. Iteration #1
    // often skips the index switch (the user is already on the main
    // preview), but the live canvas can still be mid-load when the
    // snapshot is triggered right after opening the task: composite would
    // then capture an empty canvas and the resulting PNG would come out
    // without any annotation.
    await new Promise(resolve => setTimeout(resolve, 500))
    // Closed meanwhile, like in extractVideoFrame, or left
    if (!picturePlayer.value || isLeft()) return []
    // Leave out a picture that cannot load or is still loading: its snapshot
    // would be 0x0, which drawImage refuses, or without the picture. Leave out
    // one that came in after its 10 s too: it did not get the time above to
    // settle.
    if (isInTime && picturePlayer.value.isPictureReady()) {
      const canvas = document.getElementById('annotation-snapshot')
      extractPicture(canvas)
      await compositeLiveAnnotationsOntoCanvas(canvas)
      if (withLabel) {
        drawSnapshotTitle(
          canvas,
          snapshotTitle({ revision: preview.revision, index: fileIndex })
        )
      }
      files.push(
        await getFileFromCanvas(
          canvas,
          snapshotFilename({ revision: preview.revision, index: fileIndex })
        )
      )
    }
    fileIndex++
  }
  // Left during the encoding of the last picture
  return isLeft() ? [] : files
}

const showPreviewFile = async index => {
  if (currentPreviewIndex.value !== index) {
    currentPreviewIndex.value = index
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  nextTick(() => reloadCurrentAnnotation())
}

const getFileFromCanvas = (canvas, filename) => {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      resolve(
        new File([blob], filename, {
          type: 'image/png',
          lastModified: new Date().getTime()
        })
      )
    })
  })
}

const updateProgressBar = f => {
  let frame = f !== undefined ? f : frameNumber.value
  // While playing a trimmed main preview, never paint the fill past the
  // handle-out marker: near the trim end the frame channel runs ahead of
  // the painted frame and the +1 fill convention lands one frame beyond
  // the marker on every loop. Paused stepping onto the excluded frame
  // stays untouched.
  if (
    isPlaying.value &&
    currentPreviewIndex.value === 0 &&
    isTrimmedPlaylist.value &&
    handleOut.value < nbFrames.value
  ) {
    frame = Math.min(frame, handleOut.value - 1)
  }
  if (progress.value) progress.value.updateProgressBar(frame + 1)
  // The playlist playhead position is driven by the continuous time-update
  // channel (onRawPlayerTimeUpdate) so it stays smooth, not by the rounded
  // frame here.
}

// Player previews navigation

// An empty playlist has no entry to go to: going back wraps around to -1.
const onPlayPreviousEntityClicked = () => {
  if (entityList.value.length === 0) return
  if (currentPreviewIndex.value > 0) onPreviousPreviewClicked()
  else onPlayPreviousEntity()
}

const onPlayPreviousEntity = () => {
  clearFocus()
  playEntity(previousEntityIndex.value)
  sendUpdatePlayingStatus()
}

const onPlayNextEntity = () => {
  clearFocus()
  playEntity(nextEntityIndex.value)
  sendUpdatePlayingStatus()
}

const onPlayNextEntityClicked = () => {
  if (entityList.value.length === 0) return
  if (currentPreviewIndex.value < currentEntityPreviewLength.value - 1) {
    onNextPreviewClicked()
  } else {
    onPlayNextEntity()
  }
}

const onPlayNext = () => {
  const next = entityList.value[nextEntityIndex.value]
  if (isRepeating.value && isCurrentPreviewMovie.value) {
    rawPlayer.value?.playNext()
  } else if (next?.preview_file_extension === 'mp4') {
    resetHandles(next)
    rawPlayer.value?.playNext(handleIn.value)
    syncComparisonPlayer()
    _setCurrentTimeOnHandleIn()
  } else {
    onPlayNextEntityClicked()
    if (isCurrentPreviewPicture.value) {
      framesSeenOfPicture.value = 1
      playPicture()
      updateProgressBar()
    }
  }
}

const onPlayerPlayingEntityChange = entityIndex => {
  playingEntityIndex.value = entityIndex
  if (isCurrentPreviewMovie.value) {
    if (isComparing.value) {
      const comparisonIndex = rawPlayerComparison.value?.currentIndex
      if (comparisonIndex !== entityIndex) {
        rawPlayerComparison.value?.playNext()
      }
    }
    movieDimensions.value = {
      width: currentPreview.value?.width,
      height: currentPreview.value?.height
    }
  }
  if (!silentMode) scrollToEntity(playingEntityIndex.value)
}

const continuePlayingPlaylist = (entityIndex, startMs) => {
  const fpi = getHeldFrames(entityIndex)
  const durationToWaitMs = (fpi * 1000) / fps.value
  const durationWaited = Date.now() - startMs
  if (!isPlaying.value) return
  if (durationWaited < durationToWaitMs) {
    // The tolerance keeps a picture played on from a frame on that frame.
    framesSeenOfPicture.value = Math.max(
      Math.floor((durationWaited / 1000) * fps.value + 0.001),
      1
    )
    playingPictureTimeout = setTimeout(() => {
      continuePlayingPlaylist(entityIndex, startMs)
    }, 100)
    return
  }
  const previews = currentEntity.value?.preview_file_previews
  // No previews at all (entity without preview): advance to the next
  // entity, otherwise the else branch increments currentPreviewIndex
  // forever and playback stalls on the empty entity.
  if (!previews || previews.length === currentPreviewIndex.value) {
    nextTick(() => {
      onPlayNextEntity(true)
      framesSeenOfPicture.value = 1
    })
  } else {
    currentPreviewIndex.value++
    pendingSoundFrame = null
    nextTick(() => {
      // A still-image sub-preview can be followed by a video sub-preview.
      // Play the whole clip from its start instead of rescheduling the image
      // loop (which would freeze it and then skip it). Sub-previews are not
      // the entity's trimmed main preview, so ignore the entity handle-in/out.
      if (isCurrentPreviewMovie.value) {
        clearTimeout(playingPictureTimeout)
        rawPlayer.value?.setCurrentFrame(0)
        rawPlayer.value?.play()
        if (isComparing.value) rawPlayerComparison.value?.play()
        isPlaying.value = true
      } else {
        playingPictureTimeout = setTimeout(() => {
          continuePlayingPlaylist(playingEntityIndex.value, Date.now())
        }, 100)
      }
    })
  }
}

const onVideoLoaded = () => {
  if (currentPreview.value) {
    movieDimensions.value = {
      width: currentPreview.value.width,
      height: currentPreview.value.height
    }
    // The movie does not always stand on its first frame: a click on the
    // playlist bar seeks it, and the decoder that preloads the next movie
    // sends this event too, even while a note is being typed. A drawing sits
    // on its frame, whose time is rounded: look the frame up, not the time.
    if (!isPlaying.value && !isTypingNote()) {
      loadAnnotation(
        getAnnotation(rawPlayer.value.getCurrentFrame() * frameDuration.value)
      )
    }
  }
}

const onModelLoaded = () => {
  const animations = modelPlayer.value?.getAnimations() || []
  objectModel.value.isAnimation = animations.length > 0
  if (objectModel.value.isAnimation) {
    objectModel.value.availableAnimations = animations.map(a => ({
      label: a,
      value: a
    }))
    objectModel.value.currentAnimation = animations[0]
    // A model left while it loaded lands in the hidden viewer. Its
    // animations stay for a return, which fires no load.
    if (isPlaying.value && isCurrentPreviewModel.value) {
      nextTick(() => playModel())
    }
  } else {
    objectModel.value.availableAnimations = []
    objectModel.value.currentAnimation = null
  }
}

// Another animation picked in the bar plays, even in a paused playlist.
const onAnimationSelected = animation => {
  objectModel.value.currentAnimation = animation
  playModel()
}

const onPreviewChanged = ({ entity, previewFile, previousPreviewFileId }) => {
  if (!previewFile) return
  if (silentMode) return
  finishStroke()
  currentPreviewIndex.value = 0
  changePreviewFile(entity, previewFile, previousPreviewFileId)
  updateRoomStatus(previousPreviewFileId)
}

const changePreviewFile = (
  entity,
  previewFile,
  previousPreviewFileId,
  silent = false
) => {
  finishStroke()
  pause()
  const localEntity = entityList.value.find(
    s => s.id === entity.id && s.preview_file_id === previousPreviewFileId
  )
  if (!localEntity) return
  localEntity.preview_file_id = previewFile.id
  localEntity.preview_file_task_id = previewFile.task_id
  localEntity.preview_file_extension = previewFile.extension
  localEntity.preview_file_annotations = previewFile.annotations
  localEntity.preview_file_width = previewFile.width
  localEntity.preview_file_height = previewFile.height
  localEntity.preview_file_duration = previewFile.duration
  localEntity.preview_file_previews = previewFile.previews
  localEntity.preview_file_revision = previewFile.revision
  if (rawPlayer.value) {
    if (rawPlayer.value.getCurrentTimeRaw() < 0.1) {
      rawPlayer.value.loadEntity(playingEntityIndex.value, 0)
    } else {
      rawPlayer.value.reloadCurrentEntity()
    }
  }
  if (!silent) {
    emit('preview-changed', {
      entity,
      previewFileId: previewFile.id,
      previousPreviewFileId
    })
  }
  clearCanvas()
  resetPanZoom()
  panzoomTransform.value = { x: 0, y: 0, scale: 1 }
}

const onEntityDropped = info => {
  const playlistEl = playlistedEntities.value
  const scrollLeft = playlistEl.scrollLeft
  const entityToMove = findEntity(info.after)
  if (!entityToMove) {
    emit('new-entity-dropped', info)
  } else {
    const toMoveIndex = findEntityIndex(info.after)
    let targetIndex = findEntityIndex(info.before)
    if (toMoveIndex > targetIndex) targetIndex += 1
    // Dropped next to where it stands: nothing moves.
    if (toMoveIndex === targetIndex) return
    silentMode = true
    moveSelectedEntity(entityToMove, toMoveIndex, targetIndex)
    nextTick(() => {
      playlistEl.scrollLeft = scrollLeft
      setTimeout(() => {
        silentMode = false
      }, 500)
    })
    emit('order-change', info)
  }
}

const toOrderEntry = entity => ({
  entity_id: entity.id,
  preview_file_id: entity.preview_file_id
})

// The page saves a move by putting the `after` entry right after the
// `before` one, which cannot take the last entry to the start. The shortcut
// stops at both ends instead of wrapping around, the first entry too, so
// that both directions behave alike. During a load, the entries are still
// those of the playlist shown before.
const moveSelectedEntityToLeft = () => {
  const index = playingEntityIndex.value
  const previous = entityList.value[index - 1]
  const played = entityList.value[index]
  if (props.isLoading || !previous || !played) return
  // The previous entry goes right after the one played.
  const info = { before: toOrderEntry(played), after: toOrderEntry(previous) }
  moveSelectedEntity(played, index, index - 1)
  emit('order-change', info)
}

const moveSelectedEntityToRight = () => {
  const index = playingEntityIndex.value
  const played = entityList.value[index]
  const next = entityList.value[index + 1]
  if (props.isLoading || !played || !next) return
  const info = { before: toOrderEntry(next), after: toOrderEntry(played) }
  moveSelectedEntity(played, index, index + 1)
  emit('order-change', info)
}

const moveSelectedEntity = (entityToMove, toMoveIndex, targetIndex) => {
  if (!currentEntity.value) return
  if (playingEntityIndex.value >= 0) {
    if (toMoveIndex >= 0 && targetIndex >= 0) {
      // A new list takes the viewers back to the start of its first entry,
      // and the entry back to its first file: read the time of the entry on
      // screen first. Another of its files has a time of its own.
      const keepsFrame =
        toMoveIndex === playingEntityIndex.value &&
        currentPreviewIndex.value === 0
      const time = keepsFrame ? rawPlayer.value?.getCurrentTimeRaw() || 0 : 0
      // Single replacement: the transient empty list unmounted every
      // PlaylistedEntity and remounted the whole strip on each reorder
      // (the keyed v-for just moves nodes on a same-content swap).
      const tmp = [...entityList.value]
      tmp.splice(toMoveIndex, 1)
      tmp.splice(targetIndex, 0, entityToMove)
      entityList.value = tmp
      // The playlist bar draws and plays the entries in the new order.
      resetPlaylistFrameData()
      nextTick(() => {
        playingEntityIndex.value = targetIndex
        // A picture counts the frames it held: another entry starts from its
        // first.
        if (!keepsFrame) framesSeenOfPicture.value = 1
        // Playback starts from the start handle: a dropped shot takes its
        // own, not the one of the shot shown before.
        resetHandles(entityToMove)
        rawPlayer.value?.loadEntity(targetIndex, time, true)
        // The counter and the drawing follow the frame: the decoder of the
        // movie can stand there already, and then sends none.
        onFrameUpdate(Math.round(time * fps.value))
        // The comparison shows movies only.
        if (
          isComparing.value &&
          isMoviePreview(entityToMove.preview_file_extension)
        ) {
          rawPlayerComparison.value?.loadEntity(targetIndex, time)
        }
        // Paused, the video sends no time to move the playhead of the
        // playlist bar to the new place of the entry.
        onRawPlayerTimeUpdate(time)
        if (isPlaying.value) {
          if (isSoundPreview(entityToMove.preview_file_extension)) {
            // The player of a sound comes back paused: the list change took
            // it away, or loaded other sounds in it on the way. A build holds
            // the movies only, and plays its own sound.
            if (!isFullMode.value) playSound()
          } else if (
            // A picture plays on a timer, which kept the place it started
            // from.
            isPicturePreview(entityToMove.preview_file_extension) ||
            !entityToMove.preview_file_id
          ) {
            playPicture()
          } else if (isModelPreview(entityToMove.preview_file_extension)) {
            // As on a click: the viewer gets the model on the next render, and
            // a model loaded before sends no load to start its animation.
            nextTick(() => {
              if (isPlaying.value && isCurrentPreviewModel.value) playModel()
            })
          }
        }
        scrollToEntity(playingEntityIndex.value)
      })
    }
  }
}

// On a phone the keyboard resizes the player as a note is typed: the note
// stays and only the overlay follows the media. AnnotationCanvas resizes
// the canvas once the typing ends, which reloads the annotations.
const isTypingNote = () =>
  Boolean(fabricCanvas.value?.getActiveObject()?.isEditing)

// The media takes what the header, the entity strip and the bars leave of
// the available height.
const getMediaHeight = availableHeight => {
  let height = availableHeight
  if (playlistedEntities.value) height -= playlistedEntities.value.offsetHeight
  // Hidden bars leave the flow (see the .movie-full-screen styles), so
  // they take no height from the media.
  if (!isMediaFullScreen.value) {
    height -= header.value ? header.value.offsetHeight : 0
    if (buttonBar.value) height -= buttonBar.value.offsetHeight
    if (progress.value?.$el) height -= progress.value.$el.offsetHeight
    if (playlistProgressRef.value?.$el) {
      height -= playlistProgressRef.value.$el.offsetHeight
    }
  }
  if (isWaveformShown.value) height -= 60
  return height
}

// The modal takes the whole screen on phones, the player of the page what
// the topbar leaves. In portrait the page scrolls and the media takes a 16/9
// box; in landscape or full screen it takes what the bars leave.
const getPhoneMediaHeight = () => {
  if (isPhoneLandscape.value || isPhoneFullScreen.value) {
    return getMediaHeight(
      props.tempMode ? window.innerHeight : container.value?.offsetHeight || 0
    )
  }
  return Math.round(((videoContainer.value?.offsetWidth || 0) * 9) / 16)
}

// Resolves once the canvas follows the media.
const resetHeight = () =>
  nextTick(() => {
    let height
    if (isPhone.value) {
      height = getPhoneMediaHeight()
    } else if (props.tempMode && !fullScreen.value) {
      // The modal around the player, which full screen leaves out.
      height = getMediaHeight(window.innerHeight - 90)
    } else {
      height = getMediaHeight(
        container.value ? container.value.offsetHeight : 0
      )
    }

    if (videoContainer.value) videoContainer.value.style.height = `${height}px`
    if (fullPlaylistPlayer.value) {
      fullPlaylistPlayer.value.style.height = `${height}px`
    }
    // The comment panel binds this height: it is an async component, so a
    // DOM write here would miss it on the first sizing.
    mediaHeight.value = height
    rawPlayer.value?.resetHeight(height)
    if (isComparing.value && rawPlayerComparison.value) {
      rawPlayerComparison.value.resetHeight(height)
    }
    return nextTick(() => {
      const canvasReset = isTypingNote() ? resetCanvasSize() : resetCanvas()
      updateProgressBar()
      return canvasReset
    })
  })

// Comparison side-effect wrappers (broadcast + player re-load belong here,
// the pure selection state lives in usePlaylistComparison).

const onCompareClicked = () => {
  toggleComparison()
  nextTick(() => {
    if (isComparing.value) saveUserComparisonChoice()
  })
  updateRoomStatus()
}

const saveUserComparisonChoice = () => {
  savedTaskTypeToCompare.value = taskTypeToCompare.value
  sendUpdatePlayingStatus()
}

const onTaskTypeToCompareChanged = () => {
  saveUserComparisonChoice()
  updateRoomStatus()
}

const onRevisionToCompareChanged = () => {
  if (isComparing.value) {
    nextTick(() => {
      pause()
      rawPlayerComparison.value?.loadEntity(playingEntityIndex.value)
      rawPlayerComparison.value?.setCurrentTimeRaw(currentTimeRaw.value)
      updateRoomStatus()
    })
  }
}

const onPreviousComparisonPictureClicked = () => {
  goToPreviousComparisonPicture()
  updateRoomStatus()
}

const onNextComparisonPictureClicked = () => {
  goToNextComparisonPicture()
  updateRoomStatus()
}

const resetComparison = () => {
  nextTick(() => {
    rawPlayerComparison.value?.loadEntity(playingEntityIndex.value)
    nextTick(() => {
      setTimeout(() => syncComparisonPlayer(), 100)
      if (isPlaying.value) play()
    })
  })
}

const toggleDlButtons = () => {
  isDlButtonsHidden.value = !isDlButtonsHidden.value
}

const onPictureLoaded = () => {
  nextTick(async () => {
    resetCanvasSize()
    const wasPlaying = isPlaying.value
    await resetPictureCanvas()
    isPlaying.value = wasPlaying
  })
}

const onObjectBackgroundSelected = () => {
  objectBackgroundUrl.value = currentBackground.value?.url
  const enabled = Boolean(objectBackgroundUrl.value)
  isObjectBackground.value = enabled
  isEnvironmentSkybox.value = enabled
}

const onBuildClicked = () => {
  if (!isBuildDisabled.value && !isBuildLaunched.value) {
    isBuildLaunched.value = true
    store
      .dispatch('runPlaylistBuild', props.playlist)
      .then(() => {
        isBuildLaunched.value = false
      })
      .catch(console.error)
  }
}

const playBuild = job => {
  isFullMode.value = true
  const path = getBuildPath(job)
  if (fullPlayingPath !== path) {
    fullPlayingPath = path
    fullPlaylistPlayer.value.src = path
    fullPlaylistPlayer.value.currentTime = 0
    setPlaylistProgress(0)
  }
}

const getBuildPath = job =>
  `/api/data/playlists/${props.playlist?.id}/jobs/${job.id}/build/mp4`

const formatDate = creationDate => {
  const date = moment.tz(creationDate, 'UTC').tz(timezone.value)
  return `${formatDisplayDate(date, dateFormat.value)} ${formatTimeOfDay(date, use12HourClock.value)}`
}

const setPlaylistProgress = time => {
  playlistProgress.value = time
  const frame = Math.round(playlistProgress.value * fps.value)
  const pos = playlistShotPosition.value[frame]
  if (pos) {
    const entityIndex = pos.index
    if (entityIndex !== playingEntityIndex.value) {
      playEntity(entityIndex)
    }
  }
}

const onRemoveBuildJob = job => {
  job.playlist_id = props.playlist?.id
  store.dispatch('removeBuildJob', job)
}

const onFullPlayerMetadata = () => {
  playlistDuration.value = entityList.value.reduce(
    (acc, e) => acc + (e.preview_file_duration || 0),
    0
  )
}

const onFullPlayerEnded = () => {
  pause()
}

const configureFullPlayer = () => {
  if (!fullPlaylistPlayer.value) return
  fullPlaylistPlayer.value.addEventListener(
    'loadedmetadata',
    onFullPlayerMetadata
  )
  fullPlaylistPlayer.value.addEventListener('ended', onFullPlayerEnded)
}

// A frame clicked on a sound not decoded yet is no frame of another file.
const onPreviousPreviewClicked = () => {
  finishStroke()
  const index = currentPreviewIndex.value - 1
  currentPreviewIndex.value =
    index < 0 ? currentEntityPreviewLength.value - 1 : index
  pendingSoundFrame = null
  updateRoomStatus()
}

const onNextPreviewClicked = () => {
  finishStroke()
  const index = currentPreviewIndex.value + 1
  currentPreviewIndex.value =
    index > currentEntityPreviewLength.value - 1 ? 0 : index
  pendingSoundFrame = null
  updateRoomStatus()
}

const onEntitiesWheel = event => {
  const isMouseWheelY = !event.deltaX
  if (isMouseWheelY) {
    event.preventDefault()
    if (playlistedEntities.value) {
      playlistedEntities.value.scrollLeft += event.deltaY
    }
  }
}

const onProgressPlaylistChanged = frameNumberValue => {
  finishStroke()
  // The strip playhead is only driven by time-update while playing;
  // reflect paused clicks/drags immediately in every mode.
  const time = frameNumberValue / fps.value
  playlistProgress.value = time
  if (isFullMode.value) {
    fullPlaylistPlayer.value.currentTime = time
  }
  const pos = playlistShotPosition.value[frameNumberValue]
  if (!pos) return
  const { index, start } = pos
  const frame = (frameNumberValue / fps.value - start) * fps.value + 1
  if (index !== playingEntityIndex.value) {
    nextTick(() => {
      playEntity(index, false, frame)
      onFrameUpdate(frame)
    })
  } else {
    if (isCurrentPreviewPicture.value) {
      framesSeenOfPicture.value = frame + 1
    } else if (isCurrentPreviewSound.value) {
      // A sound still being decoded takes the last frame clicked once decoded.
      if (soundDuration.value) {
        soundPlayer.value?.setCurrentTime(slotFrameToSoundTime(frame))
      } else {
        pendingSoundFrame = frame
      }
    } else {
      setCurrentTimeRaw(frame / fps.value)
    }
  }
}

const configureWaveForm = () => {
  const element = document.getElementById('waveform')
  if (!element) return
  try {
    wavesurfer = WaveSurfer.create({
      container: '#waveform',
      waveColor: '#00B242',
      progressColor: '#008732',
      height: 60,
      fillParent: true,
      minPxPerSec: 1
    })
    wavesurfer.on('error', error => {
      console.error('Error loading audio:', error)
    })
    // 'interaction' fires only on a user click or drag, never on the
    // seekTo() that keeps the waveform in sync with the video, so it needs
    // no re-entrancy guard and works while playing. wavesurfer.js 8 sends it
    // from a click handler that only logs what throws: a failure is thrown
    // again outside, where Sentry still catches it.
    wavesurfer.on('interaction', time => {
      try {
        setCurrentTimeRaw(time)
      } catch (err) {
        setTimeout(() => {
          throw err
        })
      }
    })
  } catch (err) {
    console.error(err)
  }
}

// The waveform reads the low def movie whatever the quality played: the
// same sound for a fraction of the bytes. Chrome caches the range reads of
// the video apart from a whole-file read: on the video's address, each
// return to the shot downloaded the movie again, so the waveform has its own.
const getWaveformPath = preview =>
  `/api/movies/low/preview-files/${preview.id}.mp4?waveform`

const loadWaveForm = () => {
  if (isWaveformShown.value) {
    if (rawPlayer.value?.currentPlayer?.src) {
      try {
        if (wavesurfer) {
          wavesurfer.destroy()
          // configureWaveForm may set none up: no container, or a throw.
          wavesurfer = null
        }
        configureWaveForm()
        isWaveformLoading.value = Boolean(wavesurfer)
        // The load still pending from a switch less than 100 ms ago would
        // fetch the movie a second time, into this new waveform.
        clearTimeout(waveformLoadTimeout)
        waveformLoadTimeout = setTimeout(() => {
          // Destroyed meanwhile: hidden, under a build, or off the movie
          // (another entry, a file of the revision that is no movie, or a
          // list emptied).
          if (!wavesurfer) {
            isWaveformLoading.value = false
            return
          }
          // destroy() aborts the in-flight fetch, rejecting load() with an
          // expected AbortError; real failures already reach the 'error'
          // handler, which load() fires before rejecting.
          const loading = wavesurfer
          loading
            .load(getWaveformPath(currentPreview.value))
            .catch(() => {})
            .finally(() => {
              // The waveform of the next movie keeps the spinner.
              if (wavesurfer === loading || !wavesurfer) {
                isWaveformLoading.value = false
              }
            })
        }, 100)
      } catch (err) {
        console.error('Error loading waveform:', err)
      }
    }
  } else {
    if (wavesurfer) {
      wavesurfer.destroy()
      // Null it: the seek sync and a pending load skip a missing waveform.
      wavesurfer = null
    }
  }
}

// The entity of the playlist list holding the trim of an entry.
const getTrimSource = entity => {
  if (!isTrimmedPlaylist.value) return null
  const entityMapByType = {
    asset: assetMap.value,
    edit: editMap.value,
    episode: episodeMap.value,
    shot: shotMap.value
  }
  return entityMapByType[props.playlist.for_entity]?.get(entity?.id) || null
}

// Handles straight from the entity's source data — the handleIn /
// handleOut refs and the global nbFrames may still reflect the previous
// entity right after a switch.
const getEntityHandles = entity => {
  const source = getTrimSource(entity)
  return {
    handleIn: source?.data?.handle_in || 0,
    handleOut: source?.data?.handle_out || 0
  }
}

const resetHandles = entity => {
  if (!isTrimmedPlaylist.value) return
  // No entity argument = reset for what is displayed right now. A
  // sub-preview is not the entity's trimmed main preview, so the entity
  // trim handles don't apply to its timeline.
  if (!entity && currentPreviewIndex.value > 0) {
    handleIn.value = 0
    handleOut.value = nbFrames.value
    return
  }
  entity = entity || currentEntity.value
  const { handleIn: entityHandleIn, handleOut: entityHandleOut } =
    getEntityHandles(entity)
  handleIn.value = entityHandleIn
  handleOut.value = entityHandleOut || nbFrames.value
}

const resetPlaylistFrameData = () => {
  let playlistDur = 0
  let curFrame = 0
  const positions = {}
  entityList.value.forEach((entity, index) => {
    // An entity without preview still spans its edit length (like a slug
    // in a conform): playback holds the slot, the strip shows it in grey.
    const defaultNbFrames =
      entity.preview_nb_frames || Math.round(2 * fps.value)
    framesPerImage.value[index] = defaultNbFrames
    // Duration only counts for movie mains: a picture revision holding a
    // video sub-preview carries that video's duration, and using it here
    // would stretch the entity's strip slot past the width PlaylistProgress
    // computes from preview_nb_frames, leaving holes in the strip.
    const n = isMoviePreview(entity.preview_file_extension)
      ? Math.round((entity.preview_file_duration || 0) * fps.value) ||
        defaultNbFrames
      : defaultNbFrames
    entity.start_duration = (curFrame + 1) / fps.value
    // Frozen frame accounting for PlaylistProgress: the strip renders from
    // these two fields only, so it tiles by construction. Recomputing widths
    // from live preview fields drifts from the positions frozen here (fps is
    // the *current* entity's rate, durations refresh after this pass).
    entity.playlist_start_frame = curFrame
    entity.playlist_nb_frames = n
    // One shared entry per entity (the fields are identical for all its
    // frames), written into a fresh map: per-frame objects multiplied
    // memory by the frame count, and stale frames from a longer previous
    // playlist were never purged.
    const entry = {
      index,
      name: entity.name,
      extension: entity.preview_file_extension,
      start: entity.start_duration,
      width: entity.preview_file_width,
      height: entity.preview_file_height,
      id: entity.preview_file_id
    }
    for (let i = 0; i < n; i++) {
      positions[curFrame + i] = entry
    }
    curFrame += n
    playlistDur += n / fps.value

    const taskId = entity.preview_file_task_id
    const tk = taskMap.value.get(taskId)
    if (tk) {
      const taskStatus = taskStatusMap.value.get(tk.task_status_id)
      entity.task_status_color = taskStatus?.color
    }
  })
  playlistShotPosition.value = markRaw(positions)
  playlistDuration.value = playlistDur
  return playlistDur
}

const onRawPlayerFrameUpdate = frame => {
  if (!isFullMode.value) onFrameUpdate(frame)
}

// Continuous player time → smooth playlist playhead (the frame channel above
// keeps driving frame-quantised logic: counter, annotations, end detection).
const onRawPlayerTimeUpdate = time => {
  if (isFullMode.value || !currentEntity.value) return
  playlistProgress.value = currentEntity.value.start_duration + time
}

const onEntityDragStart = (event, entity) => {
  event.dataTransfer.setData('entityId', entity.id)
  event.dataTransfer.setData('previewFileId', entity.preview_file_id)
}

// Pan & zoom

const onResetZoomClicked = () => {
  clearFocus()
  resetPanZoom()
  panzoomTransform.value = { x: 0, y: 0, scale: 1 }
}

// Wheel-zoom and Alt+drag pan are always active on the main viewer,
// mirroring PreviewPlayer. The button only resets the transform —
// it does not toggle a mode any more.
const resumePanZoom = () => {
  rawPlayer.value?.resumePanZoom()
  picturePlayer.value?.resumePanZoom()
}

const resetPanZoom = () => {
  if (isCurrentPreviewMovie.value) {
    rawPlayer.value?.resetPanZoom()
  } else if (isCurrentPreviewPicture.value) {
    picturePlayer.value?.resetPanZoom()
  }
}

const setPanZoom = (x, y, scale) => {
  getMainViewer()?.setPanZoom(x, y, scale)
  // The viewers apply remote transforms silently, so update the overlays here.
  panzoomTransform.value = { x, y, scale }
}

const onMainPanZoomReady = () => {
  const { x, y, scale } = panzoomTransform.value
  // A fresh panzoom instance starts at identity, even if a room update arrived.
  if (x === 0 && y === 0 && scale === 1) return
  getMainViewer()?.setPanZoom(x, y, scale)
}

const setComparisonPanZoom = (x, y, scale) => {
  getComparisonViewer()?.setPanZoom(x, y, scale)
}

const onPanZoomChanged = ({ x, y, scale }) => {
  panzoomTransform.value = { x, y, scale }
  postPanZoomChanged(x, y, scale)
}

const onComparisonPanZoomChanged = ({ x, y, scale }) => {
  postComparisonPanZoomChanged(x, y, scale)
}

const resetPlaylist = () => {
  currentPreviewIndex.value = 0
  currentComparisonPreviewIndex.value = 0
  renderedEntityCount.value = 0
  entityList.value = props.entities
  resetPlaylistFrameData()

  playingEntityIndex.value = 0
  pause()
  rawPlayer.value?.setCurrentFrame(0)
  currentTimeRaw.value = 0
  updateProgressBar()
  clearCanvas()
  annotations.value = []
  movieDimensions.value = { width: 0, height: 0 }
  isComparing.value = false
  if (entityList.value.length === 0) clearPlayer()
  resetHeight()
  resetCanvas().then(() => {
    if (currentPreview.value !== null) {
      resetHandles()
      movieDimensions.value = {
        width: currentPreview.value.width,
        height: currentPreview.value.height
      }
      annotations.value = currentEntity.value?.preview_file_annotations
      loadAnnotation(getAnnotation(0))
    }
  })
  rawPlayer.value?.setVolume(volume.value)
}

// Annotation tooling clicks

const onAnnotateClicked = () => {
  showCanvas()
  if (isDrawing.value) {
    isDrawing.value = false
  } else {
    _resetColor()
    _resetPencil()
    isShapeMode.value = false
    isTyping.value = false
    isEraserModeOn.value = false
    isDrawing.value = true
  }
}

// Eraser is a fourth mutually-exclusive tool. The wrapper clears the
// player-owned mode refs on entry, then delegates the brush swap and the
// isEraserModeOn toggle to the composable.
const onEraseClicked = () => {
  showCanvas()
  if (!isEraserModeOn.value) {
    isDrawing.value = false
    isShapeMode.value = false
    isTyping.value = false
  }
  annotation.onEraseClicked()
}

const onTypeClicked = () => {
  const clickarea =
    canvasWrapper.value?.getElementsByClassName('upper-canvas')[0]
  showCanvas()
  if (isTyping.value) {
    isTyping.value = false
    clickarea?.removeEventListener('dblclick', addText)
  } else {
    if (fabricCanvas.value) fabricCanvas.value.isDrawingMode = false
    isShapeMode.value = false
    isDrawing.value = false
    isEraserModeOn.value = false
    isTyping.value = true
    clickarea?.addEventListener('dblclick', addText)
  }
}

const onShapeModeClicked = () => {
  toggleShapeMode()
  if (isShapeMode.value) {
    isDrawing.value = false
    isTyping.value = false
    isEraserModeOn.value = false
    if (!isAnnotationsDisplayed.value) isAnnotationsDisplayed.value = true
  }
}

const resetCanvasVisibility = () => {
  if (!canvasWrapper.value) return
  canvasWrapper.value.style.display = isAnnotationsDisplayed.value
    ? 'block'
    : 'none'
}

const resizeAnnotations = () => {
  if (isTypingNote()) return
  resetCanvas().then(() => {
    reloadAnnotations()
    loadAnnotation()
  })
}

const resetCanvas = () => {
  clearCanvas()
  return resetCanvasSize().then(() => {
    if (fabricCanvas.value) fabricCanvas.value.renderAll()
    resetCanvasVisibility()
    return fabricCanvas.value
  })
}

// Preview-room helpers (kept in component because of heavy player deps)

const sendUpdatePlayingStatus = () => {
  if (isCurrentPreviewMovie.value) {
    onNextTimeUpdateActions.value.push(() => updateRoomStatus())
  } else {
    updateRoomStatus()
  }
}

// Keyboard shortcuts specific to PlaylistPlayer (entity navigation,
// reorder, HOME/END). Common shortcuts are wired through
// usePreviewShortcuts above.

const onKeyDown = event => {
  displayBars()
  if (
    ['INPUT', 'TEXTAREA'].includes(event.target?.tagName) ||
    event.target?.isContentEditable
  ) {
    return
  }

  if (event.code === 'ArrowLeft') {
    event.preventDefault()
    event.stopPropagation()
    if ((event.ctrlKey || event.metaKey) && event.shiftKey) {
      moveSelectedEntityToLeft()
    } else if (event.altKey) {
      onPlayPreviousEntityClicked()
      nextTick(() => {
        // Land on the last playable frame of the entity we just switched
        // to, computed from its own data: the global nbFrames still
        // reflects the previous entity at this tick (metadata not loaded
        // yet), and the entity's handle-out bounds the playable range.
        const entity = currentEntity.value
        const entityFps = parseFloat(entity?.fps) || fps.value
        let lastFrame =
          Math.round((entity?.preview_file_duration || 0) * entityFps) - 1
        const handleOutFrame = getEntityHandles(entity).handleOut
        if (handleOutFrame > 0 && handleOutFrame < lastFrame) {
          lastFrame = handleOutFrame
        }
        lastFrame = Math.max(lastFrame, 0)
        rawPlayer.value?.setCurrentFrame(lastFrame)
        // The strip indicator is only driven by time-update while
        // playing; reposition it on this paused jump.
        playlistProgress.value =
          (entity?.start_duration || 0) + lastFrame / entityFps
        if (isFullMode.value && currentEntity.value) {
          const time =
            currentEntity.value.start_duration +
            currentEntity.value.preview_file_duration -
            frameDuration.value
          fullPlaylistPlayer.value.currentTime = time
          playlistProgress.value = time
          setCurrentTimeRaw(
            currentEntity.value.preview_file_duration - frameDuration.value
          )
          updateProgressBar()
        }
      })
    } else {
      onPreviousFrameClicked()
    }
  } else if (event.code === 'ArrowRight') {
    event.preventDefault()
    event.stopPropagation()
    if ((event.ctrlKey || event.metaKey) && event.shiftKey) {
      moveSelectedEntityToRight()
    } else if (event.altKey) {
      onPlayNextEntityClicked()
      nextTick(() => {
        // Mirror of Alt+Left: land on the entity's handle-in (or frame
        // 0) and reposition the paused strip indicator.
        const entity = currentEntity.value
        const entityFps = parseFloat(entity?.fps) || fps.value
        const firstFrame = Math.max(getEntityHandles(entity).handleIn, 0)
        rawPlayer.value?.setCurrentFrame(firstFrame)
        playlistProgress.value =
          (entity?.start_duration || 0) + firstFrame / entityFps
      })
    } else {
      onNextFrameClicked()
    }
  } else if (event.code === 'Home') {
    goToFrame(0)
  } else if (event.code === 'End') {
    goToFrame(entityProgressNbFrames.value - 1)
  }
}

let lastWindowWidth = window.innerWidth

const onWindowResize = () => {
  // The keyboard of a phone shrinks the height only, as the reviewer
  // types: the media keeps its size, only the drawings come back, which
  // resetHeight cleared before its own resize event.
  if (isPhone.value && window.innerWidth === lastWindowWidth) {
    setPlayerTimeout(() => resizeAnnotations(), 200)
    return
  }
  lastWindowWidth = window.innerWidth
  const now = new Date().getTime()
  if (now - lastResizeCall > 100) {
    lastResizeCall = now
    setPlayerTimeout(() => {
      resetHeight()
      resizeAnnotations()
    }, 200)
  }
}

// Socket handler for annotation refresh (was in playerMixin)

const onPreviewFileAnnotationUpdate = eventData => {
  if (
    props.tempMode ||
    !currentPreview.value ||
    !previewFileMap.value.get(eventData.preview_file_id)
  ) {
    return
  }
  store
    .dispatch('refreshPreview', {
      previewId: eventData.preview_file_id,
      taskId: currentPreview.value.task_id
    })
    .then(preview => {
      // A reload under a text being typed ends the typing.
      if (
        !notSaved.value &&
        !isTypingText() &&
        currentPreview.value?.id === eventData.preview_file_id &&
        !isWriting(eventData.updated_at)
      ) {
        annotations.value = preview.annotations
        // Reload on every update, not only when the number of annotated frames
        // changes: adding or moving a stroke on a frame that is already
        // annotated leaves the entry count unchanged, so gating on it dropped
        // those updates outside a review room (the "syncs once then stops"
        // bug). In a live room the boolean skips the canvas reload — the live
        // broadcast already painted it.
        const isLiveRoom = !room.value?.people?.length
        reloadAnnotations(isLiveRoom)
      }
    })
}

// Watchers

watch(isAnnotationsDisplayed, () => {
  isRoomSilent = true
  if (!isAnnotationsDisplayed.value) {
    if (isDrawing.value) onAnnotateClicked()
    else if (isTyping.value) onTypeClicked()
    else if (isEraserModeOn.value) onEraseClicked()
  }
  isRoomSilent = false
  resetCanvasVisibility()
  if (!isRoomSilent) updateRoomStatus()
})

// A tool left on by a movie would draw over a sound or a document, where
// nothing shows the drawing again, or over a preview the user may not
// annotate, where nothing saves it. It waits for the render: the next entity
// shows no file until the file index of the previous one goes back to 0.
watch(
  canKeepTools,
  () => {
    if (canKeepTools.value) return
    if (isDrawing.value) onAnnotateClicked()
    else if (isTyping.value) onTypeClicked()
    else if (isEraserModeOn.value) onEraseClicked()
    else if (isShapeMode.value) onShapeModeClicked()
  },
  { flush: 'post' }
)

watch(isDrawing, () => {
  setAnnotationDrawingMode(isDrawing.value)
  if (!isDrawing.value && isLaserModeOn.value) isLaserModeOn.value = false
  if (isDrawing.value && !isAnnotationsDisplayed.value) {
    isAnnotationsDisplayed.value = true
  }
})

watch(isTyping, () => {
  if (!isAnnotationsDisplayed.value) isAnnotationsDisplayed.value = true
})

watch(isShowAnnotationsWhilePlaying, () => {
  lastShownWhilePlaying = null
})

watch(framesSeenOfPicture, () => {
  if (isCurrentPreviewPicture.value) {
    updateProgressBar(framesSeenOfPicture.value - 1)
  }
})

watch(
  () => props.isLoading,
  () => {
    // The download menu and the modals belong to the playlist shown before
    // the load.
    if (props.isLoading) {
      isDlButtonsHidden.value = true
      closeModals()
    } else {
      resetHeight()
    }
  }
)

watch(currentPreviewIndex, () => {
  endAnnotationSaving()
  resetUndoStacks()
  resetHeight()
  nextTick(() => {
    if (isCurrentPreviewPicture.value) resetPictureCanvas()
    else resetCanvas()
  })
  if (currentPreview.value) {
    resetPanZoom()
    panzoomTransform.value = { x: 0, y: 0, scale: 1 }
    movieDimensions.value = {
      width: currentPreview.value.width,
      height: currentPreview.value.height
    }
  }
})

// Keep the compared sub-preview aligned with the main one; when the compared
// revision has fewer sub-previews, stay on its last one.
watch(currentPreviewIndex, () => {
  if (!isComparing.value || currentComparisonPreviewLength.value <= 0) return
  currentComparisonPreviewIndex.value = Math.min(
    currentPreviewIndex.value,
    currentComparisonPreviewLength.value - 1
  )
})

watch(playingEntityIndex, () => {
  endAnnotationSaving()
  resetUndoStacks()
  currentPreviewIndex.value = 0
  currentComparisonPreviewIndex.value = 0
  if (isCurrentPreviewMovie.value) {
    nextTick(() => {
      // A reorder passes through the first entry of the new list: by now,
      // the entry on screen can be of another kind, which the reorder or its
      // viewer starts.
      if (!isCurrentPreviewMovie.value) return
      loadWaveForm()
      if (isPlaying.value) play()
    })
  } else if (wavesurfer && isWaveformDisplayed.value) {
    wavesurfer.destroy()
    // Null it like loadWaveForm does: the playback seek sync and a load
    // still pending skip a missing waveform, not a destroyed one.
    wavesurfer = null
  }
  if (currentEntity.value) {
    annotations.value = currentEntity.value.preview_file_annotations || []
    movieDimensions.value = {
      width: currentPreview.value?.width,
      height: currentPreview.value?.height
    }
  }
  nextTick(() => {
    nextTick(() => {
      if (isCurrentPreviewPicture.value && !isPlaying.value) {
        triggerResize()
        resetHeight()
        resetPictureCanvas()
      } else {
        // The reset wipes the drawing of a paused movie, which only a movie
        // loaded afterwards drew again.
        resetCanvas().then(() => {
          if (!isPlaying.value) onMainCanvasResized()
        })
      }
      resetPanZoom()
      panzoomTransform.value = { x: 0, y: 0, scale: 1 }
      resetCanvasVisibility()
    })
  })
})

watch(fullScreen, () => {
  if (!fullScreen.value) displayBars()
  resetHeight()
  setPlayerTimeout(() => {
    if (isCurrentPreviewPicture.value) {
      triggerResize()
      resetHeight()
      resetPictureCanvas()
    }
  }, RESIZE_DELAY)
})

watch(isComparing, () => {
  if (isComparing.value) {
    pause()
    resetComparison()
  } else {
    clearComparisonCanvas()
    panzoomTransform.value = { x: 0, y: 0, scale: 1 }
  }
  nextTick().then(() => {
    triggerResize()
    resetPictureCanvas()
    resetCanvas()
    syncComparisonPlayer()
    if (isComparing.value) {
      // Reset both viewers to identity rather than mirroring the
      // main viewer's transform. The two viewers have independent
      // media bounds, so a 1-to-1 transform copy left the comparison
      // visibly off-centre when opening the panel. nextTick lets the
      // layout reflow finish before the reset lands.
      nextTick(onResetZoomClicked)
    }
    if (isComparing.value && !isComparisonOverlay.value) {
      loadComparisonAnnotation(currentTimeRaw.value)
    }
  })
})

watch(currentRevisionToCompare, () => {
  clampComparisonPreviewIndex()
  if (isComparing.value && !isComparisonOverlay.value) {
    loadComparisonAnnotation(currentTimeRaw.value)
  }
})

watch([isComparing, currentRevisionToCompare], ensureComparisonAnnotations)

// PlayerComparisonBar drives these via v-model only (no change events), so we
// re-derive the side effects the inline @update:model-value handlers used to
// run: refresh the saved choice + broadcast, reload the comparison player on
// revision change, and rebroadcast the room status on mode change.
watch(taskTypeToCompare, (newVal, oldVal) => {
  if (newVal && oldVal !== null && newVal !== oldVal) {
    onTaskTypeToCompareChanged()
  }
  if (isComparing.value) resetComparison()
})

watch(revisionToCompare, (newVal, oldVal) => {
  if (newVal !== oldVal) {
    onRevisionToCompareChanged()
  }
})

watch(comparisonMode, () => {
  if (isComparing.value) updateRoomStatus()
})

// Mirror the main viewer's panzoom on the comparison <video> so both
// stay in sync. The annotation overlay picks up the same transform via
// its panzoom-transform prop. setComparisonPanZoom runs in silent mode
// inside MultiVideoViewer, so the resulting panzoom-changed event is
// suppressed and we don't get a feedback loop.
watch(panzoomTransform, ({ x, y, scale }) => {
  if (isComparing.value) setComparisonPanZoom(x, y, scale)
})

// Preserve the current entity across an entities rebuild. A task-type
// change rebuilds the list with the same entities (the parent does it via
// a transient empty array), which would otherwise reset the player to the
// first entity — and in a review room that reset is broadcast, yanking
// every other screen back to the first element. Remember the last real
// entity and re-select it when it survives the rebuild; only the genuine
// case of a different playlist (entity gone) falls back to the first one.
let entityIdBeforeRebuild = null
watch(
  () => props.entities,
  newEntities => {
    const currentId = currentEntity.value?.id
    if (currentId) entityIdBeforeRebuild = currentId
    resetPlaylist()
    if (newEntities?.length) {
      const index = newEntities.findIndex(
        entity => entity.id === entityIdBeforeRebuild
      )
      if (index > 0) playEntity(index)
      entityIdBeforeRebuild = null
    }
    // The warm-ups start from the entity kept on screen.
    warmMovies()
  }
)

watch(
  () => props.entities?.length ?? 0,
  () => {
    // Parent mutates currentEntitiesList in place on add/remove (no ref
    // change), so the ref-level watcher above misses it. Re-aliasing here
    // forces the v-for over entityList to pick up the new content.
    entityList.value = props.entities ?? []
  }
)

// Restart the progressive mounting whenever the entity list is replaced
// (playlist load, add / remove / reorder).
watch(
  () => entityList.value,
  () => startProgressiveRender()
)

watch(entryPreviewFiles, previewFiles =>
  store.dispatch('registerPreviewFileStatuses', previewFiles)
)

// Lazy-load annotations for the current preview at every transition (entity
// change, version switch, sub-preview change), then apply and redraw. A token
// guards against a slower fetch landing after the user has moved on.
let annotationLoadToken = 0
watch(
  () => currentPreview.value?.id,
  previewFileId => {
    // The stroke the change did not end has no place on the new preview.
    dropStroke()
    prefetchAnnotationsAround(playingEntityIndex.value)
    if (!previewFileId) return
    const token = ++annotationLoadToken
    ensureCurrentPreviewAnnotations().then(loaded => {
      if (token !== annotationLoadToken) return
      if (currentPreview.value?.id !== previewFileId) return
      annotations.value = loaded || []
      if (!isPlaying.value) {
        // Draw the annotation at the current position WITHOUT seeking:
        // loadAnnotation() would call setCurrentFrame/updateProgressBar and,
        // running async after the fetch, race the first preview's own initial
        // positioning (intermittent timeline jump).
        const ann = getAnnotation(
          isCurrentPreviewPicture.value ? 0 : currentTimeRaw.value
        )
        if (ann) loadSingleAnnotation(ann)
      }
    })
  }
)

watch(
  () => props.playlist,
  (newPlaylist, oldPlaylist) => {
    // A same-id refresh (e.g. a playlist:update triggered by a task-type
    // change) must not tear down the live room: leaving and rejoining
    // desyncs the other screens. Only churn the room when actually
    // navigating to a different playlist.
    if (oldPlaylist && oldPlaylist.id === newPlaylist?.id) return
    if (oldPlaylist) {
      if (room.value?.people?.includes(user.value?.id)) leaveRoom()
      closeRoom(oldPlaylist.id)
    }
    // Leave the previous playlist's build playback, otherwise its movie
    // keeps playing over the newly selected playlist.
    if (isFullMode.value) {
      fullPlaylistPlayer.value?.pause()
      isFullMode.value = false
    }
    fullPlayingPath = ''
    endAnnotationSaving()
    room.value.id = props.playlist?.id
    room.value.localId = uuidv4()
    openRoom(newPlaylist?.id)
    nextTick(() => {
      updateProgressBar()
      clearCanvas()
      nextTick(() => {
        if (currentPreview.value) {
          movieDimensions.value = {
            width: currentPreview.value.width,
            height: currentPreview.value.height
          }
        }
      })
    })
  }
)

watch(
  () => props.isAddingEntity,
  () => {
    // The add button leaves the full screen once the panel shows: the media
    // gets sized while the panel hides it.
    if (props.isAddingEntity) nextTick(() => updateProgressBar())
    else resetHeight()
  }
)

watch(
  () => props.initialShareLinksCount,
  count => {
    hasActiveShareLinks.value = count > 0
  },
  { immediate: true }
)

watch(isEntitiesHidden, () => {
  nextTick(() => {
    setPlayerTimeout(() => triggerResize(), RESIZE_DELAY)
  })
})

watch(isComparisonOverlay, () => {
  nextTick(() => {
    resetCanvas().then(reloadCurrentAnnotation)
  })
})

// The media gives the waveform its 60 px, and gets them back on hide.
// The canvas draws again on a new size only, which a movie held by the
// width of the player does not get: its paused frame draws again here.
watch(isWaveformShown, () => {
  resetHeight().then(() => {
    if (!isPlaying.value && !isTypingNote()) onMainCanvasResized()
  })
})

// On hide, loadWaveForm destroys the waveform: its download stops, and the
// sound it decoded goes.
watch(isWaveformDisplayed, () => {
  loadWaveForm()
  warmWaveformMovies()
  nextTick(() => updateRoomStatus())
})

// A new movie on the entry on screen: another file of its revision, another
// revision, or a new list starting on it. A switch of entry loads its own
// waveform, in the playingEntityIndex watcher. The load waits for the
// render, where the viewer takes the new movie as its source.
watch(
  [playingEntityIndex, () => currentPreview.value?.id],
  ([index], [previousIndex]) => {
    if (index === previousIndex) {
      nextTick(() => loadWaveForm())
    }
  }
)

// The pencil the laser turned on goes off with it where the user may not keep
// the tools, such as a document the laser started over.
watch(isLaserModeOn, () => {
  if (!isDrawing.value && isLaserModeOn.value) onAnnotateClicked()
  else if (isDrawing.value && !isLaserModeOn.value && !canKeepTools.value) {
    onAnnotateClicked()
  }
  updateRoomStatus()
})

watch(isFullMode, () => {
  isComparing.value = false
  // The waveform goes with the build, and comes back for the entry on screen.
  loadWaveForm()
  if (isFullMode.value) {
    nextTick(() => playEntity(0))
  } else {
    fullPlayingPath = ''
    onFrameUpdate(0)
  }
})

watch(volume, () => {
  rawPlayer.value?.setVolume(volume.value)
  preferences.setPreference('player:volume', volume.value)
  // The task panel shares both keys: a mute another player stored must not
  // outlive a volume set here.
  preferences.setPreference('player:muted', isMuted.value)
})

watch(isMuted, () => {
  preferences.setPreference('player:muted', isMuted.value)
  // An unmute may give back the volume the player already has, which stores
  // nothing: the 0 of the mute would come back on the next visit.
  if (!isMuted.value) preferences.setPreference('player:volume', volume.value)
})

// The bars of full screen hide and show again: the canvas draws again on a
// new size only, which a movie held by the width does not get.
watch(isMediaFullScreen, () => {
  resetHeight().then(() => {
    if (!isPlaying.value && !isTypingNote()) onMainCanvasResized()
  })
})

// a rotation lays the phone out again: the strip folds in landscape
watch(isPhoneLandscape, isLandscape => {
  if (isPhoneFullScreen.value) togglePhoneFullScreen()
  isEntitiesHidden.value = isLandscape
  resetHeight()
})

watch(isPhoneFullScreen, () => resetHeight())

watch(isPhone, phone => {
  if (phone) applyPhoneDefaults()
  // past 768px the button asks the browser for the full screen
  else if (isPhoneFullScreen.value) togglePhoneFullScreen()
  resetHeight()
})

watch(speed, () => {
  const rates = [0.25, 0.5, 1, 1.5, 2]
  const rate = rates[speed.value - 1]
  setPlayerSpeed(rate)
  updateRoomStatus()
})

watch(isHd, () => warmMovies())

// Lifecycle

// The server fills its movie cache on first read: ask it for the next
// clips, from the one on screen, as soon as the list or the quality is
// known, so playback never starts cold.
let stopMovieWarmup = null
let stopWaveformWarmup = null
const getClipsFromScreen = () => {
  const index = playingEntityIndex.value
  const list = entityList.value
  return [...list.slice(index), ...list.slice(0, index)]
}
// The waveform reads the low def movies, which an HD playback leaves cold.
// From the next clip on: the waveform on screen reads its whole movie at
// once, which a warm-up would only make the server fetch twice.
const warmWaveformMovies = () => {
  if (stopWaveformWarmup) stopWaveformWarmup()
  stopWaveformWarmup = null
  if (isHd.value && isWaveformDisplayed.value) {
    stopWaveformWarmup = warmPlaylistMovies(getClipsFromScreen().slice(1), {
      isHd: false
    })
  }
}
const warmMovies = () => {
  if (stopMovieWarmup) stopMovieWarmup()
  stopMovieWarmup = warmPlaylistMovies(getClipsFromScreen(), {
    isHd: isHd.value
  })
  warmWaveformMovies()
}

onMounted(() => {
  if (isMounted) return
  isScrubbing.value = false
  if (isCurrentUserClient.value) isCommentsHidden.value = false
  if (isPhone.value) applyPhoneDefaults()
  entityList.value = props.entities ? props.entities : []
  warmMovies()
  startProgressiveRender()
  resetPlaylistFrameData()
  room.value.id = props.playlist?.id
  room.value.localId = uuidv4()
  nextTick(() => {
    // The player can close within the tick it opened in.
    if (!isMounted) return
    window.addEventListener('keydown', onKeyDown, false)
    window.addEventListener('resize', onWindowResize)
    if (container.value) {
      container.value.onmousemove = onMouseMove
    }
    window.addEventListener('beforeunload', onWindowsClosed)
    // The temporary playlist mounts while it loads: size the player right
    // away so the modal does not grow once the entities arrive.
    resetHeight()
    resetCanvas()
    setPlayerSpeed(1)
    onFrameUpdate(0)
    configureWaveForm()
    configureFullPlayer()
    resumePanZoom()
    videoContainer.value?.addEventListener(
      'pointerdown',
      onContainerPointerDown,
      {
        capture: true
      }
    )
    // Capture phase so Shift+Tab is intercepted before the textarea's
    // own keydown handlers can stop propagation and swallow it.
    document.addEventListener('keydown', onFocusToggle, true)
  })
  currentBackground.value =
    productionBackgrounds.value.find(isDefaultBackground) || null
  onObjectBackgroundSelected()
  isMounted = true

  resetPencilConfiguration()

  // As in the task panel, a muted visit leaves aside the stored volume: it
  // is the 0 the mute set. Unmuted, a stored 0 is what an unmute left before
  // it stored its volume: the default stands in.
  isMuted.value = preferences.getBoolPreference('player:muted')
  if (!isMuted.value) {
    volume.value =
      preferences.getIntPreference('player:volume', volume.value) ||
      volume.value
  }
  nextTick(() => {
    rawPlayer.value?.setVolume(volume.value)
  })

  // Socket handler for annotation refresh (was top-level
  // socket.events['preview-file:annotation-update'] in playerMixin).
  $socket.on('preview-file:annotation-update', onPreviewFileAnnotationUpdate)
})

onBeforeUnmount(() => {
  isMounted = false
  if (stopMovieWarmup) stopMovieWarmup()
  if (stopWaveformWarmup) stopWaveformWarmup()
  endAnnotationSaving()
  cancelProgressiveRender()
  _stopPlaylistProgressUpdateLoop()
  if (playingPictureTimeout) clearTimeout(playingPictureTimeout)
  playerTimeouts.forEach(clearTimeout)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('resize', onWindowResize)
  window.removeEventListener('beforeunload', onWindowsClosed)
  // The built movie keeps loading after the close.
  fullPlaylistPlayer.value?.removeEventListener(
    'loadedmetadata',
    onFullPlayerMetadata
  )
  fullPlaylistPlayer.value?.removeEventListener('ended', onFullPlayerEnded)
  if (container.value) container.value.onmousemove = null
  videoContainer.value?.removeEventListener(
    'pointerdown',
    onContainerPointerDown,
    {
      capture: true
    }
  )
  document.removeEventListener('pointermove', onShiftScrubMove)
  document.removeEventListener('pointerup', onShiftScrubEnd)
  document.removeEventListener('keydown', onFocusToggle, true)
  leaveRoom()
  $socket.off('preview-file:annotation-update', onPreviewFileAnnotationUpdate)
  clearTimeout(waveformLoadTimeout)
  if (wavesurfer) {
    wavesurfer.destroy()
    wavesurfer = null
  }
})

// Public API for the parent's `$refs['playlist-player']` and for the
// `playerProxy` passed to TaskInfo. We can't bind `:player="this"` from
// <script setup> — the public proxy is restricted and TaskInfo's internal
// access patterns trigger enumeration warnings and a recursive update
// cycle. The plain-object proxy below mirrors only what TaskInfo
// actually calls on the player.

defineExpose({
  clearCanvas,
  confirmAnnotationsSaved,
  extractAnnotationSnapshots,
  fullScreen,
  hideCanvas,
  isFullMode,
  joinedRoom,
  onEntityDropped,
  onWindowResize,
  pause,
  resetHeight,
  resetPlaylist,
  restoreFailedAnnotations,
  scrollToRight,
  showCanvas
})

const playerProxy = {
  extractAnnotationSnapshots: options => extractAnnotationSnapshots(options)
}
</script>

<style lang="scss" scoped>
.full-height {
  height: 100%;
}

.playlist-header {
  color: $white-grey;
  background: $dark-grey;

  .playlist-name {
    font-size: var(--font-size-xl);
    padding: 10px 0 10px var(--space-5);
  }

  .playlist-button.edit-button,
  .playlist-button.delete-button {
    margin-left: 5px;
    margin-right: 0;
  }

  .playlist-button.delete-button {
    margin-right: 10px;
  }
}

.has-active-links {
  color: $purple-strong;
  border-color: $purple-strong;
}

.playlist-player {
  background: $dark-grey;
  display: flex;
  flex-direction: column;

  .playlist-button {
    margin: 0;
    background: none;
    border: 0;
    border-radius: 0;
    // dimmed at rest: bright buttons draw the eye off the picture
    color: $light-grey-2;
    transition: var(--duration-slow) ease;
    transition-property: background-color, border-radius, color;

    &:hover {
      background: var(--background-tag-button);
      border-radius: var(--radius-sm);
      color: $white-grey;
    }

    &.topbar-button {
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      margin-right: var(--space-2);
    }
  }
}

// A phone reads a playlist: its name and the move between the entities hold
// on one line, what else stays goes under it. So does a narrow tablet, where
// the buttons ran out of the player.
@media screen and (max-width: 1000px) {
  .playlist-header {
    flex-wrap: wrap;

    .playlist-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    // the filler breaks the line, the client mark follows the name down
    .filler {
      flex-basis: 100%;
      order: 1;
    }

    .for-client {
      margin: 0 0 var(--space-2) var(--space-2);
      order: 2;
    }

    .filler ~ * {
      margin: 0 0 var(--space-2) var(--space-2);
      order: 3;
    }

    // (its own font size would make its margin half as wide again)
    .preview-room {
      flex-wrap: wrap;
      font-size: 1em;
    }
  }
}

@media screen and (max-width: 768px) {
  .playlist-header .playlist-name {
    font-size: var(--font-size-lg);
    padding-left: 0;
  }
}

// the bars and the strip lie on the grey of the player
.playlisted-entities,
.playlist-footer {
  background: $dark-grey;
  color: $white-grey;
}

.playlist-footer {
  width: 100%;
  height: 32px;
  padding-right: 5px;
  font-variant-numeric: tabular-nums;
}

// Match .playlist-button look on bar buttons that come from child
// components (PlayerComparisonBar, PlayerPlaybackBar), since scoped
// styles otherwise stop at the component boundary.
.playlist-footer :deep(.button) {
  margin: 0;
  background: none;
  border: 0;
  border-radius: 0;
  color: $light-grey-2;
  // (no size here: useBarRoom would measure a button on its way)
  transition:
    background var(--duration-slow) ease,
    border-radius var(--duration-slow) ease,
    color var(--duration-slow) ease;

  &:hover {
    background: var(--background-tag-button);
    border-radius: var(--radius-sm);
    color: $white-grey;
  }

  &.active {
    color: var(--selectable-accent);
  }
}

// The cards keep clear of their strip: on the left, the space the drop
// areas leave between two of them, and half of it above. The height of the
// strip is fixed, and a card takes the height of its drop area: the room
// given above is taken from there.
.playlisted-entities {
  border-top: 1px solid $dark-grey-strong;
  padding: var(--space-2) 0 0 var(--space-4);
  overflow-x: auto;
  min-height: 600px;
  align-items: flex-start;
  height: 240px;
  min-height: 240px;

  :deep(.drop-area) {
    height: 216px;
  }
}

// An entity of the playlist is a card a shade above its strip, under a
// hairline, lighter on hover.
.playlisted-entities :deep(.playlisted-entity) {
  background: $dark-grey-2;
  border: 1px solid $dark-grey-light;
  border-radius: var(--radius-md);
  box-shadow: none;
  padding: var(--space-2);
  transition:
    background-color var(--duration-fast) ease,
    border-color var(--duration-fast) ease;

  &:hover {
    background: $dark-grey-light;
    border: 1px solid $dark-grey-lightest;
  }

  // The entity played stands out in green over a tint of the accent; the
  // shadow thickens its line without moving its content.
  &.playing {
    background: rgba(var(--selectable-accent-rgb), 0.2);
    border: 1px solid $green;
    box-shadow: 0 0 0 1px $green;
  }

  .thumbnail-picture {
    border-radius: var(--radius-sm);
  }

  // the status is a dot before the title, as on the entities to add
  .entity-title {
    border-bottom: 0;
    color: var(--text);
    font-weight: 500;
    margin-top: var(--space-1);
    padding-bottom: 0;

    &.with-status::before {
      background: var(--status-color);
      border-radius: 50%;
      content: '';
      display: inline-block;
      height: 8px;
      margin-right: var(--space-1);
      width: 8px;
    }
  }

  // Its two selects are set into the card: a darker fill without a frame,
  // squarer than a form field at this height, with the accent on hover and
  // focus.
  .version-combo {
    margin-top: var(--space-1);
  }

  .preview-choice select:not(:disabled) {
    background-color: $dark-grey;
    border-color: transparent;
    border-radius: var(--radius-sm);

    &:hover,
    &:focus {
      border-color: var(--selectable-accent);
    }
  }
}

#sound-container {
  position: relative;
}

.waveform-loading {
  left: 50%;
  pointer-events: none;
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
}

.loading-background {
  width: 100%;
  height: 100%;
  background: black;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.spinner {
  margin: auto;
}

// a line sets the comment panel off from the picture, nearly as dark
.task-info-column {
  border-left: 1px solid $dark-grey-light;
  min-width: 450px;
  max-width: 450px;
  overflow-y: auto;

  :deep(.side.task-info) {
    background: $dark-grey;
  }
}

.icon {
  margin-top: -4px;
  height: 20px;
}

.right {
  margin-left: auto;
}

.video-player {
  display: flex;
  flex-direction: column;
  align-content: flex-end;
  height: 100%;
}

.video-wrapper {
  flex: 1;
  display: flex;
  background: black;
  align-items: center;
  justify-content: center;
  text-align: center;
  margin: auto;
  width: 100%;
}

.annotation-movie {
  margin: auto;
  width: 100%;
}

.time-indicator {
  color: $light-grey;
  padding-left: var(--space-3);
  margin-right: 0;
}

// The footer lacks room (see useBarRoom): the playlist progress shows the
// entity played.
.playlist-footer.lacks-room .narrow-hidden {
  display: none;
}

// its separators give their room too: on a narrow tablet the last button
// stood half out of the page
.playlist-footer.lacks-room :deep(.separator) {
  display: none;
}

// the drawing tools or the comparison open, that is not always enough: the
// buttons close up
.playlist-footer.lacks-more-room {
  > .comparison-buttons {
    margin-right: 0;
  }

  :deep(.button) {
    padding-left: 7px;
    padding-right: 7px;
  }
}

.video-container {
  overflow: hidden;
  position: relative;
  // Horizontal drags inside the player (Shift+drag scrub, Alt+drag pan)
  // would otherwise let Chrome's two-finger swipe navigate back / forward
  // and drop any unsaved comment — issue #1700.
  overscroll-behavior-x: contain;

  // The fingers navigate the media there: the page must not scroll or zoom
  // under them, and iOS must not select, open its menu, or start a drag
  // under a held finger.
  &.touch-navigation {
    touch-action: none;
    -webkit-touch-callout: none;
    user-select: none;

    :deep(img) {
      -webkit-user-drag: none;
    }
  }
}

.main-content-anchor,
.comparison-content-anchor {
  position: absolute;
  pointer-events: none;
}

// Per-viewer annotation slot. The annotation canvases used to sit
// directly under .video-container, so a panned overlay could only be
// clipped at the outermost container — in side-by-side comparison
// that meant it spilled into the other viewer. Each slot now covers
// just its viewer's screen area and clips at that edge.
// pointer-events: none lets clicks fall through to whatever is
// underneath; the canvas inside keeps its own pointer-events: auto
// for drawing. .video-container is flexrow-reverse in side-by-side
// mode, so the main viewer sits on the LEFT and the comparison on the
// RIGHT — the slot positions match.
.annotation-slot {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  pointer-events: none;

  &.side-by-side {
    width: 50%;
  }
}

.comparison-slot {
  left: 50%;
  width: 50%;
}

.mr1 {
  margin-right: var(--space-4);
}

.mr0 {
  margin-right: 0;
}

.playlist-header,
.playlist-progress,
.video-progress {
  transition: opacity 0.5s ease;
}

// The hidden bars stay in the flex column, but the media row leaves the
// flow and covers the whole player, so the header's auto margin pushes the
// progress bars and the footer to the bottom edge, over the media.
.playlist-player.movie-full-screen {
  background: black;
  position: relative;

  // z-index 0 keeps the annotation overlay (z-index 500) inside the media
  // row, under the bars and their docks.
  > .filler {
    position: absolute;
    inset: 0;
    z-index: 0;
  }

  > .playlist-header {
    margin-bottom: auto;
  }

  > .playlist-header,
  > .video-progress,
  > .playlist-footer {
    position: relative;
    z-index: 1;
  }
}

// Phones (see usePhoneLayout). Portrait: one scrolling column, the compact
// entity strip on top and the comments under the bars. Landscape: the
// comments beside the media. The in-page full screen hides both panels.
.playlist-player.phone {
  // one line of controls: the kept ones fit a 375px screen
  // three groups, the same gap between them: shots, playback, drawing
  .playlist-footer {
    height: auto;
    padding: 0 4px;

    > .comparison-buttons {
      margin-right: 12px;
    }

    :deep(.time-indicator) {
      margin: 0 0 0 4px;
    }
  }

  // the review happens here: export and revision publishing wait for the
  // desktop, the status tab of the comment form stays alone
  .task-info-column :deep(.export-combo),
  .task-info-column :deep(.add-comment .tab-row) {
    display: none;
  }

  // the global .dark .box .title paints the modal titles
  .task-info-column :deep(.title) {
    background: transparent;
  }

  .playlist-footer :deep(.button),
  .playlist-footer .playlist-button {
    min-height: 44px;
    min-width: 44px;
  }

  .task-info-column {
    max-width: none;
    min-width: 0;
  }
}

.playlist-player.phone:not(.phone-landscape) {
  overflow-y: auto;

  // (the page only) the header stays above the entity strip
  > .playlist-header {
    order: -2;
  }

  // the row of the media and the comments hands its children to the column
  > .filler {
    display: contents;
  }

  .video-container {
    flex: none;
  }

  // the column scrolls: the panels keep their size instead of shrinking
  .task-info-column {
    flex: none;
    order: 1;
    width: 100%;
  }

  .playlisted-entities {
    flex: none;
    height: auto;
    min-height: 0;
    order: -1;
    padding-bottom: var(--space-1);

    // one size for every card, whatever the title or the picture ratio
    // the hidden drop areas used to space the cards
    .playlisted-wrapper {
      flex: none;
      margin-right: var(--space-2);
    }

    :deep(.playlisted-entity) {
      min-width: 0;
      width: 100px;
    }

    // the thumbnail sizes itself inline
    :deep(.thumbnail-picture) {
      height: 50px !important;
      max-width: none !important;
      object-fit: cover;
      width: 100% !important;
    }

    :deep(.entity-title) {
      max-width: none;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :deep(.preview-choice),
    :deep(.preview-meta),
    :deep(.remove-button),
    :deep(.drop-area) {
      display: none;
    }
  }
}

.playlist-player.phone-landscape .task-info-column {
  flex: none;
  width: 40%;
}

.comparison-missing {
  padding: 6px 10px;
  border: 1px solid $dark-grey;
  border-radius: var(--radius-sm);
  background-color: $dark-grey-light;
  font-weight: 600;
  width: max-content;
}

// Menu items styled like the drawing-option docks' entries (see
// ShapePicker .shape-option): transparent, borderless, subtle white
// hover. They stretch to the flex column width of .build-options.
.dl-button {
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  color: $white;
  cursor: pointer;
  padding: var(--space-1) var(--space-2);
  text-decoration: none;
  transition: background-color var(--duration-fast) ease;

  &:not(.disabled):hover {
    background-color: rgba(255, 255, 255, 0.12);
  }
}

// The option panels the bars open float over the picture: the grey of the
// player under a hairline, above the annotation overlay (.annotation-clip,
// z-index 500).
.playlist-footer :deep(.color-palette),
.playlist-footer :deep(.pencil-palette),
.playlist-footer :deep(.shape-palette),
.playlist-footer :deep(.onion-palette),
.build-options {
  background: $dark-grey;
  border: 1px solid $dark-grey-light;
}

// (the list of builds under it draws the line between them)
.build-options {
  border-bottom: 0;
  border-top-right-radius: var(--radius-md);
  border-top-left-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: var(--space-2);
  position: absolute;
  width: 200px;
  left: -135px;
  top: -280px;
  height: 160px;
  z-index: 900;
}

.build-list {
  background: $dark-grey-stronger;
  border: 1px solid $dark-grey-light;
  border-bottom-left-radius: var(--radius-md);
  border-bottom-right-radius: var(--radius-md);
  position: absolute;
  width: 200px;
  left: -135px;
  top: -121px;
  height: 120px;
  overflow-y: auto;
  padding: 8px;
  // Above the annotation overlay (.annotation-clip, z-index 500).
  z-index: 900;
}

.build-title {
  margin-bottom: var(--space-2);
}

.job-button {
  background: transparent;
  border-radius: 50%;
  width: 22px;
  color: $light-grey-light;
  cursor: pointer;
  padding: 3px;

  &:hover {
    background: $dark-grey-light;
  }
}

.build-spinner {
  width: 15px;
  max-width: 15px;
  margin-top: 5px;
  margin-right: 5px;
}

.spinner {
  margin-top: 80px;
  margin-left: var(--space-4);
}

.slide-enter-active {
  transition: transform var(--duration-slow) ease;
}
.slide-leave-active {
  transition: transform var(--duration-slow) ease;
}
.slide-enter,
.slide-leave-to {
  transform: translateX(100%);
}

.for-client {
  background: $dark-purple-strong;
  border: 2px solid $dark-purple-strong;
  color: $white;
  padding: var(--space-1);
  margin-left: var(--space-4);
  margin-right: 0;
  border-radius: var(--radius-sm);
}

.playlisted-wrapper {
  margin-right: 0;
}

.picture-preview-wrapper {
  display: flex;
  height: inherit;
  justify-content: center;
  align-items: center;
  flex: 1;
  z-index: 3;
}

.picture-preview-comparison-wrapper {
  display: flex;
  height: inherit;
  justify-content: center;
  align-items: center;
  flex: 1;
  z-index: 1;
}

.picture-preview {
  max-height: 100%;
  max-width: 100%;
  color: var(--text);
}

.raw-player {
  margin: auto;
}

.disabled {
  color: $grey-strong;
}

.loading-wrapper {
  align-items: center;
  display: flex;
  justify-content: center;
  width: 100%;
}

.playlist-player a.playlist-button {
  padding-top: 3px;
  svg {
    width: 18px;
  }
}

.comparison-buttons {
  position: relative;
}

.disabled {
  color: $grey;
}

#annotation-snapshot {
  display: none;
}

.full-button {
  &:hover {
    border: 1px solid var(--text);
  }
}

.playlist-player .playlist-button.client-download {
  font-weight: 600;
  padding: var(--space-2) var(--space-4);

  .icon {
    margin-right: var(--space-2);
  }
}

.playlist-button.button.active {
  color: var(--selectable-accent);

  img.active {
    filter: invert(59%) sepia(38%) saturate(660%) hue-rotate(201deg)
      brightness(95%) contrast(93%);
    box-shadow: none;
  }
}
</style>
