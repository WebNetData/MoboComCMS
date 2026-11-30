'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { useI18n } from '@/i18n/LocaleProvider'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import { formatCurrency, currencyLabel, BASE_CURRENCY } from '@/shared/money/client'
import { isToman, walletCurrency } from '@/modules/wallet/domain/units'
import { newIdempotencyKey } from '@/shared/security/idempotency'
import type { CheckoutGatewayChoice } from '@/modules/checkout/ui/client'
import { transactionLabel } from '@/modules/wallet/domain/transaction-locale'

interface Tx { id:number; amount:number; balanceAfter:number; currency:string; type:string; status:string; description:string; invoiceId:number|null; cloudInvoiceNumber?:string|null; orderId:number|null; createdAt:string }
interface Balance { currency:string; balance:number }
type WalletTotal = { toppedUp: number; spent: number; count: number }
type WalletSurface = 'dashboard' | 'cloud'

const TX_STATE:Record<string,[string,string]>={DONE:['انجام شد','is-ok'],PENDING:['در انتظار پرداخت','is-warn'],PROCESSING:['در حال انجام','is-warn'],FAILED:['ناموفق','is-bad'],REVERSED:['برگشت خورد','is-off'],CANCELLED:['لغو شد','is-off']}
const QUICK_BY:Record<string,number[]>={IRT:[50_000,100_000,200_000,500_000,1_000_000],TMN:[50_000,100_000,200_000,500_000,1_000_000],IRR:[500_000,1_000_000,2_000_000,5_000_000,10_000_000]}
const quickFor=(currency:string)=>QUICK_BY[currency]||[10,25,50,100,250]

function walletUnits(topupCurrencies: string[], balances: Balance[]) {
  const units = new Set([...topupCurrencies, ...balances.map(row => row.currency)])
  if ([...units].some(unit => walletCurrency(unit) === 'IRR')) {
    units.add('IRR')
    if (!units.has('TMN')) units.add('IRT')
  }
  return [...units]
}

function totalsFor(totals: Record<string, WalletTotal>, accountCurrency: string): WalletTotal {
  const summary = { toppedUp: 0, spent: 0, count: 0 }
  for (const [unit, value] of Object.entries(totals)) {
    if (walletCurrency(unit) !== accountCurrency) continue
    const scale = isToman(unit) ? 10 : 1
    summary.toppedUp += value.toppedUp * scale
    summary.spent += value.spent * scale
    summary.count += value.count
  }
  return summary
}

function topupKey(currency:string, amount:number, surface:WalletSurface) {
  const storage=surface==='cloud' ? `happ.wallet.topup.cloud.${currency}.${amount}` : `happ.wallet.topup.${currency}.${amount}`
  try { const old=sessionStorage.getItem(storage); if(old)return {key:old,storage}; const key=newIdempotencyKey('wallet'); sessionStorage.setItem(storage,key); return {key,storage} }
  catch { return {key:newIdempotencyKey('wallet'),storage} }
}

function topupError(data: { code?: string; error?: string } | null, isFa: boolean) {
  const code = String(data?.code || ''), detail = String(data?.error || '')
  const amount = detail.match(/(\d[\d.,]*)\s+([A-Z]{3})/)
  const limit = amount ? formatCurrency(Number(amount[1].replace(/,/g, '')), amount[2], isFa ? 'fa-IR' : 'en-US') : ''
  const fa: Record<string, string> = {
    BELOW_MINIMUM: limit ? `کمترین مبلغ شارژ ${limit} است.` : 'مبلغ کمتر از حداقل شارژ است.',
    ABOVE_MAXIMUM: limit ? `بیشترین مبلغ شارژ در هر بار ${limit} است.` : 'مبلغ بیشتر از سقف شارژ است.',
    INVALID_AMOUNT: 'مبلغ را به عدد وارد کنید.', NO_GATEWAY: 'درگاه پرداختی برای شارژ فعال نیست.', GATEWAY_NOT_AVAILABLE: 'این درگاه برای این واحد پول فعال نیست؛ درگاه دیگری انتخاب کنید.',
    GATEWAY_CURRENCY_MISMATCH: 'این درگاه این واحد پول را نمی‌پذیرد.', IDEMPOTENCY_REQUIRED: 'صفحه را تازه کنید و دوباره تلاش کنید.',
  }
  return isFa ? fa[code] || '' : detail
}

