const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
test('preview recovery only refreshes an older draft of the same loaded page, revision and view', () => {
  const { stalePreview } = load('src/app/admin/builder/preview-review-data.ts')
  const origin = 'https://studio.invalid'
  const expected = { pageId: 'home', sample: 'entry:4', audience: 'guest', displayAt: '', revision: 'base', version: 'new' }
  const marker = { previewPage: 'home', previewRevision: 'base', previewTime: '', previewAudience: 'guest', previewVersion: 'old' }
  const url = origin + '/builder-preview/home?sample=entry%3A4&audience=guest'
  const stale = (URL = url, dataset = marker, readyState = 'complete', target = expected) =>
    stalePreview({ contentDocument: { URL, readyState, querySelector: () => ({ dataset }) } }, target, origin)
  assert.equal(stale(), true)
  assert.equal(stale(url, marker, 'complete', { ...expected, version: '' }), true)
  assert.equal(stale(url, { ...marker, previewVersion: 'new' }), false)
  assert.equal(stale(url, { ...marker, previewRevision: 'different' }), false)
  assert.equal(stale(url, {}, 'complete'), false)
  assert.equal(stale(url, marker, 'loading'), false)
  for (const address of [url + '&savedOnly=1', url + '&compare=saved', url + '&displayAt=500', url.replace('home', 'other'),
    url.replace('guest', 'member'), url.replace('entry%3A4', 'entry%3A5'), url.replace('studio.', 'external.')]) {
    assert.equal(stale(address), false, address)
  }
})

test('preview timing only counts disclosed bytes and does not expose resource names or mistake missing entries for fast loads', () => {
  const { previewNetwork } = load('src/app/admin/builder/preview-review-data.ts')
  const frame = (navigation, resources) => ({ getEntriesByType: type => type === 'navigation' ? navigation : resources })
  const timing = { loadEventEnd: 2500.6, responseStart: 140.25, transferSize: 800 }
  assert.deepEqual(previewNetwork(frame([timing], [
    { name: '/private-preview?sample=42', transferSize: 225 }, { transferSize: 0 }, {},
  ])), { loadMs: 2501, firstByteMs: 140, transferKiB: 2, resources: 3, hidden: 2 })
  assert.deepEqual(previewNetwork(frame([{ transferSize: 0, responseStart: 0, loadEventEnd: 0 }], [])),
    { loadMs: null, firstByteMs: null, transferKiB: null, resources: 0, hidden: 1 })
  assert.equal(previewNetwork(frame([], [])), null)
  assert.equal(previewNetwork({ getEntriesByType() { throw Error('timing disabled') } }), null)
})
const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
const { visibleDesign } = load('src/modules/site/domain/builder-visibility')
const { validateBuilderDoc, createWidget } = load('src/modules/site/domain/builder')
const { advancedCss, validateAdvancedStyle, transferableStyle } = load('src/modules/site/domain/builder-style')
const { builderContentText, nextDisplayChange } = load('src/modules/site/domain/builder-content')

test('canvas image replacements preserve links, fallback copy and dynamic alt, and reject stale or unsafe picks',()=>{
  const {canvasImage,replaceCanvasImage}=load('src/modules/site/domain/builder-canvas-image')
  const url='/files/library/new%20photo.webp'
  const photo=w('image',{src:'/files/old.webp',alt:'نمای اول',label:'اصل',href:'/blog',labelEn:'Original'})
  const hero=w('hero',{...photo.props,title:'عنوان',altSource:'title',altBefore:'قبل',altAfter:'بعد'})
  for(const block of [photo,hero]){
    const props=replaceCanvasImage(block,block,url)
    assert.deepEqual(props,{...block.props,src:url})
    assert.equal(replaceCanvasImage({...block},block,url),undefined)
    assert.equal(replaceCanvasImage(null,block,url),undefined)
    assert.equal(replaceCanvasImage(block,block,block.props.src),undefined)
    for(const invalid of ['//other.invalid/x','/images/x\\bad','https://example.invalid/image.jpg','/'+'a'.repeat(2048),'javascript:void(0)']){
      assert.equal(replaceCanvasImage(block,block,invalid),undefined)
    }
    const bound={...block,props:{...block.props,srcSource:'cover'}}
    assert.equal(canvasImage(bound),undefined)
    assert.equal(replaceCanvasImage(bound,bound,url),undefined)
  }
  assert.equal(canvasImage(w('hotspots',{src:url})),undefined)
  assert.equal(replaceCanvasImage(hero,hero,url,'تغییر'),undefined)
  assert.equal(replaceCanvasImage(photo,photo,url,'x'.repeat(161)),undefined)
  assert.deepEqual(replaceCanvasImage(photo,photo,photo.props.src,'  دوم  '),{...photo.props,alt:'دوم'})
  assert.equal(replaceCanvasImage(photo,photo,url,'').alt,'')
  assert.equal(photo.props.alt,'نمای اول')
})

test('canvas pictures preserve filtered indices, repeated images, links, captions and masks across a crop change',()=>{
  const {canvasImages,canvasImage,replaceCanvasImage}=load('src/modules/site/domain/builder-canvas-image')
  const src='/images/photo.webp',replacement='/files/new.webp'
  const pic={src,alt:'تکراری',title:'عنوان',titleEn:'English',photoFocus:'top',maskUse:'circle'}
  const rows=[{src:'',alt:'پنهان'},{...pic,href:'/first'},{...pic,href:'/second'}]
  for(const type of ['gallery','carousel']){
    const widget=w(type,{items:JSON.stringify(rows)})
    assert.deepEqual(canvasImages(widget).map(p=>p.row.index),[1,2])
    for(const index of [undefined,-1,0,1.2,3,'1'])assert.equal(canvasImage(widget,index),undefined)
    const update=(url,alt,focus)=>replaceCanvasImage(widget,widget,url,alt,2,focus)
    assert.equal(update(src,undefined,'top'),undefined)
    assert.equal(update(replacement,undefined,'no-such-focus'),undefined)
    assert.equal(update('/'+'a'.repeat(600)),undefined)
    assert.equal(update(replacement,'z'.repeat(601)),undefined)
    assert.equal(JSON.parse(update(src,undefined,'').items)[2].photoFocus,undefined)
    const props=update(replacement,'عکس تازه','right bottom')
    const expected=[rows[0],rows[1],{...rows[2],src:replacement,alt:'عکس تازه',photoFocus:'right bottom'}]
    const parsed=validateBuilderDoc(doc([sec([col([{...widget,props}])])])).sections[0].columns[0].widgets[0]
    assert.deepEqual(JSON.parse(parsed.props.items),expected)
    assert.deepEqual(JSON.parse(widget.props.items),rows)
    assert.equal(replaceCanvasImage(w(type,{items:JSON.stringify([...rows].reverse())}),widget,replacement,'',2),undefined)
  }
  const many=Array.from({length:24},()=>({...pic,title:'x'.repeat(520),titleEn:'y'.repeat(520),text:'h'.repeat(505)}))
  const gallery=w('gallery',{items:JSON.stringify(many)})
  assert.ok(canvasImage(gallery,0))
  assert.equal(replaceCanvasImage(gallery,gallery,replacement,'"'.repeat(600),0),undefined)
  assert.deepEqual(canvasImages(w('team',{items:JSON.stringify(rows)})),[])
})

test('slide and filtered gallery edits retain original positions and only change the requested locale or image',()=>{
  const {canvasImages,replaceCanvasImage}=load('src/modules/site/domain/builder-canvas-image')
  const {readCanvasItems,canvasItemKey}=load('src/modules/site/domain/builder-canvas-items')
  const {canvasEdit}=load('src/modules/site/domain/builder-canvas-text')
  const src='/images/one.webp',url='/images/two.webp'
  const rows=[{src:''},{titleEn:'Only text'},{src,title:'عکس',group:'A'},
    {src,title:'عکس',group:'B',label2:'دوم',href2:'/other',alt:'original',maskUse:'circle'}]
  for(const type of ['slides','filter-gallery']){
    const widget=w(type,{items:JSON.stringify(rows),shape:'portrait'})
    const slides=type==='slides'
    assert.deepEqual(canvasImages(widget).map(x=>x.row.index),slides?[1,2,3]:[2,3])
    assert.equal(canvasItemKey(type,'en',3,'href2'),undefined)
    assert.equal(canvasItemKey(type,'fa',3,'group'),undefined)
    const key=slides?'items.3.label2En':'items.3.titleEn'
    const {byKey}=readCanvasItems(widget)
    const props=canvasEdit(widget,[byKey.get(key)],{[key]:'Updated'}).props
    assert.deepEqual(JSON.parse(props.items),[...rows.slice(0,3),{...rows[3],[key.split('.')[2]]:'Updated'}])
    const change=(i,alt)=>replaceCanvasImage(widget,widget,url,alt,i,'top')
    assert.equal(change(0),undefined)
    assert.equal(!!change(1),slides)
    assert.equal(!!change(3,'new alt'),!slides)
    assert.deepEqual(JSON.parse(change(3).items),[...rows.slice(0,3),{...rows[3],src:url,photoFocus:'top'}])
  }
})

test('canvas link edits validate both destinations before changing any label and respect bindings and snapshots',()=>{
  const {canvasTextField,canvasEdit,canvasLink}=load('src/modules/site/domain/builder-canvas-text')
  for(const type of ['button','cta','hero','image','alert']){
    const widget=w(type,{label:'متن',href:'/original',...(type==='image'?{src:'/pic.webp'}:{})})
    const field=canvasTextField(widget,'label')
    assert.deepEqual(canvasLink(widget,field),{value:'/original',limit:2048})
    assert.deepEqual(canvasEdit(widget,[field],{label:'تازه'},{label:'#intro'}).props,{...widget.props,label:'تازه',href:'#intro'})
    for(const change of [{href:'/changed'},{hrefSource:'url'},{labelSource:'title'}]){
      const current={...widget,props:{...widget.props,...change}}
      assert.equal(canvasEdit(current,[field],{label:'تازه'},{label:'/ok'}).error,'stale')
    }
  }
  const button=w('button',{label:'اول',href:'/one',secondaryLabel:'دوم',secondaryHref:'/two'})
  const selected=['labelEn','secondaryLabelEn'].map(k=>canvasTextField(button,k))
  for(const invalid of ['//host','javascript:bad','/a b','/a\\b','/a\u0000b','data:,bad','/'+'a'.repeat(2048)]){
    assert.equal(canvasEdit(button,selected,{labelEn:'New'},{labelEn:'/valid',secondaryLabelEn:invalid}).error,'link')
  }
  for(const key of ['href','label','constructor','secondaryHref']){
    assert.equal(canvasEdit(button,selected,{},{[key]:'/unexpected'}).error,'stale')
  }
  const change=canvasEdit(button,selected,{labelEn:'New'},{labelEn:' /products ',secondaryLabelEn:'https://example.org/help'})
  assert.deepEqual(change.props,{...button.props,labelEn:'New',href:'/products',secondaryHref:'https://example.org/help'})
})

test('canvas row URLs are paired to the correct visible button without rewriting adjacent or legacy destinations',()=>{
  const {canvasEdit,canvasLink}=load('src/modules/site/domain/builder-canvas-text')
  const {readCanvasItems}=load('src/modules/site/domain/builder-canvas-items')
  const rows=[{title:''},{title:'عنوان',label:'اول',href:'mailto:demo@example.org',label2:'دوم',href2:'/more'}]
  for(const type of ['slides','pricing']){
    const widget=w(type,{items:JSON.stringify(rows)})
    const key=type==='slides'?'items.1.label2':'items.1.label'
    const field=readCanvasItems(widget).byKey.get(key)
    assert.equal(canvasLink(widget,field).limit,600)
    assert.equal(canvasEdit(widget,[field],{},{[key]:'/'+'a'.repeat(600)}).error,'link')
    const {props}=canvasEdit(widget,[field],{[key]:'جدید'},{[key]:'/new'})
    const patch=type==='slides'?{label2:'جدید',href2:'/new'}:{label:'جدید',href:'/new'}
    assert.deepEqual(JSON.parse(props.items),[rows[0],{...rows[1],...patch}])
    const moved=w(type,{items:JSON.stringify([...rows].reverse())})
    assert.equal(canvasEdit(moved,[field],{},{[key]:'/wrong'}).error,'stale')
  }
})

test('canvas copy edits stay within the selected literal fields, active locale and parser limits',()=>{
  const {canvasTextField,canvasTextKey,changedCanvasProps,hasCanvasText}=load('src/modules/site/domain/builder-canvas-text')
  const hero=w('hero',{title:'تازه',titleEn:'',text:'درباره',label:'اکنون',href:'/blog',textSource:'title'})
  const field=canvasTextField(hero,canvasTextKey(hero,'en','title'))
  assert.deepEqual([field.key,field.value,field.fallback,field.limit],['titleEn','','تازه',400])
  const result=changedCanvasProps(hero,[field],{titleEn:'  New heading  '})
  assert.deepEqual(result,{...hero.props,titleEn:'New heading'})
  assert.equal(hero.props.titleEn,'')
  assert.equal(canvasTextKey(hero,'fa','text'),undefined)
  assert.equal(canvasTextKey(hero,'en','text'),undefined)
  for(const key of ['href','titleSource','titleBefore','src','html','style','constructor','__proto__']){
    assert.equal(canvasTextField(hero,key),undefined)
  }
  assert.equal(changedCanvasProps(hero,[field],{title:'نباید'}),undefined)
  assert.equal(changedCanvasProps(hero,[field],{titleEn:'x'.repeat(401)}),undefined)
  assert.equal(changedCanvasProps({...hero,props:{...hero.props,title:'updated'}},[field],{titleEn:'new'}),undefined)
  assert.equal(changedCanvasProps({...hero,props:{...hero.props,titleSource:'title'}},[field],{titleEn:'new'}),undefined)
  assert.equal(hasCanvasText(w('heading',{text:'fallback',textSource:'title'})),false)
  assert.equal(canvasTextField(w('text',{html:'<p>Rich</p>'}),'html'),undefined)
  assert.equal(canvasTextKey(w('alert',{title:'خبر'}),'en','title'),'title')
  const heading=w('heading',{text:'old'})
  const escaped=changedCanvasProps(heading,[canvasTextField(heading,'text')],{text:'<b>plain</b>'})
  assert.equal(validateBuilderDoc(doc([sec([col([{...heading,props:escaped}])])])).sections[0].columns[0].widgets[0].props.text,'<b>plain</b>')
})

test('canvas rows keep duplicate identities, language fallbacks and non-text data in one atomic edit', () => {
  const {readCanvasItems,canvasItemKey}=load('src/modules/site/domain/builder-canvas-items')
  const {canvasEdit,canvasTextField}=load('src/modules/site/domain/builder-canvas-text')
  const rows=[{title:'همسان',href:'/one',icon:'*'},{title:'همسان',href:'/two',text:'دوم'}]
  const card=w('list',{title:'کارت',items:JSON.stringify(rows)})
  const {byKey}=readCanvasItems(card)
  const heading=canvasTextField(card,'titleEn')
  const selected=[heading,byKey.get('items.0.titleEn'),byKey.get('items.1.titleEn')]
  assert.equal(selected[1].fallback,'همسان')
  const changes={titleEn:'Cards','items.1.titleEn':' Second ','items.0.titleEn':'First'}
  const {props}=canvasEdit(card,selected,changes)
  const parsed=validateBuilderDoc(doc([sec([col([{...card,props}])])])).sections[0].columns[0].widgets[0]
  assert.equal(parsed.props.titleEn,'Cards')
  assert.deepEqual(JSON.parse(parsed.props.items),[{...rows[0],titleEn:'First'},{...rows[1],titleEn:'Second'}])
  assert.deepEqual(JSON.parse(card.props.items),rows)
  const reordered=w('list',{...card.props,items:JSON.stringify([...rows].reverse())})
  assert.equal(canvasEdit(reordered,selected,changes).error,'stale')
  for(const key of ['items.0.title','items.0.href','items.1.textEn','items.0.__proto__','items.01.titleEn']){
    assert.equal(canvasEdit(card,selected,{...changes,[key]:'no'}).error,'stale')
  }
  assert.equal(canvasItemKey('testimonials','en',0,'name'),'items.0.name')
  assert.equal(canvasItemKey('team','en',0,'roleEn'),undefined)
  assert.equal(canvasItemKey('pricing','fa',0,'price'),undefined)
  assert.equal(canvasItemKey('pricing','fa',6,'title'),undefined)
  assert.equal(canvasItemKey('faq','en',3,'a'),'items.3.aEn')
  assert.equal(readCanvasItems(w('list',{items:'[null]'})),undefined)
})

test('canvas edits reject overflow after JSON escaping, without truncating other rows', () => {
  const {readCanvasItems}=load('src/modules/site/domain/builder-canvas-items')
  const {canvasEdit}=load('src/modules/site/domain/builder-canvas-text')
  const rows=Array.from({length:12},()=>Object.fromEntries(['title','titleEn','text','textEn','href','icon'].map(k=>[k,'z'.repeat(537)])))
  const card=w('list',{items:JSON.stringify(rows)})
  const selected=[readCanvasItems(card).byKey.get('items.0.title')]
  assert.equal(canvasEdit(card,selected,{'items.0.title':'x'.repeat(600)}).props.items.length,card.props.items.length+63)
  for(const value of ['x'.repeat(601),'"'.repeat(600)]){
    assert.equal(canvasEdit(card,selected,{'items.0.title':value}).error,'length')
  }
  assert.deepEqual(JSON.parse(card.props.items),rows)
})

test('weekly overnight runs respect a fixed offset, outer dates, linked deadlines and protected slots', () => {
  const { displayBoundaries } = load('src/app/admin/builder/preview-time')
  const weekly = { days:[4], from:22*60, until:2*60, offset:210 }
  const start = Date.parse('2026-12-31T18:30:00Z'), end = Date.parse('2026-12-31T22:30:00Z')
  const week = 7*86400000
  const source = doc([sec([col([w('heading', { text:'Night' })])])])
  source.sections[0].display = { weekly }
  const design = validateBuilderDoc(source)
  const shown = time => visibleDesign(design, 'fa', {}, time).sections.length
  assert.deepEqual([start-1,start,end-1,end,start+week].map(shown), [0,1,1,0,1])
  const root = doc([sec([col([w('template',{templateId:'timed'})])])])
  const deadline = now => nextDisplayChange(root, new Map([['timed',design]]), now)
  assert.deepEqual([start-1,start,end].map(deadline), [start,end,start+week])
  assert.deepEqual(displayBoundaries(design, start-1).map(([time])=>time), [start,end])
  design.sections[0].display.startsAt = new Date(start+60000).toISOString()
  design.sections[0].display.endsAt = new Date(end-60000).toISOString()
  assert.deepEqual([start,start+60000,end-60000].map(deadline), [start+60000,end-60000,undefined])
  assert.deepEqual([start,start+60000,end-60000].map(shown), [0,1,0])
  assert.deepEqual(displayBoundaries(design,start).map(([time])=>time), [start+60000,end-60000])
  const owner = w('surface-content',{})
  design.sections[0].columns[0].widgets.push(owner)
  assert.deepEqual(visibleDesign(design,'fa',{},end).sections[0].columns[0].widgets, [owner])
  for (const bad of [{days:[]},{days:[0,0]},{days:[-1]},{days:[7]},{from:1440},{until:1.2},{offset:30.5},{offset:900},{offset:14}]) {
    source.sections[0].display = { weekly:{...weekly,...bad} }
    assert.throws(()=>validateBuilderDoc(source))
  }
})

test('weekly display supports consecutive full days, negative offsets and the exact end of a week', () => {
  const item = w('heading',{text:'Weekend'})
  item.display = { weekly:{days:[6,0],from:0,until:0,offset:-240} }
  const design = validateBuilderDoc(doc([sec([col([item])])]))
  const start = Date.parse('2027-01-02T04:00:00Z'), day = 86400000
  const shown = time => visibleDesign(design,'en',{},time).sections.length
  assert.deepEqual([start-1,start,start+day,start+day*2-1,start+day*2,start+day*7].map(shown), [0,1,1,1,0,1])
  assert.equal(nextDisplayChange(design,null,start+day*2), start+day*7)
})

test('weekly display keeps the legacy interval and evaluates multiple independent intervals', () => {
  const { readWeeklyDisplay, displayWindow } = load('src/modules/site/domain/builder-weekly')
  const legacy = readWeeklyDisplay({ days:[4], from:1320, until:120, offset:210 })
  assert.equal(legacy.windows, undefined)
  const multi = readWeeklyDisplay({ days:[4], from:540, until:600, offset:210,
    windows:[{from:540,until:600},{from:1320,until:120},{from:720,until:780}] })
  assert.deepEqual(multi.windows, [{from:540,until:600},{from:720,until:780},{from:1320,until:120}])
  const first = Date.parse('2026-12-31T05:30:00Z')
  assert.deepEqual(displayWindow({ weekly:multi }, first), {start:first,end:first+3600000})
  const second = Date.parse('2026-12-31T18:30:00Z')
  assert.deepEqual(displayWindow({ weekly:multi }, second), {start:second,end:second+4*3600000})
  assert.throws(() => readWeeklyDisplay({ days:[4], offset:210, windows:[] }))
  assert.throws(() => readWeeklyDisplay({ days:[4], offset:210, windows:Array.from({length:5},()=>({from:1,until:2})) }))
})

