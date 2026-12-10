// Local demo adapter. It intentionally stays separate from Firebase so the demo
// remains usable without network access or project credentials.
const prefix = 'nexora-demo:'
const read = (table) => {
  try { return JSON.parse(localStorage.getItem(`${prefix}${table}`) || '[]') } catch { return [] }
}
const write = (table, rows) => {
  try {
    localStorage.setItem(`${prefix}${table}`, JSON.stringify(rows))
    window.dispatchEvent(new CustomEvent('nexora:demo-data', { detail: { table } }))
  } catch { /* storage can be disabled */ }
}

export const demoData = {
  list: async (table) => read(table),
  insert: async (table, row) => {
    const created = { id: crypto.randomUUID?.() || `${Date.now()}`, created_at: new Date().toISOString(), ...row }
    write(table, [created, ...read(table)])
    return created
  },
  update: async (table, id, changes) => {
    const previous = read(table)
    const rows = previous.some((row) => row.id === id)
      ? previous.map((row) => row.id === id ? { ...row, ...changes, updated_at: new Date().toISOString() } : row)
      : [{ id, ...changes, updated_at: new Date().toISOString() }, ...previous]
    write(table, rows)
    return rows.find((row) => row.id === id) || null
  },
  remove: async (table, id) => { write(table, read(table).filter((row) => row.id !== id)); return true },
  toggle: async (table, matches, row) => {
    const rows = read(table)
    const found = rows.find((item) => Object.entries(matches).every(([key, value]) => item[key] === value))
    if (found) write(table, rows.filter((item) => item !== found))
    else write(table, [{ id: crypto.randomUUID?.() || `${Date.now()}`, ...matches, ...row }, ...rows])
    return !found
  },
}
