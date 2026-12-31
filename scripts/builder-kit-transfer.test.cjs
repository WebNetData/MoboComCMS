const {test}=require('node:test')
const assert=require('node:assert/strict')
const load=require('./connected-source-loader.cjs')()
const {DEFAULT_KIT}=load('src/modules/site/domain/builder-kit')
const {parseAppearance,exportAppearance,appearanceChanges,applyAppearance,kitAppearance,MAX_APPEARANCE_BYTES}=
  load('src/modules/site/domain/builder-kit-transfer')

const sample={...DEFAULT_KIT,headingFont:'vazir',headingWeight:800,radius:'round',buttons:'glass',
  colors:[{id:'c8',name:'پایانی',hex:'#aabbcc'},{id:'c1',name:'رنگ اصلی',hex:'#012345'}]}
const local={...DEFAULT_KIT,styles:[{id:'local-style'}],queries:[{id:'local-query'}],canManage:true}

test('shared style files preserve direct overrides and cannot bind to another site’s registry',()=>{
  const {exportStyleFile,parseStyleFile,styleFileProblem}=load('src/modules/site/domain/builder-style-file')
  const {readLinkedStyles,STYLE_LIMIT}=load('src/modules/site/domain/builder-linked-styles')
  const root={id:'ls_aaaaaaaaaaaaaaaaaaaaaaaa',name:'Base',version:4,values:{bg:'#112233'}}
  const leaf={id:'ls_bbbbbbbbbbbbbbbbbbbbbbbb',name:'Title',version:1,parentId:root.id,values:{fontSize:34}}
  const styles=readLinkedStyles([leaf,root])
  const file=exportStyleFile(styles,leaf.id)
  assert.deepEqual(file.chain,[{name:root.name,values:root.values},{name:leaf.name,values:leaf.values}])
  assert.deepEqual(parseStyleFile(JSON.stringify(file)),file)
  assert.equal(exportStyleFile(styles.slice(0,1),leaf.id),null)
  assert.equal(exportStyleFile([styles[0],{...styles[1],archived:true}],leaf.id),null)
  assert.equal(exportStyleFile([styles[0],{...styles[1],parentId:leaf.id}],leaf.id),null)
  assert.equal(styleFileProblem(file,[{...root,name:'ＢＡＳＥ',archived:true}]),'duplicate')
  assert.equal(styleFileProblem(file,Array(STYLE_LIMIT-1).fill(root)),'capacity')
  assert.equal(styleFileProblem({...file,chain:[file.chain[0],file.chain[0]]},[]),'duplicate')
  const parse=(patch)=>parseStyleFile(JSON.stringify({...file,...patch}))
  const row=file.chain[1]
  assert.ok(parse({chain:[file.chain[0],{...row,values:{}}]}))
  for(const patch of [{id:leaf.id},{parentId:root.id},{name:'<html>'},{values:{customCss:'color:red'}},
    {values:{fontSize:99999}},{values:{widthVisibility:{mode:'hide'}}},{values:{padding:{t:3,unsafe:1}}}]){
    assert.equal(parse({chain:[file.chain[0],{...row,...patch}]}),null)
  }
  for(const patch of [{version:2},{chain:[]},{chain:[{...row,values:{}}]},{chain:Array(49).fill(row)},{script:'x'}])assert.equal(parse(patch),null)
  assert.equal(parseStyleFile(JSON.stringify(file)+' '.repeat(65536)),null)
})

test('portable appearance excludes site data and preserves the receiver’s linked definitions',()=>{
  const file=exportAppearance({...sample,styles:local.styles,queries:local.queries,canManage:true,extra:'private'})
  const clean=parseAppearance(file)
  assert.deepEqual(clean,kitAppearance(sample))
  assert.doesNotMatch(file,/local-|queries|styles|canManage|private/)
  assert.deepEqual(appearanceChanges(local,clean),['c1','c2','c3','c4','c8','headingFont','headingWeight','radius','buttons'])
  const next=applyAppearance(local,clean,['c1','c2','headingWeight','styles','queries','__proto__'])
  assert.deepEqual(next,{...local,colors:[clean.colors[0],...local.colors.slice(2)],headingWeight:800})
  assert.deepEqual(applyAppearance(local,clean,[]),local)
  assert.deepEqual(kitAppearance(applyAppearance(local,clean,appearanceChanges(local,clean))),clean)
  assert.deepEqual(appearanceChanges(clean,sample),[])
  assert.equal(local.colors[0].hex,'')
  assert.equal(sample.colors[0].id,'c8')
})

