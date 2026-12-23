import { db } from '@/platform/database/prisma'
import { cloudIncidentAreas } from '@/modules/support/domain/incidents'

export function publicCloudIncidents(now = new Date()) {
  const recent = new Date(+now - 7 * 24 * 60 * 60_000)
  return db.serviceIncident.findMany({
    where: {
      cloudArea: { in: [...cloudIncidentAreas] }, panelId: null,
      OR: [
        { status: { in: ['INVESTIGATING', 'MAINTENANCE'] } },
        { status: 'RESOLVED', updatedAt: { gte: recent } },
      ],
    },
    select: { id: true, cloudArea: true, status: true, titleFa: true, messageFa: true, updatedAt: true },
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }, { id: 'desc' }],
    take: 40,
  })
}
