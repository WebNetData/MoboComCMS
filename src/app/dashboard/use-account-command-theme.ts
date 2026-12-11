import { useSyncExternalStore } from 'react'

const accountScope = () => document.querySelector<HTMLElement>('[data-section-theme-target="account"]')

function observeAccountTheme(onChange: () => void) {
  const scope = accountScope()
  if (!scope) return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(scope, { attributes: true, attributeFilter: ['data-section-theme'] })
  return () => observer.disconnect()
}

const selectedCommandTheme = () => accountScope()?.dataset.sectionTheme === 'account-command'

export function useAccountCommandTheme() {
  return useSyncExternalStore(observeAccountTheme, selectedCommandTheme, () => false)
}
