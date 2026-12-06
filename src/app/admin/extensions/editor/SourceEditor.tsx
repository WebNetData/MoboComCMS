'use client'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { Annotation, Compartment, EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { autocompletion, completionKeymap, startCompletion } from '@codemirror/autocomplete'
import { syntaxHighlighting } from '@codemirror/language'
import { classHighlighter } from '@lezer/highlight'
import styles from './SourceEditor.module.css'

export type SourceEditorHandle = {
  focus: () => void
  reveal: (start: number, end: number) => void
  complete: () => void
}

type Props = {
  ref?: Ref<SourceEditorHandle>
  path: string
  content: string
  disabled: boolean
  fa: boolean
  onChange: (content: string) => void
  onSave: () => void
  onSearch: () => void
}

const externalEdit = Annotation.define<boolean>()

function languageFor(path: string): Promise<Extension> {
  switch (path.split('.').pop()?.toLowerCase()) {
    case 'ts': case 'tsx': case 'js': case 'jsx':
      return import('@codemirror/lang-javascript').then(({ javascript }) =>
        javascript({ typescript: /\.tsx?$/i.test(path), jsx: /\.[jt]sx$/i.test(path) }))
    case 'json':
      return import('@codemirror/lang-json').then(({ json }) => json())
    case 'css':
      return import('@codemirror/lang-css').then(({ css }) => css())
    case 'html': case 'htm':
      return import('@codemirror/lang-html').then(({ html }) => html())
    default:
      return Promise.resolve([])
  }
}

export default function SourceEditor(props: Props) {
  const { ref, path, content, disabled, fa } = props
  const mount = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const stateRef = useRef(props)
  const [facets] = useState(() => ({ readOnly: new Compartment(), language: new Compartment() }))
  useLayoutEffect(() => { stateRef.current = props }, [props])

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    reveal(start, end) {
      const view = viewRef.current
      if (!view) return
      const limit = view.state.doc.length
      view.dispatch({ selection: { anchor: Math.min(start, limit), head: Math.min(end, limit) }, scrollIntoView: true })
      view.focus()
    },
    complete() {
      const view = viewRef.current
      if (!view || view.state.readOnly) return
      view.focus()
      startCompletion(view)
    },
  }), [])

  useEffect(() => {
    if (!mount.current) return
    const view = new EditorView({
      parent: mount.current,
      doc: stateRef.current.content,
      extensions: [
        EditorState.lineSeparator.of('\n'),
        EditorView.editorAttributes.of({ dir: 'ltr' }),
        EditorView.contentAttributes.of({
          'aria-label': path,
          'aria-keyshortcuts': 'Alt+I Control+Space Control+F Meta+F Control+S Meta+S',
          spellcheck: 'false',
        }),
        facets.readOnly.of([]),
        facets.language.of([]),
        lineNumbers(),
        highlightActiveLine(),
        history(),
        EditorState.tabSize.of(2),
        syntaxHighlighting(classHighlighter),
        autocompletion({ activateOnTyping: false }),
        ...(fa ? [EditorState.phrases.of({ 'Completions': 'پیشنهادهای کد', 'Control character': 'نویسهٔ کنترلی' })] : []),
        Prec.highest(EditorView.domEventHandlers({ keydown(event, editor) {
          if (editor.state.readOnly || !event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyI') return false
          editor.dispatch(editor.state.replaceSelection('  '), { scrollIntoView: true, userEvent: 'input' })
          return true
        } })),
        Prec.highest(keymap.of([
          { key: 'Mod-s', run: () => { stateRef.current.onSave(); return true } },
          { key: 'Mod-f', run: () => { stateRef.current.onSearch(); return true } },
        ])),
        keymap.of([...completionKeymap, ...historyKeymap, ...defaultKeymap]),
        EditorView.updateListener.of(update => {
          if (update.docChanged && update.transactions.some(transaction => !transaction.annotation(externalEdit))) {
            stateRef.current.onChange(update.state.sliceDoc())
          }
        }),
      ],
    })
    view.scrollDOM.tabIndex = 0
    view.scrollDOM.setAttribute('role', 'region')
    view.scrollDOM.setAttribute('aria-label', fa ? 'پیمایش کد' : 'Scroll source')
    viewRef.current = view
    void languageFor(path).then(extension => {
      if (viewRef.current === view) view.dispatch({ effects: facets.language.reconfigure(extension) })
    }).catch(() => { /* The text editor remains available if a language chunk cannot load. */ })
    return () => { viewRef.current = null; view.destroy() }
  }, [path, fa, facets])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: facets.readOnly.reconfigure([
      EditorView.editable.of(!disabled), EditorState.readOnly.of(disabled),
    ]) })
  }, [disabled, fa, path, facets])

  useLayoutEffect(() => {
    const view = viewRef.current
    if (!view || view.state.sliceDoc() === content) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content }, annotations: externalEdit.of(true) })
  }, [content])

  return <div ref={mount} className={styles.source} dir="ltr"/>
}
