export const SLIDE_EFFECTS = ['none', 'fade', 'slide', 'zoom'] as const
const GAP = ['', '0', '8', '12', '16', '24', '32', '48'] as const
const SPEED = ['300', '150', '450', '600', '900'] as const
const PAGER = ['none', 'dots', 'numbers'] as const
const COUNTS = ['1', '2', '3', '4'] as const

export const deckFields = {
  slidesD: { enum: COUNTS }, slidesT: { enum: COUNTS.slice(0, 3) }, slidesM: { enum: COUNTS.slice(0, 2) },
  swipe: { enum: ['on', 'off'] }, slideLoop: { enum: ['on', 'off'] }, slideStep: { enum: COUNTS },
  slideGap: { enum: GAP }, slideDuration: { enum: SPEED }, slideEffect: { enum: SLIDE_EFFECTS }, slidePager: { enum: PAGER },
}

function read<T extends string>(choices: readonly T[], value?: string) {
  return choices.find(item => item === value)
}

export function slideEffect(value?: string) {
  return read(SLIDE_EFFECTS, value)
}

export function deckOptions(props: Record<string, string>) {
  const gap = read(GAP, props.slideGap)
  return {
    desktop: Number(read(COUNTS, props.slidesD) || 1),
    tablet: Number(read(deckFields.slidesT.enum, props.slidesT) || 1),
    mobile: Number(read(deckFields.slidesM.enum, props.slidesM) || 1),
    swipe: props.swipe !== 'off', loop: props.slideLoop !== 'off',
    gap: gap ? Number(gap) : undefined, step: Number(read(COUNTS, props.slideStep) || 1),
    duration: Number(read(SPEED, props.slideDuration) || 300),
    effect: slideEffect(props.slideEffect) || 'none', pager: read(PAGER, props.slidePager) || 'none',
  }
}

export type DeckOptions = ReturnType<typeof deckOptions>
export type SlideEffect = typeof SLIDE_EFFECTS[number]

/** A finite deck ends on a complete window. A loop never moves a whole revolution in one step. */
export function deckWindow(total: number, requested: number, visible: number, options: Pick<DeckOptions, 'step' | 'loop'>) {
  const last = Math.max(0, total - (options.loop ? 1 : visible))
  const active = Math.min(last, Math.max(0, requested))
  const step = Math.min(visible, options.step, Math.max(0, total - 1))
  const advance = (direction: number) => {
    const next = active + step * direction
    return options.loop && total ? (next + total) % total : Math.max(0, Math.min(last, next))
  }
  return { active, last, previous: advance(-1), next: advance(1) }
}
