/**
 * Exportação real no navegador: desenha o enquadramento escolhido (9:16, 16:9
 * ou 1:1) num canvas, queima as legendas e grava vídeo + áudio com MediaRecorder.
 * O formato final depende do suporte do navegador (MP4 quando disponível,
 * WebM como alternativa).
 */

const audioGraphs = new WeakMap()

function audioStreamFor(videoEl) {
  let graph = audioGraphs.get(videoEl)
  if (!graph) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    const ctx = new Ctx()
    const source = ctx.createMediaElementSource(videoEl)
    const dest = ctx.createMediaStreamDestination()
    source.connect(dest)
    source.connect(ctx.destination)
    graph = { ctx, dest }
    audioGraphs.set(videoEl, graph)
  }
  if (graph.ctx.state === 'suspended') graph.ctx.resume().catch(() => {})
  return graph.dest.stream
}

export function pickMimeType() {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type
  }
  return ''
}

export function dimensionsFor(aspect) {
  if (aspect === '9:16') return [720, 1280]
  if (aspect === '1:1') return [1080, 1080]
  return [1280, 720]
}

function wrapWords(ctx, words, maxWidth) {
  const lines = []
  let line = []
  let width = 0
  for (const word of words) {
    const w = ctx.measureText(`${word} `).width
    if (line.length > 0 && width + w > maxWidth) {
      lines.push(line)
      line = []
      width = 0
    }
    line.push(word)
    width += w
  }
  if (line.length) lines.push(line)
  return lines
}

function drawSubtitles(ctx, cue, localTime, style, aw, ah) {
  if (!cue) return
  const words = String(cue.text || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (style.uppercase ? w.toUpperCase() : w))
  if (!words.length) return

  const fs = Math.max(16, ((Number(style.fontSize) || 44) * aw) / 720)
  const family = `${style.fontFamily || 'Inter'}, Inter, sans-serif`
  ctx.font = `800 ${fs}px ${family}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2

  const maxWidth = aw * 0.86
  const lines = wrapWords(ctx, words, maxWidth)
  const lineHeight = fs * 1.18
  const totalHeight = lines.length * lineHeight
  let y =
    style.position === 'top' ? ah * 0.1 : style.position === 'middle' ? ah / 2 - totalHeight / 2 : ah * 0.86 - totalHeight

  let activeWord = -1
  if (style.highlight) {
    const span = Math.max(0.1, cue.end - cue.start)
    const progress = Math.min(0.999, Math.max(0, (localTime - cue.start) / span))
    activeWord = Math.min(words.length - 1, Math.floor(progress * words.length))
  }

  let idx = 0
  for (const line of lines) {
    const totalWidth = line.reduce((acc, w) => acc + ctx.measureText(`${w} `).width, 0)
    let x = (aw - totalWidth) / 2
    for (const word of line) {
      const isActive = idx === activeWord
      ctx.fillStyle = isActive ? style.highlightColor || '#FDE047' : style.color || '#FFFFFF'
      if (style.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,.7)'
        ctx.shadowBlur = fs * 0.2
        ctx.shadowOffsetY = fs * 0.05
      } else {
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
      }
      const stroke = ((Number(style.outlineWidth) || 0) * aw) / 720
      if (stroke > 0) {
        ctx.lineWidth = Math.max(1, stroke * 2)
        ctx.strokeStyle = style.outlineColor || '#000000'
        ctx.strokeText(word, x, y)
      }
      ctx.fillText(word, x, y)
      x += ctx.measureText(`${word} `).width
      idx += 1
    }
    y += lineHeight
  }
  ctx.shadowColor = 'transparent'
}

export async function exportClip({ video, clip, cues = [], style = {}, onProgress }) {
  if (!video) throw new Error('Vídeo indisponível para exportação.')
  const [aw, ah] = dimensionsFor(clip.aspect)
  const canvas = document.createElement('canvas')
  canvas.width = aw
  canvas.height = ah
  const ctx = canvas.getContext('2d')

  const stream = canvas.captureStream(30)
  const audio = audioStreamFor(video)
  if (audio) audio.getAudioTracks().forEach((track) => stream.addTrack(track))

  const mimeType = pickMimeType()
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 5_000_000,
  })
  const chunks = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }
  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve
  })

  const previousVolume = video.volume
  const previousMuted = video.muted
  video.muted = false
  video.volume = Math.min(1, Math.max(0, clip.volume))

  await new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }
    video.addEventListener('seeked', onSeeked)
    video.currentTime = clip.start
  })

  let stoppedEarly = false
  const stop = () => {
    if (stoppedEarly) return
    stoppedEarly = true
    video.pause()
    if (recorder.state !== 'inactive') recorder.stop()
  }

  recorder.start(200)
  await video.play().catch(() => {})

  const total = Math.max(0.5, clip.end - clip.start)
  const zoom = Math.min(2, Math.max(1, Number(clip.zoom) || 1))

  const drawFrame = () => {
    const vw = video.videoWidth || aw
    const vh = video.videoHeight || ah
    const scale = Math.max(aw / vw, ah / vh) * zoom
    const dw = vw * scale
    const dh = vh * scale
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, aw, ah)
    try {
      ctx.drawImage(video, (aw - dw) / 2, (ah - dh) / 2, dw, dh)
    } catch {
      /* frame ainda não pronto */
    }

    const localTime = Math.max(0, video.currentTime - clip.start)
    const cue = cues.find((c) => localTime >= c.start && localTime <= c.end)
    drawSubtitles(ctx, cue, localTime, style, aw, ah)

    const pct = Math.min(1, localTime / total)
    onProgress?.(pct)

    if (video.currentTime >= clip.end || video.ended) {
      stop()
      return
    }
    if (!stoppedEarly) requestAnimationFrame(drawFrame)
  }
  requestAnimationFrame(drawFrame)

  const guard = setTimeout(stop, (total + 8) * 1000)
  await stopped
  clearTimeout(guard)

  video.pause()
  video.volume = previousVolume
  video.muted = previousMuted

  const blob = new Blob(chunks, { type: mimeType || 'video/webm' })
  const isMp4 = (mimeType || '').includes('mp4')
  return { blob, mimeType: mimeType || 'video/webm', extension: isMp4 ? 'mp4' : 'webm' }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
