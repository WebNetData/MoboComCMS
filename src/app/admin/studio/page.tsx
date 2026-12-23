'use client'

import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import SectionSettingsHistoryLink from '@/components/admin/SectionSettingsHistoryLink'
import { useCallback, useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter } from '@/platform/routing/navigation'
import Icon from '@/components/site/Icon'
import { identifySiteMenus } from '@/modules/site/config/menus'
import { publicCopy } from '@/modules/site/config/public-copy'
import CoverField from '../cms/CoverField'
import { local, type SiteConfig, type SiteSection, type ThemeManifest, type ThemeSectionTarget } from '@/modules/site/config/types'
import { defaultSite } from '@/modules/site/config/defaults'
import { validateTheme } from '@/modules/site/config/validation'
import ExtensionManager from '../extensions/ExtensionManager'
import DesignTab from './DesignTab'
import FooterCopyEditor from './FooterCopyEditor'
import ThemesTab, { MAX_INSTALLED_THEMES } from './ThemesTab'
import ThemePreviewTab from './ThemePreviewTab'
import SectionThemesPanel from './SectionThemesPanel'
import { TextEditor, LinkEditor } from './fields'
import { showsInMiniApp } from '@/modules/site/domain/miniapp-feed'
import { themeSectionTargets } from '@/themes/registry'