test('named zones keep yesterday’s overnight and full-day runs through midnight', () => {
  const { readWeeklyDisplay, displayWindow } = load('src/modules/site/domain/builder-weekly')
  const rule = { days: [1], from: 1320, until: 120, offset: 210, timeZone: 'Asia/Tehran' }
  const monday = Date.parse('2027-03-01T18:30:00Z')
  const end = monday + 4 * 3600000
  const run = (at, options = {}) => displayWindow({ weekly: readWeeklyDisplay({ ...rule, ...options }) }, at)
  assert.deepEqual(run(end - 1), { start: monday, end })
  assert.equal(run(end).start, monday + 7 * 86400000)
  assert.equal(run(end, { until: 1320 }).end, monday + 86400000)
  const saturday = { days: [6], timeZone: 'America/New_York', until: 240 }
  const start = Date.parse('2027-03-14T03:00:00Z')
  assert.deepEqual(run(start + 4 * 3600000, saturday), { start, end: Date.parse('2027-03-14T08:00:00Z') })
  assert.equal(run(monday, { timeZone: 'UTC' }).start, Date.parse('2027-03-01T22:00:00Z'))
})

test('named weekly zones handle daylight-saving transitions and reject forged zones', () => {
  const { readWeeklyDisplay, displayWindow } = load('src/modules/site/domain/builder-weekly')
  const rule = readWeeklyDisplay({ days:[0], from:90, until:210, offset:0, timeZone:'America/New_York' })
  const before = Date.parse('2027-03-14T06:45:00Z')
  const shown = displayWindow({ weekly:rule }, before)
  assert.deepEqual(shown, { start:Date.parse('2027-03-14T06:30:00Z'), end:Date.parse('2027-03-14T07:30:00Z') })
  const fall = readWeeklyDisplay({ days:[0], from:90, until:150, offset:0, timeZone:'America/New_York' })
  const duringFallBack = Date.parse('2027-11-07T06:45:00Z')
  const gap = { ...rule, from: 150, until: 240 }
  assert.equal(displayWindow({ weekly:gap }, before).start, Date.parse('2027-03-14T07:30:00Z'))
  assert.equal(displayWindow({ weekly:{ ...gap, until:180 } }, Date.parse('2027-03-07T10:00:00Z')).start,
    Date.parse('2027-03-21T06:30:00Z'))
  const berlin = { ...rule, timeZone:'Europe/Berlin', from:150, until:240 }
  assert.equal(displayWindow({ weekly:berlin }, Date.parse('2027-10-31T00:00:00Z')).start, Date.parse('2027-10-31T00:30:00Z'))
  assert.deepEqual(displayWindow({ weekly:fall }, duringFallBack), {
    start:Date.parse('2027-11-07T05:30:00Z'), end:Date.parse('2027-11-07T07:30:00Z'),
  })
  assert.throws(() => readWeeklyDisplay({ days:[0], from:90, until:210, offset:0, timeZone:'../../etc/passwd' }))
  assert.throws(() => readWeeklyDisplay({ days:[0], from:90, until:210, offset:0, timeZone:'x'.repeat(65) }))
})

test('public display deadlines include hidden layers, nested templates and loop cards only on the referenced path', () => {
  const now = Date.UTC(2026, 11, 31)
  const at = ms => new Date(now + ms).toISOString()
  const design = (...blocks) => doc([sec([col(blocks)])])
  const root = design(w('template', { templateId: 'inner' }))
  root.sections[0].display = { startsAt: at(10), endsAt: at(50) }
  const inner = design(w('template', { templateId: 'inner' }), w('posts', { cardId: 'card' }))
  inner.sections[0].columns[0].display = { startsAt: at(20), endsAt: at(40) }
  const card = design(w('heading', { text: 'Timed label' }))
  card.sections[0].columns[0].widgets[0].display = { endsAt: at(30) }
  const other = design(w('heading', { text: 'Unrelated' }))
  other.sections[0].display = { startsAt: at(1) }
  const registry = new Map([['card', card], ['other', other], ['inner', inner]])
  assert.equal(visibleDesign(root, 'fa', {}, now).sections.length, 0)
  assert.equal(nextDisplayChange(root, null, now), now + 10)
  for (const offset of [0, 10, 20, 30, 40]) {
    assert.equal(nextDisplayChange(root, registry, now + offset), now + offset + 10)
  }
  assert.equal(nextDisplayChange(root, registry, now + 50), undefined)
})

test('time previews round trip local dates and keep simultaneous requests and viewer state separate', async () => {
  const { AsyncLocalStorage } = require('node:async_hooks')
  const requests = new AsyncLocalStorage()
  const { setPreviewTime, builderDisplayTime, builderAudience, setPreviewAudience } = require('./connected-source-loader.cjs')({
    react: { cache: factory => () => requests.getStore().sample ??= factory() },
    '@/modules/membership/server/membership': { getViewer: async () => ({ userId: 21, member: false }) },
  })('src/modules/site/server/builder-audience')
  const { displayBoundaries, localDisplayTime, readDisplayTime } = load('src/app/admin/builder/preview-time')
  const start = '2030-03-21T06:00:00.000Z', end = '2030-03-21T06:05:00.000Z'
  const source = doc([sec([col([w('heading',{text:'Offer'})])])])
  source.sections[0].display = { startsAt: start }
  source.sections[0].columns[0].display = { endsAt: end }
  source.sections[0].columns[0].widgets[0].display = { startsAt: start, endsAt: end }
  assert.deepEqual(displayBoundaries(source), [[Date.parse(start), { starts: 2, ends: 0 }], [Date.parse(end), { starts: 0, ends: 2 }]])
  assert.equal(readDisplayTime(localDisplayTime(new Date(start)).slice(0, 16)), start)
  assert.equal(readDisplayTime('2030-02-30T06:00'), '')
  await Promise.all([start, end].map((time, index) => requests.run({}, async () => {
    assert.equal(setPreviewTime(time), time)
    if (!index) setPreviewAudience('guest')
    await Promise.resolve()
    assert.equal(await builderAudience(), index ? 'logged-in' : 'guest')
    assert.equal(builderDisplayTime(), Date.parse(time))
    assert.equal(visibleDesign(source, 'fa', {}, builderDisplayTime()).sections.length, index ? 0 : 1)
  })))
  requests.run({}, () => {
    for (const invalid of [[start, end], undefined, 1, '2030-02-30T06:00:00.000Z', '2030-03-21T06:00:00+00:00']) {
      const before = Date.now()
      assert.equal(setPreviewTime(invalid), '')
      assert.ok(builderDisplayTime() >= before && builderDisplayTime() <= Date.now())
    }
  })
})

test('widget, column and section rules are evaluated before feeds and descriptions, without removing owner content', () => {
  const start = '2026-01-01T00:00:00.000Z', end = '2026-01-02T00:00:00.000Z'
  const source = doc([sec([col([w('heading',{text:'Visible'})])]),sec([col([w('surface-content',{}),w('heading',{text:'Excluded sibling'})])])])
  source.sections[0].display = {module:'music'}
  source.sections[0].columns[0].display = {locale:'fa'}
  source.sections[0].columns[0].widgets[0].display = {startsAt:start,endsAt:end}
  source.sections[1].display = {module:'store'}
  const widthVisibility={mode:'only',ranges:[{min:500,max:600}]}
  source.sections[1].adv={hiddenT:true,widthVisibility}
  source.sections[1].columns[0].adv={widthVisibility}
  source.sections[1].columns[0].widgets[0].adv={hiddenT:true,widthVisibility}
  const design=validateBuilderDoc(source)
  const protectedSection=visibleDesign(design,'en',{}).sections[0]
  assert.equal(protectedSection.adv.hiddenT,undefined)
  assert.equal(protectedSection.columns[0].widgets.length,1)
  assert.equal(protectedSection.columns[0].widgets[0].adv.hiddenT,undefined)
  assert.doesNotMatch(JSON.stringify(protectedSection),/widthVisibility/)
  assert.deepEqual(design.sections[1].adv.widthVisibility,widthVisibility)
  const count=(locale,modules,now)=>visibleDesign(design,locale,modules,Date.parse(now)).sections.length
  assert.equal(count('fa',{music:true},start),2)
  assert.equal(count('en',{music:true},start),1)
  assert.equal(count('fa',{music:false},start),1)
  assert.equal(count('fa',{music:true},end),1)
  assert.equal(builderContentText(design,'en',new Map(),{music:true}),'')
  source.sections[0].display={startsAt:end,endsAt:start}
  assert.throws(()=>validateBuilderDoc(source))
})

test('entry conditions require an owner, trim blanks and preserve native slots and nested text', () => {
  const source = doc([sec([col([w('heading',{text:'With artwork'}),w('posts',{})])]),sec([col([w('surface-content',{}),w('heading',{text:'Without artwork'})])])])
  const present = {entry:{field:'cover',test:'present'}}
  const missing = {entry:{field:'cover',test:'missing'}}
  source.sections[0].display = {...present,locale:'fa'}
  source.sections[0].columns[0].widgets[1].display = {entry:{field:'director',test:'present'}}
  source.sections[1].columns[0].display = missing
  const design = validateBuilderDoc(source)
  const blocks = (entry,locale='fa') => visibleDesign(design,locale,{},0,entry).sections.flatMap(s=>s.columns.flatMap(c=>c.widgets.map(w=>w.props.text||w.type)))
  assert.deepEqual(blocks(),['surface-content'])
  assert.deepEqual(blocks({cover:'  '}),['surface-content','Without artwork'])
  assert.deepEqual(blocks({cover:'/art.png'}),['With artwork','surface-content'])
  assert.deepEqual(blocks({cover:'/art.png',director:'0'}),['With artwork','posts','surface-content'])
  assert.deepEqual(blocks({cover:'/art.png'},'en'),['surface-content'])
  const parent=doc([sec([col([w('template',{templateId:'child'})])])])
  const templates=new Map([['child',design]])
  assert.equal(builderContentText(parent,'fa',templates),'')
  assert.equal(builderContentText(parent,'fa',templates,{},undefined,{cover:'art'}),'With artwork')
  for(const entry of [false,[],null,{field:'private',test:'present'},{field:'title',test:'truthy'}]) {
    source.sections[0].display = {entry}
    assert.throws(()=>validateBuilderDoc(source),/Invalid entry condition/)
  }
})

test('audience display rules separate guest, signed-in and member presentation without becoming authorization', () => {
  const source = doc([sec([col([w('heading',{text:'Everyone'}), w('heading',{text:'Guest'})])]), sec([col([w('heading',{text:'Signed in'}), w('heading',{text:'Member'}), w('surface-content',{})])])])
  source.sections[0].columns[0].widgets[1].display = { audience: 'guests' }
  source.sections[1].display = { audience: 'logged-in' }
  source.sections[1].columns[0].widgets[1].display = { audience: 'members' }
  const design = validateBuilderDoc(source)
  const blocks = audience => visibleDesign(design, 'fa', {}, 0, undefined, audience).sections.flatMap(s => s.columns.flatMap(c => c.widgets.map(item => item.props.text || item.type)))
  assert.deepEqual(blocks('guest'), ['Everyone', 'Guest', 'surface-content'])
  assert.deepEqual(blocks('logged-in'), ['Everyone', 'Signed in', 'surface-content'])
  assert.deepEqual(blocks('member'), ['Everyone', 'Signed in', 'Member', 'surface-content'])
  for (const audience of ['staff', '', false, null, ['members']]) {
    assert.throws(() => validateBuilderDoc({ ...source, sections: [{ ...source.sections[0], display: { audience } }] }), /Invalid display audience/)
  }
  const parent = doc([sec([col([w('template',{templateId:'child'})])])])
  assert.equal(builderContentText(parent, 'fa', new Map([['child', design]])), 'Everyone Guest')
  source.sections[0].columns[0].display = { audience: 'members', locale:'en' }
  assert.deepEqual(visibleDesign(validateBuilderDoc(source), 'fa', {}, 0, undefined, 'member').sections.map(s => s.id), [design.sections[1].id])
})

test('panels and both switch states project linked content without unbounded recursion', () => {
  const parent=doc([sec([col([w('content-switch',{templateId:'a',otherId:'b'})])])])
  const children=new Map([['a',doc([sec([col([w('heading',{text:'First'})])])])],['b',doc([sec([col([w('heading',{text:'Second'}),w('panel',{templateId:'b'})])])])]])
  const content=builderContentText(validateBuilderDoc(parent),'en',children)
  assert.match(content,/First.*Second/)
  assert(content.length < 100)
  const widget=createWidget('filter-gallery')
  widget.props.items=JSON.stringify(Array.from({length:49},()=>({src:'/x.jpg'})))
  assert.throws(()=>validateBuilderDoc(doc([sec([col([widget])])])))
})

test('photo collections preserve the original responsive layout and validate viewer overrides', () => {
  const settings = input => {
    const gallery = w('filter-gallery', { items: '[]', ...input })
    const { compact, narrow, galleryGap, thumbnails, swipe } =
      validateBuilderDoc(doc([sec([col([gallery])])])).sections[0].columns[0].widgets[0].props
    return [compact, narrow, galleryGap, thumbnails, swipe]
  }
  const defaults = ['2', '1', 'auto', 'off', 'on']
  assert.deepEqual(settings({}), defaults)
  assert.deepEqual(settings({ compact:'5', narrow:'0', galleryGap:'url(test)', thumbnails:'yes', swipe:'false' }), defaults)
  assert.deepEqual(settings({ compact:'3', narrow:'2', galleryGap:'0', thumbnails:'on', swipe:'off' }),
    ['3', '2', '0', 'on', 'off'])
})

test('sticky ranges inherit independently and opt out without disturbing surface positioning', () => {
  const legacy = { sticky:'top', stickyOffset:80 }
  assert.equal(advancedCss('probe',legacy).includes('@media'),false)
  const adv=validateAdvancedStyle({...legacy, stickyT:'bottom', stickyOffsetT:0, stickyM:'off', stickyOffsetM:90, pointer:'spotlight'})
  assert.deepEqual(adv,{...legacy,stickyT:'bottom',stickyOffsetT:0,stickyM:'off',pointer:'spotlight'})
  const css = advancedCss('probe',adv,true)
  assert.ok(css.lastIndexOf('position: relative') < css.indexOf('position: sticky'))
  assert.match(css,/width >= 1025px.*inset-block-start: 80px/)
  assert.match(css,/767px < width < 1025px.*inset-block-end: 0px/)
  assert.doesNotMatch(css,/width <= 767px/)
  assert.equal(validateAdvancedStyle({stickyM:'fixed',stickyOffsetT:20,stickyOffsetM:30}),undefined)
  const phone=validateAdvancedStyle({stickyM:'top',stickyOffsetM:900})
  assert.deepEqual(transferableStyle(phone),{stickyM:'top',stickyOffsetM:300})
  assert.match(advancedCss('probe',phone),/^@media \(width <= 767px\).*inset-block-start: 300px/)
  const inherited=advancedCss('probe',validateAdvancedStyle({...legacy,stickyOffsetM:0,stickyT:'off'}))
  assert.match(inherited,/width <= 767px.*inset-block-start: 0px/)
  assert.doesNotMatch(inherited,/767px < width/)
})

test('kit breakpoints follow saved edits across layers and resolve to independent portable snapshots', () => {
  const { styleResolver, patchLinkedStyle, STARTER_STYLES } = load('src/modules/site/domain/builder-linked-styles')
  const { portableDesign } = load('src/modules/site/domain/builder-design-file')
  const local = { mobile: 450, tablet: 850 }
  const shared = { mobile: 540, tablet: 940 }
  const design = doc([sec([col([w('heading', { text: 'Title' }), w('divider', {})])])])
  const section = design.sections[0], column = section.columns[0]
  section.adv = { kitBreakpoints: true, styleBreakpoints: local, paddingM:{ t:5, r:5, b:5, l:5 } }
  column.adv = { kitBreakpoints: true }
  column.widgets[0].adv = { kitBreakpoints: true, linkedStyle: 'preset_title', styleBreakpoints: local }
  column.widgets[1].adv = { styleBreakpoints: local }
  const saved = validateBuilderDoc(design)
  const prior = structuredClone(saved)
  assert.equal(portableDesign({ kind: 'design', fragment: saved }), false)
  const resolved = styleResolver([], shared)(saved)
  const result = resolved.sections[0], grid = result.columns[0], title = grid.widgets[0]
  for (const layer of [result, grid, title]) {
    assert.deepEqual(layer.adv.styleBreakpoints, shared)
    assert.equal(layer.adv.kitBreakpoints, undefined)
  }
  assert.deepEqual(grid.widgets[1].adv.styleBreakpoints, local)
  assert.match(advancedCss('probe', title.adv), /540px < width <= 940px.*font-size: 36px/)
  assert.equal(portableDesign({ kind: 'design', fragment: resolved }), true)
  const defaults = styleResolver([])(saved).sections[0]
  assert.equal(defaults.adv.styleBreakpoints, undefined)
  assert.equal(defaults.columns[0].adv, undefined)
  assert.deepEqual(styleResolver([], local)(saved).sections[0].adv.styleBreakpoints, local)
  const detached = patchLinkedStyle(column.widgets[0].adv, STARTER_STYLES[1], { kitBreakpoints: undefined })
  assert.deepEqual(detached.styleBreakpoints, local)
  assert.equal(detached.linkedStyle, 'preset_title')
  assert.equal(validateAdvancedStyle({kitBreakpoints:'true'}), undefined)
  assert.deepEqual(saved, prior)
})

test('layer limits apply to responsive styles and sticky positions without moving visibility or motion', () => {
  const styleBreakpoints = { mobile: 500, tablet: 900 }
  const input = {
    styleBreakpoints, hiddenT:true, paddingT:{t:4,r:6,b:4,l:6}, marginM:{t:-7,r:0,b:0,l:0},
    gapT:0, gapM:11, alignM:'end', widthM:75, orderT:3, minHeightM:92, fontSizeT:30, fontSizeM:18,
    sticky:'top', stickyOffset:48, stickyT:'off', stickyM:'bottom', stickyOffsetM:0,
    motion:'up', timing:{disabled:['mobile'],breakpoints:{mobile:550,tablet:960}},
  }
  const adv = validateAdvancedStyle(input)
  const css = advancedCss('probe',adv)
  assert.deepEqual(adv.styleBreakpoints,styleBreakpoints)
  assert.match(css,/500px < width <= 900px.*order:3;.*padding.*font-size: 30px/)
  assert.match(css,/width <= 500px.*max-inline-size:75%;.*min-height:92px;.*margin.*text-align: end;.*font-size: 18px/)
  assert.match(css,/width <= 500px.*gap:11px/)
  assert.match(css,/500px < width <= 900px.*gap:0px/)
  assert.match(css,/width > 900px.*inset-block-start: 48px/)
  assert.match(css,/width <= 500px.*inset-block-end: 0px/)
  assert.doesNotMatch(css,/500px < width <= 900px.*position: sticky/)
  assert.match(css,/768px.*1024px.*display:none/)
  assert.match(css,/551px <= width < 961px.*animation: br-in-up/)
  assert.deepEqual(transferableStyle(adv).styleBreakpoints,styleBreakpoints)
  assert.equal(transferableStyle(adv).hiddenT,undefined)
  const legacy = {widthT:70, stickyT:'top'}
  for (const invalid of [{mobile:767,tablet:1024},{mobile:800,tablet:800},{mobile:300.5,tablet:600},
    {mobile:239,tablet:500},{mobile:550,tablet:1921},{mobile:'500px) {}',tablet:900}]) {
    assert.equal(validateAdvancedStyle({styleBreakpoints:invalid}),undefined)
    assert.equal(advancedCss('probe',{...legacy,styleBreakpoints:invalid}),advancedCss('probe',legacy))
  }
})

test('device settings constrain layout values and keep breakpoints independent', () => {
  const adv=validateAdvancedStyle({widthM:150,gapT:0,orderT:-1000,hiddenT:true,minHeightM:88})
  assert.deepEqual(adv,{widthM:100,gapT:0,orderT:-12,hiddenT:true,minHeightM:88})
  assert.equal(transferableStyle(adv).hiddenT,undefined)
  assert.equal(transferableStyle({widthM:88},adv).hiddenT,true)
  const css=advancedCss('probe',adv)
  assert.match(css,/768px.*1024px.*display:none/)
  assert.match(css,/767px.*min-height:88px/)
  assert.match(css,/gap:0px/)
})

