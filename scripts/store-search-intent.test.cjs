const test=require('node:test'),assert=require('node:assert/strict')
const load=require('./connected-source-loader.cjs')(),{interpretStoreSearch:interpret,applyStoreSearchIntent:apply}=load('src/modules/store/domain/search-intent.ts'),{parseShopQuery}=load('src/modules/store/domain/store.ts')
const options={currency:'IRT',brands:[{name:'اپل',slug:'apple'}],facets:[{key:'region',label:'منطقه',values:[{value:'ترکیه'}]}]}
test('Persian descriptions become explicit real filter patches, preserving unknown product text',()=>{
 const intent=interpret('گیفت کارت دیجیتال زیر ۱ میلیون تومان تحویل آنی فقط موجود',options)
 const next=apply(parseShopQuery({}),intent,intent.filters.map(x=>x.id))
 assert.equal(next.q,'گیفت کارت');assert.equal(next.max,1000000);assert.equal(next.kind,'VIRTUAL');assert.equal(next.instant,true);assert.equal(next.available,true)
})
test('only actual public facet/brand values are interpreted; regex punctuation is literal',()=>{
 const intent=interpret('اکانت برند اپل منطقه ترکیه',options),next=apply(parseShopQuery({}),intent,intent.filters.map(x=>x.id))
 assert.deepEqual(next.brands,['apple']);assert.deepEqual(next.specs,{region:['ترکیه']});assert.equal(next.q,'اکانت')
 assert.equal(interpret('اکانت منطقه آمریکا برند ناشناخته',options).filters.length,0)
 assert.equal(interpret('برند a+b',{...options,brands:[{slug:'literal',name:'a+b'}]}).filters[0].patch.brands[0],'literal')
})
test('declining a suggestion preserves its words and existing unrelated filters',()=>{
 const intent=interpret('فایل دیجیتال تحویل آنی',options),next=apply(parseShopQuery({category:'licenses',brand:'existing',min:'100'}),intent,['digital'])
 assert.equal(next.q,'فایل تحویل آنی');assert.equal(next.instant,false);assert.equal(next.category,'licenses');assert.deepEqual(next.brands,['existing']);assert.equal(next.min,100)
})
test('price conversion respects the established currency; unknown units and ambiguous limits remain text',()=>{
 assert.equal(interpret('زیر ۱۰۰ هزار ریال',options).filters[0].patch.max,10000)
 assert.equal(interpret('زیر ۲ میلیون تومان',{...options,currency:'IRR'}).filters[0].patch.max,20000000)
 for(const phrase of ['زیر یک میلیون تومان','زیر ۱۰ دلار','زیر ۱۰۰ تومان تا ۲۰۰ تومان','از ۲۰۰ تومان تا ۱۰۰ تومان']) assert(!interpret(phrase,options).filters.some(x=>x.id==='maximum'||x.id==='minimum'),phrase)
 assert.equal(interpret('زیر ۱۰۰ تومان',{...options,currency:null}).filters.length,0)
 assert.equal(interpret('فیزیکی دیجیتال',options).filters.length,0)
 assert.equal(interpret('فیزیکی تحویل آنی',options).filters.length,0)
 assert.equal(interpret('PlayStation Digital Edition',options).remaining,'PlayStation Digital Edition')
})
