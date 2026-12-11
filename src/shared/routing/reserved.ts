import { translatedLocales } from '@/i18n/publication-languages'

/** Top-level names the app, the framework or the platform already own. */
export const RESERVED_SEGMENTS = new Set([
  ...translatedLocales,
  'blog', 'businesses', 'celebrities', 'cinema', 'forum', 'games', 'music', 'products', 'prompts', 'software',
  'api', 'admin', '_next', 'static', 'public', 'uploads', 'files', 'media', 'assets', 'login', 'logout', 'register', 'signup', 'dashboard', 'account',
  'checkout', 'cart', 'payment', 'invoice', 'miniapp', 'telegram', 'reseller', 'ext', 'p', 's', 'pwa-icon', 'offline', 'robots.txt', 'sitemap.xml',
  'feed.xml', 'llms.txt', 'manifest.webmanifest', 'favicon.ico', 'favicon.svg', 'og.png', 'builder-preview', 'shipping', 'forms', 'subscription', 'trial',
  'u', 'user', 'users', 'profile', 'people', 'feed', 'notifications', 'settings', 'search', 'copyright', 'favorites', 'compare', 'plans', 'vip',
  'activity', 'advertise', 'collections', 'forgot-password', 'reset-password', 'welcome', 'install', 'maintenance', 'section-locked', 'repository', 'studios', 'indexnow-key.txt',
  'dl', 'forwarder', 'watch', 'track', 'newsletter', 'seller', 'shop', 'chat',
])
