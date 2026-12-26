'use client'

import { Mark } from '@tiptap/core'
import { TEXT_COLORS } from '@/modules/editor/domain/rich-text'
import { contentTypographyStyle, parseContentTypography } from '@/shared/content/fonts'

/** Only semantic theme tokens cross the adapter; pasted CSS and arbitrary colors do not. */
export const SemanticTextStyle = Mark.create({
  name: 'textStyle',
  addAttributes() { return { color: { default: null, parseHTML: element => TEXT_COLORS.find(color => element.classList.contains(`mcb-color-${color}`)) || null } } },
  parseHTML() { return [{ tag: 'span[class]', getAttrs: element => TEXT_COLORS.some(color => element.classList.contains(`mcb-color-${color}`)) ? {} : false }] },
  renderHTML({ mark }) { return ['span', TEXT_COLORS.includes(mark.attrs.color) ? { class: `mcb-color-${mark.attrs.color}` } : {}, 0] },
})

export const SemanticHighlight = Mark.create({
  name: 'highlight',
  parseHTML() { return [{ tag: 'mark' }] },
  renderHTML() { return ['mark', {}, 0] },
  addKeyboardShortcuts() { return { 'Mod-Shift-h': () => this.editor.commands.toggleMark(this.name) } },
})

export const SemanticSubscript = Mark.create({
  name: 'subscript',
  parseHTML() { return [{ tag: 'sub' }] },
  renderHTML() { return ['sub', {}, 0] },
})

export const SemanticSuperscript = Mark.create({
  name: 'superscript',
  parseHTML() { return [{ tag: 'sup' }] },
  renderHTML() { return ['sup', {}, 0] },
})

export const EditorialTypography = Mark.create({
  name: 'contentTypography',
  addAttributes() { return { typography: { default: null, rendered: false, parseHTML: element => parseContentTypography(element.getAttribute('style') || '')?.typography || null } } },
  parseHTML() { return [{ tag: 'span[style]', getAttrs: element => parseContentTypography(element.getAttribute('style') || '')?.typography ? {} : false }] },
  renderHTML({ mark }) {
    const style = contentTypographyStyle(mark.attrs.typography)
    return ['span', style ? { style } : {}, 0]
  },
})
