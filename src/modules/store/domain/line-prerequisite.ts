export type LinePrerequisiteView = {
  lineId: number
  version: number
  stepKey: string | null
  dependsOn: number | null
  blocked: string | null
  editable: boolean
  stepOptions: { key: string; label: string }[]
  lineOptions: { id: number; label: string }[]
}