const sectionNames: Record<string,string> = { hero:'معرفی اصلی',features:'امکانات',plans:'پلن‌ها و قیمت‌ها',network:'شبکه سرورها',steps:'راهنمای شروع',apps:'برنامه‌ها',products:'محصولات',posts:'مجله',faq:'سوالات متداول',cta:'دعوت به شروع',form:'فرم سفارشی',services:'خدمات و بخش‌ها',showcase:'تازه‌های سرگرمی و انجمن' }
const sectionIcons: Record<string,string> = { hero:'bolt',features:'grid',plans:'wallet',network:'globe',steps:'arrow',apps:'devices',products:'grid',posts:'grid',faq:'chat',cta:'arrow',form:'sliders',services:'grid',showcase:'sparkles' }
export default function StudioPage() {
  const router = useRouter()
  const formsOn = useModuleEnabled('forms')
  const [config,setConfig] = useState<SiteConfig|null>(null)
  const [themes,setThemes] = useState<ThemeManifest[]>([])
  const [sectionThemes,setSectionThemes] = useState<Partial<Record<ThemeSectionTarget, ThemeManifest[]>>>({})
  const [tab,setTab] = useState('content')
  const [copySearch, setCopySearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [pendingSectionChildren, setPendingSectionChildren] = useState<ReadonlySet<ThemeSectionTarget>>(() => new Set())
  const creatingSectionChild = pendingSectionChildren.size > 0
  const setSectionChildPending = useCallback((target: ThemeSectionTarget, pending: boolean) => {
    setPendingSectionChildren(current => {
      if (current.has(target) === pending) return current
      const next = new Set(current)
      if (pending) next.add(target)
      else next.delete(target)
      return next
    })
  }, [])
  useEffect(() => { const requested = new URLSearchParams(window.location.search).get('tab'); if (requested && ['content','design','themes','copy','plugins','preview'].includes(requested)) setTab(requested) }, [])
  const [selected,setSelected] = useState('hero')
  const [dirty,setDirty] = useState(false)
  const [revision,setRevision] = useState('')
  const [savedThemeId,setSavedThemeId] = useState('')
  const [savedCustomThemes, setSavedCustomThemes] = useState<ThemeManifest[]>([])
  const [savedSectionThemes,setSavedSectionThemes] = useState<SiteConfig['sectionThemes']>()
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState('')
  const [failed,setFailed] = useState(false)
  const [previewTheme, setPreviewTheme] = useState('')
  const previewThemes = [...themes, ...savedCustomThemes]
  const loaded = config !== null
  useEffect(()=>{
    const controller = new AbortController()
    fetch('/api/admin/site', { signal: controller.signal, cache: 'no-store' }).then(async r=>{if(!r.ok) throw new Error('دریافت تنظیمات ممکن نشد؛ دسترسی مدیریت تنظیمات لازم است.');return r.json()}).then(d=>{if(controller.signal.aborted)return;setConfig(identifySiteMenus(d.config));setThemes(d.themes);setSectionThemes(d.sectionThemeTargets ?? { businesses: d.sectionThemes ?? [] });setRevision(d.revision);setSavedThemeId(d.config.themeId);setSavedCustomThemes(d.config.themes);setSavedSectionThemes(d.config.sectionThemes)}).catch(e=>{if(controller.signal.aborted)return;setNotice(e.message);setFailed(true)})
    return () => controller.abort()
  },[])
  useEffect(() => {
    if (!loaded || tab !== 'themes') return
    const target = window.location.hash.slice(1)
    if (target.startsWith('section-theme-title-')) document.getElementById(target)?.scrollIntoView()
  }, [loaded, tab])
  useEffect(()=>{const guard=(e:BeforeUnloadEvent)=>{if(dirty||creatingSectionChild){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard)},[dirty,creatingSectionChild])
  function change(value:SiteConfig){setConfig(value);setDirty(true);setNotice('')}
  async function save(){if(!config||creatingSectionChild)return;setBusy(true);setNotice('');try{const r=await fetch('/api/admin/site',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':revision},body:JSON.stringify(config)});const d=await r.json();if(!r.ok)throw new Error(d.error);setRevision(d.revision);setSavedThemeId(config.themeId);setSavedCustomThemes(config.themes);setSavedSectionThemes(config.sectionThemes);setDirty(false);setFailed(false);setNotice('تغییرات منتشر شد و روی سایت قابل مشاهده است.');router.refresh()}catch(e){setFailed(true);setNotice(e instanceof Error?e.message:'ذخیره ناموفق')}finally{setBusy(false)}}
  async function importTheme(file?:File){if(!file||!config)return;try{if(file.size>20000)throw new Error('حداکثر حجم فایل قالب ۲۰ کیلوبایت است.');const theme:unknown=JSON.parse(await file.text());if(!validateTheme(theme))throw new Error('فایل قالب معتبر نیست؛ نمونه مستندات را بررسی کنید.');if([...themes,...Object.values(sectionThemes).flat(),...config.themes].some(t=>t.id===theme.id))throw new Error('قالبی با این شناسه قبلاً نصب شده است.');if(config.themes.length>=MAX_INSTALLED_THEMES)throw new Error('ظرفیت قالب‌های نصب‌شده پر است؛ ابتدا یکی را حذف کنید.');change({...config,themes:[...config.themes,theme],themeId:theme.id});setNotice('قالب اضافه شد. برای اعمال روی سایت، انتشار تغییرات را بزنید.');setFailed(false)}catch(e){setFailed(true);setNotice(e instanceof Error?e.message:'فایل نامعتبر')}}
  function exportConfig(){if(!config)return;const url=URL.createObjectURL(new Blob([JSON.stringify(config,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='happ-site-settings.json';a.click();URL.revokeObjectURL(url)}
  if(!config)return <div className={failed?'studio-notice studio-error':'studio-notice'} role="status">{notice||'در حال آماده‌سازی استودیو…'}</div>
  const section=config.sections.find(s=>s.id===selected && (formsOn || s.kind!=='form'))
  function selectSectionTheme(target: ThemeSectionTarget, id: string) {
    setConfig(current => {
      if (!current) return current
      const assignments = { ...current.sectionThemes }
      if (id) assignments[target] = id
      else delete assignments[target]
      return { ...current, sectionThemes: assignments }
    })
    setDirty(true)
    setNotice('')
  }
  function addSectionChild(target: ThemeSectionTarget, child: ThemeManifest) {
    setSectionThemes(current => ({ ...current, [target]: [...(current[target] ?? []).filter(theme => theme.id !== child.id), child] }))
    selectSectionTheme(target, child.id)
  }
  const updateSection=(value:SiteSection)=>change({...config,sections:config.sections.map(s=>s.id===value.id?value:s)})
  const move=(index:number,delta:number)=>{const list=[...config.sections];const to=index+delta;if(to<0||to>=list.length)return;[list[index],list[to]]=[list[to],list[index]];change({...config,sections:list})}
  function addSection(kind: string){if(!config)return;const base=defaultSite.sections.find(s=>s.kind===kind) || {...defaultSite.sections[1],kind:'form' as const,title:local('با ما در ارتباط باش','Get in touch'),items:[],formSlug:''};const added={...structuredClone(base),id:`${kind}-${Date.now().toString(36)}`};change({...config,sections:[...config.sections,added]});setSelected(added.id)}
  return <div dir="rtl"><div className="studio-header"><div><span className="section-kicker">استودیو</span><h1>استودیوی سایت</h1><p>محتوا، ظاهر و قابلیت‌های سایت؛ همه در اختیار تو.</p></div><div className="studio-actions"><SectionSettingsHistoryLink section="site" /><Link href="/" target="_blank" className="btn btn-ghost">مشاهده سایت ↗</Link><button className="btn btn-primary" disabled={busy||uploading||creatingSectionChild||!dirty} onClick={save}>{busy?'در حال ذخیره…':dirty?'انتشار تغییرات':'همه تغییرات ذخیره شده'}</button></div></div>
    {notice&&<div role={failed?'alert':'status'} className={`studio-notice ${failed?'studio-error':''}`}>{notice}</div>}
    <fieldset disabled={busy} aria-label="ویرایش تنظیمات سایت" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <div className="studio-tabs" role="tablist">{[['content','محتوای صفحه'],['design','طراحی و رنگ‌ها'],['themes','قالب‌ها'],['copy','متن‌های عمومی'],['plugins','افزونه‌ها'],['preview','پیش‌نمایش']].map(([id,name])=><button role="tab" aria-selected={tab===id} className={tab===id?'active':''} key={id} disabled={creatingSectionChild && id !== tab} onClick={()=>setTab(id)}>{name}</button>)}</div>
    {tab==='design'&&<DesignTab config={config} themes={themes} change={change} setUploading={setUploading} exportConfig={exportConfig}/>}
    {tab==='content'&&<div className="studio-layout"><aside className="card studio-section-list">{config.sections.map((s,i)=> (!formsOn && s.kind==='form') ? null : <div key={s.id} className={`studio-section-row ${selected===s.id?'selected':''}`}><button onClick={()=>setSelected(s.id)}><Icon name={sectionIcons[s.kind]}/><span>{sectionNames[s.kind]}{!s.enabled?' · پنهان':''}</span></button><div className="order-buttons"><button disabled={i===0} aria-label="انتقال به بالا" onClick={()=>move(i,-1)}>↑</button><button disabled={i===config.sections.length-1} aria-label="انتقال به پایین" onClick={()=>move(i,1)}>↓</button></div></div>)}<label className="studio-field"><span>افزودن بخش جدید</span><select className="input" value="" onChange={e=>{if(e.target.value)addSection(e.target.value)}}><option value="">انتخاب نوع بخش…</option>{Object.entries(sectionNames).filter(([id])=>formsOn || id!=='form').map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label></aside>
      {section&&<div className="card studio-editor"><div className="studio-item-head"><h2>{sectionNames[section.kind]}</h2><label className="studio-switch"><input type="checkbox" checked={section.enabled} onChange={e=>updateSection({...section,enabled:e.target.checked})}/>نمایش در سایت</label><label className="studio-switch"><input type="checkbox" checked={showsInMiniApp(section)} onChange={e=>updateSection({...section,miniapp:e.target.checked})}/>نمایش در مینی‌اپ</label></div><TextEditor label="عنوان کوتاه" value={section.eyebrow} onChange={eyebrow=>updateSection({...section,eyebrow})}/><TextEditor label="عنوان اصلی" multiline value={section.title} onChange={title=>updateSection({...section,title})}/><TextEditor label="توضیحات" multiline value={section.description} onChange={description=>updateSection({...section,description})}/>
      {section.kind==='hero'&&<div className="studio-item"><h3 className="mb-4">تصویر اصلی صفحه</h3><CoverField value={section.image || ''} title={section.title.fa} onChange={image=>updateSection({...section,image})} onBusy={setUploading}/></div>}
      {['hero','cta'].includes(section.kind)&&<div className="studio-item"><h3 className="mb-4">دکمه اصلی</h3><LinkEditor value={section.action} onChange={action=>updateSection({...section,action})}/></div>}
      {section.kind==='form'&&<label className="studio-field"><span>نشانی فرم منتشرشده (از بخش فرم‌ساز)</span><input className="input" dir="ltr" placeholder="contact-us" value={section.formSlug} onChange={e=>updateSection({...section,formSlug:e.target.value})}/><Link className="text-link" href="/admin/forms">رفتن به فرم‌ساز ↗</Link></label>}
      {['plans','network','products','posts'].includes(section.kind)&&<div className="studio-notice">اطلاعات این بخش از {sectionNames[section.kind]} خوانده می‌شود.<div className="studio-quicklinks"><Link href={({plans:'/admin/plans',network:'/admin/locations',products:'/admin/products',posts:'/admin/posts'} as Record<string,string>)[section.kind]||'/admin'}>مدیریت اطلاعات این بخش ↗</Link></div></div>}
      {section.items.map((item,i)=><div className="studio-item" key={i}><div className="studio-item-head"><h3>آیتم {i+1}</h3><button className="btn btn-ghost" onClick={()=>updateSection({...section,items:section.items.filter((_,j)=>j!==i)})}>حذف</button></div><TextEditor label="عنوان" value={item.title} onChange={title=>updateSection({...section,items:section.items.map((v,j)=>j===i?{...v,title}:v)})}/><TextEditor label="متن" multiline value={item.text} onChange={text=>updateSection({...section,items:section.items.map((v,j)=>j===i?{...v,text}:v)})}/><div className="studio-languages"><label className="studio-field"><span>آیکن</span><select className="input" value={item.icon} onChange={e=>updateSection({...section,items:section.items.map((v,j)=>j===i?{...v,icon:e.target.value}:v)})}>{['shield','globe','devices','wallet','chat','sliders','grid','bolt','arrow','plus','check','bag','news','music','film','game','download','crown','users','star','heart','sparkles'].map(icon=><option key={icon}>{icon}</option>)}</select></label><label className="studio-field"><span>لینک (مثلاً /music)</span><input className="input" dir="ltr" value={item.href} onChange={e=>updateSection({...section,items:section.items.map((v,j)=>j===i?{...v,href:e.target.value}:v)})}/></label></div>{['services','features'].includes(section.kind)&&<div className="studio-field"><span>تصویر پس‌زمینهٔ کادر (خالی = تازه‌ترین تصویر همان بخش)</span><CoverField value={item.image || ''} title={item.title.fa} onChange={image=>updateSection({...section,items:section.items.map((v,j)=>j===i?{...v,image}:v)})} onBusy={setUploading}/></div>}<div className="studio-item-move"><button type="button" className="btn btn-ghost btn-sm" disabled={i===0} aria-label="بالا بردن آیتم" onClick={()=>{const items=[...section.items];[items[i-1],items[i]]=[items[i],items[i-1]];updateSection({...section,items})}}>↑</button><button type="button" className="btn btn-ghost btn-sm" disabled={i===section.items.length-1} aria-label="پایین بردن آیتم" onClick={()=>{const items=[...section.items];[items[i+1],items[i]]=[items[i],items[i+1]];updateSection({...section,items})}}>↓</button></div></div>)}
      {['hero','features','steps','apps','faq','services'].includes(section.kind)&&<button className="btn btn-ghost" onClick={()=>updateSection({...section,items:[...section.items,{title:local('عنوان جدید','New title'),text:local('توضیحات','Description'),icon:'shield',href:''}]})}>+ افزودن آیتم</button>}<p className="studio-help">جابه‌جایی و مخفی‌کردن بخش‌ها از ستون کنار انجام می‌شود. تغییرات با دکمه «انتشار تغییرات» روی سایت اعمال می‌شوند.</p></div>}</div>}
    {tab==='themes'&&<div className="tm-tab">
      {themeSectionTargets.map(target => {
        const choices = sectionThemes[target]
        return choices?.length ? <SectionThemesPanel key={target} target={target} choices={choices}
          selected={config.sectionThemes?.[target] ?? ''} saved={savedSectionThemes?.[target] ?? ''}
          onSelect={id => selectSectionTheme(target, id)} onChildCreated={addSectionChild} onChildPendingChange={setSectionChildPending} /> : null
      })}
      <ThemesTab config={config} themes={themes} sectionThemeIds={Object.values(sectionThemes).flatMap(choices => choices.map(theme => theme.id))} savedThemeId={savedThemeId} change={change} importTheme={file=>void importTheme(file)} customize={()=>setTab('design')}
        previewable={new Set(previewThemes.map(theme => theme.id))} onPreview={id => { setPreviewTheme(id); setTab('preview') }} />
    </div>}
    {tab==='copy'&&<div className="card studio-editor"><h2>متن‌های عمومی وب‌سایت</h2><label className="studio-field"><span>جست‌وجوی متن</span><input className="input" type="search" value={copySearch} onChange={e=>setCopySearch(e.target.value)} /></label>
      <FooterCopyEditor copy={config.copy} search={copySearch} onChange={copy => change({ ...config, copy })}/>
      {Object.entries(publicCopy).filter(([key,value])=>(key+' '+value.fa+' '+(config.copy?.[key]?.fa || '')).toLowerCase().includes(copySearch.toLowerCase())).map(([key,value])=><div className="studio-item" key={key}><TextEditor label="متن" value={config.copy?.[key] || value} onChange={text=>change({...config,copy:{...config.copy,[key]:text}})}/>{config.copy?.[key]&&<button className="btn btn-ghost" onClick={()=>{const copy={...config.copy};delete copy[key];change({...config,copy})}}>بازگرداندن متن پیش‌فرض</button>}</div>)}</div>}
    {tab==='plugins'&&<><div className="studio-notice mb-4">افزونه‌ها مستقل از قالب و محتوای سایت فعال و تنظیم می‌شوند. تغییرات این بخش همان لحظه ذخیره می‌شود و به دکمهٔ «انتشار تغییرات» نیاز ندارد.</div><ExtensionManager embedded /></>}
    {tab==='preview'&&<ThemePreviewTab key={revision} themes={previewThemes}
      selected={previewThemes.some(theme => theme.id === (previewTheme || config.themeId)) ? previewTheme || config.themeId : savedThemeId}
      onSelect={setPreviewTheme} />}
    </fieldset>
  </div>
}
