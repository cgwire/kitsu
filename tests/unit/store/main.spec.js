// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest'

import client from '@/store/api/client'
import mainStore from '@/store/modules/main'

describe('main store', () => {
  describe('movieBitrateDefaults', () => {
    it('reads the instance movie bitrates from the server config', () => {
      const state = {
        mainConfig: { movie_highdef_bitrate: 40, movie_lowdef_bitrate: 8 }
      }
      expect(mainStore.getters.movieBitrateDefaults(state)).toEqual({
        hd_bitrate_compression: 40,
        ld_bitrate_compression: 8
      })
    })

    it('falls back on the bitrates Zou ships with before the config loads', () => {
      expect(mainStore.getters.movieBitrateDefaults({ mainConfig: {} })).toEqual(
        { hd_bitrate_compression: 28, ld_bitrate_compression: 6 }
      )
    })
  })

  describe('isExpertMode', () => {
    const isExpertMode = mainConfig =>
      mainStore.getters.isExpertMode({ mainConfig })

    it('follows the expert mode of the server config', () => {
      expect(isExpertMode({ expert_mode_enabled: true })).toBe(true)
      expect(isExpertMode({ expert_mode_enabled: false })).toBe(false)
    })

    it('stays off before the config loads', () => {
      expect(isExpertMode({})).toBe(false)
    })
  })

  describe('setMainConfig', () => {
    afterEach(() => vi.restoreAllMocks())

    const setMainConfig = async () => {
      const commit = vi.fn()
      const config = await mainStore.actions.setMainConfig({ commit })
      return { commit, config }
    }

    it('stores and returns the config the server sends', async () => {
      vi.spyOn(client, 'getConfig').mockResolvedValue({ default_locale: 'fr' })
      const { commit, config } = await setMainConfig()
      expect(config).toEqual({ default_locale: 'fr' })
      expect(commit).toHaveBeenCalledWith('SET_CONFIG', config)
    })

    // Superagent hands a null body for an answer that is not JSON, such as
    // an HTML page served in place of the API.
    it('keeps an empty config when the answer has no body', async () => {
      vi.spyOn(client, 'getConfig').mockResolvedValue(null)
      const { commit, config } = await setMainConfig()
      expect(config).toEqual({})
      expect(commit).toHaveBeenCalledWith('SET_CONFIG', {})
    })

    it('keeps an empty config when the request fails', async () => {
      const error = new Error('Network down')
      vi.spyOn(client, 'getConfig').mockRejectedValue(error)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { commit, config } = await setMainConfig()
      expect(config).toEqual({})
      expect(commit).toHaveBeenCalledWith('SET_CONFIG', {})
      expect(console.error).toHaveBeenCalledWith(error)
    })
  })
})