test('named queries follow shared defaults, retain local choices and fall back without touching card presentation', () => {
  const { readFeedQuery } = load('src/modules/site/domain/builder')
  const { readNamedQueries, linkQuery, queryResolver, editFeedField, detachQuery, resetQueryOverrides, copyQuery } = load('src/modules/site/domain/builder-queries')
  const id = 'fq_' + '1'.repeat(24)
  const raw = {id,version:1,name:'Journal',type:'posts',values:readFeedQuery('posts',{limit:'8',sort:'popular',paging:'server',category:'@section'},true)}
  const [query] = readNamedQueries([raw,raw])
  const old = {...raw.values}
  delete old.facetMode
  assert.equal(readNamedQueries([{...raw,values:old}])[0].values.facetMode,'primary')
  assert.deepEqual(readNamedQueries([{...raw,values:{...old,facetMode:'bad'}}]),[])
  assert.equal(readFeedQuery('products',{facetMode:'any'},true).facetMode,undefined)
  assert.equal(readFeedQuery('posts',{facetMode:'all'},true).facetMode,'all')
  const post = w('posts',{title:'Original',cardId:'t-example',columnsD:'3'})
  const shop = w('products',{kind:'VIRTUAL'})
  assert.equal(linkQuery(shop,query),shop.props)
  assert.deepEqual(readNamedQueries([{...raw,values:{sort:'forged'}}]),[])
  for (const category of ['/', '@', 'news/bad', '@other']) {
    assert.deepEqual(readNamedQueries([{...raw,values:{...raw.values,category}}]),[])
  }
  post.props = linkQuery(post,query)
  post.props = editFeedField(post,'limit','4')
  post.props = editFeedField(post,'columnsD','2')
  post.props.queryOverrides += ',bad,title,kind'
  const stored = doc([sec([col([post,shop])])])
  const [block,originalShop] = stored.sections[0].columns[0].widgets
  assert.equal(block.props.queryOverrides,'limit')
  const next = {...query,archived:true,values:{...query.values,sort:'oldest',limit:'12',paging:'local'}}
  const [live,product] = queryResolver([next])(stored).sections[0].columns[0].widgets
  assert.deepEqual([live.props.sort,live.props.limit,live.props.paging,live.props.category],['oldest','4','local','@section'])
  assert.deepEqual([live.props.title,live.props.cardId,live.props.columnsD],['Original','t-example','2'])
  assert.equal(product,originalShop)
  const [catalog] = readNamedQueries([{ ...raw, id: 'fq_' + '2'.repeat(24), type: 'products',
    values: readFeedQuery('products',{kind:'PHYSICAL',sort:'newest',category:'books'},true) }])
  const linkedShop = { ...shop, props:linkQuery(shop,catalog) }
  linkedShop.props = editFeedField(linkedShop,'sort','title')
  const storefront = doc([sec([col([linkedShop])])])
  const changed = { ...catalog, archived:true, values:{ ...catalog.values, kind:'VIRTUAL', category:'music' } }
  const projectShop = defs => queryResolver(defs)(storefront).sections[0].columns[0].widgets[0].props
  const current = projectShop([next,changed])
  assert.deepEqual([current.kind,current.category,current.sort],['VIRTUAL','music','title'])
  const fallback = projectShop([next])
  assert.deepEqual([fallback.kind,fallback.category,fallback.sort],['PHYSICAL','books','title'])
  assert.equal(block.props.sort,'popular')
  const { applyFeedPreset } = load('src/app/admin/builder/feed-presets')
  const copied = applyFeedPreset(block,{type:'posts',props:block.props},false,live)
  assert.ok(copied.queryOverrides.includes('sort'))
  assert.equal(copied.paging,'server')
  assert.ok(!copied.queryOverrides.includes('paging'))
  assert.equal(queryResolver([])(stored),stored)
  assert.equal(resetQueryOverrides(block,next).limit,'12')
  const mixed = { ...block, props:editFeedField(block,'paging','server') }
  const partial = resetQueryOverrides(mixed,next,'paging')
  assert.deepEqual([partial.queryOverrides,partial.limit,partial.paging,partial.sort],['limit','4','local','popular'])
  assert.equal(resetQueryOverrides(mixed,next,'title'),mixed.props)
  const detached=detachQuery(block,next)
  assert.deepEqual([detached.queryId,detached.queryOverrides,detached.sort,detached.limit],[undefined,undefined,'oldest','4'])
  assert.equal(copyQuery(block,query).queryId,undefined)
  assert.equal(linkQuery(block,next),block.props)
})

test('public product specification bindings use only configured non-variant values and exact keys', () => {
  const { publicSpecifications } = load('src/modules/catalog/domain/public-specifications')
  const { entryText } = load('src/modules/site/domain/builder-surfaces')
  const { resolveBindings,setBinding } = load('src/modules/site/domain/builder-bindings')
  const specs = ['screen_size','variant','empty','invalid','constructor','weight'].map(key=>({
    key,label:'اندازه',labelEn:key==='screen_size'?'Screen':'',variant:key==='variant',
  }))
  const items = publicSpecifications(specs,{screen_size:'  6  ',variant:'Blue',old:'Old',empty:'  ',invalid:{},weight:'0'},false)
  assert.deepEqual(items,[{key:'screen_size',label:'Screen',value:'6'},{key:'weight',label:'اندازه',value:'0'}])
  const values = {specifications:Object.fromEntries(items.map(({key,value})=>[key,value]))}
  const raw=doc([sec([col([
    w('heading',{text:'Manual',textSource:'productSpec',textSpecKey:'screen_size',textAfter:' in'}),
    w('dynamic-value',{field:'productSpec',specKey:'weight',fallback:'Fallback'}),
    w('button',{hrefSource:'productSpec',hrefSpecKey:'weight',labelSource:'brand'}),
  ])])])
  const [heading,standalone,button]=raw.sections[0].columns[0].widgets
  assert.equal(resolveBindings(heading,values,String).text,'6 in')
  assert.equal(resolveBindings(heading,{},String).text,'Manual')
  assert.equal(setBinding(heading,'text','brand').textSpecKey,undefined)
  assert.equal(standalone.props.specKey,'weight')
  assert.equal(button.props.hrefSource,undefined)
  assert.equal(button.props.hrefSpecKey,undefined)
  assert.equal(resolveBindings(button,{brand:'Brand'},String).label,'Brand')
  for(const key of ['constructor','__proto__','weight.value','old','variant','missing'])assert.equal(entryText(values,'productSpec',key),undefined)
  raw.sections[0].display={entry:{field:'productSpec',specKey:'weight',test:'present'}}
  const visible=entry=>visibleDesign(validateBuilderDoc(raw),'fa',{},0,entry).sections.length
  assert.equal(visible(values),1)
  assert.equal(visible({}),0)
  raw.sections[0].display.entry.test='missing'
  assert.equal(visible({}),1)
  delete raw.sections[0].display.entry.specKey
  assert.equal(visible({}),0)
  raw.sections[0].display.entry.specKey='a.b'
  assert.throws(()=>validateBuilderDoc(raw),/Invalid specification key/)
})

test('related media follows the detail owner, never a stored ID, a browse page or a different catalog', () => {
  const { mediaQueryOf } = load('src/modules/site/domain/builder-entries')
  const { editFeedField } = load('src/modules/site/domain/builder-queries')
  const { currentMediaOf, mediaRelationsFor } = load('src/modules/media/domain/builder-relations')
  const { MEDIA_SOURCES } = load('src/modules/site/domain/builder')
  const saved = props => doc([sec([col([w('media',props)])])]).sections[0].columns[0].widgets[0]
  const track = currentMediaOf('track', 4)
  const list = saved({source:'music-new', relation:'album', entries:'4,7', entrySource:'music-new', entryMode:'manual', id:'900'})
  assert.equal(currentMediaOf('browse-music-albums',4),undefined)
  assert.equal(currentMediaOf('track',0),undefined)
  assert.equal(mediaQueryOf(list.props),null)
  assert.equal(mediaQueryOf(list.props,currentMediaOf('game',4)),null)
  const query = mediaQueryOf(list.props,track)
  assert.deepEqual(query.related,{surface:'track',id:4,relation:'album'})
  assert.deepEqual(query.selection,{mode:'manual',ids:[4,7]})
  assert.notDeepEqual(query,mediaQueryOf(list.props,currentMediaOf('album',4)))
  assert.notDeepEqual(query,mediaQueryOf(list.props,currentMediaOf('track',7)))
  assert.equal(editFeedField(list,'source','music-top').relation,'all')
  for(const relation of ['bad','director','category',false]) {
    const invalid = saved({source:'music-new',relation})
    assert.equal(mediaQueryOf(invalid.props,track),null)
  }
  for (const surface of ['studio','studio-reviews']) {
    const current = currentMediaOf(surface, 17)
    for (const source of ['games-new','games-top','software-new','software-top']) {
      for (const relation of ['studio','publisher']) {
        assert.deepEqual(mediaQueryOf(saved({source,relation}).props,current).related,{surface,id:17,relation})
      }
    }
    assert.equal(mediaQueryOf(saved({source:'software-new',relation:'category'}).props,current),null)
    assert.equal(mediaQueryOf(saved({source:'music-new',relation:'artist'}).props,current),null)
  }
  for(const source of MEDIA_SOURCES) {
    assert(mediaRelationsFor(source).length)
    assert.deepEqual(mediaQueryOf(saved({source}).props,track),{source,limit:6})
  }
})

test('related media resolves cinema roles and music credits from compatible detail owners', () => {
  const { mediaRelationsFor } = load('src/modules/media/domain/builder-relations')
  assert.deepEqual(mediaRelationsFor('cinema-movies','celebrity'), ['director','actor','producer'])
  assert.deepEqual(mediaRelationsFor('music-new','celebrity'), ['artist','credit'])
  assert.deepEqual(mediaRelationsFor('software-top','studio'), ['studio','publisher'])
  assert.deepEqual(mediaRelationsFor('cinema-movies','studio'), [])
  assert.deepEqual(mediaRelationsFor('music-new','browse-music'), [])
  const { mediaQueryOf } = load('src/modules/site/domain/builder-entries')
  const { editFeedField } = load('src/modules/site/domain/builder-queries')
  const { currentMediaOf } = load('src/modules/media/domain/builder-relations')
  const saved = props => doc([sec([col([w('media', props)])])]).sections[0].columns[0].widgets[0]
  const query = (surface, source, relation) => mediaQueryOf(saved({ source, relation }).props, currentMediaOf(surface, 17))

  for (const surface of ['celebrity', 'movie', 'series']) {
    for (const source of ['cinema-movies', 'cinema-series', 'cinema-top', 'cinema-dubbed', 'cinema-vip']) {
      for (const relation of ['director', 'actor', 'producer']) {
        assert.deepEqual(query(surface, source, relation)?.related, { surface, id: 17, relation })
      }
    }
  }
  for (const surface of ['celebrity', 'track', 'album']) {
    for (const source of ['music-new', 'music-top']) {
      assert.deepEqual(query(surface, source, 'credit')?.related, { surface, id: 17, relation: 'credit' })
    }
  }
  for (const source of ['music-new', 'music-top', 'music-albums']) {
    assert.deepEqual(query('celebrity', source, 'artist')?.related, { surface: 'celebrity', id: 17, relation: 'artist' })
  }

  assert.equal(query('celebrity', 'cinema-movies', 'format'), null)
  assert.equal(query('celebrity', 'music-albums', 'credit'), null)
  assert.equal(query('celebrity', 'music-new', 'album'), null)
  assert.equal(query('celebrity', 'games-new', 'studio'), null)
  assert.equal(query('track', 'cinema-movies', 'actor'), null)
  assert.equal(query('movie', 'music-new', 'credit'), null)
  assert.equal(query('browse-cinema', 'cinema-movies', 'producer'), null)

  const selected = saved({ source: 'music-top', relation: 'credit' })
  const changed = editFeedField(selected, 'source', 'music-albums')
  assert.equal(changed.relation, 'all')
  assert.equal(selected.props.relation, 'credit')
  assert.deepEqual(mediaQueryOf(saved(changed).props, currentMediaOf('celebrity', 17)), { source: 'music-albums', limit: 6 })
})

test('media selections follow their exact source and do not collide in a shared render', () => {
  const { mediaQueryOf } = load('src/modules/site/domain/builder-entries')
  const { editFeedField } = load('src/modules/site/domain/builder-queries')
  const widget = w('media',{source:'cinema-movies',limit:'4'})
  const selected = editFeedField(widget,'entries','9,2,9')
  const saved = props => doc([sec([col([w('media',props)])])]).sections[0].columns[0].widgets[0].props
  const manual = saved({...selected,entryMode:'manual'})
  assert.equal(manual.entrySource,'cinema-movies')
  assert.deepEqual(mediaQueryOf(manual).selection,{mode:'manual',ids:[9,2]})
  assert.deepEqual(mediaQueryOf(saved(selected)).selection,{mode:'include',ids:[2,9]})
  assert.deepEqual(mediaQueryOf(saved({...selected,entryMode:'exclude'})).selection,{mode:'exclude',ids:[2,9]})
  for (const change of [{source:'cinema-series'},{source:'games-new'},{entryMode:'bad'},{entries:'9,,2'},{entrySource:''}]) {
    assert.equal(mediaQueryOf(saved({...manual,...change})),null)
  }
  const changed = editFeedField({...widget,props:manual},'source','games-new')
  assert.deepEqual(mediaQueryOf(changed),{source:'games-new',limit:4})
  assert.equal(changed.entryMode,'include')
  assert.equal(changed.entrySource,'')
  assert.equal(manual.entries,'9,2')
})

test('media list links preserve defaults and safely store custom settings across modes', () => {
  const design = doc([sec([col([w('media', { source: 'cinema-movies' })])])])
  const parse = (props, source = 'storage') => {
    const raw = structuredClone(design)
    raw.sections[0].columns[0].widgets[0].props = { source: 'cinema-movies', ...props }
    return validateBuilderDoc(raw, source).sections[0].columns[0].widgets[0].props
  }
  const linkProps = ({ moreMode, moreHref, moreLabel, moreLabelEn, moreStyle, morePosition }) =>
    ({ moreMode, moreHref, moreLabel, moreLabelEn, moreStyle, morePosition })
  const defaults = {
    moreMode: 'section', moreHref: '', moreLabel: '', moreLabelEn: '', moreStyle: 'default', morePosition: 'header',
  }
  assert.deepEqual(linkProps(parse({})), defaults)
  assert.deepEqual(linkProps(parse({ moreMode: 'other', moreStyle: 'other', morePosition: 'other' })), defaults)

  const custom = {
    moreMode: 'custom',
    moreHref: '/cinema?genre=comedy',
    moreLabel: 'همهٔ فیلم‌ها',
    moreLabelEn: 'All films',
    moreStyle: 'ghost',
    morePosition: 'footer',
  }
  for (const moreMode of ['section', 'custom', 'hidden']) {
    const expected = { ...custom, moreMode }
    const saved = parse(expected, 'submission')
    assert.deepEqual(linkProps(saved), expected)
    assert.deepEqual(linkProps(parse(saved)), expected)
  }
  for (const moreStyle of ['default', 'primary', 'ghost', 'text']) {
    assert.equal(parse({ ...custom, moreStyle }).moreStyle, moreStyle)
  }
  assert.equal(parse({ ...custom, moreHref: ' https://example.test/films ' }).moreHref, 'https://example.test/films')
  assert.equal(parse({ ...custom, moreHref: '' }).moreHref, '')
  for (const moreHref of ['javascript:alert(1)', '//example.test/films', '/a\\b']) {
    assert.throws(() => parse({ ...custom, moreHref }, 'submission'), /Invalid URL/)
    for (const moreMode of ['section', 'hidden']) {
      assert.equal(parse({ ...custom, moreMode, moreHref }, 'submission').moreHref, '')
    }
  }
  const labels = parse({ ...custom, moreLabel: 'ف'.repeat(101), moreLabelEn: 'x'.repeat(101) })
  assert.equal(labels.moreLabel, 'ف'.repeat(100))
  assert.equal(labels.moreLabelEn, 'x'.repeat(100))
})

test('media cards stay opt-in, local and non-interactive inside their single owner link', () => {
  const { isLoopTemplate } = load('src/modules/site/domain/builder-loop')
  const { loopCardClass } = load('src/modules/site/domain/builder-grid')
  const saved = blocks => doc([sec([col(blocks)])])
  const settings = props => saved([w('media',props)]).sections[0].columns[0].widgets[0].props
  assert.equal(settings({source:'music-new'}).presentation,'native')
  const grid = settings({presentation:'grid',source:'cinema-series',cardId:'loop-feature',alternateCardId:'loop-brief',
    columnsD:'4',columnsM:'2',alternateEvery:'3',alternateWidth:'wide',filter:'search',pageSize:'4',
    paging:'server',entries:'2,4',queryId:'foreign'})
  assert.equal(grid.cardId,'loop-feature')
  assert.equal(grid.alternateCardId,'loop-brief')
  assert.equal(grid.filter,'search')
  assert.equal(grid.pageSize,'4')
  for (const key of ['paging','queryId']) assert.equal(grid[key],undefined)
  assert.equal(grid.entries,'@missing','unscoped item IDs cannot be applied to a different catalog')
  assert.equal(loopCardClass(grid,true),'br-loop-card br-loop-wide')
  for (const presentation of ['slides','masonry']) assert.equal(loopCardClass({...grid,presentation},true),'br-loop-card')
  for (const block of [w('dynamic-value',{field:'url'}),w('media',grid),w('button',{href:'/'}),w('template',{templateId:'loop-brief'})]) {
    assert.equal(isLoopTemplate(saved([w('dynamic-value',{field:'title'}),block]),true),false)
  }
})

test('media and profile bindings accept public text only and preserve the manual fallback outside detail views', () => {
  const { resolveBindings } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const { MEDIA_DYNAMIC_FIELDS, PROFILE_DYNAMIC_FIELDS } = load('src/modules/site/domain/builder-surfaces')
  const { isLoopTemplate } = load('src/modules/site/domain/builder-loop')
  for (const field of [...MEDIA_DYNAMIC_FIELDS, ...PROFILE_DYNAMIC_FIELDS]) {
    const layout = doc([sec([col([
      w('heading', { text:'manual', textEn:'original', textSource:field, textBefore:'[', textAfter:']' }),
      w('dynamic-value', { field, fallback:'fallback' }),
      w('button', { labelSource:field, hrefSource:field }),
      w('image', { srcSource:field, altSource:field }),
    ])])])
    const [heading, value, button, image] = layout.sections[0].columns[0].widgets
    assert.equal(value.props.field,field)
    assert.equal(button.props.hrefSource,undefined)
    assert.equal(image.props.srcSource,undefined)
    assert.equal(image.props.altSource,field)
    const projected = resolveBindings(heading,{ [field]:' نمونه ' },safeSrc)
    assert.equal(projected.text,'[نمونه]')
    assert.equal(projected.textEn,projected.text)
    assert.equal(resolveBindings(heading,{ [field]:' ' },safeSrc),heading.props)
    assert.equal(heading.props.text,'manual')
    assert.equal(isLoopTemplate(doc([sec([col([w('dynamic-value',{field:'title'}), value])])])),false)
    assert.equal(isLoopTemplate(doc([sec([col([w('dynamic-value',{field:'title'}), value])])]),true),MEDIA_DYNAMIC_FIELDS.includes(field))
    assert.equal(resolveBindings(heading,{ [field]:'۰' },safeSrc).text,'[۰]')
  }
})

test('category links use address validation, path labels and the original uncategorized fallback', () => {
  const { resolveBindings, setBinding } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const [button, heading, link] = doc([sec([col([
    w('button',{label:'All',labelSource:'categoryPath',href:'/browse',hrefSource:'categoryUrl',hrefBefore:'bad',secondaryHrefSource:'categoryUrl'}),
    w('heading',{textSource:'categoryUrl'}),
    w('dynamic-value',{field:'categoryUrl'}),
  ])])]).sections[0].columns[0].widgets
  assert.equal(heading.props.textSource,undefined)
  assert.equal(link.props.field,'categoryUrl')
  assert.equal(button.props.hrefBefore,undefined)
  assert.equal(setBinding(button,'href','categoryPath').hrefSource,undefined)
  const categoryUrl='/blog?category='+encodeURIComponent('آموزش وب')
  const result=resolveBindings(button,{categoryPath:'Learn / Web',categoryUrl},safeSrc)
  assert.deepEqual([result.label,result.href,result.secondaryHref],['Learn / Web',categoryUrl,categoryUrl])
  for (const value of ['', ' ', 'javascript:bad', '//unexpected.test', 'https://user@example.test/']) {
    assert.equal(resolveBindings(button,{categoryUrl:value},safeSrc),button.props)
  }
  assert.deepEqual([button.props.label,button.props.href],['All','/browse'])
})

test('dynamic bindings are sparse, typed per field and replace only available localized values', () => {
  const { resolveBindings, setBinding } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const parse = widget => doc([sec([col([widget])])]).sections[0].columns[0].widgets[0]
  const legacy = w('heading',{text:'متن',textEn:'Manual'})
  assert.deepEqual(parse(legacy).props,legacy.props)
  const bound = parse(w('heading',{...legacy.props,textSource:'title',textBefore:'Read ',textAfter:'!'.repeat(100),hrefSource:'url'}))
  assert.equal(bound.props.hrefSource,undefined)
  assert.equal(bound.props.textAfter.length,80)
  assert.equal(resolveBindings(bound,{title:'  '},safeSrc),bound.props)
  const text = resolveBindings(bound,{title:'Localized'},safeSrc)
  assert.equal(text.text,'Read Localized'+'!'.repeat(80))
  assert.equal(text.textEn,text.text)
  assert.deepEqual(setBinding(bound,'text',''),legacy.props)
  assert.deepEqual(parse(w('heading',{...legacy.props,textSource:'url',textBefore:'stale'})).props,legacy.props)
  const button = parse(w('button',{labelSource:'price',hrefSource:'url',secondaryLabelSource:'kind',
    secondaryHrefSource:'url',secondaryLabelAfter:' »',href:'/fallback',label:'Manual',labelBefore:'قیمت '}))
  const links = resolveBindings(button,{price:'۰',kind:'فیلم',url:'/movies/one'},safeSrc)
  assert.deepEqual([links.label,links.secondaryLabel,links.href,links.secondaryHref],['قیمت ۰','فیلم »','/movies/one','/movies/one'])
  assert.equal(button.props.href,'/fallback')
})

