import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where,
} from 'firebase/firestore'
import { demoData } from './demo'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
}

export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.storageBucket && config.appId)
export const firebaseApp = firebaseConfigured ? (getApps()[0] || initializeApp(config)) : null
export const auth = firebaseApp ? getAuth(firebaseApp) : null
export const db = firebaseApp ? getFirestore(firebaseApp) : null
export const storage = firebaseApp ? getStorage(firebaseApp) : null

const relationFields = {
  'posts.author': ['author_id', 'profiles'], 'comments.author': ['author_id', 'profiles'],
  'ideas.author': ['author_id', 'profiles'], 'idea_comments.author': ['author_id', 'profiles'],
  'notifications.actor': ['actor_id', 'profiles'], 'events.organizer': ['organizer_id', 'profiles'],
  'events.club': ['club_id', 'clubs'], 'club_members.club': ['club_id', 'clubs'],
  'event_attendees.event': ['event_id', 'events'], 'user_challenges.challenge': ['challenge_id', 'challenges'],
  'user_achievements.achievement': ['achievement_id', 'achievements'],
  'conversation_members.profile': ['user_id', 'profiles'],
}

const parseSelection = (selection) => {
  const parts = []
  let current = '', depth = 0
  for (const char of selection || '*') {
    if (char === ',' && depth === 0) { if (current.trim()) parts.push(current.trim()); current = ''; continue }
    if (char === '(') depth += 1
    if (char === ')') depth -= 1
    current += char
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

const owns = (row, field) => field in row
const matchesFilter = (row, filter) => {
  const value = row[filter.field]
  if (filter.op === 'eq') return value === filter.value
  if (filter.op === 'neq') return value !== filter.value
  if (filter.op === 'in') return filter.value.includes(value)
  if (filter.op === 'ilike') return String(value ?? '').toLowerCase().includes(String(filter.value).replaceAll('%', '').toLowerCase())
  return true
}

class FirestoreQuery {
  constructor(table) { this.table = table; this.filters = []; this.selection = '*'; this.sort = null; this.max = null; this.action = 'select'; this.payload = null; this.conflict = null; this.singleMode = '' }
  select(fields = '*') { this.selection = fields; return this }
  eq(field, value) { this.filters.push({ field, op: 'eq', value }); return this }
  neq(field, value) { this.filters.push({ field, op: 'neq', value }); return this }
  in(field, value) { this.filters.push({ field, op: 'in', value }); return this }
  ilike(field, value) { this.filters.push({ field, op: 'ilike', value }); return this }
  order(field, options = {}) { this.sort = { field, ascending: options.ascending !== false }; return this }
  limit(value) { this.max = value; return this }
  maybeSingle() { this.singleMode = 'maybe'; return this.execute() }
  single() { this.singleMode = 'single'; return this.execute() }
  insert(rows) { this.action = 'insert'; this.payload = rows; return this }
  update(changes) { this.action = 'update'; this.payload = changes; return this }
  delete() { this.action = 'delete'; return this }
  upsert(rows, options = {}) { this.action = 'upsert'; this.payload = rows; this.conflict = options.onConflict?.split(',').map(x => x.trim()); return this }
  then(resolve, reject) { return this.execute().then(resolve, reject) }

  async _rows() {
    // Messages and user-owned collections must be constrained in Firestore itself so rules can authorize the query.
    const privateField = {
      messages: 'conversation_id', conversations: null, conversation_members: 'user_id',
      bookmarks: 'user_id', follows: 'follower_id', club_members: 'user_id',
      event_attendees: 'user_id', user_challenges: 'user_id', user_achievements: 'user_id',
      game_scores: 'user_id', notifications: 'recipient_id', idea_votes: 'user_id',
      post_likes: 'user_id', post_poll_votes: 'user_id', marketplace_items: 'seller_id',
    }[this.table]
    let firestoreQuery = collection(db, this.table)
    if (privateField) {
      const filter = this.filters.find(item => item.field === privateField && item.op === 'eq')
      if (!filter) return []
      firestoreQuery = query(firestoreQuery, where(privateField, '==', filter.value))
    } else if (this.table === 'messages') {
      const filter = this.filters.find(item => item.field === 'conversation_id' && item.op === 'eq')
      if (!filter) return []
      firestoreQuery = query(firestoreQuery, where('conversation_id', '==', filter.value))
    }
    const snapshot = await getDocs(firestoreQuery)
    let rows = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
    rows = rows.filter(row => this.filters.every(filter => matchesFilter(row, filter)))
    if (this.sort) rows.sort((a, b) => {
      const left = a[this.sort.field], right = b[this.sort.field]
      const cmp = left == null ? (right == null ? 0 : -1) : right == null ? 1 : String(left).localeCompare(String(right))
      return this.sort.ascending ? cmp : -cmp
    })
    if (this.max != null) rows = rows.slice(0, this.max)
    return Promise.all(rows.map(row => this._selectRow(row)))
  }

  async _selectRow(row) {
    const fields = parseSelection(this.selection)
    if (fields.includes('*')) return row
    const output = {}
    for (const field of fields) {
      const aggregate = field.match(/^([\w]+)\(count\)$/)
      if (aggregate) {
        const childTable = aggregate[1]
        const foreignKey = childTable === 'post_likes' || childTable === 'comments' ? 'post_id' : 'idea_id'
        const countRows = await getDocs(query(collection(db, childTable), where(foreignKey, '==', row.id)))
        output[childTable] = [{ count: countRows.size }]
        continue
      }
      const relation = field.match(/^(?:(\w+):)?([\w]+)(?:![\w]+)?\(([^)]+)\)$/)
      if (relation) {
        const [, alias = relation[2], target, nestedFields] = relation
        const config = relationFields[`${this.table}.${alias}`] || relationFields[`${this.table}.${target}`]
        const relationId = config ? row[config[0]] : row[`${alias}_id`] || row[`${target}_id`]
        let value = null
        if (relationId) {
          const related = await getDoc(doc(db, target, relationId))
          if (related.exists()) {
            const raw = related.data(), selected = {}
            for (const key of parseSelection(nestedFields)) if (key === '*' || key in raw) selected[key] = raw[key]
            value = { id: related.id, ...selected }
          }
        }
        if (!value && ['challenge','achievement','event','club'].includes(alias)) value = { slug: relationId || '' }
        output[alias] = value
        continue
      }
      if (owns(row, field)) output[field] = row[field]
    }
    if (!('id' in output) && fields.includes('id')) output.id = row.id
    return output
  }

  async execute() {
    if (!firebaseConfigured) {
      try {
        if (this.action === 'select') {
          let rows = await demoData.list(this.table)
          rows = rows.filter(row => this.filters.every(filter => matchesFilter(row, filter)))
          if (this.sort) rows.sort((a,b) => String(a[this.sort.field]||'').localeCompare(String(b[this.sort.field]||''))*(this.sort.ascending?1:-1))
          if (this.max != null) rows = rows.slice(0,this.max)
          return this._shape(rows)
        }
        if (this.action === 'insert' || this.action === 'upsert') {
          const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
          const created = await Promise.all(rows.map(row => demoData.insert(this.table,row)))
          return this._shape(created)
        }
        if (this.action === 'update') {
          const rows = (await demoData.list(this.table)).filter(row => this.filters.every(f => matchesFilter(row,f)))
          const changed = await Promise.all(rows.map(row => demoData.update(this.table,row.id,this.payload)))
          return this._shape(changed)
        }
        const rows = (await demoData.list(this.table)).filter(row=>this.filters.every(f=>matchesFilter(row,f)))
        await Promise.all(rows.map(row=>demoData.remove(this.table,row.id)))
        return { data: null, error: null }
      } catch (error) { return { data: null, error } }
    }
    try {
      if (this.action === 'select') return this._shape(await this._rows())
      if (this.action === 'insert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
        const created = await Promise.all(rows.map(async row => {
          if (row.id) { await setDoc(doc(db,this.table,row.id),row); return { ...row } }
          const ref = await addDoc(collection(db,this.table),row); return { id:ref.id,...row }
        }))
        return this._shape(created)
      }
      if (this.action === 'upsert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
        const saved = await Promise.all(rows.map(async row => {
          const id = row.id || (this.conflict?.length ? this.conflict.map(key=>row[key]).join('_') : '')
          if (!id) throw new Error(`Upsert on ${this.table} needs an id or conflict key.`)
          await setDoc(doc(db,this.table,id),row,{merge:true}); return { id,...row }
        }))
        return this._shape(saved)
      }
      const rows = await this._rows()
      if (this.action === 'update') {
        await Promise.all(rows.map(row=>updateDoc(doc(db,this.table,row.id),this.payload)))
        return this._shape(rows.map(row=>({ ...row,...this.payload })))
      }
      await Promise.all(rows.map(row=>deleteDoc(doc(db,this.table,row.id))))
      return { data: null, error: null }
    } catch (error) { return { data: null, error } }
  }

  _shape(rows) {
    if (this.singleMode === 'single') return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: new Error(rows.length ? 'Expected one matching document.' : 'No matching document found.') }
    if (this.singleMode === 'maybe') return rows.length <= 1 ? { data: rows[0] || null, error: null } : { data: null, error: new Error('Expected zero or one matching document.') }
    return { data: rows, error: null }
  }
}

