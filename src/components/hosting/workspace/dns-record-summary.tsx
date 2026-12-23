import { describeDnsChange, type DnsRecordChange, type DnsRecordEvidence } from '@/modules/hosting/domain/dns-records'

export default function DnsRecordSummary({ change, note, evidence }: { change: DnsRecordChange; note?: string; evidence?: DnsRecordEvidence }) {
  return <div className="grid gap-1 break-all">
    <b>{describeDnsChange(change)}</b>
    {change.expected && <span>مقدار فعلی مورد انتظار <bdi>{change.expected.value}</bdi>
      {change.expected.priority !== undefined && <> · اولویت <bdi>{change.expected.priority}</bdi></>}
    </span>}
    {change.proposed && <span>مقدار درخواستی <bdi>{change.proposed.value}</bdi>
      {change.proposed.priority !== undefined && <> · اولویت <bdi>{change.proposed.priority}</bdi></>}
      {' · '}TTL <bdi>{change.proposed.ttl}</bdi> ثانیه
    </span>}
    {note && <span>یادداشت کارشناس <bdi>{note}</bdi></span>}
    {evidence?.source === 'JOKER' && <span>مطابقت رکورد با پیکربندی Joker ثبت شد.</span>}
  </div>
}