test('hero and CTA project owner fields without storing sample values or losing manual fallback', () => {
  const { resolveBindings } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const props = { eyebrow:'Intro', eyebrowSource:'category', eyebrowBefore:'#', title:'Title', titleSource:'title',
    text:'Body', textSource:'excerpt', label:'Read', labelSource:'kind', href:'/home', hrefSource:'url',
    secondaryLabel:'More', secondaryLabelSource:'author', secondaryHref:'/about', secondaryHrefSource:'url',
    src:'/default.jpg', srcSource:'cover', alt:'Manual image', altSource:'title' }
  const [hero, cta] = doc([sec([col([w('hero',props),w('cta',props)])])]).sections[0].columns[0].widgets
  const values = { title:'Entry',category:'News',kind:'Article',author:'Staff',excerpt:'Summary',url:'/blog/one',cover:'/one.jpg' }
  const projected = resolveBindings(hero,values,safeSrc)
  assert.deepEqual([projected.eyebrow,projected.eyebrowEn,projected.secondaryLabel,projected.secondaryHref,
    projected.src,projected.alt],['#News','#News','Staff','/blog/one','/one.jpg','Entry'])
  for (const widget of [hero,cta]) {
    const data = resolveBindings(widget,values,safeSrc)
    assert.deepEqual([data.title,data.text,data.label,data.href],['Entry','Summary','Article','/blog/one'])
    assert.equal(resolveBindings(widget,{title:'',url:'javascript:bad',cover:'//bad'},safeSrc),widget.props)
    assert.equal(widget.props.title,'Title')
    assert.equal(widget.props.href,'/home')
  }
  assert.equal(cta.props.eyebrowSource,undefined)
  assert.equal(cta.props.srcSource,undefined)
  assert.equal(cta.props.secondaryHrefSource,undefined)
})

test('image and link bindings reject incompatible sources and fall back independently', () => {
  const { resolveBindings } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const image = doc([sec([col([w('image',{src:'/still.jpg',srcSource:'cover',srcBefore:'ignored',
    alt:'manual',altSource:'title',href:'/index',hrefSource:'url',labelSource:'excerpt',labelBefore:'See '})])])]).sections[0].columns[0].widgets[0]
  assert.equal(image.props.srcBefore,undefined)
  for(const value of ['javascript:bad','//host/path','data:text/html,test','http://example.test/a','/a b','https://:','https://%','https://user@example.test/a']) {
    const result = resolveBindings(image,{cover:value,url:value,title:'Title'},safeSrc)
    assert.deepEqual([result.src,result.href,result.alt],['/still.jpg','/index','Title'])
  }
  const result = resolveBindings(image,{cover:'https://example.test/a.jpg',url:'/article',excerpt:'more'},safeSrc)
  assert.deepEqual([result.src,result.href,result.label,result.alt],['https://example.test/a.jpg','/article','See more','manual'])
  assert.equal(resolveBindings(image,undefined,safeSrc),image.props)
  const forged = resolveBindings({...image,props:{...image.props,hrefSource:'title',srcSource:'url'}},{title:'/a',url:'/b'},safeSrc)
  assert.deepEqual([forged.src,forged.href],['/still.jpg','/index'])
})

test('hotspot image and points project independently without changing saved locales or positions', () => {
  const { resolveBindings, setBinding } = load('src/modules/site/domain/builder-bindings')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const a = {x:'۲۵',y:'72',title:'دستی',titleEn:'Manual',text:'توضیح',textEn:'Details',href:'/manual',
    marker:'label',label:'نشان',detail:'top',titleSource:'title',titleBefore:'«',titleAfter:'»',textSource:'price',hrefSource:'url'}
  const b = {title:'دوم',href:'/two',titleSource:'url',hrefSource:'title',textSource:'private',textBefore:'invalid',srcSource:'cover'}
  const widget = w('hotspots',{src:'/fallback.jpg',srcSource:'cover',altSource:'title',items:JSON.stringify([a,b])})
  const parsed = validateBuilderDoc(doc([sec([col([widget])])])).sections[0].columns[0].widgets[0]
  const [first,second] = JSON.parse(parsed.props.items)
  assert.deepEqual(first,a)
  assert.deepEqual(second,{title:'دوم',href:'/two'})
  const values = {cover:'/pic.jpg',title:'عنوان',price:'۰',url:'/p/item'}
  const image = resolveBindings(parsed,values,safeSrc)
  assert.deepEqual([image.src,image.alt],['/pic.jpg','عنوان'])
  const owner = {type:'hotspot-point',props:first}
  const point = resolveBindings(owner,values,safeSrc)
  assert.deepEqual([point.title,point.titleEn,point.text,point.textEn,point.href],['«عنوان»','«عنوان»','۰','۰','/p/item'])
  assert.deepEqual([point.x,point.y,point.detail,point.label],['۲۵','72','top','نشان'])
  assert.equal(resolveBindings({type:'hotspot-point',props:second},values,safeSrc),second)
  assert.equal(resolveBindings(owner,{url:'javascript:bad',price:' ',title:''},safeSrc),first)
  const manual = setBinding(owner,'title','')
  assert.deepEqual([manual.title,manual.titleEn,manual.titleSource,manual.titleBefore,manual.hrefSource],['دستی','Manual',undefined,undefined,'url'])
  assert.deepEqual(first,a)
})

test('loop templates allow a visible linked title but never execute embedded widgets or nested links', () => {
  const { isLoopTemplate } = load('src/modules/site/domain/builder-loop')
  const { BUNDLED_TEMPLATES } = load('src/modules/site/domain/builder-templates')
  const cards = BUNDLED_TEMPLATES.filter(item=>item.id.startsWith('loop-'))
  assert.deepEqual(cards.map(entry=>entry.id).sort(),['loop-brief','loop-feature','loop-release','loop-screen','loop-sound'])
  const fresh = require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-templates')
  assert.deepEqual(fresh.BUNDLED_TEMPLATES.filter(item=>item.id.startsWith('loop-')),cards,
    'server render and subsequent navigation must agree on bundled card style selectors')
  for(const entry of cards) {
    const design = validateBuilderDoc(entry.doc)
    assert.equal(isLoopTemplate(design,true),true)
    assert.equal(isLoopTemplate(design),['loop-brief','loop-feature'].includes(entry.id))
  }
  const title = w('dynamic-value',{field:'title'})
  const saved = blocks => doc([sec([col(blocks)])])
  const boundTitle = w('heading',{textSource:'title'})
  assert.equal(isLoopTemplate(saved([boundTitle])),true)
  const conditional = saved([boundTitle,w('heading',{text:'Extra'})])
  conditional.sections[0].columns[0].widgets[1].display={entry:{field:'album',test:'present'}}
  assert.equal(isLoopTemplate(validateBuilderDoc(conditional)),false)
  assert.equal(isLoopTemplate(saved([{...boundTitle,adv:{hiddenT:true}}])),false)
  assert.equal(isLoopTemplate(saved([boundTitle,w('heading',{textSource:'author'})])),false)
  assert.equal(isLoopTemplate(saved([boundTitle,w('button',{hrefSource:'url'})])),false)
  assert.equal(isLoopTemplate(saved([w('dynamic-value',{field:'date'})])),false)
  for(const injected of [w('dynamic-value',{field:'url'}),w('posts',{}),w('component',{}),w('html',{}),w('form',{}),w('hotspots',{srcSource:'cover'})])
    assert.equal(isLoopTemplate(saved([title,injected])),false)
  assert.equal(isLoopTemplate(saved([{...title,adv:{hiddenT:true}}])),false)
  assert.equal(isLoopTemplate(saved([{...title,adv:{widthVisibility:{mode:'hide',ranges:[{min:241,max:540}]}}}])),false)
  assert.equal(createWidget('posts').props.paging,'local')
  const options = saved([w('posts',{columnsD:'5',columnsT:'2',columnsM:'9',cardGap:'0'})]).sections[0].columns[0].widgets[0].props
  assert.deepEqual([options.columnsD,options.columnsT,options.columnsM,options.cardGap],['5','2','','0'])
  assert.equal(saved([w('products',{paging:'raw'})]).sections[0].columns[0].widgets[0].props.paging,'local')
})

test('grid pins normalize responsive starts and row spans through document validation', () => {
  const { readSpan } = load('src/modules/site/domain/builder-layout')
  const raw = {
    desktop: 4, tablet: 3, mobile: 2, rows: 2, rowsT: 6, rowsM: 1,
    start: {
      desktop: { row: 24, column: 12 },
      tablet: { column: 8 },
      mobile: { row: 1, column: 4 },
    },
  }
  assert.deepEqual(readSpan(raw).span, raw)
  const bounded = readSpan({
    ...raw, rowsT: 12, rowsM: -1,
    start: {
      desktop: { row: 25, column: 20 },
      tablet: { row: -3, column: 9 },
      mobile: { row: 1.8, column: 5 },
      unknown: { row: 2, column: 2 },
    },
  }).span
  assert.deepEqual(bounded.start, {
    desktop: { row: 24, column: 12 },
    tablet: { column: 8 },
    mobile: { row: 2, column: 4 },
  })
  assert.equal(bounded.rowsT, 6)
  assert.equal(bounded.rowsM, undefined)
  const legacy = { desktop: 2, tablet: 1, mobile: 1, rows: 3 }
  assert.deepEqual(readSpan(legacy).span, legacy)
  const widget = w('text', { html: '<p>Card</p>' })
  widget.span = raw
  const design = validateBuilderDoc(doc([sec([col([widget])])]))
  assert.deepEqual(design.sections[0].columns[0].widgets[0].span, raw)
})

test('grid pins reserve both axes, move colliding items down and leave flow items unpinned', () => {
  const { DEFAULT_SPAN, planGrid } = load('src/modules/site/domain/builder-layout')
  const tracks = { desktop: 4, tablet: 3, mobile: 2 }
  const spans = [
    { ...DEFAULT_SPAN, desktop: 2, rows: 2, start: { desktop: { row: 1, column: 1 } } },
    { ...DEFAULT_SPAN, desktop: 2, start: { desktop: { row: 1, column: 2 } } },
    { ...DEFAULT_SPAN, desktop: 2, start: { desktop: { row: 1 } } },
    { ...DEFAULT_SPAN, rows: 2, start: { desktop: { column: 3 } } },
    undefined,
  ]
  const placement = planGrid(spans, tracks, 'desktop')
  assert.deepEqual(placement, [
    { row: 1, column: 1, rows: 2, width: 2 },
    { row: 3, column: 2, rows: 1, width: 2 },
    { row: 1, column: 3, rows: 1, width: 2 },
    { row: 4, column: 3, rows: 2, width: 1 },
    undefined,
  ])
  const occupied = new Set()
  for (const cell of placement.filter(Boolean)) {
    assert(cell.column >= 1 && cell.column + cell.width - 1 <= tracks.desktop)
    for (let row = cell.row; row < cell.row + cell.rows; row++) {
      for (let column = cell.column; column < cell.column + cell.width; column++) {
        const key = row + ':' + column
        assert(!occupied.has(key), 'pinned cells must not overlap')
        occupied.add(key)
      }
    }
  }
})

test('grid pin rows, columns and heights are resolved independently on each screen', () => {
  const { DEFAULT_SPAN, planGrid } = load('src/modules/site/domain/builder-layout')
  const tracks = { desktop: 4, tablet: 3, mobile: 2 }
  const spans = [
    { desktop: 2, tablet: 1, mobile: 2, rows: 3, rowsT: 1, rowsM: 2,
      start: { desktop: { row: 2, column: 2 }, tablet: { row: 1, column: 3 }, mobile: { row: 4 } } },
    { ...DEFAULT_SPAN, start: { tablet: { row: 1, column: 3 } } },
    { ...DEFAULT_SPAN, start: { mobile: { column: 2 } } },
  ]
  assert.deepEqual(planGrid(spans, tracks, 'desktop'), [{ row: 2, column: 2, rows: 3, width: 2 }, undefined, undefined])
  assert.deepEqual(planGrid(spans, tracks, 'tablet'), [
    { row: 1, column: 3, rows: 1, width: 1 },
    { row: 2, column: 3, rows: 1, width: 1 },
    undefined,
  ])
  assert.deepEqual(planGrid(spans, tracks, 'mobile'), [
    { row: 4, column: 1, rows: 2, width: 2 },
    undefined,
    { row: 1, column: 2, rows: 1, width: 1 },
  ])
})

test('grid track widths survive validation in a column and its nested grid', () => {
  const { readLayout } = load('src/modules/site/domain/builder-layout')
  const trackLayout = {
    breakpoints: { basis: 'container', mobile: 390, tablet: 800 },
    dir: 'grid', tracks: { desktop: 3, tablet: 2, mobile: 2 },
    widths: { desktop: [375, 250, 375], tablet: [420, 580], mobile: [550, 450] },
  }
  const nestedLayout = {
    breakpoints: { basis: 'viewport', mobile: 490, tablet: 850 },
    dir: 'grid', tracks: { desktop: 2, tablet: 2, mobile: 1 },
    widths: { desktop: [300, 700], tablet: [650, 350] },
  }
  const widget = w('text', { html: '<p>Nested card</p>' })
  widget.containerId = 'grid-nested'
  const column = col([widget])
  column.layout = trackLayout
  column.containers = [{ id: 'grid-nested', layout: nestedLayout }]
  const design = validateBuilderDoc(doc([sec([column])]))
  const saved = design.sections[0].columns[0]
  assert.deepEqual(saved.layout, readLayout(trackLayout))
  assert.deepEqual(saved.layout.breakpoints, trackLayout.breakpoints)
  assert.deepEqual(saved.containers[0].layout.breakpoints, nestedLayout.breakpoints)
  assert.deepEqual(saved.layout.widths, trackLayout.widths)
  assert.deepEqual(saved.containers[0].layout, readLayout(nestedLayout))
  assert.deepEqual(saved.containers[0].layout.widths, nestedLayout.widths)
  assert.equal(saved.widgets[0].containerId, 'grid-nested')
  assert.deepEqual(validateBuilderDoc(JSON.parse(JSON.stringify(design))), design)
})

test('grid thresholds are ordered bounded integers for grids only, with no legacy document churn', () => {
  const { readLayout } = load('src/modules/site/domain/builder-layout')
  const grid = breakpoints => readLayout({ dir: 'grid', breakpoints }).breakpoints
  const limits = { basis: 'container', mobile: 240, tablet: 1920 }
  assert.deepEqual(grid(limits), limits)
  assert.equal(readLayout({ dir: 'row', breakpoints: limits }).breakpoints, undefined)
  for (const patch of [{ basis: 'viewport', mobile: 767, tablet: 1024 }, { basis: 'unknown' }, { mobile: 239 },
    { mobile: 1201 }, { tablet: 319 }, { tablet: 1921 }, { tablet: 520, mobile: 520 }, { mobile: 520, tablet: 460 },
    { mobile: '400' }, { tablet: '1024px){}' }, { mobile: 512.5 }, { tablet: Infinity }]) {
    assert.equal(grid({ ...limits, ...patch }), undefined)
  }
})

test('grid track widths reject unsafe values per device and omit equal defaults', () => {
  const { readLayout } = load('src/modules/site/domain/builder-layout')
  const { equalWidths } = load('src/modules/site/domain/builder-tracks')
  const layout = { dir: 'grid', tracks: { desktop: 3, tablet: 2, mobile: 2 } }
  const mobile = [520, 480]
  for (const invalid of [[500, 500], [400, 400, 199], [39, 460, 501], [333.5, 333, 333.5], ['333', 333, 334], [NaN, 500, 500]]) {
    assert.deepEqual(readLayout({ ...layout, widths: { desktop: invalid, tablet: equalWidths(2), mobile } }).widths, { mobile })
  }
  assert.equal(readLayout({ ...layout, widths: { desktop: equalWidths(3), tablet: equalWidths(2) } }).widths, undefined)
  assert.equal(readLayout({ ...layout, tracks: { ...layout.tracks, mobile: 1 }, widths: { mobile: [1000] } }).widths, undefined)
  assert.equal(readLayout({ ...layout, dir: 'row', widths: { mobile } }).widths, undefined)
})

test('grid track dividers resize only adjacent tracks and clamp to the minimum', () => {
  const { equalWidths, moveDivider } = load('src/modules/site/domain/builder-tracks')
  for (const count of [2, 3, 7, 12]) {
    const equal = equalWidths(count)
    assert.equal(equal.length, count)
    assert.equal(equal.reduce((sum, width) => sum + width, 0), 1000)
    assert.equal(Math.max(...equal) - Math.min(...equal) <= 1, true)
    assert(equal.every(width => Number.isInteger(width) && width >= 50))
  }
  const widths = [350, 200, 300, 150]
  assert.deepEqual(moveDivider(widths, 1, 80), [350, 280, 220, 150])
  assert.deepEqual(moveDivider(widths, 1, 1000), [350, 450, 50, 150])
  assert.deepEqual(moveDivider(widths, 1, -1000), [350, 50, 450, 150])
  assert.deepEqual(widths, [350, 200, 300, 150])
})

test('grid track numeric sizing keeps requested values with bounded redistribution', () => {
  const { setTrackWidth } = load('src/modules/site/domain/builder-tracks')
  const widths = [50, 400, 200, 350]
  for (const [index, raw, expected] of [[1, 450, 450], [0, 147, 147], [3, 49, 50], [2, 900, 850]]) {
    const result = setTrackWidth(widths, index, raw)
    assert.equal(result.length, widths.length)
    assert.equal(result[index], expected)
    assert.equal(result.reduce((sum, width) => sum + width, 0), 1000)
    assert(result.every(width => Number.isInteger(width) && width >= 50))
  }
  assert.deepEqual(setTrackWidth(widths, 2, 900), [50, 50, 850, 50])
  assert.deepEqual(widths, [50, 400, 200, 350])
})

test('feed layouts keep query, card and grid choices separate from presentation', () => {
  const {readFeedQuery}=load('src/modules/site/domain/builder')
  const {deckOptions}=load('src/modules/site/domain/builder-deck')
  const {linkQuery,editFeedField,resolveQuery}=load('src/modules/site/domain/builder-queries')
  const shared={paging:'server',filter:'both',limit:'6',paginationStyle:'numbers',columnsD:'4',alternateWidth:'wide',cardId:'t-card'}
  const slides={presentation:'slides',slidesD:'3',slidesT:'2',slidesM:'1',slidePager:'dots',slideStep:'2',
    slideLoop:'off',slideGap:'16',slideDuration:'600',slideEffect:'slide',swipe:'on'}
  for(const type of ['posts','products']){
    const [legacy,block,invalid]=doc([sec([col([w(type,shared),w(type,{...shared,...slides}),
      w(type,{presentation:'script',slidesD:'200',slideEffect:'raw'})])])]).sections[0].columns[0].widgets
    assert.equal(legacy.props.presentation,'grid')
    assert.equal(invalid.props.presentation,'grid')
    assert.deepEqual(deckOptions(invalid.props),deckOptions({}))
    assert.equal(block.props.presentation,'slides')
    assert.deepEqual(deckOptions(block.props),{desktop:3,tablet:2,mobile:1,pager:'dots',step:2,
      loop:false,gap:16,duration:600,effect:'slide',swipe:true})
    const query={id:'fq_'+'7'.repeat(24),name:'Cards',version:1,type,values:readFeedQuery(type,legacy.props,true)}
    assert.deepEqual(readFeedQuery(type,block.props,true),query.values)
    assert.equal(query.values.presentation,undefined)
    assert.equal(query.values.slidePager,undefined)
    const linked={...block,props:linkQuery(block,query)}
    linked.props=editFeedField(linked,'presentation','masonry')
    const packed=doc([sec([col([linked])])]).sections[0].columns[0].widgets[0]
    assert.equal(packed.props.presentation,'masonry')
    assert.equal(packed.props.alternateWidth,'wide')
    assert.deepEqual(readFeedQuery(type,packed.props,true),query.values)
    linked.props=editFeedField(linked,'presentation','grid')
    assert.equal(linked.props.queryOverrides,undefined)
    const updated=resolveQuery(linked,{...query,values:{...query.values,limit:'8'}})
    assert.deepEqual([updated.props.columnsD,updated.props.cardId,updated.props.alternateWidth,updated.props.limit,
      updated.props.presentation,updated.props.slidePager],['4','t-card','wide','8','grid','dots'])
  }
})

test('Journal author scope travels as a pair through presets, linked queries and older revisions', () => {
  const {readFeedQuery}=load('src/modules/site/domain/builder')
  const {readNamedQuery,linkQuery,editFeedField,resolveQuery,resetQueryOverrides}=load('src/modules/site/domain/builder-queries')
  const {applyFeedPreset}=load('src/app/admin/builder/feed-presets')
  const values=readFeedQuery('posts',{authors:'22,15,22',authorMode:'exclude'},true)
  assert.equal(values.authors,'15,22')
  assert.equal(readFeedQuery('products',values,true).authors,undefined)
  const named={id:'fq_'+'a'.repeat(24),name:'Writers',version:1,type:'posts',values}
  const query=readNamedQuery(named)
  const legacy={...values}
  delete legacy.authorMode
  delete legacy.authors
  assert.equal(readNamedQuery({...named,values:legacy}).values.authors,'')
  assert.equal(readNamedQuery({...named,values:{...legacy,authors:'4'}}),undefined)
  for(const authors of ['@missing','1,2,3,4,5,6','9,-1','0','34x','2147483648','1,',null,5]){
    assert.equal(readFeedQuery('posts',{authors}).authors,'@missing')
    assert.equal(readNamedQuery({...named,values:{...values,authors}}),undefined)
  }
  const block=w('posts',{})
  assert.equal(applyFeedPreset(block,{type:'posts',props:values}).authors,'15,22')
  block.props=linkQuery(block,query)
  block.props=editFeedField(block,'authors','@current')
  const changed={...query,values:{...values,authors:'19',authorMode:'include'}}
  const override=resolveQuery(block,changed)
  assert.deepEqual([override.props.authors,override.props.authorMode],['@current','exclude'])
  const restored=resetQueryOverrides(override,changed,'authors')
  assert.deepEqual([restored.authors,restored.authorMode,restored.queryOverrides],['19','include',undefined])
})

