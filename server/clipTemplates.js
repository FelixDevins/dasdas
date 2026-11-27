/**
 * Estilos de legenda inspirados em formatos populares de vídeos curtos.
 * São composições originais do ClipForge (sem marcas ou templates proprietários).
 */
export const BASE_STYLE = {
  fontFamily: 'Inter',
  fontSize: 44,
  color: '#FFFFFF',
  highlightColor: '#FDE047',
  outlineColor: '#000000',
  outlineWidth: 3,
  shadow: true,
  background: false,
  backgroundOpacity: 0.55,
  position: 'bottom',
  uppercase: true,
  highlight: true,
  animation: 'pop',
  lineHeight: 1.15,
}

export const SUBTITLE_TEMPLATES = [
  {
    id: 'viral',
    name: 'Viral Bold',
    description: 'Caixa alta, contorno grosso e palavra em destaque.',
    style: { ...BASE_STYLE, fontFamily: 'Space Grotesk', fontSize: 50, outlineWidth: 5, highlightColor: '#FDE047', animation: 'pop' },
  },
  {
    id: 'neon',
    name: 'Neon Glow',
    description: 'Brilho ciano com destaque em roxo elétrico.',
    style: { ...BASE_STYLE, color: '#E9F9FF', highlightColor: '#22D3EE', outlineColor: '#0B1020', outlineWidth: 4, shadow: true, animation: 'karaoke' },
  },
  {
    id: 'clean',
    name: 'Clean Minimal',
    description: 'Tipografia limpa, sem caixa alta, fundo translúcido.',
    style: { ...BASE_STYLE, fontSize: 38, uppercase: false, outlineWidth: 0, background: true, backgroundOpacity: 0.6, highlight: false, animation: 'fade' },
  },
  {
    id: 'podcast',
    name: 'Podcast',
    description: 'Barra inferior discreta com destaque em verde.',
    style: { ...BASE_STYLE, fontSize: 40, uppercase: false, background: true, backgroundOpacity: 0.75, outlineWidth: 1, highlightColor: '#34D399', animation: 'fade', position: 'bottom' },
  },
  {
    id: 'gaming',
    name: 'Gaming Punch',
    description: 'Contorno pesado, sombra dura e animação de impacto.',
    style: { ...BASE_STYLE, fontFamily: 'Space Grotesk', fontSize: 54, outlineWidth: 7, highlightColor: '#FB7185', shadow: true, animation: 'punch' },
  },
  {
    id: 'reels',
    name: 'Reels Center',
    description: 'Legenda centralizada com destaque amarelo suave.',
    style: { ...BASE_STYLE, fontSize: 46, position: 'middle', outlineWidth: 4, highlightColor: '#FACC15', animation: 'karaoke' },
  },
]

export function templateById(id) {
  return SUBTITLE_TEMPLATES.find((t) => t.id === id) || SUBTITLE_TEMPLATES[0]
}
