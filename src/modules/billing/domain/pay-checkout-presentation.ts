export const checkoutAccents = { DEFAULT: 'رنگ موبوکام', OCEAN: 'آبی', JADE: 'سبز', PLUM: 'بنفش' } as const
export type PayCheckoutAccent = keyof typeof checkoutAccents
export type PayCheckoutBrand = { accent: PayCheckoutAccent; label: string }
export type PayCheckoutBrandSettings = PayCheckoutBrand & { version: number }
export type PayFunnel = { issued: number; opened: number; observedOpened: number; verified: number; started: number; paid: number; awaiting: number }

export function checkoutAccent(value: string): PayCheckoutAccent {
  return Object.hasOwn(checkoutAccents, value) ? value as PayCheckoutAccent : 'DEFAULT'
}