test('Editorial lists preserve order, validate all IDs and override the selected mode as one field', () => {
  const {readFeedQuery}=load('src/modules/site/domain/builder')
  const {readNamedQuery,linkQuery,editFeedField,resolveQuery,resetQueryOverrides}=load('src/modules/site/domain/builder-queries')
  const {applyFeedPreset}=load('src/app/admin/builder/feed-presets')
  const longest=Array.from({length:24},(_,i)=>2147483647-i).join(',')
  for(const type of ['posts','products']){
    const values=readFeedQuery(type,{entries:'7,2,7,5',entryMode:'manual'},true)
    assert.equal(values.entries,'7,2,5')
    assert.equal(readFeedQuery(type,{entries:longest}).entries,longest)
    const named={id:'fq_'+'f'.repeat(24),name:'Picks',version:1,type,values}
    const query=readNamedQuery(named)
    const legacy={...values}
    delete legacy.entries
    delete legacy.entryMode
    assert.equal(readNamedQuery({...named,values:legacy}).values.entries,'')
    assert.equal(readNamedQuery({...named,values:{...legacy,entries:'1'}}),undefined)
    for(const entries of [longest+',1',Array(25).fill(1).join(','),'1,0','2,-7','@current','8,','2147483648',null,1]){
      assert.equal(readFeedQuery(type,{entries}).entries,'@missing')
      assert.equal(readNamedQuery({...named,values:{...values,entries}}),undefined)
    }
    assert.equal(readFeedQuery(type,{entries:'3',entryMode:'bad'}).entries,'@missing')
    const widget=w(type,{limit:'6'})
    assert.equal(applyFeedPreset(widget,{type,props:values}).entries,'7,2,5')
    widget.props=linkQuery(widget,query)
    const changed={...query,values:{...values,entries:'1,5',entryMode:'include'}}
    widget.props=editFeedField(widget,'entryMode','exclude',resolveQuery(widget,changed))
    const local=resolveQuery(widget,query)
    assert.deepEqual([local.props.entries,local.props.entryMode],['1,5','exclude'])
    const restored=resetQueryOverrides(local,query,'entries')
    assert.deepEqual([restored.entries,restored.entryMode,restored.queryOverrides],['7,2,5','manual',undefined])
  }
})

test('Related feed rules belong to their source and earlier queries retain unrestricted scope', () => {
  const {readFeedQuery}=load('src/modules/site/domain/builder')
  const {readNamedQuery}=load('src/modules/site/domain/builder-queries')
  for(const [type,relationship] of [['posts','product'],['posts','shared'],['products','article']]){
    const values=readFeedQuery(type,{relationship},true)
    const named={id:'fq_'+'b'.repeat(24),type,name:'Related',version:1,values}
    assert.equal(readNamedQuery(named).values.relationship,relationship)
    const wrong={...values,relationship:type==='posts'?'article':'product'}
    assert.equal(readNamedQuery({...named,values:wrong}),undefined)
    delete values.relationship
    assert.equal(readNamedQuery(named).values.relationship,'none')
  }
})

test('Article tags stay paired across saved filters, old revisions and local overrides', () => {
  const {readFeedQuery}=load('src/modules/site/domain/builder')
  const {readNamedQuery,linkQuery,editFeedField,resolveQuery,resetQueryOverrides}=load('src/modules/site/domain/builder-queries')
  const {applyFeedPreset}=load('src/app/admin/builder/feed-presets')
  const values=readFeedQuery('posts',{tags:'12,7,12',tagMode:'all'},true)
  assert.equal(values.tags,'7,12')
  assert.equal(readFeedQuery('products',values,true).tags,undefined)
  const named={id:'fq_'+'c'.repeat(24),name:'Topics',version:1,type:'posts',values}
  const query=readNamedQuery(named)
  const legacy={...values}
  delete legacy.tags
  delete legacy.tagMode
  assert.equal(readNamedQuery({...named,values:legacy}).values.tags,'')
  assert.equal(readNamedQuery({...named,values:{...legacy,tags:'7'}}),undefined)
  for(const tags of ['@missing','1,2,3,4,5,6,7,8,9','1,0','-1','2147483648','1,','@section',null,5]){
    assert.equal(readFeedQuery('posts',{tags}).tags,'@missing')
    assert.equal(readNamedQuery({...named,values:{...values,tags}}),undefined)
  }
  assert.equal(readFeedQuery('posts',{tags:'7',tagMode:'bogus'}).tags,'@missing')
  const block=w('posts',{})
  assert.equal(applyFeedPreset(block,{type:'posts',props:values}).tags,'7,12')
  block.props=linkQuery(block,query)
  const changed={...query,values:{...values,tags:'@current',tagMode:'exclude'}}
  block.props=editFeedField(block,'tagMode','any',resolveQuery(block,changed))
  const override=resolveQuery(block,query)
  assert.deepEqual([override.props.tags,override.props.tagMode],['@current','any'])
  const restored=resetQueryOverrides(override,query,'tags')
  assert.deepEqual([restored.tags,restored.tagMode,restored.queryOverrides],['7,12','all',undefined])
})

test('progressive lists bound server windows, preserve offsets and keep navigation local to the widget', () => {
  const { gridWindow, MAX_APPEND_CARDS, appendsCards }=load('src/modules/site/domain/builder-grid')
  const { readFeedQuery }=load('src/modules/site/domain/builder')
  for(const size of [1,2,3,4,5,6,8,12]) for(const page of [1,2,4,5,6,7,17,9999,10000]){
    const w=gridWindow(page,size,true)
    assert(w.capacity<=MAX_APPEND_CARDS)
    assert.equal(w.offset+w.capacity,page*size)
    assert.equal(w.start+size,w.capacity)
    assert.equal(w.first,1+w.offset/size)
    assert.equal(w.boundary,w.capacity+size>MAX_APPEND_CARDS)
    assert.equal(gridWindow(page,size,false).capacity,size)
  }
  assert.deepEqual(gridWindow(Infinity,500,true),gridWindow(10000,12,true))
  for(const type of ['posts','products']) for(const paginationStyle of ['more','infinite']){
    const [block]=doc([sec([col([w(type,{paginationStyle})])])]).sections[0].columns[0].widgets
    assert.equal(block.props.paginationStyle,paginationStyle)
    assert(appendsCards(block.props.paginationStyle))
    assert.equal(readFeedQuery(type,block.props,true).paginationStyle,undefined)
  }
})

test('numbered navigation keeps a bounded window and never travels with a shared query', () => {
  const { gridPageNumbers } = load('src/modules/site/domain/builder-grid')
  const { readFeedQuery } = load('src/modules/site/domain/builder')
  assert.deepEqual(gridPageNumbers(1,0),[])
  assert.deepEqual(gridPageNumbers(4,7),[1,2,3,4,5,6,7])
  assert.deepEqual(gridPageNumbers(50,100),[1,'gap',49,50,51,'gap',100])
  for(const pages of [8,9,10,18,10000]) for(const page of [1,4,5,pages-4,pages-3,pages]){
    const choices=gridPageNumbers(page,pages)
    assert(choices.length<=7)
    assert.equal(choices[0],1)
    assert.equal(choices.at(-1),pages)
    assert.equal(choices.filter(n=>n===page).length,1)
    const numbers=choices.filter(Number.isInteger)
    assert(numbers.every((n,i)=>i===0||n>numbers[i-1]))
  }
  for(const type of ['posts','products']){
    const widgets = doc([sec([col([w(type,{paginationStyle:'numbers'}),w(type,{}),w(type,{paginationStyle:'invalid'})])])]).sections[0].columns[0].widgets
    assert.deepEqual(widgets.map(widget=>widget.props.paginationStyle),['numbers','arrows','arrows'])
    assert.equal(readFeedQuery(type,widgets[0].props,true).paginationStyle,undefined)
  }
})

test('grid navigation isolates instances and native route filters and clamps untrusted requests', () => {
  const {gridHeader,gridRequest,gridLocation,nativeFilterKeys,alternateCard}=load('src/modules/site/domain/builder-grid')
  assert.deepEqual([0,1,2,3,4,5,6].filter(index=>alternateCard(index,'3')),[0,3,6])
  assert.deepEqual([0,1,2].filter(index=>alternateCard(index,'first')),[0])
  const path=gridLocation('https://example.test/shop?category=coffee&mbg_other=2.0.#content','grid',{page:3,term:'مجله.اول',group:11})
  const url=new URL(path,'https://example.test')
  assert.equal(url.hash,'#content')
  const params=new URLSearchParams(gridHeader(url.searchParams))
  assert.equal(params.has('category'),false)
  assert.deepEqual(nativeFilterKeys(Object.fromEntries(url.searchParams)),['category'])
  assert.deepEqual(gridRequest(params,'grid','both'),{page:3,term:'مجله.اول',group:11,facets:true})
  assert.deepEqual(gridRequest(params,'grid','none'),{page:3,term:'',group:0,facets:false})
  assert.equal(gridRequest(params,'other','none').page,2)
  const hostile=new URLSearchParams('mbg_bad=99999.9999999999.x&mbg_x=1.0.%00&mbg_y=1.0.'+'a'.repeat(101))
  const clean=new URLSearchParams(gridHeader(hostile))
  assert.equal(clean.size,1)
  assert.deepEqual(gridRequest(clean,'bad','both'),{page:1,term:'x',group:0,facets:true})
  const groups = [2147483647,2147483646,2147483645,2147483644,2147483643]
  const term = 'ژ'.repeat(79)+'.'
  const route = new URL(gridLocation(url.href,'grid',{page:10000,groups,group:groups[0],term}),'https://example.test')
  const multi = new URLSearchParams(gridHeader(route.searchParams))
  assert.equal(route.searchParams.get('category'),'coffee')
  assert.equal(route.hash,'#content')
  assert.equal(gridRequest(multi,'other','none').page,2)
  assert.deepEqual(gridRequest(multi,'grid','both','all'),{page:10000,term,group:2147483643,facets:true,groups:[...groups].reverse()})
  assert.equal(gridRequest(multi,'grid','both','primary').group,0)
  assert.equal(gridRequest(multi,'grid','search','any').group,0)
  for(const group of ['1,2,3,4,5,6','-1','3,0','2,2147483648','2e5,1']){
    assert.deepEqual(gridRequest(new URLSearchParams('mbg_a=1.'+group+'.'),'a','both','any').groups,[])
  }
  assert.deepEqual(gridRequest(new URLSearchParams('mbg_a=1.7,2,7.'),'a','both','any').groups,[2,7])
})

test('hotspots share physical percentages, localized coordinates and edge bounds across sizes', () => {
  const { percentage, pinPosition, imagePosition, nudge } = load('src/modules/site/domain/builder-hotspots')
  assert.deepEqual(['۳۵٫۵','٢١','-12','120','','NaN',undefined,0].map(percentage), [35.5,21,0,100,50,50,50,50])
  const p = imagePosition({ left:8, top:24, width:400, height:200 },108,174)
  assert.deepEqual(p,{x:25,y:75})
  assert.deepEqual(imagePosition({ left:18, top:14, width:800, height:400 },218,314), p)
  assert.deepEqual(imagePosition({ left:8, top:24, width:400, height:200 },-1,400), {x:0,y:100})
  assert.equal(imagePosition({ left:8, top:24, width:0, height:20 },40,90),undefined)
  assert.deepEqual(nudge(p,'ArrowRight'),{x:26,y:75})
  assert.deepEqual(nudge(p,'ArrowUp',true),{x:25,y:70})
  assert.deepEqual(nudge({x:1,y:99},'ArrowLeft',true),{x:0,y:99})
  assert.deepEqual(pinPosition(p),{left:'clamp(22px, 25%, 100% - 22px)',top:'clamp(22px, 75%, 100% - 22px)'})
})

test('the editor and renderer share the image policy and 24 point limit without dropping metadata', () => {
  const { safeSrc } = load('src/modules/site/domain/builder')
  for (const raw of ['//example.org/file', 'javascript:1', 'data:image/gif;base64,aa', 'http://example.org/a', '/bad"']) assert.equal(safeSrc(raw),'')
  assert.equal(safeSrc('https://example.org/a.webp'),'https://example.org/a.webp')
  const rows = Array.from({length:24}, (_,i)=>({x:String(i),y:'۱۰',title:'جایگاه',textEn:'Note',href:'/journal'}))
  const build = list => validateBuilderDoc(doc([sec([col([w('hotspots',{src:'/images/network-earth.webp',items:JSON.stringify(list)})])])]))
  assert.deepEqual(JSON.parse(build(rows).sections[0].columns[0].widgets[0].props.items),rows)
  assert.throws(()=>build([...rows,rows[0]]),/Invalid items list/)
})

test('point presentation defaults are sparse, validate the icon set and project only the displayed label', () => {
  const { BOX_ICONS } = load('src/modules/site/domain/builder')
  const { markerFor } = load('src/modules/site/domain/builder-hotspots')
  const rows = [
    {x:'1',y:'0',title:'Plain'},
    {marker:'url',icon:'<svg onload=1>',detail:'right;display:none',activation:'hover;evil',title:'Forged'},
    {marker:'label',label:'  توضیح  ',labelEn:'Z'.repeat(30),detail:'top'},
    {marker:'icon',icon:'invalid',label:'inactive',detail:'auto'},
    {marker:'icon',icon:'star',detail:'right',activation:'hover'},
    {title:'Caption',activation:'hover'}, {title:'Manual',activation:'manual'},
  ]
  const design = validateBuilderDoc(doc([sec([col([w('hotspots',{src:'/images/network-earth.webp',items:JSON.stringify(rows)})])])]))
  const items=JSON.parse(design.sections[0].columns[0].widgets[0].props.items)
  assert.deepEqual(items[0],rows[0])
  assert.deepEqual(items[1],{title:'Forged'})
  assert.equal(markerFor(items[2],BOX_ICONS,true).label,'توضیح')
  assert.equal(markerFor(items[2],BOX_ICONS,false).label,'Z'.repeat(24))
  assert.deepEqual(markerFor(items[3],BOX_ICONS,true),{icon:'pin',label:undefined,detail:'auto'})
  assert.deepEqual(items[4],rows[4])
  assert.equal(markerFor(items[4],BOX_ICONS,true).activation,'hover')
  assert.equal(markerFor(items[5],BOX_ICONS,false).activation,'hover')
  assert.deepEqual(items[6],{title:'Manual'})
  assert.match(builderContentText(design,'fa'),/توضیح/)
  assert.doesNotMatch(builderContentText(design,'en'),/inactive|pin|star|display:none/)
  assert.deepEqual(validateBuilderDoc(design),design)
})

test('anchored point details respect physical sides, flip at edges and fall back when space runs out', () => {
  const {detailAnchor}=load('src/modules/site/domain/builder-hotspots')
  const map={width:900,height:500}, card={width:280,height:90}
  const pin={width:44,height:44,left:428,top:228}
  for (const side of ['top','bottom','left','right']) assert.equal(detailAnchor(side,map,pin,card).side,side)
  for(const left of [0,856]) for(const top of [0,456]){
    const edge={...pin,left,top}
    for(const side of ['auto','left','top','right','bottom']){
      const a=detailAnchor(side,map,edge,card)
      assert(a.left>=10 && a.top>=10 && a.left+card.width<=890 && a.top+card.height<=490)
      assert(a.left+card.width<=left || a.left>=left+44 || a.top+card.height<=top || a.top>=top+44)
    }
  }
  assert.equal(detailAnchor('top',{width:390,height:400},pin,card),undefined)
  assert.equal(detailAnchor('right',map,pin,{...card,height:520}),undefined)
  assert.equal(detailAnchor('auto',{width:520,height:100},{...pin,left:238,top:28},card),undefined)
})

test('per-panel advanced styles survive copies, moves, library reuse and detach with supported fields only', () => {
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabBlocks } = load('src/modules/site/domain/builder')
  const { duplicatePanelSection } = load('src/modules/site/domain/builder-tab-duplicate')
  const { standaloneTemplate, detachTabTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { tabBlockStyle } = load('src/modules/site/domain/builder-tab-style')
  const style = {fontSize:41,fontSizeT:32,fontSizeM:25,fontWeight:700,lineHeight:145,letterSpacing:3,
    color:'#345678',bg:'#ffbb00',bg2:'#ff4411',bgAngle:55,paddingM:{t:4,r:6,b:4,l:6},
    borderWidth:3,borderColor:'#998811',borderStyle:'dashed',shadow:'lg',surface:'mesh',
    textFx:'glow',hover:'lift',motion:'fade',loop:'float',timing:{trigger:'load',duration:750,delay:90,
      easing:'ease-out',byDevice:{mobile:{duration:300,delay:0}},disabledByEffect:{loop:['tablet']}}}
  const unsupported = {linkedStyle:'preset_card',customCss:'display:none',classes:['hidden'],hiddenT:true,
    sticky:'top',scrollFx:'blur',opacity:0,zIndex:10,pointer:'tilt'}
  assert.equal(tabBlockStyle({motion:'up',timing:{timeline:'section'}}).timing,undefined)
  assert.deepEqual(tabBlockStyle({motion:'up',timing:{timeline:'linked',sourceSection:'other',entry:[15,75]}}).timing,{entry:[15,75]})
  assert.equal(tabBlockStyle(unsupported),undefined)
  const widget = {...createWidget('heading'),id:'local-heading',adv:{...style,...unsupported}}
  const item = withTabBlocks({title:'Styled',tabColumns:'2',tabParent0:'panel-1:heading:local-heading:panel-2:'},
    [{columnId:'panel-1',widget}])
  const copy = duplicatePanelSection(item,1).next
  const blocks = tabBlocks(copy)
  assert.deepEqual(blocks.map(b=>b.widget.adv),[style,style])
  const css = advancedCss(blocks[0].widget.id,blocks[0].widget.adv,true)
  assert.match(css,/font-size: 25px/)
  assert.match(css,/prefers-reduced-motion/)
  assert.match(css,/data-br-reduce/)
  const saved = standaloneTemplate(copy)
  for (const section of saved.sections) assert.deepEqual(section.columns[1].widgets[0].adv,style)
  const local = detachTabTemplate({templateId:'saved',title:'Test'},saved)
  assert.deepEqual(tabBlocks(local).map(b=>b.widget.adv),[style,style])
  saved.sections[0].columns[1].widgets[0].adv.hiddenT=true
  assert.equal(detachTabTemplate({templateId:'saved'},saved),null)
})

