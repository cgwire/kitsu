import { getProductionRole } from '@/lib/people'

// The latest revision published when each comment was written. By date, not by
// place in the list: the pinned comments go first.
export const getRevisionsByComment = comments => {
  let revision
  return new Map(
    [...comments]
      .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''))
      .map(comment => {
        revision = comment.previews?.[0]?.revision ?? revision
        return [comment.id, revision]
      })
  )
}

const hasFrame = item => item.frame >= 0

// The notes of a checklist as the movie plays: by revision, then by frame.
// Those without a frame are about the whole, and read first. The order of
// the author holds between two notes of the same frame.
export const sortChecklistByFrame = checklist => [
  ...checklist.filter(item => !hasFrame(item)),
  ...checklist
    .filter(hasFrame)
    .sort((a, b) => a.revision - b.revision || a.frame - b.frame)
]

// An order by frame shows from two notes, one of them on a frame.
export const hasFrameNotes = checklist =>
  checklist.length > 1 && checklist.some(hasFrame)

export const moveChecklistItem = (checklist, from, to) => {
  if (to < 0 || to >= checklist.length) return checklist
  const items = [...checklist]
  items.splice(to, 0, ...items.splice(from, 1))
  return items
}

// The client sees a comment flagged for it or written by a client, share
// link guests included, with the name and avatar of whoever answers it.
// As in zou, the author is a client through its role on the production of
// the task: projectRoles holds the roles of that team.
export const isClientThread = (comment, projectRoles = {}) =>
  Boolean(comment.for_client) ||
  (Boolean(comment.person) &&
    getProductionRole(comment.person, projectRoles) === 'client')

// The client is shown who answers the threads it sees: there, the production
// managers answer for the studio, and the client once mentioned. A client
// also answers its own comments and the clients of its studio. The other
// threads reach the client emptied of their text, so only the studio answers.
export const isCommentReplyable = (
  comment,
  {
    user,
    teamRoles,
    isManager = false,
    isClient = false,
    isAssigned = false,
    isMentioned = false,
    isDepartmentSupervisor = false
  }
) => {
  if (isManager) return true
  const author = comment.person
  const isAuthor = Boolean(user) && user.id === author?.id
  if (isClient) {
    const isClientOfStudio =
      author?.role === 'client' && user?.studio_id === author.studio_id
    return (
      isAuthor ||
      isClientOfStudio ||
      (isClientThread(comment, teamRoles) && (isAssigned || isMentioned))
    )
  }
  return (
    !isClientThread(comment, teamRoles) &&
    (isAuthor || isAssigned || isMentioned || isDepartmentSupervisor)
  )
}

// As in zou, a comment moves its task only when no later comment did: one
// posted with an older date leaves the status alone. Zou serializes both
// dates the same way, so they compare as text.
// The lists go from the newest comment to the oldest.
export const isStatusChange = (comments, index) =>
  comments[index].task_status_id !== comments[index + 1]?.task_status_id

export const isLatestTaskComment = (task, comment) =>
  !comment.is_draft &&
  (!task.last_comment_date ||
    !comment.created_at ||
    comment.created_at >= task.last_comment_date)

// After a deletion, the last comment a list shows was posted during the
// reload when it is not the deleted one and is newer than the one reloaded.
// The last comment Zou lists with a task has no id nor created_at.
export const isPostedSince = (shown = {}, reloaded = {}, deletedId) =>
  shown.id !== deletedId && shown.created_at > (reloaded.created_at ?? '')
