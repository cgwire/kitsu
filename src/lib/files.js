// The extensions Zou takes for a revision file (its preview upload route).
const ALL_EXTENSIONS = [
  'ae',
  'ai',
  'avi',
  'blend',
  'clip',
  'comp',
  'diff',
  'exr',
  'fbx',
  'fla',
  'flv',
  'gif',
  'glb',
  'gltf',
  'hip',
  'jpe',
  'jpeg',
  'jpg',
  'kra',
  'm4v',
  'ma',
  'mb',
  'md',
  'mkv',
  'mov',
  'mp3',
  'mp4',
  'obj',
  'pdf',
  'png',
  'psb',
  'psd',
  'rar',
  'rev',
  'riv',
  'sai',
  'sai2',
  'sbbkp',
  'svg',
  'swf',
  'tvpp',
  'wav',
  'webm',
  'wmv',
  'zip'
]
const ALL_EXTENSIONS_STRING = ALL_EXTENSIONS.map(e => `.${e}`).join(',')

// The pictures and movies of which Zou makes a thumbnail.
const THUMBNAIL_EXTENSIONS = [
  'avi',
  'jpe',
  'jpeg',
  'jpg',
  'm4v',
  'mkv',
  'mov',
  'mp4',
  'png',
  'webm',
  'wmv'
]
const THUMBNAIL_EXTENSIONS_STRING = THUMBNAIL_EXTENSIONS.map(e => `.${e}`).join(
  ','
)

const IMG_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'svg']
const IMG_EXTENSIONS_STRING = IMG_EXTENSIONS.map(e => `.${e}`).join(',')

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac']
const VIDEO_EXTENSIONS = [
  'mp4',
  'mov',
  'webm',
  'm4v',
  'avi',
  'mkv',
  'wmv',
  'flv',
  'ogv'
]

// Reads the accept attribute of a file input the way its picker does:
// extensions, MIME types, and wildcards such as image/*.
export const matchesAccept = (file, accept) => {
  const tokens = accept
    .split(',')
    .map(token => token.trim().toLowerCase())
    .filter(Boolean)
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return (
    !tokens.length ||
    tokens.some(token => {
      if (token.startsWith('.')) return name.endsWith(token)
      if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1))
      return type === token
    })
  )
}

export default {
  ALL_EXTENSIONS,
  ALL_EXTENSIONS_STRING,
  IMG_EXTENSIONS,
  IMG_EXTENSIONS_STRING,
  THUMBNAIL_EXTENSIONS,
  THUMBNAIL_EXTENSIONS_STRING,
  AUDIO_EXTENSIONS,
  VIDEO_EXTENSIONS
}
