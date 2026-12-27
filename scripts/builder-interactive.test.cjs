const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
const { visibleDesign } = load('src/modules/site/domain/builder-visibility')
const { validateBuilderDoc, createWidget } = load('src/modules/site/domain/builder')
const { advancedCss, validateAdvancedStyle, transferableStyle } = load('src/modules/site/domain/builder-style')
const { builderContentText } = load('src/modules/site/domain/builder-content')

test('widget, column and section rules are evaluated before feeds and descriptions, without removing owner content', () => {
  const start = '2026-01-01T00:00:00.000Z', end = '2026-01-02T00:00:00.000Z'
  const source = doc([sec([col([w('heading',{text:'Visible'})])]),sec([col([w('surface-content',{}),w('heading',{text:'Excluded sibling'})])])])
  source.sections[0].display = {module:'music'}
  source.sections[0].columns[0].display = {locale:'fa'}
  source.sections[0].columns[0].widgets[0].display = {startsAt:start,endsAt:end}
  source.sections[1].display = {module:'store'}
  source.sections[1].adv={hiddenT:true}
  source.sections[1].columns[0].widgets[0].adv={hiddenT:true}
  const design=validateBuilderDoc(source)
  const protectedSection=visibleDesign(design,'en',{}).sections[0]
  assert.equal(protectedSection.adv.hiddenT,undefined)
  assert.equal(protectedSection.columns[0].widgets.length,1)
  assert.equal(protectedSection.columns[0].widgets[0].adv.hiddenT,undefined)
  const count=(locale,modules,now)=>visibleDesign(design,locale,modules,Date.parse(now)).sections.length
  assert.equal(count('fa',{music:true},start),2)
  assert.equal(count('en',{music:true},start),1)
  assert.equal(count('fa',{music:false},start),1)
  assert.equal(count('fa',{music:true},end),1)
  assert.equal(builderContentText(design,'en',new Map(),{music:true}),'')
  source.sections[0].display={startsAt:end,endsAt:start}
  assert.throws(()=>validateBuilderDoc(source))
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
