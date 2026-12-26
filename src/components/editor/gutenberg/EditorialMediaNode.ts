'use client'

import { Node } from '@tiptap/core'
import { editorialMedia } from '@/shared/media/editorial'

export const EditorialMediaNode = Node.create({
  name: 'editorialMedia',
  group: 'block',
  atom: true,
  addAttributes() { return { media: { default: null, rendered: false } } },
  parseHTML() {
    return [{
      tag: 'figure[data-mc-media]',
      getAttrs: node => {
        const media = editorialMedia({
          kind: node.getAttribute('data-mc-media'),
          src: node.getAttribute('data-mc-src'),
          title: node.getAttribute('data-mc-title'),
          poster: node.getAttribute('data-mc-poster'),
          audioKind: node.getAttribute('data-mc-audio-kind'),
          ratio: node.getAttribute('data-mc-ratio'),
          caption: node.querySelector(':scope > figcaption')?.textContent,
        })
        return media ? { media } : false
      },
    }]
  },
  renderHTML({ node }) {
    const media = editorialMedia(node.attrs.media)
    if (!media) return ['figure', {}, ['div', {}, 'رسانه در دسترس نیست']]
    const attrs = {
      class: 'mc-media',
      'data-mc-media': media.kind,
      'data-mc-src': media.src,
      'data-mc-title': media.title,
      'data-mc-poster': media.poster,
      'data-mc-audio-kind': media.audioKind,
      'data-mc-ratio': media.ratio,
    }
    const title = ['div', {}, media.title || 'رسانه'] as const
    return media.caption ? ['figure', attrs, title, ['figcaption', {}, media.caption]] : ['figure', attrs, title]
  },
})
