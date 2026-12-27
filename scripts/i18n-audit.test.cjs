const { test } = require('node:test')
const assert = require('node:assert/strict')
const { translationKeys } = require('./i18n-audit.cjs')

test('a local section copy does not hide a missing global key in the same component file', () => {
  const source = `
    import { expertServiceCopy } from '@/modules/store/domain/expert-service-copy'
    function Local() { const t = expertServiceCopy(locale); return <p>{t.manager}</p> }
    function Global() { const { t } = useI18n(); return <p>{t.missingGlobalKey}</p> }
  `
  assert.deepEqual(translationKeys(source), ['missingGlobalKey'])
  assert.deepEqual(translationKeys('const t = useI18n(); t.missingGlobalKey'), ['missingGlobalKey'])
})
