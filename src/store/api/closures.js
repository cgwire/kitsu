import moment from 'moment-timezone'

import client from '@/store/api/client'

// The utc date fields hold a day as the Date at UTC midnight of that day
const toDay = date => moment.utc(date).format('YYYY-MM-DD')

const toPayload = closure => ({
  date: toDay(closure.date),
  end_date: toDay(closure.end_date || closure.date),
  description: closure.description?.trim() || null
})

export default {
  getClosures() {
    return client.pget('/api/data/closures')
  },

  newClosure(closure) {
    return client.ppost('/api/data/closures', toPayload(closure))
  },

  editClosure(closure) {
    return client.pput(`/api/data/closures/${closure.id}`, toPayload(closure))
  },

  deleteClosure(closure) {
    return client.pdel(`/api/data/closures/${closure.id}`)
  }
}
