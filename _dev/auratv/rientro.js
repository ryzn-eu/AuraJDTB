// No injected scripts, content access, cookies or browsing history.
// A launch is accepted only from the top-level Aura origin in this package.
const aura = new URL(chrome.runtime.getManifest().externally_connectable.matches[0]).origin
const memory = chrome.storage.session
const pending = new Map()
const validId = id => typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id)
const validSlug = slug => typeof slug === 'string' && /^[a-z0-9][a-z0-9_-]{0,179}$/.test(slug)

function route(url,slug) {
  if (!url) return
  const u = new URL(url)
  if (u.origin !== 'https://www.rakuten.tv') return
  if (u.pathname.replace(/\/$/,'') === '/it/player/movies/stream/' + slug) return 'player'
  if (/^\/(?:it(?:\/home)?\/?)?$/.test(u.pathname)) return 'home'
}

// Serialize each tab's events. Only the exact movie opened by Aura can arm a return.
function queue(tabId, task) {
  const key = String(tabId)
  const job = (pending.get(key) || Promise.resolve()).then(() => task(key))
    .catch(() => memory.remove(key).catch(() => {}))
    .finally(() => { if (pending.get(key) === job) pending.delete(key) })
  pending.set(key, job)
  return job
}

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (sender.frameId !== 0 || sender.origin !== aura || !Number.isInteger(sender.tab?.id) ||
      message?.version !== 1 || message.action !== 'prepare') return
  const {provider,id,slug} = message
  if (provider !== 'aura' && (provider !== 'rakuten_tv' || !validId(id) || !validSlug(slug))) return
  queue(sender.tab.id, async key => {
    await memory.remove(key)
    if (provider === 'rakuten_tv') {
      if (!await chrome.permissions.contains({origins:['https://www.rakuten.tv/*']})) return false
      await memory.set({[key]: {id,slug,time:Date.now(),player:false}})
    }
    return true
  }).then(ok => reply({ok:ok===true,version:1}))
  return true
})

function handle(tabId, url, manual) {
  return queue(tabId, async key => {
    const state = (await memory.get(key))[key]
    if (!state) return
    const age = Date.now() - state.time
    if (age < 0 || age > (state.player ? 21600000 : 30000) ||
        !validId(state.id) || !validSlug(state.slug)) return memory.remove(key)
    const page = route(url,state.slug)
    if (!manual && page === 'player') {
      if (!state.player) await memory.set({[key]: {...state, player: true}})
      return
    }
    // Aura may save the film fragment just before navigating to the player.
    if (!manual && !state.player && (!url || new URL(url).origin === aura)) return
    await memory.remove(key)
    if (!state.player || (manual ? page !== 'player' : page !== 'home')) return
    const current = await chrome.tabs.get(tabId)
    if (route(current.url,state.slug) !== page ||
        (current.pendingUrl && route(current.pendingUrl,state.slug) !== page)) return
    await chrome.tabs.update(tabId, {url: aura + '/#film/' + state.id})
  })
}

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.url || change.status === 'loading') handle(tabId, change.url || tab.url, false)
})
chrome.tabs.onRemoved.addListener(tabId => queue(tabId, key => memory.remove(key)))
chrome.action.onClicked.addListener(tab => handle(tab.id, tab.url, true))