export const firebaseData = {
  from: table => new FirestoreQuery(table),
  channel(name) {
    const subscriptions = []
    const channel = {
      on(_eventName, config, callback) { subscriptions.push({ config, callback }); return channel },
      subscribe() {
        for (const { config, callback } of subscriptions) {
          const target = collection(db, config.table)
          const filter = config.filter?.match(/^(\w+)=eq\.(.+)$/)
          const watched = filter ? query(target, where(filter[1], '==', filter[2])) : target
          let first = true
          const stop = onSnapshot(watched, snapshot => {
            if (first) { first = false; return }
            snapshot.docChanges().forEach(change => callback({ eventType: change.type.toUpperCase(), new: { id: change.doc.id, ...change.doc.data() }, old: null }))
          }, error => console.error(`[Firebase realtime: ${name}]`, error))
          stops.set(channel, [...(stops.get(channel)||[]),stop])
        }
        return channel
      },
    }
    return channel
  },
  removeChannel(channel) { (stops.get(channel)||[]).forEach(stop=>stop());stops.delete(channel) },
}
const stops = new WeakMap()

export function requireFirebase() {
  if (!firebaseConfigured) throw new Error('Firebase is not configured. Add the VITE_FIREBASE_* values to .env.local.')
  return { app: firebaseApp, auth, db, storage }
}
