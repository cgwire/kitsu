import client from '@/store/api/client'

export default {
  newBackground(background) {
    return client.ppost('/api/data/preview-background-files/', background)
  },

  updateBackground(background) {
    return client.pput(
      `/api/data/preview-background-files/${background.id}`,
      background
    )
  },

  deleteBackground(background) {
    return client.pdel(`/api/data/preview-background-files/${background.id}`)
  },

  uploadBackgroundImage(background, formData) {
    return client.ppostFile(
      `/api/pictures/preview-background-files/${background.id}`,
      formData
    ).promise
  }
}