test('shared breakpoints transfer selectively, reject invalid limits and survive older appearance files',()=>{
  const limits={mobile:510,tablet:910}
  const incoming=parseAppearance(exportAppearance({...DEFAULT_KIT,styleBreakpoints:limits}))
  assert.deepEqual(appearanceChanges(local,incoming),['styleBreakpoints'])
  const applied=applyAppearance(local,incoming,['styleBreakpoints'])
  assert.deepEqual(applied,{...local,styleBreakpoints:limits})
  const older=parseAppearance(exportAppearance(sample))
  assert.equal(appearanceChanges(applied,older).includes('styleBreakpoints'),false)
  assert.deepEqual(applyAppearance(applied,older,['headingFont']).styleBreakpoints,limits)
  for (const value of [null,{mobile:510,tablet:510},{...limits,css:'body{}'},{...limits,tablet:'910'}]) {
    const data=JSON.parse(exportAppearance(incoming))
    data.appearance.styleBreakpoints=value
    assert.equal(parseAppearance(JSON.stringify(data)),null)
  }
})

test('named viewport intervals transfer as bounded literal presets',()=>{
  const intervals=[{name:'Small phone',min:241,max:480},{name:'موبایل بزرگ',min:481,max:700}]
  const incoming=parseAppearance(exportAppearance({...DEFAULT_KIT,intervals}))
  assert.deepEqual(incoming.intervals,intervals)
  assert.deepEqual(appearanceChanges(local,incoming),['intervals'])
  assert.deepEqual(applyAppearance(local,incoming,['intervals']).intervals,intervals)
  const older=parseAppearance(exportAppearance(DEFAULT_KIT))
  assert.equal(appearanceChanges({...local,intervals},older).includes('intervals'),false)
  for (const value of [
    [], [{name:'x',min:240,max:300}], [{name:'x',min:241,max:300,extra:1}],
    [{name:'x',min:241,max:300},{name:'X',min:400,max:500}],
    [{name:'<x>',min:241,max:300}], [{name:'x',min:301.5,max:400}],
  ]) {
    const data=JSON.parse(exportAppearance({...DEFAULT_KIT,intervals:value}))
    assert.equal(data.appearance.intervals,undefined)
  }
  const malformed=JSON.parse(exportAppearance({...DEFAULT_KIT,intervals}))
  malformed.appearance.intervals[0].max=2560
  assert.equal(parseAppearance(JSON.stringify(malformed)),null)
})

test('reject partial or unsupported packages, malformed slots, extra keys and oversized input',()=>{
  const file=exportAppearance(sample)
  for(const edit of [
    p=>p.version=2,p=>p.format='other',p=>p.queries=[],p=>p.appearance.styles=[],
    p=>delete p.appearance.buttons,p=>p.appearance.headingFont='url(x)',p=>p.appearance.headingWeight='800',
    p=>p.appearance.colors.push(p.appearance.colors[0]),p=>p.appearance.colors[0].id='c9',
    p=>p.appearance.colors[0].hex='var(--unsafe)',p=>p.appearance.colors[1].name='<b>',
    p=>p.appearance.colors[0].css='body{}',p=>p.appearance.colors=[null],
  ]){
    const data=JSON.parse(file)
    edit(data)
    assert.equal(parseAppearance(JSON.stringify(data)),null,String(edit))
  }
  for(const invalid of ['', '[]', '{', file.replace('{','{"__proto__":{},'),file+' '.repeat(MAX_APPEARANCE_BYTES)]) {
    assert.equal(parseAppearance(invalid),null)
  }
  assert.deepEqual(parseAppearance(exportAppearance({...sample,colors:[]})).colors,[])
})
