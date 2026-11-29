import { anchorRuleId } from './group-anchor'
import { createGroupMemory } from './group-memory'
import { generateMatcherRegex } from './matcher-regex'
import type { GroupConfiguration } from './types'

type ChromeApi = Pick<
  typeof chrome,
  'tabs' | 'tabGroups' | 'windows' | 'storage' | 'runtime'
>
type PendingTab = {
  startedAt: number
  initialGroupId: number
  awaitingNavigation?: boolean
}
type GroupBinding = {
  groupId: number
  ruleTitle: string
  windowId?: number
  contentOnly?: boolean
  nativeTitle?: string
  nativeColor?: GroupConfiguration['color']
}
const PREFIX = 'group-once:pending:'
const HANDLED_PREFIX = 'group-once:handled:'
const TARGET_PREFIX = 'group-once:target:'
const SESSION_KEY = 'group-once:session'
// Chrome emits onCreated for restored tabs, too, and has no restored flag.
// Protect the startup burst until tab creation has been quiet for three seconds.
const RESTORE_QUIET_MS = 3_000
const SETTLE_MS = 750
const MAX_WAIT_MS = 12_000

/** A new-tab page is a placeholder, not the tab's first destination. */
export function isNewTabPlaceholder(url: string) {
  return (
    !url ||
    /^about:blank(?:[?#]|$)/i.test(url) ||
    /^chrome:\/\/(?:newtab|new-tab-page|new-tab-page-third-party)(?:[/?#]|$)/i.test(
      url,
    )
  )
}

/** First matching rule wins. A title exclusion falls through to the next rule. */
export function matchNewTab(tab: chrome.tabs.Tab, groups: GroupConfiguration[]) {
  const url = tab.pendingUrl || tab.url || ''
  if (isNewTabPlaceholder(url)) return undefined
  const title = (tab.title || '').toLocaleLowerCase()
  return groups.find(group => {
    if (
      group.options.excludedTitles?.some(
        text => text.trim() && title.includes(text.trim().toLocaleLowerCase()),
      )
    )
      return false
    return group.matchers.some(pattern => {
      try {
        return generateMatcherRegex(pattern).test(url)
      } catch {
        return false
      }
    })
  })
}

export function createDefaultGroups(nativeGroups: chrome.tabGroups.TabGroup[]) {
  return ['GPT', 'Default'].map((title, index): GroupConfiguration => {
    const existing = nativeGroups.find(
      group => group.title?.toLocaleLowerCase() === title.toLocaleLowerCase(),
    )
    return {
      id: crypto.randomUUID(),
      title: existing?.title ?? title,
      color: existing?.color ?? (index === 0 ? 'green' : 'grey'),
      matchers:
        index === 0 ? ['https://chatgpt.com/*', 'https://chat.openai.com/*'] : ['*'],
      options: { strict: false, merge: false, excludedTitles: [] },
    }
  })
}

/**
 * Decide once for an ungrouped new tab after its first page settles.
 * Existing or inherited membership always takes precedence over URL rules.
 * Session storage keeps pending decisions alive across service-worker restarts.
 * Delete a pending record BEFORE grouping so later events are inert.
 */
export function registerOnceRouter(
  api: ChromeApi,
  loadConfigurations: () => Promise<() => GroupConfiguration[]>,
) {
  const pending = new Map<number, PendingTab>()
  const handled = new Set<number>()
  // Capture membership synchronously: an assignment may already be awaiting
  // Chrome queries when a user groups (and possibly ungroups) the tab.
  const groupedTabs = new Set<number>()
  const bindings = new Map<string, GroupBinding>()
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  let getGroups: () => GroupConfiguration[] = () => []
  const memory = createGroupMemory(
    api.storage.local,
    api.runtime.getURL?.('group-anchor.html'),
    () => getGroups(),
  )
  let ready: Promise<void>
  let queue = Promise.resolve()
  let groupQueue = Promise.resolve()
  let restoreUntil = 0
  let startupSeen = false
  let startupGeneration = 0
  // Take a baseline before awaiting configuration. On a cold start it protects
  // restored tabs. On a worker wake-up the tab that triggered onCreated can
  // already appear here, so the snapshot alone must not mark it as handled.
  const baseline = api.tabs.query({})

  function withGroupLock<T>(task: () => Promise<T>): Promise<T> {
    const result = groupQueue.then(task)
    groupQueue = result.then(
      () => {},
      () => {},
    )
    return result
  }

  function isProtectedTab(tabId: number, tab: chrome.tabs.Tab) {
    return (
      groupedTabs.has(tabId) ||
      tab.groupId !== -1 ||
      tab.pinned ||
      (tab.splitViewId !== undefined && tab.splitViewId !== -1)
    )
  }

  function enqueue(task: () => Promise<void>) {
    queue = queue
      .then(() => ready)
      .then(task)
      .catch(error => {
        console.error('Could not group new tab:', error)
      })
    return queue
  }

  async function forget(tabId: number) {
    clearTimeout(timers.get(tabId))
    timers.delete(tabId)
    pending.delete(tabId)
    await api.storage.session.remove(PREFIX + tabId)
    handled.add(tabId)
    await api.storage.session.set({ [HANDLED_PREFIX + tabId]: true })
  }

  async function protectStartup(startedAt: number) {
    restoreUntil = Math.max(restoreUntil, startedAt + RESTORE_QUIET_MS)
    await api.storage.session.set({
      [SESSION_KEY]: { restoreUntil },
    })
  }

  function matchingColorGroups(
    rule: GroupConfiguration,
    target: Pick<chrome.tabGroups.TabGroup, 'windowId' | 'color'> & { id?: number },
    snapshot: { groups: chrome.tabGroups.TabGroup[]; tabs: chrome.tabs.Tab[] },
  ) {
    // Keep automatic-only rules unchanged. Persistent colors identify a group
    // only when exactly one configured rule uses them.
    if (
      !rule.options.keepOpen ||
      getGroups().some(other => other.id !== rule.id && other.color === target.color)
    )
      return []
    const reserved = new Set(
      [...bindings.entries()]
        .filter(([key]) => !key.startsWith(`${TARGET_PREFIX}${rule.id}:`))
        .map(([, binding]) => binding.groupId),
    )
    const base = api.runtime.getURL?.('group-anchor.html')
    for (const tab of snapshot.tabs) {
      const owner = anchorRuleId(tab.pendingUrl || tab.url || '', base)
      if (owner && owner !== rule.id) reserved.add(tab.groupId)
    }
    const hasPages = (group: chrome.tabGroups.TabGroup) =>
      snapshot.tabs.some(
        tab =>
          tab.groupId === group.id &&
          tab.windowId === group.windowId &&
          !anchorRuleId(tab.pendingUrl || tab.url || '', base),
      )
    return snapshot.groups
      .filter(
        group =>
          group.windowId === target.windowId &&
          group.color === target.color &&
          !group.shared &&
          !reserved.has(group.id),
      )
      .sort(
        (a, b) =>
          Number(hasPages(b)) - Number(hasPages(a)) ||
          Number(b.id === target.id) - Number(a.id === target.id) ||
          a.id - b.id,
      )
  }

  async function findTarget(
    rule: GroupConfiguration,
    window: chrome.windows.Window,
    snapshot?: { groups: chrome.tabGroups.TabGroup[]; tabs: chrome.tabs.Tab[] },
    explicitOpen = false,
  ): Promise<{
    group?: chrome.tabGroups.TabGroup
    anchors: chrome.tabs.Tab[]
    blocked?: 'restoring' | 'ambiguous'
  }> {
    const [groups, tabs] = snapshot
      ? [snapshot.groups, snapshot.tabs]
      : await Promise.all([api.tabGroups.query({}), api.tabs.query({})])
    const scope = window.incognito ? ':private' : ':normal'
    const key = `${TARGET_PREFIX}${rule.id}${scope}`
    const title = rule.title.toLocaleLowerCase()
    const binding = bindings.get(key)
    const base = api.runtime.getURL?.('group-anchor.html')
    const anchors: chrome.tabs.Tab[] = []
    const owners = new Map<number, Set<string>>()
    for (const tab of tabs) {
      if (tab.incognito !== window.incognito) continue
      const id = anchorRuleId(tab.pendingUrl || tab.url || '', base)
      if (!id) continue
      if (id === rule.id) anchors.push(tab)
      if (tab.groupId === -1) continue
      const claims = owners.get(tab.groupId) ?? new Set<string>()
      claims.add(id)
      owners.set(tab.groupId, claims)
    }
    const marked = groups.filter(
      group =>
        owners.get(group.id)?.size === 1 &&
        anchors.some(
          tab => tab.groupId === group.id && tab.windowId === group.windowId,
        ),
    )
    async function inScope(group: chrome.tabGroups.TabGroup) {
      try {
        const candidate =
          group.windowId === window.id
            ? window
            : await api.windows.get(group.windowId)
        return (
          candidate.type === 'normal' && candidate.incognito === window.incognito
        )
      } catch {
        return false
      }
    }
    const bound =
      binding?.ruleTitle === title
        ? groups.find(group => group.id === binding.groupId && !owners.has(group.id))
        : undefined
    // A deliberately removed placeholder must not transfer this binding to a
    // leftover duplicate marker in another group during the same session.
    if (binding?.contentOnly && bound && (await inScope(bound)))
      return { group: bound, anchors }
    // A restored anchor outranks transient numeric IDs, titles and colors.
    for (const group of marked.sort((a, b) => a.id - b.id)) {
      if (group.id === binding?.groupId && (await inScope(group)))
        return { group, anchors }
    }
    for (const group of marked) {
      if (await inScope(group)) return { group, anchors }
    }
    // Chrome can report the tab before its group is queryable.
    if (anchors.some(tab => tab.groupId !== -1))
      return { anchors, blocked: 'restoring' }
    if (bound && (await inScope(bound))) return { group: bound, anchors }

    const reserved = new Set(
      getGroups()
        .filter(other => other.id !== rule.id)
        .map(other => bindings.get(`${TARGET_PREFIX}${other.id}${scope}`)?.groupId),
    )
    const matches = []
    const available = []
    for (const group of groups) {
      if (owners.has(group.id) || reserved.has(group.id)) continue
      if (await inScope(group)) available.push(group)
      if (
        rule.options.keepOpen &&
        !explicitOpen &&
        binding?.windowId !== undefined &&
        group.windowId !== binding.windowId
      )
        continue
      if ((group.title ?? '').toLocaleLowerCase() !== title) continue
      if (!title && group.color !== rule.color) continue
      if (await inScope(group)) matches.push(group)
    }
    let remembered: Awaited<ReturnType<typeof memory.find>> = {}
    if (!window.incognito) {
      remembered = await memory.find(
        rule,
        available,
        tabs.filter(tab => !tab.incognito),
      )
      if (remembered.group) return { group: remembered.group, anchors }
    }
    // Reuse collapsed and renamed groups before creating a placeholder. Never
    // transfer a saved owner to another window merely because its window closed.
    const colorMatches = matchingColorGroups(
      rule,
      {
        windowId: explicitOpen ? window.id! : (binding?.windowId ?? window.id!),
        color: rule.color,
      },
      { groups: available, tabs },
    )
    if (colorMatches.length) return { group: colorMatches[0], anchors }
    if (remembered.ambiguous) return { anchors, blocked: 'ambiguous' }
    // Shared configuration colors still require the existing identity checks.
    if (matches.length > 1 || (!title && matches.length))
      return { anchors, blocked: 'ambiguous' }
    return { group: matches[0], anchors }
  }

  async function bindTarget(
    rule: GroupConfiguration,
    group: Pick<chrome.tabGroups.TabGroup, 'id' | 'windowId'> &
      Partial<Pick<chrome.tabGroups.TabGroup, 'title' | 'color'>>,
    incognito: boolean,
    contentOnly?: boolean,
  ) {
    const key = `${TARGET_PREFIX}${rule.id}:${incognito ? 'private' : 'normal'}`
    const previous = bindings.get(key)
    const binding = {
      groupId: group.id,
      ruleTitle: rule.title.toLocaleLowerCase(),
      windowId: group.windowId,
      contentOnly:
        contentOnly ??
        (previous?.groupId === group.id ? previous.contentOnly : false),
      nativeTitle:
        group.title ??
        (previous?.groupId === group.id ? previous.nativeTitle : undefined),
      nativeColor:
        group.color ??
        (previous?.groupId === group.id ? previous.nativeColor : undefined),
    }
    if (
      previous?.groupId === binding.groupId &&
      previous.ruleTitle === binding.ruleTitle &&
      previous.windowId === binding.windowId &&
      previous.contentOnly === binding.contentOnly &&
      previous.nativeTitle === binding.nativeTitle &&
      previous.nativeColor === binding.nativeColor
    )
      return
    bindings.set(key, binding)
    await api.storage.session.set({ [key]: binding })
  }

  async function assign(
    tabId: number,
    rule: GroupConfiguration,
    expected: chrome.tabs.Tab,
  ) {
    const generation = startupGeneration
    const tab = await api.tabs.get(tabId)
    if (
      isProtectedTab(tabId, tab) ||
      expected.groupId !== -1 ||
      tab.windowId !== expected.windowId
    )
      return
    const window = await api.windows.get(tab.windowId)
    if (window.type !== 'normal') return
    const { group: target, anchors, blocked } = await findTarget(rule, window)
    if (blocked || (!target && anchors.length)) return
    // Keep the saved owner even after its window closes. Only an explicit Open
    // action or a fresh browser session may reopen a persistent group elsewhere.
    const ownerWindow = bindings.get(
      `${TARGET_PREFIX}${rule.id}:${window.incognito ? 'private' : 'normal'}`,
    )?.windowId
    if (
      !target &&
      rule.options.keepOpen &&
      ownerWindow !== undefined &&
      ownerWindow !== window.id
    )
      return
    if (target && generation === startupGeneration && Date.now() > restoreUntil) {
      await bindTarget(rule, target, window.incognito)
    }
    // Respect a manual move/pin while the asynchronous queries were running.
    const latest = await api.tabs.get(tabId)
    if (
      isProtectedTab(tabId, latest) ||
      generation !== startupGeneration ||
      Date.now() <= restoreUntil ||
      latest.windowId !== tab.windowId
    )
      return
    if (target) {
      if (target.windowId !== latest.windowId) return
      await api.tabs.group({ tabIds: [tabId], groupId: target.id })
    } else {
      const id = await api.tabs.group({
        tabIds: [tabId],
        createProperties: { windowId: tab.windowId },
      })
      await api.tabGroups.update(id, { title: rule.title, color: rule.color })
      await bindTarget(rule, { id, windowId: tab.windowId }, window.incognito)
    }
  }

  async function decide(tabId: number) {
    const record = pending.get(tabId)
    if (!record) return
    let tab: chrome.tabs.Tab
    try {
      tab = await api.tabs.get(tabId)
    } catch {
      await forget(tabId)
      return
    }
    await forget(tabId)
    if (
      record.startedAt <= restoreUntil ||
      record.initialGroupId !== -1 ||
      isProtectedTab(tabId, tab)
    )
      return
    const rule = matchNewTab(tab, getGroups())
    if (rule) await withGroupLock(() => assign(tabId, rule, tab))
  }

  async function schedule(tabId: number) {
    const record = pending.get(tabId)
    if (!record) return
    let tab: chrome.tabs.Tab
    try {
      tab = await api.tabs.get(tabId)
    } catch {
      await forget(tabId)
      return
    }
    // Also cancel old pending records which accepted an inherited group.
    if (record.initialGroupId !== -1 || isProtectedTab(tabId, tab)) {
      await forget(tabId)
      return
    }
    clearTimeout(timers.get(tabId))
    timers.delete(tabId)
    if (isNewTabPlaceholder(tab.pendingUrl || tab.url || '')) {
      if (!record.awaitingNavigation) {
        record.awaitingNavigation = true
        await api.storage.session.set({ [PREFIX + tabId]: record })
      }
      return
    }
    if (record.awaitingNavigation) {
      record.startedAt = Date.now()
      delete record.awaitingNavigation
      await api.storage.session.set({ [PREFIX + tabId]: record })
    }
    const remaining = Math.max(0, MAX_WAIT_MS - (Date.now() - record.startedAt))
    const delay =
      tab.status === 'complete' ? Math.min(SETTLE_MS, remaining) : remaining
    timers.set(
      tabId,
      setTimeout(() => {
        void enqueue(() => decide(tabId))
      }, delay),
    )
  }

  const onCreated = (tab: chrome.tabs.Tab) => {
    if (tab.id === undefined) return
    const tabId = tab.id
    if (tab.groupId !== -1) groupedTabs.add(tabId)
    const record = { startedAt: Date.now(), initialGroupId: tab.groupId }
    void enqueue(async () => {
      if (handled.has(tabId)) return
      if (record.startedAt <= restoreUntil) {
        await protectStartup(record.startedAt)
        await forget(tabId)
        return
      }
      // Lazy session restoration can happen after the initial startup burst.
      const anchorBase = api.runtime.getURL?.('group-anchor.html')
      const ownAnchor =
        anchorBase && (tab.pendingUrl || tab.url || '').split('?')[0] === anchorBase
      if (
        ownAnchor ||
        tab.groupId !== -1 ||
        tab.discarded ||
        tab.status === 'unloaded'
      ) {
        await forget(tabId)
        return
      }
      pending.set(tabId, record)
      await api.storage.session.set({ [PREFIX + tabId]: record })
      await schedule(tabId)
    })
  }
  const onUpdated = (tabId: number, changes: chrome.tabs.OnUpdatedInfo) => {
    if (changes.groupId !== undefined && changes.groupId !== -1)
      groupedTabs.add(tabId)
    void enqueue(async () => {
      if (!pending.has(tabId)) return
      if (changes.groupId !== undefined) {
        if (changes.groupId !== -1) await forget(tabId)
        else await schedule(tabId)
        return
      }
      if (changes.pinned === true) {
        await forget(tabId)
        return
      }
      if (
        changes.url !== undefined ||
        changes.title !== undefined ||
        changes.status !== undefined
      ) {
        await schedule(tabId)
      }
    })
  }
  const onRemoved = (tabId: number) => {
    groupedTabs.delete(tabId)
    void enqueue(async () => {
      await forget(tabId)
      handled.delete(tabId)
      await api.storage.session.remove(HANDLED_PREFIX + tabId)
    })
  }
  const onDetached = (tabId: number) => {
    void enqueue(() => forget(tabId))
  }
  const onStartup = () => {
    // Set the barrier synchronously: tab events may precede or follow this
    // event, and the configuration loader may still be running.
    startupSeen = true
    startupGeneration++
    const bindingKeys = [...bindings.keys()]
    bindings.clear()
    restoreUntil = Date.now() + RESTORE_QUIET_MS
    void enqueue(async () => {
      await protectStartup(Date.now())
      for (const key of bindingKeys) await api.storage.session.remove(key)
      for (const tabId of pending.keys()) await forget(tabId)
    })
  }
  api.tabs.onCreated.addListener(onCreated)
  api.tabs.onUpdated.addListener(onUpdated)
  api.tabs.onRemoved.addListener(onRemoved)
  api.tabs.onDetached.addListener(onDetached)
  api.runtime.onStartup.addListener(onStartup)

  ready = (async () => {
    getGroups = await loadConfigurations()
    const stored = await api.storage.session.get(null)
    const session = stored[SESSION_KEY]
    const savedRestoreUntil =
      session &&
      typeof session === 'object' &&
      'restoreUntil' in session &&
      typeof session.restoreUntil === 'number' &&
      Number.isFinite(session.restoreUntil)
        ? session.restoreUntil
        : undefined
    const hasSession = savedRestoreUntil !== undefined
    if (hasSession && !startupSeen) {
      restoreUntil = savedRestoreUntil
    } else {
      // Session storage is cleared on a full browser restart/extension reload,
      // unlike an MV3 worker wake-up. Never reuse old numeric IDs across boots.
      await protectStartup(Date.now())
    }
    const existing = await baseline
    const liveIds = new Set(existing.map(tab => tab.id))
    for (const [key, value] of Object.entries(stored)) {
      if (key.startsWith(TARGET_PREFIX)) {
        if (
          hasSession &&
          !startupSeen &&
          value &&
          typeof value === 'object' &&
          'groupId' in value &&
          Number.isInteger(value.groupId) &&
          'ruleTitle' in value &&
          typeof value.ruleTitle === 'string' &&
          getGroups().some(
            rule =>
              key === `${TARGET_PREFIX}${rule.id}:normal` ||
              key === `${TARGET_PREFIX}${rule.id}:private`,
          )
        ) {
          bindings.set(key, value as GroupBinding)
        } else await api.storage.session.remove(key)
        continue
      }
      if (key.startsWith(HANDLED_PREFIX)) {
        const tabId = Number(key.slice(HANDLED_PREFIX.length))
        if (Number.isInteger(tabId) && liveIds.has(tabId)) handled.add(tabId)
        else await api.storage.session.remove(key)
        continue
      }
      if (!key.startsWith(PREFIX)) continue
      const tabId = Number(key.slice(PREFIX.length))
      if (
        !Number.isInteger(tabId) ||
        !value ||
        typeof value !== 'object' ||
        !('startedAt' in value) ||
        typeof value.startedAt !== 'number' ||
        !('initialGroupId' in value) ||
        typeof value.initialGroupId !== 'number'
      )
        continue
      if (!hasSession || startupSeen || !liveIds.has(tabId)) {
        await api.storage.session.remove(key)
        continue
      }
      pending.set(tabId, value as PendingTab)
      await schedule(tabId)
    }
    const retained: Record<string, boolean> = {}
    if (!hasSession || startupSeen) {
      for (const tab of existing) {
        if (tab.id !== undefined && !pending.has(tab.id) && !handled.has(tab.id)) {
          handled.add(tab.id)
          retained[HANDLED_PREFIX + tab.id] = true
        }
      }
    }
    if (Object.keys(retained).length) await api.storage.session.set(retained)
  })()

  return {
    ready,
    findTarget,
    bindTarget,
    matchingColorGroups,
    rememberMembers: async (
      rule: GroupConfiguration,
      group: chrome.tabGroups.TabGroup,
      tabs: chrome.tabs.Tab[],
      incognito: boolean,
    ) => {
      if (!incognito) await memory.remember(rule, group, tabs)
      await bindTarget(rule, group, incognito, true)
    },
    pruneMemory: memory.prune,
    placeholderAppearance: async (rule: GroupConfiguration, incognito: boolean) => {
      const binding = bindings.get(
        `${TARGET_PREFIX}${rule.id}:${incognito ? 'private' : 'normal'}`,
      )
      if (
        binding?.ruleTitle === rule.title.toLocaleLowerCase() &&
        binding.nativeTitle !== undefined &&
        binding.nativeColor
      )
        return { title: binding.nativeTitle, color: binding.nativeColor }
      return incognito ? undefined : memory.appearance(rule)
    },
    boundWindow: (id: string, incognito: boolean) =>
      bindings.get(`${TARGET_PREFIX}${id}:${incognito ? 'private' : 'normal'}`)
        ?.windowId,
    boundGroup: (id: string, incognito: boolean) =>
      bindings.get(`${TARGET_PREFIX}${id}:${incognito ? 'private' : 'normal'}`)
        ?.groupId,
    startupDelay: () => Math.max(0, restoreUntil - Date.now() + 1),
    withGroupLock,
    // Disposal retains session records, just as service-worker sleep does.
    dispose() {
      for (const timer of timers.values()) clearTimeout(timer)
      api.tabs.onCreated.removeListener(onCreated)
      api.tabs.onUpdated.removeListener(onUpdated)
      api.tabs.onRemoved.removeListener(onRemoved)
      api.tabs.onDetached.removeListener(onDetached)
      api.runtime.onStartup.removeListener(onStartup)
    },
    idle: () => queue,
  }
}
