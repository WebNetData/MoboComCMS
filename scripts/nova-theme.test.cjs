const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')
const { createElement: h } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const dir = path.join(__dirname, '../src/themes/code/mobocom-nova')
const source = name => fs.readFileSync(path.join(dir, name), 'utf8').replaceAll('\r\n', '\n')

// Keep server data and URLs in the test. Only substitute the host's UI primitives.
function loadSection() {
  const { outputText } = ts.transpileModule(source('spatial-section.tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  const host = {
    '@/themes/sdk/client': { Link: 'a', ThemeIcon: () => null },
    '@/themes/sdk/server': { themeImage: src => src, themeImageSet: () => undefined },
    './image': { default: () => null },
  }
  new Function('require', 'exports', outputText)(name => host[name] || require(name), exports)
  return exports.default
}

const Section = loadSection()
const render = props => renderToStaticMarkup(h(Section, {
  contentIntro: h('p', null, 'intro from module'), children: h('p', null, 'body from module'), ...props,
}))

test('Nova retains the module body once, including empty-art states and the module heading contract', () => {
  for (const section of ['journal', 'games', 'store', 'cinema', 'forum', 'software', 'music', 'prompts']) {
    for (const fa of [true, false]) {
      const html = render({ section, fa, replacesHeading: fa, heading: 'Title <&>' })
      assert.ok(html.includes('data-nova-space="' + section + '"'))
      assert.ok(html.includes((fa ? '<h1>' : '<h2>') + 'Title &lt;&amp;&gt;'))
      assert.equal((html.match(/body from module/g) || []).length, 1)
      assert.match(html, /intro from module.*body from module/)
      assert.doesNotMatch(html, /href="(?:undefined|#|)"|src=""/)
    }
  }
})

test('Nova preserves the canonical track, forum action and story links supplied by their modules', () => {
  const track = render({ section: 'music', feature: h('a', { href: '/my-track' }, 'Play') })
  assert.match(track, /href="\/my-track"/)
  const forum = render({ section: 'forum', action: { href: '/forum/latest', label: 'Updated label' }, stats: [{ label: 'Threads', value: '27' }] })
  assert.equal((forum.match(/href="\/forum\/latest"/g) || []).length, 1)
  assert.match(forum, /Updated label/)
  assert.match(forum, /<dt>Threads<\/dt><dd>27<\/dd>/)
  const story = render({ section: 'journal', artwork: { href: '/published-slug', title: 'Featured' } })
  assert.match(story, /href="\/published-slug"/)
})

test('Nova ships its generated stylesheet and both independent landscape layers', () => {
  assert.ok(source('../../generated.css').includes(source('theme.css').trim()))
  for (const name of ['horizon', 'ridge']) {
    const url = '/images/nova/' + name + '.webp'
    assert.ok(source('nightscape.tsx').includes(url))
    const bytes = fs.readFileSync(path.join(__dirname, '../public', url))
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  }
})
