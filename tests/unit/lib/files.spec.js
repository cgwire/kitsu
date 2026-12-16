// @vitest-environment node

import files, { matchesAccept } from '@/lib/files'

describe('lib/files extension sets', () => {
  it('classifies audio extensions', () => {
    expect(files.AUDIO_EXTENSIONS).toContain('mp3')
    expect(files.AUDIO_EXTENSIONS).toContain('wav')
    expect(files.AUDIO_EXTENSIONS).not.toContain('mp4')
  })

  it('classifies video extensions', () => {
    expect(files.VIDEO_EXTENSIONS).toContain('mp4')
    expect(files.VIDEO_EXTENSIONS).toContain('mov')
    expect(files.VIDEO_EXTENSIONS).toContain('webm')
    expect(files.VIDEO_EXTENSIONS).not.toContain('mp3')
  })
})

describe('matchesAccept', () => {
  it.each([
    ['sky.HDR', '', '.hdr', true],
    ['sky.png', 'image/png', '.hdr', false],
    ['cut.otio', '', '.edl, .xml, .otio, .fcpxml', true],
    ['cut.otio.txt', 'text/plain', '.edl, .xml, .otio, .fcpxml', false],
    ['sky.png', 'image/png', 'image/*', true],
    ['clip.mp4', 'video/mp4', 'image/*', false],
    ['clip.mp4', 'video/mp4', '.png, video/mp4', true],
    ['notes', '', '', true]
  ])('%s (%s) against "%s": %s', (name, type, accept, expected) => {
    expect(matchesAccept({ name, type }, accept)).toBe(expected)
  })
})
