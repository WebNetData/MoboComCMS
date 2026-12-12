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
function loadSection(filename = 'spatial-section.tsx') {
  const { outputText } = ts.transpileModule(source(filename), {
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

const Journal = loadSection('journal.tsx')
const lead = { id: 1, title: 'Editorial choice', slug: 'chosen', cover: '/cover.webp', minutes: 3, date: 'Today' }
const next = { ...lead, id: 2, title: 'Second story', slug: 'second' }
const base = { fa: false, section: 'Magazine', title: 'Magazine', total: 2, search: h('form', { action: '/blog' }), empty: 'No matches', stories: [lead, next], topics: [] }

test('Nova journal honors section order, disabled rails, editor picks and small pools', () => {
  const home = { hero: lead, heroList: [lead, next], categories: [{ id: 5, name: 'Books', count: 2, href: '/blog?category=books' }], social: [next] }
  const html = renderToStaticMarkup(h(Journal, { ...base, home, order: ['categories', 'hero'] }))
  assert.ok(html.indexOf('Books') >= 0 && html.indexOf('Books') < html.indexOf('Editorial choice'))
  assert.equal((html.match(/href="\/blog\/chosen"/g) || []).length, 1)
  assert.equal((html.match(/<h1>/g) || []).length, 1)
  assert.ok(html.includes('Second story'))
  assert.ok(!html.includes('Editors’ picks'))
  assert.ok(html.includes('href="/blog?page=1"'))
})

test('Nova journal keeps archive filters, host pagination and empty search state', () => {
  const html = renderToStaticMarkup(h(Journal, { ...base, topics: [{ label: 'Art', active: true, href: '/blog?category=art' }], pagination: h('nav', null, 'Next archive page') }))
  assert.ok(html.includes('aria-current="page"'))
  assert.ok(html.includes('Next archive page'))
  assert.ok(html.includes('action="/blog"'))
  assert.ok(html.includes('/blog/second'))
  const empty = renderToStaticMarkup(h(Journal, { ...base, stories: [], total: 0 }))
  assert.ok(empty.includes('No matches'))
  assert.ok(!empty.includes('nj-story'))
})

test('Nova ships a distinct local WebP scene per section', () => {
  const css = source('theme.css')
  const scenes = new Set()
  for (const section of ['games', 'journal', 'cinema', 'music', 'software', 'forum', 'store', 'prompts', 'business']) {
    const url = '/images/nova/' + section + '.webp'
    assert.ok(css.includes('url("' + url + '")'), section)
    const image = fs.readFileSync(path.join(__dirname, '../public', url))
    assert.equal(image.toString('ascii', 8, 12), 'WEBP')
    scenes.add(image.toString('base64'))
  }
  assert.equal(scenes.size, 9)
})

test('the large play control keeps its custom label only when the track is not playing', () => {
  const { outputText } = ts.transpileModule(source('../../../components/media/PlayButton.tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  const track = { id: 'one', title: 'آهنگ نمونه' }
  const player = { current: track, playing: false }
  const host = {
    './MusicPlayer': { usePlayer: () => player },
    '@/i18n/LocaleProvider': { useI18n: () => ({ locale: 'fa' }) },
  }
  new Function('require', 'exports', outputText)(name => name.startsWith('react/') ? require(name) : host[name] || {}, exports)
  const check = action => {
    const html = renderToStaticMarkup(h(exports.PlayButton, { variant: 'big', label: 'پخش آهنگ', tracks: [track] }))
    assert.ok(html.includes('aria-label="' + action + ' — ' + track.title + '"'))
    assert.ok(html.includes('<b>' + action + '</b>'))
  }
  check('پخش آهنگ')
  player.playing = true
  check('توقف')
  player.current = { id: 'another' }
  check('پخش آهنگ')
})
