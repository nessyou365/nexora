const ACCOUNT_KEY = 'nexora-demo:accounts'
const PROFILE_KEY = 'nexora-profile'

function readAccounts() {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || '{}') } catch { return {} }
}

function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  window.dispatchEvent(new CustomEvent('nexora:profile-updated', { detail: profile }))
}

async function passwordHash(password, salt) {
  if (!globalThis.crypto?.subtle) throw new Error('Demo sign in needs a secure browser context. Open the app on localhost or HTTPS.')
  const bytes = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
}

export const demoAuth = {
  async signUp({ email, password, fullName, university }) {
    const normalizedEmail = email.trim().toLowerCase()
    const accounts = readAccounts()
    if (accounts[normalizedEmail]) throw new Error('An account with this email already exists. Sign in instead.')
    const salt = crypto.randomUUID()
    const profile = { id: crypto.randomUUID(), full_name: fullName.trim(), university: university.trim(), bio: '', department: '', avatar_url: '', interests: [], skills: [] }
    accounts[normalizedEmail] = { salt, passwordHash: await passwordHash(password, salt), profile }
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accounts))
    this.setActiveEmail(normalizedEmail)
    saveProfile(profile)
    return profile
  },
  async signIn(email, password) {
    const normalizedEmail = email.trim().toLowerCase()
    const account = readAccounts()[normalizedEmail]
    if (!account) throw new Error('No demo account exists for this email. Create an account first.')
    if (await passwordHash(password, account.salt) !== account.passwordHash) throw new Error('The password is incorrect. Please try again.')
    this.setActiveEmail(normalizedEmail)
    saveProfile(account.profile)
    return account.profile
  },
  updateProfile(changes) {
    const email = localStorage.getItem('nexora-demo:active-email')
    const accounts = readAccounts()
    const profile = { ...(JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}')), ...changes }
    saveProfile(profile)
    if (email && accounts[email]) {
      accounts[email].profile = profile
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accounts))
    }
    return profile
  },
  setActiveEmail(email) { localStorage.setItem('nexora-demo:active-email', email.trim().toLowerCase()) },
  getCurrentUserId() {
    const email = localStorage.getItem('nexora-demo:active-email')
    return email ? readAccounts()[email]?.profile?.id || null : null
  },
  listProfiles() {
    const accounts = readAccounts()
    let changed = false
    const profiles = Object.entries(accounts).map(([email, account]) => {
      if (!account.profile.id) { account.profile.id = crypto.randomUUID(); changed = true }
      return { ...account.profile, id: account.profile.id }
    })
    if (changed) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accounts))
    return profiles
  },
  signOut() {
    localStorage.removeItem('nexora-demo:active-email')
    localStorage.removeItem(PROFILE_KEY)
    window.dispatchEvent(new CustomEvent('nexora:profile-updated', { detail: {} }))
  },
}
