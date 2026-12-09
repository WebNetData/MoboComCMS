// Test-only adapter: real Identity, Wallet, Settings, Audit and PostgreSQL; no provider calls.
const sourceLoader=require('./connected-source-loader.cjs')
const {NextRequest}=require('next/server')
const {encode}=require('next-auth/jwt')
function commerceFixture(db) {
  let faultAudit=false
  const mocks={
    '@/platform/database/prisma':{db},
    '@/extensions/generated/catalog':{extensionCatalog:[require('../src/plugins/repository/manifest.json')],extensionById:new Map([['repository',require('../src/plugins/repository/manifest.json')]]),extensionPermissionIds:['repository.manage']},
    '@/extensions/generated/server-registry':{serverPlugins:{}},
    '@/themes/generated/catalog':{codeThemeCatalog:[],codeThemeDesigns:[]},
    '@/themes/registry':{bundledThemes:[],bundledThemeCatalog:[],sectionThemes:[],isSectionThemeId:()=>false},
    react:{cache:fn=>fn},
    '@/modules/catalog/server/storefront':{isStoreEnabled:async()=>false},
    '@/modules/public-api/server/availability':{isPublicApiEnabled:async()=>false},
    '@/platform/cache/kv':{cached:async(k,t,work)=>work(),invalidate:async()=>{},kv:async()=>({kind:'memory'})},
    '@/modules/packages/server/code-apply':{},
    '@/modules/updater/server/service':{currentVersion:()=>require('../package.json').version},
    '@/platform/observability/logger':{logEvent:()=>{},requestIdFrom:()=> 'owned-commerce-fixture'},
  }
  const load=sourceLoader(mocks)
  const realAudit=load('src/platform/audit/server.ts')
  mocks['@/platform/audit/server']={...realAudit,auditAdminStrict:async(...args)=>{if(faultAudit)throw Error('owned audit failure');return realAudit.auditAdminStrict(...args)}}
  return {
    load,
    setAuditFault:value=>{faultAudit=value},
    async request(user,body,options={}){
      const token=user?await encode({secret:process.env.NEXTAUTH_SECRET,token:{uid:user.id,authAt:Date.now(),authMethod:'password'},maxAge:1800}):null
      return new NextRequest('http://localhost:3000/api/repo/platform'+(options.query||''),{method:body===undefined?'GET':'POST',headers:{host:'localhost:3000',...(user?{'x-platform-account':String(user.id)}:{}),...(options.origin===null?{}:{origin:options.origin||'http://localhost:3000'}),...(token?{cookie:'next-auth.session-token='+token}:{}),...(body===undefined?{}:{'content-type':'application/json'}),'x-real-ip':options.ip||'127.0.0.2'},...(body===undefined?{}:{body:JSON.stringify(body)})})
    },
  }
}
module.exports={commerceFixture}
