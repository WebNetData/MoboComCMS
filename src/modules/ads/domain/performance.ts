export const campaignPeriods = [7, 30, 90] as const
export type CampaignPeriod = typeof campaignPeriods[number]
export const isCampaignPeriod = (value: number): value is CampaignPeriod => campaignPeriods.some(period => period === value)
