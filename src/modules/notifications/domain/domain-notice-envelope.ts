export const domainLabelPattern = '([^.\\s/<>?#@&:]+(?:\\.[^.\\s/<>?#@&:]+)+)'

export const domainTaskNotice = {
  kind: 'HOSTING',
  key: '^domain:([1-9][0-9]*):task:[1-9][0-9]*$',
  path: '/dashboard/domains/',
} as const