test('per-panel library snapshots preserve visible geometry, order and style with independent ids', () => {
  const { standaloneTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { parseBuilderDoc } = load('src/modules/site/domain/builder')
  const block = (name,columnId) => ({columnId,widget:{...createWidget('heading'),id:'local-'+name,props:{text:name},style:{align:'center'}}})
  const base = {title:'Source',initial:'1',text:'Private fallback',
    tabSections:'[[2,1,[1000],"md","stack",0],[1,2,[612,388],"lg","reverse",20,"light","center","#dceffa"]]',
    tabParent0:'panel-1:heading:local-b:panel-2:',tabFlow0:'panel-2',tabLayout0:'{"dir":"grid","tracks":{"desktop":2,"tablet":2,"mobile":1}}',
    tabRank0:'local-b',tabRank1:'local-c'}
  const item = withTabBlocks(base,[block('a','row-2-1'),block('b','panel-1'),block('c','panel-2')])
  const before = structuredClone(item)
  const saved = parseBuilderDoc(JSON.parse(JSON.stringify(standaloneTemplate(item))), 'submission')
  const [first,second] = saved.sections
  assert.equal(first.columns[0].widgets[0].props.text,'a')
  assert.deepEqual(second.columns.map(c=>c.width),[61.2,38.8])
  assert.equal(second.style.reverseM,true)
  assert.equal(second.style.bg,'#dceffa')
  assert.equal(second.columns[1].layout.tracks.mobile,1)
  assert.equal(second.columns[1].widgets[0].style.align,'center')
  assert.deepEqual(second.columns.map(c=>c.widgets.map(w=>w.props.text)),[[],['b','c']])
  assert.doesNotMatch(JSON.stringify(saved),/local-b|blank-panel|Private fallback|tabSections/)
  assert.notEqual(standaloneTemplate(item).sections[0].id,first.id)
  const { detachTabTemplate } = load('src/modules/site/domain/builder-tab-library')
  const linked = {title:'Second page',text:'Fallback',templateId:'saved',initial:'1',
    tabCopy0:'heading:'+first.columns[0].widgets[0].id+':text:Customized'}
  const original = structuredClone(saved)
  const detached = detachTabTemplate(linked,saved)
  assert.ok(detached)
  assert.equal(detached.templateId,undefined)
  assert.equal(detached.initial,'1')
  assert.equal(detached.text,'Fallback')
  assert.equal(detached.title,'Second page')
  const restored = standaloneTemplate(detached)
  assert.equal(restored.sections[0].columns[0].widgets[0].props.text,'Customized')
  assert.deepEqual(restored.sections[1].columns.map(c=>c.width),[61.2,38.8])
  assert.deepEqual(restored.sections[1].columns[1].layout,second.columns[1].layout)
  assert.deepEqual(saved,original)
  for (const patch of [{anchor:'jump'},{display:{audience:'guest'}},{adv:{fontSize:28}}]) {
    const guarded = structuredClone(saved)
    Object.assign(guarded.sections[0],patch)
    assert.equal(detachTabTemplate(linked,guarded),null)
  }
  const large = structuredClone(saved)
  large.sections[0].columns[0].widgets.push(...Array.from({length:6},()=>createWidget('heading')))
  assert.equal(detachTabTemplate(linked,large),null)
  assert.equal(detachTabTemplate(linked,{...saved,mode:'code'}),null)
  assert.deepEqual(item,before)
  for (const bad of [base,{...item,templateId:'already-linked'},{...item,tabBlock0p0:'broken'}]) {
    assert.throws(()=>standaloneTemplate(bad))
  }
})

test('per-panel library copies preserve native counters, progress and countdown props', () => {
  const { standaloneTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const native = (type, props) => ({ columnId: 'panel-1', widget: { ...createWidget(type), id: 'local-' + type, props } })
  const item = withTabBlocks({ title: 'Native widgets', initial: '1', tabColumns: '1' }, [
    native('counters', { items: JSON.stringify([{ value: '1200', suffix: '+', label: 'مشتری' }]) }),
    native('progress', { items: JSON.stringify([{ value: '75', label: 'پشتیبانی' }]) }),
    native('countdown', { until: '2099-03-20T20:00:00+03:30', title: 'تا شروع', done: 'شروع شد!', expiry:'button', label:'ورود', href:'/blog' }),
  ])
  const copy = standaloneTemplate(item)
  const widgets = copy.sections.flatMap(section => section.columns.flatMap(column => column.widgets))
  assert.deepEqual(widgets.map(widget => widget.type), ['counters', 'progress', 'countdown'])
  assert.equal(JSON.parse(widgets[0].props.items)[0].value, '1200')
  assert.equal(JSON.parse(widgets[1].props.items)[0].value, '75')
  assert.equal(widgets[2].props.until, '2099-03-20T20:00:00+03:30')
  assert.equal(widgets[2].props.href, '/blog')
  const { detachTabTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { tabBlocks } = load('src/modules/site/domain/builder')
  const detached = tabBlocks(detachTabTemplate({title:'Again', templateId:'source'},copy))
  assert.deepEqual(detached[2].widget.props, widgets[2].props)
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const publication = props => builderPublicationHtml(doc([sec([col([w('countdown',{...widgets[2].props,...props})])])]),{},new Map())
  assert.match(publication({}),/href="\/blog"/)
  for (const patch of [{expiry:'hide'},{expiry:'message'},{label:''},{until:''}]) {
    assert.doesNotMatch(publication(patch),/href=/)
  }
  const local = props => tabBlocks(withTabBlocks({title:'Action',tabColumns:'1'},[native('countdown',props)]))[0].widget.props
  const legacy = {until:'2031-08-01T20:30',title:'',titleEn:'',done:'',doneEn:''}
  assert.deepEqual(local(legacy),legacy)
  assert.equal(local({ expiry:'unexpected' }).expiry,'message')
  assert.equal(local({ expiry:'hide',href:'unfinished' }).href,'')
  for (const href of ['javascript:void(0)','//invalid','https://user:pass@example.invalid/','/'+ 'a'.repeat(600)]) {
    assert.throws(()=>local({expiry:'button',href}),/Invalid URL/)
    assert.throws(()=>validateBuilderDoc(doc([sec([col([w('countdown',{expiry:'button',href})])])])),/Invalid URL/)
  }
  assert.notEqual(widgets[0].id, 'local-counters')
})

test('per-panel duplicate snapshots displayed order, custom flows and content without sharing references', () => {
  const { duplicatePanelSection } = load('src/modules/site/domain/builder-tab-duplicate')
  const { withTabBlocks, removePanelSection, resizeTabCanvas } = load('src/modules/site/domain/builder-tab-blocks')
  const { addPanelSection } = load('src/modules/site/domain/builder-tab-canvas')
  const { tabRows, tabResolver } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const block = (name,columnId='panel-1') => ({columnId,widget:{...createWidget('heading'),id:'local-'+name,props:{text:name}}})
  const base = {title:'Copy',tabSections:'[[1,2,[600,400],"lg","reverse",20,"light","center","#dceffa"],[2,1,[1000],"md","stack",0]]',
    tabParent0:'panel-1:heading:local-b:panel-2:',tabFlow0:'panel-2',tabLayout0:'{"dir":"grid","tracks":{"desktop":2,"tablet":2,"mobile":1}}',
    tabRank0:'local-b',tabRank1:'local-c'}
  const original = withTabBlocks(base,[block('a'),block('b'),block('c','panel-2'),block('1','row-2-1')])
  const before = structuredClone(original)
  const result = duplicatePanelSection(original,1)
  const parse = entry => {
    const page = doc([sec([col([w('tabs',{items:JSON.stringify([entry])})])])])
    const [row] = tabRows(page.sections[0].columns[0].widgets[0].props.items)
    return projectTab(tabResolver(null)(row.designKey,0),row).sections
  }
  const content = section => section.columns.map(c=>c.widgets.map(w=>w.props.text))
  const [a,b,c] = parse(result.next)
  assert.equal(result.row,3)
  assert.deepEqual(content(a),[['a'],['b','c']])
  assert.deepEqual(content(b),content(a))
  assert.deepEqual(content(c),[['1']])
  assert.deepEqual(b.style,a.style)
  assert.deepEqual(b.columns[1].layout,a.columns[1].layout)
  assert.equal(result.firstBlock,b.columns[0].widgets[0].id)
  const ids = [a,b,c].flatMap(section=>section.columns.flatMap(col=>col.widgets.map(w=>w.id)))
  assert.equal(new Set(ids).size,7)
  assert.deepEqual(content(parse(removePanelSection(result.next,1))[0]).flat().sort(),['a','a','b','b','c','c'])
  assert.equal(duplicatePanelSection(result.next,3),'blocks')
  assert.equal(duplicatePanelSection(original,1,1),'size')
  let full = original
  for(let i=3;i<=8;i++) full=addPanelSection(full)
  assert.equal(duplicatePanelSection(full,1),'rows')
  const limits=resizeTabCanvas(resizeTabCanvas(original,4,1),4,2)
  for(let i=0;i<8;i++){
    limits['tabFlow'+i]=(i<4?'panel-':'row-2-')+(1+i%4)
    limits['tabLayout'+i]='{"dir":"row"}'
  }
  assert.equal(duplicatePanelSection(limits,1),'flows')
  assert.equal(duplicatePanelSection({...original,tabBlock0p0:'bad'},1),'invalid')
  assert.deepEqual(original,before)
})

test('per-panel explicit cross-section moves survive template reload and respect section identity and visibility', () => {
  const { tabParentTargets, withTabParents, tabParents, projectTabParents } = load('src/modules/site/domain/builder-tab-parents')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const source = registry => registry.BUNDLED_TEMPLATES.find(t=>t.id==='hero-center-stats').doc
  const a=source(load('src/modules/site/domain/builder-templates'))
  const b=source(require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-templates'))
  const first=tabParentTargets(a,true)[0]
  const target=first.options.find(o=>o.section===2).value
  const base={title:'Entry',templateId:'hero-center-stats'}
  const entry=withTabParents(base,new Map([[first.key,target]]))
  const page=doc([sec([col([w('tabs',{items:JSON.stringify([entry,base])})])])])
  const [one,two]=tabRows(page.sections[0].columns[0].widgets[0].props.items)
  assert.equal(one.parents.get(first.key),target)
  const moved=projectTab(b,one)
  assert.equal(moved.sections[1].columns[0].widgets.at(-1).id,first.widget.id)
  assert(!moved.sections[0].columns[0].widgets.some(w=>w.id===first.widget.id))
  assert.deepEqual(projectTab(b,two),a)
  assert.equal(tabParents({...entry,templateId:'',tabColumns:'2'}).size,0)
  assert.equal(projectTabParents(b,one.parents),b)
  const hidden=structuredClone(b)
  hidden.sections[1].display={audience:'members'}
  const guest=visibleDesign(hidden,'fa',{},Date.now(),undefined,'guest')
  assert.deepEqual(projectTab(guest,one),guest)
  for(const index of [0,1]) for(const change of [
    section=>section.id='changed',
    section=>section.display={audience:'members'},
    section=>section.style.hideOn='mobile',
    section=>section.adv={hiddenT:true},
    section=>section.adv={widthVisibility:{mode:'only',ranges:[{min:400,max:600}]}},
    section=>section.columns[0].display={audience:'guests'},
    section=>section.columns.push(col([w('surface-content',{})])),
  ]){
    const guarded=structuredClone(b)
    change(guarded.sections[index])
    assert.deepEqual(projectTab(guarded,one),guarded)
    assert(!tabParentTargets(guarded,true).some(f=>f.options.some(o=>o.value===target)))
  }
  const grouped=structuredClone(b)
  const column=grouped.sections[1].columns[0]
  column.containers=[{id:'nested',name:'Group'}]
  column.widgets[0].containerId='nested'
  const nested=projectTabParents(grouped,new Map([[first.key,target+'nested']]),true)
  assert.equal(nested.sections[1].columns[0].widgets.find(w=>w.id===first.widget.id).containerId,'nested')
  const full=structuredClone(b)
  while(full.sections[1].columns[0].widgets.length<12) full.sections[1].columns[0].widgets.push(w('heading',{}))
  assert.deepEqual(projectTab(full,one),full)
})

test('per-panel rows keep independent geometry, stable addresses and all local blocks across moves and removal', () => {
  const { withTabBlocks, resizeTabCanvas, removePanelSection, movePanelBlock } = load('src/modules/site/domain/builder-tab-blocks')
  const { addPanelSection, movePanelSection, tabCanvas } = load('src/modules/site/domain/builder-tab-canvas')
  const { tabRows, tabResolver } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const base = {title:'Two rows',tabColumns:'2',tabWidths:'650,350',tabMobile:'reverse',tabFlow0:'panel-2',
    tabLayout0:'{"dir":"row"}',tabParent0:'panel-1:heading:local-a:panel-2:'}
  const second = resizeTabCanvas(addPanelSection(base),3,2)
  const rows = tabCanvas(second)
  assert.deepEqual(rows.map(r=>r.id),[1,2])
  const block = (columnId,text) => ({columnId,widget:{...createWidget('heading'),id:'local-'+text,props:{text}}})
  const item = withTabBlocks(second,[block('panel-1','a'),block('row-2-3','b')])
  const reordered = movePanelSection(item,2,-1)
  const toPage = entry => doc([sec([col([w('tabs',{items:JSON.stringify([entry])})])])])
  const parse = entry => tabRows(toPage(entry).sections[0].columns[0].widgets[0].props.items)[0]
  const resolve = tabResolver(null)
  const show = entry => {
    const parsed = parse(entry)
    return projectTab(resolve(parsed.designKey,0),parsed).sections
  }
  const layout = entry => show(entry).map(r=>r.columns.map(c=>c.widgets.map(w=>w.props.text).join('')))
  assert.deepEqual(layout(reordered),[['','','b'],['','a']])
  assert.deepEqual(show(reordered)[1].columns.map(c=>c.width),[65,35])
  assert.equal(show(reordered)[1].columns[1].layout.dir,'row')
  assert.equal(show(reordered)[1].style.reverseM,true)
  const small = resizeTabCanvas(reordered,1,2)
  assert.deepEqual(layout(small),[['b'],['','a']])
  const moved = movePanelBlock(small,'local-a','row-2-1')
  assert.equal(moved.tabParent0,undefined)
  assert.deepEqual(layout(moved),[['ab'],['','']])
  assert.equal(movePanelBlock(moved,'local-a','row-8-1'),moved)
  const only = removePanelSection(moved,2)
  assert.equal(only.tabSections,undefined)
  assert.equal(only.tabWidths,'650,350')
  assert.deepEqual(layout(only),[['ab','']])
  const remaining = removePanelSection(item,1)
  assert.deepEqual(layout(remaining),[['a','','b']])
  assert.equal(remaining.tabFlow0,undefined)
  assert.deepEqual(layout(addPanelSection(remaining)),[['a','','b'],['']])
  assert.deepEqual(layout(item),[['','a'],['','','b']])
  const padded = {...item,tabSections:JSON.stringify([[1,2,[500,500],'sm','keep',24],[2,3,[],'lg','stack',0]])}
  assert.equal(show(padded)[0].style.paddingY,24)
  assert.equal(show(padded)[0].style.stackM,'keep')
  const rich = {...item,tabSections:JSON.stringify([[1,2,[500,500],'sm','keep',24,'dark','center','#183455'],[2,3,[],'lg','stack',0,'bad','no','url(x)']])}
  const [styled,safe] = show(rich)
  assert.deepEqual([styled.style.bg,styled.style.tone,styled.style.valign],['#183455','dark','center'])
  assert.deepEqual([safe.style.bg,safe.style.tone,safe.style.valign],['','none','start'])
  const max = {...item,tabSections:JSON.stringify(Array.from({length:8},(_,i)=>[i+1,4,[250,250,250,250],'none','reverse',96,'accent','stretch','#183455']))}
  assert.equal(show(max).length,8)
  assert.equal(show(max)[7].style.bg,'#183455')
  assert.equal(show(item)[0].style.paddingY,0)
  assert.equal(show(item)[0].style.stackM,'stack')
  let full = item
  for(let i=3;i<=8;i++) full=resizeTabCanvas(addPanelSection(full),4,i)
  assert.equal(addPanelSection(full),full)
  assert.equal(show(full).length,8)
  const limit = doc(Array.from({length:2},()=>sec(Array.from({length:4},()=>col(
    Array.from({length:8},()=>w('tabs',{items:JSON.stringify([full,full])})),
  )))))
  assert.equal(tabResolver(null,new Set(),limit)(parse(full).designKey,0),undefined)
  for(const bad of ['[]','[[1,4]]','[[1,1,[],0,0,0],[1,1,[],0,0,0]]','[[9,1,[],0,0,0]]','[[1,5,[],0,0,0]]']) {
    assert.throws(()=>toPage({...item,tabSections:bad}),/panel rows/i)
  }
})

test('per-panel blank layouts work without a library and retain placed blocks on resize', () => {
  const { withTabBlocks, resizeTabCanvas } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabRows, tabResolver, linkedTemplates } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const { portableDesign } = load('src/modules/site/domain/builder-design-file')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const clean = row => validateBuilderDoc(doc([sec([col([w('tabs',{items:JSON.stringify([row])})])])]))
  const widget = page => page.sections[0].columns[0].widgets[0]
  const parse = page => tabRows(widget(page).props.items)[0]
  const base = {title:'Entry',text:'Fallback',tabColumns:'3',tabWidths:'250,350,400',tabGap:'lg',tabMobile:'reverse'}
  const block = (type,props,columnId='panel-3') => ({columnId,widget:{...createWidget(type),id:'local-'+type,props}})
  const item = withTabBlocks({...base,tabParent0:'panel-3:heading:local-heading:panel-1:',
    tabFlow0:'panel-3',tabLayout0:'{"dir":"row"}',tabRank0:'local-button',tabRank1:'local-heading'},[
    block('heading',{text:'Unique heading'}),block('button',{label:'Next',href:'/more'}),
  ])
  const page = clean(item), row = parse(page)
  const resolve = tabResolver(null,new Set(),page)
  const shell = resolve(row.designKey,0)
  assert.deepEqual(linkedTemplates(widget(page)),[])
  assert.equal(resolve(row.designKey,3),undefined)
  assert.equal(parse(clean(base)).designKey,'')
  assert.match(builderContentText(clean(base),'fa',new Map()),/Fallback/)
  assert.match(builderContentText(page,'fa',new Map()),/Unique heading/)
  assert.doesNotMatch(builderContentText(page,'fa',new Map()),/Fallback/)
  assert.match(builderPublicationHtml(page,{},new Map()),/href="\/more"/)
  const section = projectTab(shell,row).sections[0]
  assert.deepEqual(section.columns.map(c=>c.width),[25,35,40])
  assert.equal(section.style.gap,'lg')
  assert.equal(section.style.reverseM,true)
  assert.equal(section.columns[2].layout.dir,'row')
  assert.equal(shell.sections[0].columns[0].widgets.length,0)
  const smaller = resizeTabCanvas(item,2)
  assert.equal(smaller.tabFlow0,undefined)
  const reduced = parse(clean(smaller))
  const shown = projectTab(resolve(reduced.designKey,0),reduced).sections[0]
  assert.deepEqual(shown.columns.map(c=>c.widgets.map(w=>w.type)),[['heading'],['button']])
  assert.deepEqual(shown.columns.map(c=>c.width),[50,50])
  const one = parse(clean(resizeTabCanvas(smaller,1)))
  assert.deepEqual(projectTab(resolve(one.designKey,0),one).sections[0].columns[0].widgets.map(w=>w.type),['button','heading'])
  assert.equal(parse(clean({...item,templateId:'shared'})).canvas,undefined)
  assert.equal(parse(clean({...item,tabColumns:'5'})).blocks.length,0)
  assert.throws(()=>clean({...item,tabColumns:'1'}),/column/i)
  assert.deepEqual(parse(clean({...item,tabWidths:'5,5,990'})).canvas[0].widths,[334,333,333])
  assert(portableDesign({kind:'design',fragment:page}))
  const dormant = (entry) => ({kind:'design',fragment:clean(withTabBlocks({...base,title:''},[entry]))})
  assert(portableDesign(dormant(block('image',{src:'/file.png'}))))
  assert(!portableDesign(dormant(block('text',{html:'<iframe src="/"></iframe>'}))))
  const heavy = doc(Array.from({length:2},()=>sec(Array.from({length:4},()=>col(
    Array.from({length:12},()=>w('tabs',{items:JSON.stringify(Array(4).fill(item))})),
  )))))
  assert.equal(tabResolver(null,new Set(),heavy)(row.designKey,0),undefined)
})

test('per-panel insertions keep native content, styles, order, movement and publication isolated', () => {
  const { TAB_BLOCK_TYPES, withTabBlocks, removeTabBlock, insertTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const left = col([w('heading',{text:'Left'})]), right = col([w('heading',{text:'Right'})])
  const shared = validateBuilderDoc(doc([sec([left,right])])), before = structuredClone(shared)
  const library = new Map([['shared',shared]])
  const base = {title:'Entry',templateId:'shared'}
  const local = (type,props={}) => ({columnId:left.id,widget:{...createWidget(type),id:'local-'+type,props}})
  const clean = rows => validateBuilderDoc(doc([sec([col([w('tabs',{items:JSON.stringify(rows)})])])]))
  const parse = design => tabRows(design.sections[0].columns[0].widgets[0].props.items)
  for (const type of TAB_BLOCK_TYPES) {
    const entry = local(type,createWidget(type).props)
    const [row] = parse(clean([withTabBlocks(base,[entry])]))
    assert.equal(row.blocks[0].widget.type,type)
  }
  const title = local('heading',{text:'Inserted',level:'h3',textSource:'title',js:'bad'})
  title.widget.style = {width:42,tone:'accent',color:'red;position:fixed'}
  const body = local('text',{html:'<p>'+('توضیح 🟦 '.repeat(320))+'End</p>'})
  const image = local('image',{src:'/local.png',alt:'New picture',href:'/image'})
  const button = local('button',{label:'Details',href:'/entry'})
  const custom = withTabBlocks({...base,tabParent0:left.id+':heading:local-heading:'+right.id+':',
    tabRank0:'local-heading',tabRank1:right.widgets[0].id},[title,body,image,button])
  assert(Object.values(custom).every(v=>v.length<=600))
  const design = clean([custom,base])
  const [row,sibling] = parse(design)
  const [a,b] = projectTab(shared,row).sections[0].columns
  assert.equal(a.widgets[1].props.html,body.widget.props.html)
  assert.equal(b.widgets[0].props.text,'Inserted')
  assert.equal(b.widgets[0].props.textSource,undefined)
  assert.equal(b.widgets[0].props.js,undefined)
  assert.equal(b.widgets[0].style.width,42)
  assert.equal(b.widgets[0].style.color,'')
  assert.equal(projectTab(shared,sibling),shared)
  const html = builderPublicationHtml(design,{},library)
  assert.match(html,/href="\/entry"/)
  assert.match(html,/src="\/local.png" alt="New picture"/)
  const short = clean([withTabBlocks(base,[title]),base])
  assert.equal(builderContentText(short,'fa',library).split('Inserted').length,2)
  const removed = removeTabBlock(custom,row.blocks,title.widget.id)
  assert.equal(removed.tabParent0,undefined)
  assert.equal(removed.tabRank0,right.widgets[0].id)
  assert.equal(parse(clean([removed]))[0].blocks.length,3)
  const full = col(Array.from({length:12},()=>w('heading',{})))
  full.id = left.id
  assert.equal(insertTabBlocks(doc([sec([full])]),row.blocks).sections[0].columns[0].widgets.length,12)
  assert.deepEqual(insertTabBlocks(shared,[{...title,columnId:'removed'}]),shared)
  assert.equal(insertTabBlocks(insertTabBlocks(shared,[title]),[title]).sections[0].columns[0].widgets.length,2)
  assert.deepEqual(shared,before)
})

test('per-panel insertions reject active code, invalid links, malformed records and duplicate identities', () => {
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const base = {templateId:'shared',title:'Entry'}
  const local = (type,props) => ({columnId:'column',widget:{id:'local-block',type,props}})
  const bad = [
    [local('html',{advanced:'1',js:'alert(1)'})], [local('template',{templateId:'nested'})],
    [local('tabs',{items:'[]'})], [local('post-title',{})], [local('button',{href:'javascript:bad'})],
    [local('image',{src:'//example.org/img'})], [local('button',{href:'https://name:pw@example.org'})],
    [local('heading',{}),local('heading',{})],
  ]
  for (const row of [...bad.map(b=>withTabBlocks(base,b)),{...base,tabBlock0p0:'{'}]) {
    const items=JSON.stringify([row])
    assert.throws(()=>validateBuilderDoc(doc([sec([col([w('tabs',{items})])])])))
    assert.equal(tabRows(items)[0].blocks.length,0)
  }
  assert.throws(()=>withTabBlocks(base,Array(9).fill(local('heading',{}))))
  assert.throws(()=>withTabBlocks(base,[local('text',{html:'x'.repeat(12000)})]))
})

test('per-panel transfers keep responsive and guest visibility, spans and references in their own section', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const { tabParentTargets, withTabParents, projectTabParents } = load('src/modules/site/domain/builder-tab-parents')
  const { withTabOrder } = load('src/modules/site/domain/builder-tab-layout')
  const heading = text => w('heading',{text})
  const first = heading('First'), last = heading('Last'), anchor = heading('Anchor')
  first.span = {desktop:3, tablet:2, mobile:1, rows:2}
  first.containerId = anchor.containerId = 'group'
  const left = col([first,last]), right = col([anchor]), outside = col([heading('Elsewhere')])
  left.containers = right.containers = [{id:'group',name:'Group'}]
  const shared = validateBuilderDoc(doc([sec([left,right]),sec([outside])]))
  const before = structuredClone(shared)
  const [field] = tabParentTargets(shared)
  const key = field.key, target = right.id+':group'
  assert.deepEqual(field.options.map(o=>o.value),['','group',right.id+':',target])
  const base = {title:'Panel',templateId:'design'}
  const custom = withTabOrder(withTabParents(base,new Map([[key,target]])),[first.id,anchor.id])
  const rows = [custom,base]
  const design = validateBuilderDoc(doc([sec([col([w('tabs',{items:JSON.stringify(rows)})])])]))
  const [moved,unchanged] = tabRows(design.sections[0].columns[0].widgets[0].props.items)
  const [a,b] = projectTab(shared,moved).sections[0].columns
  assert.deepEqual(a.widgets.map(w=>w.id),[last.id])
  assert.equal(a.containers,undefined)
  assert.deepEqual(b.widgets.map(w=>w.id),[first.id,anchor.id])
  assert.equal(b.widgets[0].containerId,'group')
  assert.deepEqual(b.widgets[0].span,first.span)
  assert.equal(projectTab(shared,unchanged),shared)
  assert.match(builderContentText(design,'fa',new Map([['design',shared]])),/Last.*First.*Anchor.*Elsewhere.*First.*Last.*Anchor/)
  const root = projectTabParents(shared,new Map([[key,right.id+':']]))
  assert.equal(root.sections[0].columns[1].widgets.at(-1).containerId,undefined)
  for (const invalid of [outside.id+':',right.id+':gone','deleted:group']) {
    assert.deepEqual(projectTabParents(shared,new Map([[key,invalid]])),shared)
  }
  for (const side of [0,1]) {
    const conditional = structuredClone(shared)
    conditional.sections[0].columns[side].display = {audience:'members'}
    const guest = visibleDesign(conditional,'fa',{},Date.now(),undefined,'guest')
    assert.deepEqual(projectTab(guest,moved),guest)
    const text = builderContentText(design,'fa',new Map([['design',conditional]]))
    if (side) { assert.match(text,/First.*Last/); assert.doesNotMatch(text,/Anchor/) }
    else { assert.match(text,/Anchor/); assert.doesNotMatch(text,/First|Last/) }
    for (const guard of [{adv:{hiddenT:true}},{adv:{widthVisibility:{mode:'only',ranges:[{min:450,max:720}]}}}]) {
      const bounded = structuredClone(shared)
      Object.assign(bounded.sections[0].columns[side],guard)
      assert(!tabParentTargets(bounded)[0].options.some(o=>o.value===target))
      assert.deepEqual(projectTabParents(bounded,moved.parents),bounded)
    }
  }
  const protectedDoc = structuredClone(shared)
  protectedDoc.sections[0].columns[1].widgets.push(w('surface-content',{}))
  assert.deepEqual(projectTabParents(protectedDoc,moved.parents),protectedDoc)
  assert.deepEqual(shared,before)
})

test('per-panel full columns allow swaps and reject cascading overflow without dropping a block', () => {
  const { tabParentTargets, projectTabParents } = load('src/modules/site/domain/builder-tab-parents')
  const full = name => col(Array.from({length:12},(_,i)=>w('heading',{text:name+i})))
  const shared = validateBuilderDoc(doc([sec([full('A'), full('B'), full('C')])]))
  const [a,b,c] = shared.sections[0].columns
  const fields = tabParentTargets(shared)
  const next = [[fields[0].key,b.id+':'],[fields[12].key,c.id+':']]
  assert.deepEqual(projectTabParents(shared,new Map(next)),shared)
  const cycle = projectTabParents(shared,new Map([...next,[fields[24].key,a.id+':']]))
  const cols = cycle.sections[0].columns
  assert.deepEqual(cols.map(c=>c.widgets.at(-1).props.text),['C0','A0','B0'])
  assert.deepEqual(cols.map(c=>c.widgets.length),[12,12,12])
  assert.equal(new Set(cols.flatMap(c=>c.widgets.map(w=>w.id))).size,36)
})

test('per-panel group moves respect column identity, visibility and pins before local ordering', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const { tabParentTargets, tabParents, withTabParents, projectTabParents } = load('src/modules/site/domain/builder-tab-parents')
  const { tabGroups, withTabOrder } = load('src/modules/site/domain/builder-tab-layout')
  const { assignContainer } = load('src/app/admin/builder/container-edits')
  const heading = text => w('heading', { text })
  const left = heading('Left'), right = heading('Right'), hidden = heading('Private'), pinned = heading('Pinned')
  left.containerId = 'one'
  right.containerId = 'two'
  hidden.display = { audience:'members' }
  pinned.span = { desktop:1, tablet:1, mobile:1, rows:1, start:{ desktop:{ column:2 } } }
  const source = col([left,right,hidden,pinned])
  source.containers = [{ id:'one' },{ id:'two' }]
  const other = col([{ ...heading('Sibling'), containerId:'two' }])
  other.containers = [{ id:'two' }]
  const shared = validateBuilderDoc(doc([sec([source,other])]))
  const before = structuredClone(shared)
  const [a,b,c] = tabParentTargets(shared)
  const base = { title:'Local', templateId:'shared' }
  const custom = withTabParents(base,new Map([[a.key,'two'],[c.key,'two'],
    [source.id+':heading:'+pinned.id,'two'],[other.id+':heading:'+left.id,'two']]))
  const line = column => column.widgets.map(w => [w.props.text, w.containerId])
  const ordinary = assignContainer(shared.sections[0].columns[0],left.id,'two')
  assert.deepEqual(ordinary.containers.map(g => g.id),['two'])
  assert.equal(assignContainer(ordinary,left.id,'missing'),ordinary)
  const swap = projectTabParents(shared,new Map([[a.key,'two'],[b.key,'one']]))
  assert.deepEqual(swap.sections[0].columns[0].containers.map(g => g.id),['one','two'])
  assert.equal(swap.sections[0].columns[0].widgets.find(w => w.id === left.id).containerId,'two')
  assert.equal(swap.sections[0].columns[0].widgets.find(w => w.id === right.id).containerId,'one')
  const ungroup = withTabParents(base,new Map([[b.key,'']]))
  assert.equal(tabParents(ungroup).get(b.key),'')
  assert.equal(projectTabParents(shared,tabParents(ungroup)).sections[0].columns[0].widgets[1].containerId,undefined)
  assert.deepEqual(projectTabParents(shared,new Map([[a.key,'deleted']])),shared)
  assert.equal(tabParents({ ...custom,templateId:'' }).size,0)
  assert.deepEqual(withTabParents(custom,new Map()),base)
  const raw = { ...custom, tabParent4:'x:post-title:z:two', tabParent5:'x:heading:y:<bad>', tabParent6:a.key+':one' }
  const local = withTabOrder(raw,[hidden.id,left.id,right.id])
  const guest = visibleDesign(shared,'fa',{},Date.now(),undefined,'guest')
  for (const presentation of ['tabs','accordion','slides']) {
    const design = validateBuilderDoc(doc([sec([col([w('tabs',{presentation,items:JSON.stringify([local,base])})])])]))
    const items = design.sections[0].columns[0].widgets[0].props.items
    assert.doesNotMatch(items,/post-title|bad|tabParent4/)
    const [one,two] = tabRows(items)
    const result = projectTab(guest,one)
    assert.deepEqual(line(result.sections[0].columns[0]),[['Left','two'],['Right','two'],['Pinned',undefined]])
    assert.deepEqual(result.sections[0].columns[1],guest.sections[0].columns[1])
    assert.deepEqual(tabGroups(result)[0].list.map(w=>w.id),[left.id,right.id])
    assert.equal(projectTab(guest,two),guest)
    const description = builderContentText(design,'fa',new Map([['shared',shared]]))
    assert.doesNotMatch(description,/Private/)
    assert.match(description,/Left.*Right.*Pinned/)
  }
  assert.deepEqual(shared,before)
})

test('per-panel grids and grouped rows survive validation and stay local across template loads', () => {
  const { tabFlows, withTabFlows, tabFlowTargets } = load('src/modules/site/domain/builder-tab-flow')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const targets = registry => registry.BUNDLED_TEMPLATES.filter(t => !t.id.startsWith('loop-'))
    .flatMap(({ doc }) => tabFlowTargets(doc).map(f => f.target))
  const ids = targets(load('src/modules/site/domain/builder-templates'))
  assert(ids.includes('c-hero-split-0-0'))
  assert.deepEqual(ids, targets(require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-templates')))
  const grouped = label => {
    const child = w('heading', { text:label })
    child.containerId = 'lead'
    const column = col([child])
    column.containers = [{ id:'lead', name:label }]
    return column
  }
  const shared = validateBuilderDoc(doc([sec([grouped('One'), grouped('Two')])]))
  const before = structuredClone(shared)
  const [first, second] = shared.sections[0].columns
  const grid = { dir:'grid', gap:'lg', align:'end', justify:'start', wrap:false,
    tracks:{ desktop:2, tablet:2, mobile:1 }, widths:{ desktop:[650,350] },
    breakpoints:{ basis:'container', mobile:400, tablet:720 } }
  const base = { title:'Shared', templateId:'template' }
  const local = withTabFlows(base, new Map([[second.id, grid], [first.id+':lead', { dir:'row', wrap:true }]]))
  const forged = { ...base, tabFlow0:'bad:bad:bad', tabLayout0:local.tabLayout0, tabFlow1:first.id, tabLayout1:'{',
    tabFlow2:second.id, tabLayout2:'{"dir":"row","gap":"url(x)","css":"<script>"}' }
  assert.equal(tabFlows({ ...local, templateId:'' }).size,0)
  const filtered = { ...shared, sections:[{ ...shared.sections[0], columns:[second] }] }
  for (const presentation of ['tabs','slides','accordion']) {
    const design = validateBuilderDoc(doc([sec([col([w('tabs', { presentation, items:JSON.stringify([local,base,forged]) })])])]))
    const raw = design.sections[0].columns[0].widgets[0].props.items
    assert.doesNotMatch(raw,/script|url\(x\)|bad:bad/)
    const [custom, sibling, cleaned] = tabRows(raw)
    assert.equal(cleaned.flows.size,1)
    assert.equal(cleaned.flows.get(second.id).gap,'md')
    const [a,b] = projectTab(shared,custom).sections[0].columns
    assert.deepEqual(b.layout,grid)
    assert.equal(a.containers[0].layout.dir,'row')
    assert.equal(a.containers[0].layout.wrap,true)
    assert.deepEqual(b.containers,second.containers)
    assert.deepEqual(a.widgets,first.widgets)
    assert.equal(projectTab(shared,sibling),shared)
    assert.deepEqual(projectTab(filtered,custom).sections[0].columns[0].layout,grid)
  }
  assert.deepEqual(shared,before)
  assert.deepEqual(withTabFlows(local,new Map()),base)
})

test('per-panel links, ordering and checklist stay scoped to eligible widgets and their parent', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { applyTabCopy } = load('src/modules/site/domain/builder-tab-copy')
  const { tabLinks, withTabLinks, tabOrder, withTabOrder, tabGroups, moveTabWidget, tabLinkFields } = load('src/modules/site/domain/builder-tab-layout')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const { validBuilderLink } = load('src/modules/site/domain/builder')
  const first = w('heading', { text:'First' }), last = w('heading', { text:'Last' })
  const button = w('button', { label:'Go', href:'/base', secondaryLabel:'Next', secondaryHref:'/old' })
  const photo = w('image', { src:'/photo.png', href:'/original' })
  const live = w('cta', { href:'/fallback', hrefSource:'url', label:'Read' })
  const pinned = w('heading', { text:'Pinned' })
  pinned.span = { desktop:1, tablet:1, mobile:1, rows:1, start:{ desktop:{ column:2 } } }
  photo.containerId = live.containerId = 'group'
  const root = col([first, photo, live, pinned, last, button])
  root.containers = [{ id:'group', name:'Group' }]
  const template = doc([sec([root])])
  const groups = tabGroups(template)
  assert.equal(groups.length, 2)
  const [siblings, children] = groups.map(g => g.list)
  assert.deepEqual(siblings.map(w => w.id), [first.id, last.id, button.id])
  assert.equal(tabLinkFields(template.sections[0].columns[0].widgets[2]).length, 0)
  const order = moveTabWidget(siblings, [], last.id, -1)
  const both = moveTabWidget(children, order, live.id, -1)
  assert.deepEqual(moveTabWidget(children, both, live.id, 1), order)
  assert.equal(moveTabWidget(siblings, order, last.id, -1), undefined)
  const key = 'button:' + button.id + ':href'
  const custom = withTabOrder(withTabLinks({ title:'Local', templateId:'shared' }, new Map([
    [key,'/new?one=1&two=2'], ['button:'+button.id+':secondaryHref','#contact'],
    ['image:'+photo.id+':href','https://example.org/info'], ['cta:'+live.id+':href','/forged'],
  ])), [pinned.id,...both,'deleted',last.id])
  const reference = { title:'Shared', templateId:'shared' }
  assert.deepEqual(tabOrder(custom),[pinned.id,...both,'deleted'])
  for (const presentation of ['slides','tabs','accordion']) {
    const design = doc([sec([col([w('tabs', { presentation, items:JSON.stringify([custom,reference]) })])])])
    const rows = tabRows(design.sections[0].columns[0].widgets[0].props.items)
    const [a,b] = rows.map(r => applyTabCopy(template, r.copy, r.images, r.links, r.order))
    const widgets = a.sections[0].columns[0].widgets
    assert.deepEqual(widgets.map(w=>w.id), [last,live,photo,pinned,first,button].map(w=>w.id))
    assert.equal(widgets[1].props.href,'/fallback')
    assert.equal(widgets[2].props.href,'https://example.org/info')
    assert.equal(widgets[5].props.secondaryHref,'#contact')
    assert.equal(b,template)
    assert.equal(b.sections[0].columns[0].widgets[5].props.href,'/base')
    const templates = new Map([['shared',template]])
    assert.match(builderContentText(design,'fa',templates), /Local Last .*Pinned First Shared First .*Pinned Last/)
    const html = builderPublicationHtml(design,{},templates)
    assert.match(html, /href="\/new\?one=1&amp;two=2".*href="#contact".*href="\/base"/)
    assert.doesNotMatch(html,/forged/)
  }
  for (const href of ['javascript:alert(1)', 'data:text/html,x', '//bad.test', 'https://me:pass@bad.test', '/x\\bad', '/'+ 'a'.repeat(600)]) {
    assert.equal(tabLinks({ ...reference, tabLink0:key, tabHref0:href }, validBuilderLink).size,0)
  }
  assert.throws(()=>doc([sec([col([w('tabs',{items:JSON.stringify([{...reference,tabLink0:key,tabHref0:'/'+ 'a'.repeat(600)}])})])])]),/Invalid panel address/)
  assert.equal(tabLinks({...custom,templateId:''},validBuilderLink).size,0)
  assert.deepEqual(tabOrder({...custom,templateId:''}),[])
})

test('per-panel images and alt text use stable local targets, survive reordering and follow publication and binding rules', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { tabImageFields, tabImageValues, withTabImages } = load('src/modules/site/domain/builder-tab-images')
  const { applyTabCopy } = load('src/modules/site/domain/builder-tab-copy')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const { safeSrc } = load('src/modules/site/domain/builder')
  const targets = registry => registry.BUNDLED_TEMPLATES.flatMap(({ doc }) => tabImageFields(doc).map(f => f.target))
  const firstLoad = targets(load('src/modules/site/domain/builder-templates'))
  assert(firstLoad.includes('image:w-hero-split-0-1-0'))
  assert.deepEqual(firstLoad, targets(require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-templates')))
  const shared = doc([sec([col([
    w('image', { src:'/original.png', alt:'Original', href:'/keep' }),
    w('hero', { src:'/hero.png', alt:'Shared' }),
    w('image', { src:'/bound.png', srcSource:'cover' }),
    w('hero', { altSource:'title', src:'/dynamic.png' }),
  ])])])
  const [image, hero, bound, dynamic] = shared.sections[0].columns[0].widgets
  const fields = tabImageFields(shared)
  assert.equal(fields.length, 2)
  const original = { title:'A', templateId:'shared' }
  const local = withTabImages(original, new Map([
    [fields[0].target, { src:'/local.png', alt:'A & "B"' }], [fields[1].target, { alt:'' }],
    ['image:'+bound.id, { src:'/bad.png', alt:'Bad' }], ['hero:'+dynamic.id, { src:'/bad.png', alt:'Bad' }],
  ]))
  const templates = new Map([['shared', shared]])
  for (const presentation of ['tabs','accordion','slides']) {
    const design = validateBuilderDoc(doc([sec([col([w('tabs', { presentation, items:JSON.stringify([{ ...original, title:'B' }, local]) })])])]))
    const rows = tabRows(design.sections[0].columns[0].widgets[0].props.items)
    const projected = rows.map(row => applyTabCopy(shared, row.copy, row.images))
    assert.equal(projected[0], shared)
    const rendered = projected[1].sections[0].columns[0].widgets
    assert.deepEqual(rendered[0].props, { ...image.props, src:'/local.png', alt:'A & "B"' })
    assert.deepEqual(rendered[1].props, { ...hero.props, alt:'' })
    assert.equal(rendered[2], bound)
    assert.equal(rendered[3], dynamic)
    const html = builderPublicationHtml(design, {}, templates)
    assert.match(html, /original\.png.*local\.png" alt="A &amp; &quot;B&quot;"/)
    assert.doesNotMatch(html, /bad\.png/)
    assert.equal(builderPublicationHtml(design, {}, new Map()), '')
  }
  assert.equal(image.props.src, '/original.png')
  assert.deepEqual(withTabImages(local, new Map()), original)
  for (const src of ['javascript:bad', '//invalid', '/bad\\x', 'https://u:p@host/path', 'data:image/png,abc', '/'+ 'a'.repeat(600)]) {
    assert.equal(tabImageValues({ ...original, tabImage0:fields[0].target, tabSrc0:src, tabAlt0:'Changed' }, safeSrc).size, 0)
  }
  assert.equal(tabImageValues({ ...local, templateId:'' }, safeSrc).size, 0)
})

test('panel steps, timelines and comparisons survive reuse and keep only displayed text fields', () => {
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab } = load('src/modules/site/domain/builder-tab-copy')
  const { detachTabTemplate, standaloneTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const rows = {
    steps: { title: 'مرحله', text: 'Step description' },
    timeline: { date: '۱۴۰۵', title: 'Release', text: 'Version one' },
    comparison: { feature: 'پشتیبانی', v1: 'yes', v2: 'no', v3: 'Daily', v4: 'Monthly' },
  }
  const blocks = Object.entries(rows).map(([type, row]) => ({
    columnId: 'panel-1',
    widget: { ...createWidget(type), id: 'local-' + type, props: { ...createWidget(type).props,
      items: JSON.stringify([{ ...row, href: '/unshown', src: '/unseen.png', templateId: 'hidden' }]) } },
  }))
  const entry = withTabBlocks({ title: 'Info', tabColumns: '1' }, blocks)
  const widgets = d => d.sections[0].columns[0].widgets
  const clean = (presentation, item) => validateBuilderDoc(doc([sec([col([w('tabs', {
    presentation, items: JSON.stringify([item, { title: 'Other', text: 'Independent' }]),
  })])])]))
  for (const mode of ['tabs', 'accordion', 'slides']) {
    const design = clean(mode, entry)
    const [first, other] = tabRows(widgets(design)[0].props.items)
    assert.equal(other.blocks.length, 0)
    assert.deepEqual(first.blocks.map(b => JSON.parse(b.widget.props.items)[0]), Object.values(rows))
    assert.doesNotMatch(builderPublicationHtml(design, {}, new Map()), /unshown|unseen/)
    const saved = standaloneTemplate(JSON.parse(widgets(design)[0].props.items)[0])
    const linked = { title: 'Reused', templateId: 'sample' }
    const detached = detachTabTemplate(linked, saved)
    assert.ok(detached)
    assert.deepEqual(widgets(standaloneTemplate(detached)).map(w => w.props), widgets(saved).map(w => w.props))
    assert.deepEqual(widgets(projectTab(saved, tabRows(JSON.stringify([linked]))[0])).map(w => w.type), Object.keys(rows))
  }
  for (const [index, limit] of [8, 16, 30].entries()) {
    const block = structuredClone(blocks[index])
    block.widget.props.items = JSON.stringify(Array(limit + 1).fill({ title: 'x' }))
    assert.throws(() => clean('tabs', withTabBlocks({ title: 'Overflow', tabColumns: '1' }, [block])), /Invalid items list/)
  }
})

test('panel cards, plans and social links survive detachment and publish only visible destinations', () => {
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { detachTabTemplate, standaloneTemplate } = load('src/modules/site/domain/builder-tab-library')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const rows = {
    list: [{ title: 'راهنما', titleEn: 'Guide', text: 'Learn', icon: '✨', href: '/guide?a=1&b=2' }],
    pricing: [{ titleEn: 'Monthly', price: '۱۲', periodEn: 'Month', features: 'A\nB', featured: '1', label: 'بیشتر', href: '#plans' },
      { title: 'Info only', href: '/hidden-no-label' }, { label: 'No name', href: '/hidden-no-title' }],
    social: [{ href: 'team+test@example.org', network: 'email' }, { network: 'email', href: 'mailto:hi@example.org' },
      { network: 'github', href: 'https://github.com/example' }],
    stats: [{ value: '۳۵٪', label: 'رشد', labelEn: 'Growth' }],
    faq: [{ q: 'کی؟', a: 'فردا', qEn: 'When?', aEn: 'Tomorrow' }],
  }
  const widgets = design => design.sections[0].columns[0].widgets
  const build = (presentation, data) => {
    const blocks = Object.entries(data).map(([type, items]) => ({
      columnId: 'panel-1', widget: { ...createWidget(type), id: 'local-' + type,
        props: { items: JSON.stringify(items.map(item => ({ ...item, src: '/hidden.jpg', templateId: 'hidden' }))) } },
    }))
    const entry = withTabBlocks({ title: 'Info', tabColumns: '1' }, blocks)
    return validateBuilderDoc(doc([sec([col([w('tabs', {
      presentation, items: JSON.stringify([entry, { title: 'Other', text: 'Separate' }]),
    })])])]), 'submission')
  }
  for (const mode of ['tabs', 'slides', 'accordion']) {
    const design = build(mode, { ...rows, faq: [{ ...rows.faq[0], href: '/hidden' }] })
    const raw = widgets(design)[0].props.items
    const [first, other] = tabRows(raw)
    assert.equal(other.blocks.length, 0)
    assert.deepEqual(first.blocks.map(b => JSON.parse(b.widget.props.items)), Object.values(rows))
    const html = builderPublicationHtml(design, {}, new Map())
    assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [
      '/guide?a=1&amp;b=2', '#plans', 'mailto:team+test@example.org', 'mailto:hi@example.org', 'https://github.com/example',
    ])
    const template = standaloneTemplate(JSON.parse(raw)[0])
    const detached = detachTabTemplate({ title: 'Reusable', templateId: 'card-set' }, template)
    assert.ok(detached)
    assert.deepEqual(widgets(standaloneTemplate(detached)).map(w => w.props), widgets(template).map(w => w.props))
  }
  for (const href of ['user@example.org?bcc=x@y.org', 'two@example.org,hi@example.org',
    'user%0a@example.org', 'mailto:mailto:hi@example.org', 'https://example.org', 'a@b']) {
    assert.throws(() => build('tabs', { social: [{ network: 'email', href }] }), /Invalid panel address/)
  }
  for (const type of ['social', 'pricing', 'list']) {
    for (const href of ['javascript:void(0)', '//example.org', 'https://user@example.org', 'mailto:hi@example.org']) {
      assert.throws(() => build('tabs', { [type]: [{ href }] }), /Invalid panel address/)
    }
  }
})

test('per-panel deadlines and actions survive detaching, ignore dormant or invalid targets and preserve siblings', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab, tabCopyFields, tabCopyValues, applyTabCopy } = load('src/modules/site/domain/builder-tab-copy')
  const { tabLinkFields } = load('src/modules/site/domain/builder-tab-layout')
  const { detachTabTemplate, standaloneTemplate, clearTabDesign } = load('src/modules/site/domain/builder-tab-library')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const sourceClock = w('countdown', {
    until: '2099-06-01T12:00:00Z', title: 'زمان', titleEn: 'Time', done: 'تمام', expiry: 'button', label: 'بیشتر', href: '/base',
  })
  sourceClock.id = 'local-original'
  const original = standaloneTemplate(withTabBlocks({ title:'Campaign', tabColumns:'1' },
    [{ columnId:'panel-1', widget:sourceClock }]))
  const first = d => d.sections[0].columns[0].widgets[0]
  const clock = first(original), prefix = 'countdown:' + clock.id + ':'
  const shared = { templateId: 'sale', title: 'Offer' }
  const date = '2098-02-03T10:55:00.123+03:30'
  const row = { ...shared, tabCopy0: prefix+'until:'+date, tabCopy1: prefix+'title:مهلت', tabCopy2: prefix+'label:خرید',
    tabCopy3: prefix+'done:پایان', tabCopy4: prefix+'untilEn:'+date, tabCopy5: prefix+'until:2099-02-29T09:00Z',
    tabCopy6: prefix+'expiry:hide', tabLink0: prefix+'href', tabHref0: '/special' }
  assert.equal(tabCopyValues(row).size, 4)
  assert.equal(tabCopyFields(original).length, 7)
  const expected = { ...clock.props, title: 'مهلت', until: date, done: 'پایان', label: 'خرید', href: '/special' }
  for (const presentation of ['tabs', 'slides', 'accordion']) {
    const design = validateBuilderDoc(doc([sec([col([w('tabs', { presentation, items: JSON.stringify([row, shared]) })])])]))
    const [custom, sibling] = tabRows(first(design).props.items)
    assert.deepEqual(first(projectTab(original, custom)).props, expected)
    assert.deepEqual(first(projectTab(original, sibling)).props, clock.props)
    const html = builderPublicationHtml(design, {}, new Map([['sale', original]]))
    assert.match(html, /\/special/)
    assert.match(html, /\/base/)
  }
  const detached = detachTabTemplate(row, original)
  assert.ok(detached)
  assert.deepEqual(first(standaloneTemplate(detached)).props, expected)
  assert.deepEqual(clearTabDesign(row), { title: 'Offer' })
  assert.equal(clock.props.href, '/base')
  assert.equal(clock.props.title, 'زمان')
  assert.equal(first(applyTabCopy(original, new Map([[prefix+'until','not a date']]))).props.until, clock.props.until)
  for (const href of ['#', 'javascript:alert(1)', 'https://name:pass@example.com']) {
    assert.equal(tabRows(JSON.stringify([{ ...row, tabHref0: href }]))[0].links.size, 0)
  }
  const [custom] = tabRows(JSON.stringify([row]))
  for (const expiry of ['hide', 'message']) {
    const source = structuredClone(original)
    first(source).props.expiry = expiry
    const dormant = first(projectTab(source, custom))
    assert.deepEqual(tabLinkFields(dormant), [])
    assert.equal(dormant.props.href, '/base')
    assert.equal(dormant.props.label, clock.props.label)
    assert.equal(dormant.props.done, expiry === 'hide' ? clock.props.done : 'پایان')
  }
  assert.deepEqual(first(projectTab(original, custom)).props, expected)
})

test('per-panel static fields respect widget locales and never overwrite local blocks with reused IDs', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { projectTab, tabCopyFields, tabCopyValues } = load('src/modules/site/domain/builder-tab-copy')
  const { withTabBlocks } = load('src/modules/site/domain/builder-tab-blocks')
  const design = validateBuilderDoc(doc([sec([col([w('flip-box', { backTitle: 'Base' }),w('icon-box',{ titleEn:'Base' })])])]))
  const fields = tabCopyFields(design)
  const [flip, icon] = design.sections[0].columns[0].widgets
  const target = 'flip-box:'+flip.id+':backTitle'
  assert(!fields.some(f=>f.target === target+'En'))
  const row = { templateId:'shared', title:'First', tabCopy0:target+':Custom', tabCopy1:target+'En:Ignored',
    tabCopy2:'icon-box:'+icon.id+':titleEn:English', tabLink0:'flip-box:'+flip.id+':href', tabHref0:'/flip' }
  assert.equal(tabCopyValues(row).size,2)
  const [a,b] = projectTab(design,tabRows(JSON.stringify([row]))[0]).sections[0].columns[0].widgets
  assert.equal(a.props.backTitle,'Custom')
  assert.equal(a.props.href,'/flip')
  assert.equal(b.props.titleEn,'English')
  const local = w('countdown',{ title:'Local' })
  local.id = 'local-clock'
  const item = withTabBlocks({ ...row, tabCopy0:'countdown:'+local.id+':title:Stale' },
    [{columnId:design.sections[0].columns[0].id,widget:local}])
  const panel = projectTab(design,tabRows(JSON.stringify([item]))[0])
  assert.equal(panel.sections[0].columns[0].widgets.at(-1).props.title,'Local')
})

test('per-panel template text follows its row, keeps shared defaults and cannot target links or dynamic fields', () => {
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const { applyTabCopy, tabCopyFields, withTabCopy, tabCopyValues } = load('src/modules/site/domain/builder-tab-copy')
  const targets = registry => registry.BUNDLED_TEMPLATES.map(({ doc }) =>
    tabCopyFields(validateBuilderDoc(doc)).map(field => field.target))
  assert.deepEqual(targets(load('src/modules/site/domain/builder-templates')),
    targets(require('./connected-source-loader.cjs')()('src/modules/site/domain/builder-templates')))
  const shared = validateBuilderDoc(doc([sec([col([
    w('heading', { text: 'پیش‌فرض', textEn: 'Default' }), w('button', { label: 'Open', href: '/journal' }),
    w('hero', { titleSource: 'title', title: 'Original' }),
  ])])]))
  const [heading, button, hero] = shared.sections[0].columns[0].widgets
  const target = 'heading:' + heading.id + ':text'
  const first = { templateId: 'shared', title: 'A', text: 'Fallback' }
  const custom = withTabCopy(first, new Map([[target, 'ویژه'], [target + 'En', 'Local: one']]))
  const forged = { ...custom, tabCopy2: 'button:' + button.id + ':href:/other', tabCopy3: 'hero:' + hero.id + ':title:Injected',
    tabCopy4: target + ':' + 'x'.repeat(301), tabCopy5: 'heading:' + heading.id + ':constructor:blocked' }
  assert(!tabCopyFields(shared).some(f => f.type === 'hero' && f.base === 'title'))
  const templates = new Map([['shared', shared]])
  for (const presentation of ['tabs', 'accordion', 'slides']) {
    const design = validateBuilderDoc(doc([sec([col([w('tabs', { presentation, items: JSON.stringify([{ ...first, title: 'B' }, forged]) })])])]))
    const items = design.sections[0].columns[0].widgets[0].props.items
    assert.doesNotMatch(items, /other|blocked|x{301}/)
    const rows = tabRows(items)
    const copy = applyTabCopy(shared, rows[1].copy).sections[0].columns[0].widgets
    assert.equal(copy[0].props.text, 'ویژه')
    assert.equal(copy[1].props.href, '/journal')
    assert.equal(copy[2].props.title, 'Original')
    assert.equal(applyTabCopy(shared, rows[0].copy), shared)
    assert.match(builderContentText(design, 'en', templates), /B Default .*A Local: one/)
    assert.match(builderContentText(design, 'fa', templates), /B پیش‌فرض .*A ویژه/)
    assert.match(builderContentText(design, 'fa', new Map()), /A Fallback/)
  }
  assert.equal(heading.props.textEn, 'Default')
  assert.deepEqual(withTabCopy(custom, new Map()), first)
  assert.equal(tabCopyValues({ ...custom, templateId: '' }).size, 0)
})

test('tabs share title-bearing template links, fallback and multilingual extraction with the publication checklist', () => {
  const {tabRows,linkedTemplates}=load('src/modules/site/domain/builder-embeds')
  const {builderPublicationHtml}=load('src/modules/site/server/builder-publication')
  const nested=validateBuilderDoc(doc([sec([col([w('heading',{text:'Nested',textEn:'Nested EN'}),w('button',{label:'More',href:'/journal'})])])]))
  const rows=[{title:'',templateId:'unused',initial:'1'},{title:'اول',titleEn:'First',templateId:'shared',text:'unused text',initial:'1'},
    {title:'دوم',titleEn:'Second',templateId:'missing',text:'جایگزین',textEn:'Fallback',initial:'1'},{title:'آخر',templateId:'bad/id'}]
  const design=validateBuilderDoc(doc([sec([col([w('tabs',{items:JSON.stringify(rows)})])])]))
  const widget=design.sections[0].columns[0].widgets[0]
  assert.deepEqual(linkedTemplates(widget),['shared','missing'])
  for (const presentation of ['slides','accordion','unknown']) {
    const alternate=validateBuilderDoc(doc([sec([col([w('tabs',{...widget.props,presentation,label:'راهکارها'})])])]))
    const block=alternate.sections[0].columns[0].widgets[0]
    assert.equal(block.props.presentation,presentation==='unknown'?'tabs':presentation)
    assert.equal(block.props.label,'راهکارها')
    assert.deepEqual(linkedTemplates(block),['shared','missing'])
  }
  assert.deepEqual(tabRows(widget.props.items).map(row=>row.initial),[true,false,false])
  const templates=new Map([['shared',nested]])
  assert.match(builderContentText(design,'en',templates),/First Nested EN Second Fallback/)
  assert.doesNotMatch(builderContentText(design,'fa',templates),/unused text/)
  assert.match(builderContentText(design,'fa',new Map()),/unused text.*جایگزین/)
  assert.match(builderPublicationHtml(design,{},templates),/href="\/journal"/)
  assert.doesNotMatch(builderPublicationHtml(design,{},templates,new Set(['shared'])),/journal/)
  nested.sections[0].display={locale:'fa'}
  assert.match(builderContentText(design,'en',templates),/unused text/)
  const wrapper=validateBuilderDoc(doc([sec([col([w('template',{templateId:'child'})])])]))
  assert.match(builderContentText(design,'en',new Map([['shared',wrapper],['child',nested]])),/unused text/)
  assert.throws(()=>validateBuilderDoc(doc([sec([col([w('tabs',{items:JSON.stringify(Array(11).fill(rows[1]))})])])])),/Invalid items list/)
})

test('slide options round-trip across presentations and reject counts outside device limits', () => {
  const clean = options => validateBuilderDoc(doc([sec([col([w('tabs', { presentation: 'slides', ...options })])])])).sections[0].columns[0].widgets[0].props
  const options = ({ slidesD, slidesT, slidesM, swipe }) => [slidesD, slidesT, slidesM, swipe]
  assert.deepEqual(options(clean({})), ['1','1','1','on'])
  assert.deepEqual(options(clean({slidesD:'5',slidesT:'4',slidesM:'3',swipe:'true'})), ['1','1','1','on'])
  const saved = clean({slidesD:'4',slidesT:'3',slidesM:'2',swipe:'off'})
  assert.deepEqual(options(clean({...saved,presentation:'accordion'})), ['4','3','2','off'])
})

test('slide controls preserve overrides, constrain settings and stop on a full final window', () => {
  const { deckOptions, deckWindow } = load('src/modules/site/domain/builder-deck')
  const { tabRows } = load('src/modules/site/domain/builder-embeds')
  const raw={presentation:'slides',slideEffect:'fade',slideDuration:'450',slideGap:'0',slidePager:'numbers',slideStep:'4',slideLoop:'off',
    items:JSON.stringify([{title:'one',slideEffect:'none'},{title:'two',slideEffect:'slide'},{title:'three',slideEffect:'bad'}])}
  const props=validateBuilderDoc(doc([sec([col([w('tabs',raw)])])])).sections[0].columns[0].widgets[0].props
  assert.deepEqual(tabRows(props.items).map(row=>row.effect),['none','slide',undefined])
  assert.equal(JSON.parse(props.items)[2].slideEffect,undefined)
  const options=deckOptions(props)
  assert.deepEqual([options.loop,options.pager,options.effect,options.duration,options.gap,options.step],[false,'numbers','fade',450,0,4])
  assert.deepEqual(deckOptions({slideLoop:'bad',slideEffect:'bad',slideGap:'-9',slideStep:'90',slideDuration:'5000',slidePager:'bad'}),deckOptions({}))
  assert.deepEqual(deckWindow(5,4,3,options),{active:2,last:2,previous:0,next:2})
  assert.deepEqual(deckWindow(5,0,1,options),{active:0,last:4,previous:0,next:1})
  assert.deepEqual(deckWindow(2,1,4,options),{active:0,last:0,previous:0,next:0})
  assert.deepEqual(deckWindow(5,4,2,{...options,loop:true}),{active:4,last:4,previous:2,next:1})
  for(const loop of [true,false])for(let n=1;n<=10;n++)for(let visible=1;visible<=4;visible++){
    const seen=new Set()
    let current=0
    for(let i=0;i<n;i++){
      const window=deckWindow(n,current,visible,{...options,loop})
      for(let j=0;j<Math.min(n,visible);j++)seen.add((window.active+j)%n)
      if(!loop)assert(window.active+Math.min(n,visible)<=n)
      current=window.next
    }
    assert.equal(seen.size,n)
  }
})

test('menu panel references are unique, visual, bounded and separate from page descriptions', () => {
  const { linkedTemplates, tabReferences, tabResolver } = load('src/modules/site/domain/builder-embeds')
  const { builderPublicationHtml } = load('src/modules/site/server/builder-publication')
  const { menuPanels, panelTargets } = load('src/modules/site/domain/builder-menu')
  const wrap = widgets => validateBuilderDoc(doc([sec([col(widgets)])]))
  const row = { target: 'id:latest', templateId: 'news', width: 'dropdown', after: true }
  const nav = rows => w('nav', { menuPanels: JSON.stringify(rows) })
  const design = wrap([nav([row, { ...row, target: 'href:/p/abc', templateId: 'invalid/id' }])])
  const widget = design.sections[0].columns[0].widgets[0]
  assert.deepEqual(menuPanels(widget.props), [row])
  assert.deepEqual(linkedTemplates(widget), ['news'])
  assert.deepEqual(tabReferences(design, 'nav'), ['news'])
  assert.deepEqual(linkedTemplates(nav([row, row])), [])
  assert.deepEqual(menuPanels({ ...widget.props, menuSource: 'section' }), [])
  assert.deepEqual(panelTargets([{ href: '/a' }, { href: '/a' }, { href: '/b' }]), [{ href: '/b' }])
  const news = wrap([w('heading', { text: 'Not article text' }), w('button', { href: '/latest' })])
  const registry = new Map([['news', news], ['inner', wrap([w('nav', {})])],
    ['outer', wrap([w('template', { templateId: 'inner' })])], ['cycle', design]])
  const resolve = tabResolver(registry, new Set(), design)
  assert.equal(resolve('news', 0, true), news)
  assert.ok(resolve('outer', 0))
  assert.equal(resolve('outer', 0, true), undefined)
  assert.equal(resolve('cycle', 0, true), undefined)
  assert.equal(builderContentText(design, 'fa', registry), '')
  assert.match(builderPublicationHtml(design, {}, registry), /latest/)
  assert.equal(builderPublicationHtml(design, {}, registry, new Set(['news'])), '')
  const rows = Array.from({ length: 10 }, (_, i) => ({ ...row, target: 'id:branch-' + i }))
  const heavy = doc(Array.from({ length: 10 }, () => sec([col(Array.from({ length: 10 }, () => w('heading', { text: 'Row' })))])))
  registry.set('news', heavy)
  assert.equal(tabResolver(registry, new Set(), wrap([nav(rows)]))('news', 0, true), undefined)
  assert.deepEqual(linkedTemplates(nav([...rows, { ...row, target: 'id:eleven' }])), [])
})

test('tab resolver rejects indirect code, slots, cycles, retired and oversized graphs, and allows repeated siblings', () => {
  const {tabResolver}=load('src/modules/site/domain/builder-embeds')
  const wrap=widgets=>validateBuilderDoc(doc([sec([col(widgets)])]))
  const link=id=>w('template',{templateId:id})
  const safe=wrap([w('heading',{text:'Visible'})])
  const entries=new Map([['safe',safe],['nested',wrap([link('safe'),link('safe')])],['retired',safe],
    ['code',wrap([w('html',{advanced:'1',js:'untrusted'})])],['slot',wrap([w('surface-content',{})])],
    ['component',wrap([w('component',{componentId:'example'})])],['cycle',wrap([link('cycle')])],
    ['indirect',wrap([w('content-switch',{templateId:'safe',otherId:'code'})])]])
  const many=id=>wrap(Array.from({length:10},()=>link(id)))
  entries.set('large',wrap(Array.from({length:12},()=>w('heading',{text:'row'}))))
  entries.set('many',many('large'))
  entries.set('too-many',many('many'))
  const repeated=wrap([w('tabs',{items:JSON.stringify(Array(10).fill({title:'Copy',templateId:'many'}))})])
  assert.ok(tabResolver(entries)('many',0))
  assert.equal(tabResolver(entries,new Set(),repeated)('many',0),undefined)
  const resolve=tabResolver(entries,new Set(['retired']))
  assert.equal(resolve('safe',2),safe)
  assert.equal(resolve('safe',3),undefined)
  assert.ok(resolve('nested',1))
  assert.equal(resolve('nested',2),undefined)
  for(const id of ['absent','retired','code','slot','component','cycle','indirect','too-many'])assert.equal(resolve(id,0),undefined,id)
})