export default function WalletPage({ surface = 'dashboard' }: { surface?: WalletSurface }) {
  const {t,locale}=useI18n(); const isFa=locale==='fa'; const vpnOn=useModuleEnabled('vpn'); const storeOn=useModuleEnabled('store')
  const walletApi=surface==='cloud'?'/api/hosting/workspace/wallet':'/api/wallet'
  const invoiceList=surface==='cloud'?'/cloud/dashboard/invoices':'/dashboard/invoices'
  const [balances,setBalances]=useState<Balance[]>([]); const [txs,setTxs]=useState<Tx[]>([]); const [totals,setTotals]=useState<Record<string,WalletTotal>>({})
  const [topupCurrencies,setTopupCurrencies]=useState<string[]>([]); const [topupGateways,setTopupGateways]=useState<CheckoutGatewayChoice[]>([]); const [currency,setCurrency]=useState(BASE_CURRENCY); const [gatewayRef,setGatewayRef]=useState(''); const [customAmount,setAmount]=useState<number>()
  const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [loading,setLoading]=useState(true)
  const load=useCallback(async()=>{ const res=await fetch(walletApi); if(res.ok){const d=await res.json();const accounts=d.balances||[];const cs=d.topupCurrencies||[];const units=walletUnits(cs,accounts);setBalances(accounts);setTxs(d.transactions||[]);setTotals(d.totals||{});setTopupCurrencies(cs);setTopupGateways(d.topupGateways||[]);setCurrency(c=>units.includes(c)?c:(units[0]||c))} setLoading(false)},[walletApi])
  useEffect(()=>{load()},[load])
  const compatibleGateways=useMemo(()=>topupGateways.filter(g=>g.acceptedCurrencies.includes(currency)),[topupGateways,currency])
  useEffect(()=>{if(!compatibleGateways.some(g=>g.ref===gatewayRef))setGatewayRef(compatibleGateways.find(g=>g.isDefault)?.ref||compatibleGateways[0]?.ref||'')},[compatibleGateways,gatewayRef])
  const accountCurrency=walletCurrency(currency)
  const amount=customAmount ?? quickFor(currency)[1]
  function changeUnit(unit: string) { setCurrency(unit); setAmount(undefined) }
  const balance=balances.find(b=>b.currency===accountCurrency)?.balance||0
  const summary=totalsFor(totals,accountCurrency)
  const visible=useMemo(()=>txs.filter(x=>walletCurrency(x.currency)===accountCurrency),[txs,accountCurrency])
  const displayLocale=isFa?'fa-IR':'en-US'
  const money=(n:number,c=currency)=>formatCurrency(n||0,c,displayLocale)
  const accountMoney=(n:number)=>isToman(currency)
    ? `${(n/10).toLocaleString(displayLocale,{maximumFractionDigits:1})} ${isFa?'تومان':'Toman'}`
    : money(n)
  const fmt=(d:string)=>new Date(d).toLocaleString(displayLocale)
  async function topUp(){ setBusy(true);setError('');const token=topupKey(currency,amount,surface); let res:Response; try{res=await fetch(walletApi,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':token.key},body:JSON.stringify({amount:String(amount),currency,gatewayRef:gatewayRef||undefined})})}catch{setBusy(false);setError(t.errGeneric);return} if(!res.ok){const data=await res.json().catch(()=>null);try{sessionStorage.removeItem(token.storage)}catch{}setBusy(false);setError(topupError(data,isFa)||t.errGeneric);return} const data=await res.json().catch(()=>null);try{sessionStorage.removeItem(token.storage)}catch{} setBusy(false);if(data?.paymentUrl)window.location.href=data.paymentUrl;else load() }
  const currencies=walletUnits(topupCurrencies,balances)
  const otherBalances=balances.filter(b=>walletCurrency(b.currency)!==accountCurrency&&b.balance>0)
  const txState=(status:string)=>TX_STATE[status]||[status,'']
  return <div className="dt-page" dir={isFa?'rtl':'ltr'}>
    <header className="dt-head">
      <div><h1>{t.wallet}</h1><p>{surface === 'cloud' ? (isFa ? 'موجودی حساب موبوکام، شارژ و گردش کیف پول.' : 'Your MoboCom balance, top-ups and transaction history.') : vpnOn ? t.walletSub : isFa ? 'یک‌بار شارژ کنید و خریدهای سایت را از موجودی بپردازید.' : 'Top up once and pay for your purchases from the balance.'}</p></div>
      <div className="dt-head-actions">
        {currencies.length>1&&<select className="select" value={currency} onChange={e=>changeUnit(e.target.value)} aria-label={isFa?'واحد نمایش و شارژ':'Display and top-up unit'}>{currencies.map(c=><option key={c} value={c}>{currencyLabel(c,displayLocale)}</option>)}</select>}
        {surface === 'cloud' ? <Link href="/cloud/dashboard/new" className="btn btn-ghost"><Icon name="plus" size={16} /> {isFa ? 'سرویس جدید' : 'New service'}</Link> : vpnOn ? <Link href="/plans" className="btn btn-ghost">{t.browsePlans}</Link> : storeOn && <Link href="/products" className="btn btn-ghost"><Icon name="bag" size={16} /> {isFa?'فروشگاه':'Shop'}</Link>}
      </div>
    </header>

    <section className="dt-balance">
      <div className="dt-balance-main">
        <span className="dt-balance-icon" aria-hidden="true"><Icon name="wallet" size={26} /></span>
        <div><small>{t.walletBalance}</small><b className="num">{accountMoney(balance)}</b>{otherBalances.length>0&&<span className="dt-balance-more">{otherBalances.map(b=><button key={b.currency} type="button" onClick={()=>changeUnit(b.currency)}>{money(b.balance,b.currency)}</button>)}</span>}</div>
      </div>
      <dl className="dt-balance-stats">
        <div><dt>{t.totalToppedUp}</dt><dd className="num">{accountMoney(summary.toppedUp)}</dd></div>
        <div><dt>{t.totalSpent}</dt><dd className="num">{accountMoney(summary.spent)}</dd></div>
        <div><dt>{t.txCount}</dt><dd className="num">{summary.count.toLocaleString(isFa?'fa-IR':'en-US')}</dd></div>
      </dl>
      <p className="dt-balance-hint">{t.walletPayHint}</p>
    </section>

    <div className="dt-split">
      <section className="dt-card dt-topup" aria-labelledby="dt-topup-title">
        <h2 id="dt-topup-title">{t.topUpTitle}</h2><p>{t.topUpHint}</p>
        {!topupCurrencies.includes(currency)&&<p className="dt-alert is-bad">{isFa ? 'شارژ این واحد پول با درگاه‌های فعال در دسترس نیست.' : `Top-up is not available for ${currency} with the active gateways.`}</p>}
        <div className="dt-quick" role="group" aria-label={isFa?'مبلغ‌های آماده':'Quick amounts'}>{quickFor(currency).map(q=><button key={q} type="button" aria-pressed={amount===q} onClick={()=>setAmount(q)} className={amount===q?'is-on':''}>{money(q)}</button>)}</div>
        <label className="dt-field"><span>{t.amountLabel} {isFa?'به '+(currency==='IRR'?'ریال':currency==='IRT'||currency==='TMN'?'تومان':currency):'('+currency+')'}</span><input className="input num" dir="ltr" inputMode="decimal" value={amount} onChange={e=>{const n=Number(e.target.value.replace(/[^\d.]/g,''));setAmount(Number.isFinite(n)?n:0)}}/><small className="num">{amount>0?money(amount):''}</small></label>
        {compatibleGateways.length>0&&<label className="dt-field"><span>{isFa?'درگاه پرداخت':'Payment gateway'}</span><select className="select" value={gatewayRef} onChange={e=>setGatewayRef(e.target.value)}>{compatibleGateways.map(g=><option key={g.ref} value={g.ref}>{g.label}{g.feePercent?` · ${g.feePercent}%`:''}</option>)}</select></label>}
        {error&&<p className="dt-alert is-bad" role="alert">{error}</p>}
        <button type="button" className="btn btn-primary dt-wide" disabled={busy||amount<=0||!topupCurrencies.includes(currency)||compatibleGateways.length===0} onClick={topUp}>{busy?t.loading:<><Icon name="bolt" size={16} /> {isFa?`پرداخت ${money(amount)}`:t.payNow}</>}</button>
        <small className="dt-note">{vpnOn ? t.topUpNote : isFa ? 'از موجودی کیف پول برای پرداخت سفارش‌ها و خریدهای سایت استفاده می‌شود.' : 'Wallet balance can be used to pay for orders and purchases on the site.'}</small>
      </section>

      <section className="dt-card" aria-labelledby="dt-tx-title">
        <header className="dt-card-head"><h2 id="dt-tx-title">{t.txHistory}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={load}><Icon name="clock" size={14} /> {t.refresh}</button></header>
        {loading ? <div className="dt-skeleton" aria-busy="true"><i /><i /></div>
          : visible.length===0 ? <div className="dt-empty"><Icon name="wallet" size={28} /><b>{t.noTx}</b><span>{isFa?'اولین شارژ یا خرید شما این‌جا ثبت می‌شود.':'Your first top-up or purchase appears here.'}</span></div>
          : <ul className="dt-tx">{visible.map(tx=>{const [label,tone]=txState(tx.status);const income=tx.amount>=0;return <li key={tx.id} className={tx.status==='DONE'?'':'is-muted'}>
            <span className={`dt-tx-icon ${income?'is-in':'is-out'}`} aria-hidden="true"><Icon name={income?'plus':'arrow'} size={16} /></span>
            <div className="dt-tx-main"><b>{transactionLabel(tx.type,locale)}</b><small>{fmt(tx.createdAt)}{tx.invoiceId?<> · {surface==='cloud'&&tx.cloudInvoiceNumber?<Link href={`/cloud/dashboard/invoices/${encodeURIComponent(tx.cloudInvoiceNumber)}`}>{isFa?'فاکتور':'Invoice'} #{tx.invoiceId.toLocaleString(isFa?'fa-IR':'en-US')}</Link>:surface==='dashboard'?<Link href={invoiceList}>{isFa?'فاکتور':'Invoice'} #{tx.invoiceId.toLocaleString(isFa?'fa-IR':'en-US')}</Link>:<span>{isFa?'فاکتور':'Invoice'} #{tx.invoiceId.toLocaleString(isFa?'fa-IR':'en-US')}</span>}</>:null}</small></div>
            <div className="dt-tx-end"><b className={`num ${income?'is-in':'is-out'}`}>{income?'+':'−'}{money(Math.abs(tx.amount),tx.currency)}</b><small>{tx.status==='DONE'?<>{isFa?'موجودی پس از آن':'Balance after'}: <span className="num">{money(tx.balanceAfter,tx.currency)}</span></>:<span className={`dt-state ${tone}`}>{label}</span>}</small></div>
          </li>})}</ul>}
      </section>
    </div>
  </div>
}
