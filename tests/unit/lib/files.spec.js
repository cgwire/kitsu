// @vitest-environment node

import files, { matchesAccept } from '@/lib/files'

// The extensions the preview upload route of Zou takes, as pictures, movies,
// and other files (zou/app/blueprints/file_responses.py).
const ZOU_PICTURE_EXTENSIONS = ['jpe', 'jpeg', 'jpg', 'png']
const ZOU_MOVIE_EXTENSIONS = ['avi', 'm4v', 'mkv', 'mov', 'mp4', 'webm', 'wmv']
const ZOU_PREVIEW_EXTENSIONS = [
  ...ZOU_PICTURE_EXTENSIONS,
  ...ZOU_MOVIE_EXTENSIONS,
  ...['ae', 'ai', 'blend', 'clip', 'comp', 'diff', 'exr', 'fbx', 'fla'],
  ...['flv', 'gif', 'glb', 'gltf', 'hip', 'kra', 'ma', 'mb', 'md', 'mp3'],
  ...['obj', 'pdf', 'psd', 'psb', 'rar', 'rev', 'riv', 'sai', 'sai2'],
  ...['sbbkp', 'svg', 'swf', 'tvpp', 'wav', 'zip']
]

describe('lib/files extension sets', () => {
  it('lists the revision files Zou accepts, and no other', () => {
    expect([...files.ALL_EXTENSIONS].sort()).toEqual(
      [...ZOU_PREVIEW_EXTENSIONS].sort()
    )
    expect(files.ALL_EXTENSIONS_STRING.split(',')).toEqual(
      files.ALL_EXTENSIONS.map(extension => `.${extension}`)
    )
  })

  it('lists the pictures and movies Zou makes a thumbnail of', () => {
    expect([...files.THUMBNAIL_EXTENSIONS].sort()).toEqual(
      [...ZOU_PICTURE_EXTENSIONS, ...ZOU_MOVIE_EXTENSIONS].sort()
    )
    expect(files.THUMBNAIL_EXTENSIONS_STRING.split(',')).toEqual(
      files.THUMBNAIL_EXTENSIONS.map(extension => `.${extension}`)
    )
  })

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
