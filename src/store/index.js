import { createStore } from 'vuex'

import * as getters from '@/store/getters'

import assets from '@/store/modules/assets'
import assetTypes from '@/store/modules/assettypes'
import backgrounds from '@/store/modules/backgrounds'
import breakdown from '@/store/modules/breakdown'
import budget from '@/store/modules/budget'
import closures from '@/store/modules/closures'
import concepts from '@/store/modules/concepts'
import customActions from '@/store/modules/customactions'
import departments from '@/store/modules/departments'
import edits from '@/store/modules/edits'
import entities from '@/store/modules/entities'
import episodes from '@/store/modules/episodes'
import files from '@/store/modules/files'
import hardware from '@/store/modules/hardware'
import login from '@/store/modules/login'
import main from '@/store/modules/main'
import news from '@/store/modules/news'
import notifications from '@/store/modules/notifications'
import people from '@/store/modules/people'
import playlists from '@/store/modules/playlists'
import previews from '@/store/modules/previews'
import productions from '@/store/modules/productions'
import schedule from '@/store/modules/schedule'
import sequences from '@/store/modules/sequences'
import shots from '@/store/modules/shots'
import software from '@/store/modules/software'
import statusAutomations from '@/store/modules/statusautomation'
import projectTemplates from '@/store/modules/projecttemplates'
import studios from '@/store/modules/studios'
import taskStatus from '@/store/modules/taskstatus'
import taskTypes from '@/store/modules/tasktypes'
import tasks from '@/store/modules/tasks'
import untracked from '@/store/modules/untracked'
import user from '@/store/modules/user'

const modules = {
  assets,
  assetTypes,
  backgrounds,
  breakdown,
  budget,
  closures,
  concepts,
  customActions,
  departments,
  edits,
  entities,
  episodes,
  files,
  hardware,
  login,
  main,
  people,
  playlists,
  previews,
  productions,
  projectTemplates,
  news,
  notifications,
  schedule,
  sequences,
  shots,
  software,
  statusAutomations,
  studios,
  tasks,
  taskTypes,
  taskStatus,
  untracked,
  user
}
export default createStore({
  getters,
  modules,
  strict: false
})
