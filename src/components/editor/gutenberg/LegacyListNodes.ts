import { Node } from '@tiptap/core'
import { ListItem } from '@tiptap/extension-list'
import { legacyGroupImage, legacyTextGroupClass, LIST_ITEM_BLOCKS } from '@/modules/editor/domain/rich-text'

const LegacyTextGroup = Node.create({
  name: 'legacyTextGroup',
  content: '(paragraph | heading | legacyGroupImage)*',
  addAttributes() { return { className: { default: null, rendered: false } } },
  parseHTML() {
    return [{
      tag: 'li > div[class]',
      getAttrs(element) {
        const className = legacyTextGroupClass(element.getAttribute('class'))
        return className && element.attributes.length === 1
          && Array.from(element.children).every(child => /^(?:img|p|h[1-6])$/i.test(child.tagName)) ? { className } : false
      },
    }]
  },
  renderHTML({ node }) {
    const className = legacyTextGroupClass(node.attrs.className)
    return ['div', className ? { class: className } : {}, 0]
  },
})

const LegacyGroupImage = Node.create({
  name: 'legacyGroupImage',
  atom: true,
  addAttributes() {
    return {
      src: { default: null, rendered: false }, alt: { default: '', rendered: false },
      width: { default: null, rendered: false }, height: { default: null, rendered: false },
    }
  },
  parseHTML() {
    return [{
      tag: this.name === 'legacyInlineImage' ? 'p > img' : 'li > div[class] > img',
      getAttrs(element) {
        return legacyGroupImage({
          src: element.getAttribute('src'), alt: element.getAttribute('alt'),
          width: element.getAttribute('width'), height: element.getAttribute('height'),
        }) || false
      },
    }]
  },
  renderHTML({ node }) {
    const image = legacyGroupImage(node.attrs)
    return image ? ['img', { ...image, loading: 'lazy' }] : ['span', {}]
  },
})

const LegacyInlineImage = LegacyGroupImage.extend({ name: 'legacyInlineImage', group: 'inline', inline: true })

const EditableListItem = ListItem.extend({ content: `(${LIST_ITEM_BLOCKS.join(' | ')})+` })

export const legacyListNodes = [EditableListItem, LegacyTextGroup, LegacyGroupImage, LegacyInlineImage]
