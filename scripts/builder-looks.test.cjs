const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()

const { applyBuilderLook, BUILDER_LOOKS, currentLook } = load('src/app/admin/builder/builder-looks')
const { advancedCss, validateAdvancedStyle } = load('src/modules/site/domain/builder-style')

test('a surface choice preserves existing responsive settings and motion', () => {
  const prior = validateAdvancedStyle({
    paddingM: { t: 12, r: 0, b: 0, l: 0 }, color: 'kit:c1',
    borderWidth: 3, customCss: 'selector { max-width: 720px; }',
    shadow: 'md', textFx: 'outline', pointer: 'magnet', motion: 'up',
  })
  const applied = applyBuilderLook(prior, 'surface', 'glass')
  assert.deepEqual(applied, { ...prior, surface: 'glass' })
  assert.equal(currentLook(applied, 'surface'), 'glass')
  assert.equal(currentLook(applied, 'motion'), 'custom')
  assert.deepEqual(applyBuilderLook(applied, 'surface', null), prior)
  assert.equal(applyBuilderLook(applied, 'motion', 'glass'), applied)
})

test('replacing custom motion clears its group and preserves document styling', () => {
  const prior = validateAdvancedStyle({
    surface: 'grid', hover: 'shine', motion: 'flip', scrollFx: 'blur', loop: 'spin', parallax: -25,
    motionPath: { trigger: 'load', points: [[90, 0], [60, 25], [0, 15]] },
    sticky: 'top', stickyOffset: 32, textFx: 'outline',
  })
  const applied = applyBuilderLook(prior, 'motion', 'tilt')
  assert.deepEqual(applied, { surface: 'grid', pointer: 'tilt', sticky: 'top', stickyOffset: 32, textFx: 'outline' })
  assert.equal(currentLook(applied, 'motion'), 'tilt')
  assert.equal(currentLook(applied, 'surface'), 'grid')
  assert.deepEqual(applyBuilderLook(applied, 'motion', null), { surface: 'grid', sticky: 'top', stickyOffset: 32, textFx: 'outline' })
  assert.equal(applyBuilderLook({ hover: 'lift' }, 'motion', null), undefined)
})

test('each recipe uses the renderer and keeps its reduced-motion rules', () => {
  for (const [group, recipes] of Object.entries(BUILDER_LOOKS)) {
    for (const recipe of recipes) {
      const value = applyBuilderLook(undefined, group, recipe.id)
      assert.equal(currentLook(value, group), recipe.id)
      assert.ok(advancedCss('recipe-test', value).includes('.br-x-recipe-test'))
      assert.equal(applyBuilderLook(value, group, null), undefined)
    }
  }
  for (const [group, recipe] of [['surface', 'aurora'], ['motion', 'reveal'], ['motion', 'lift'], ['motion', 'depth'], ['motion', 'tilt']]) {
    const rules = advancedCss('recipe-test', applyBuilderLook(undefined, group, recipe))
    assert.match(rules, /prefers-reduced-motion: (?:no-preference|reduce)/)
  }
})
