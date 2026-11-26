import { supabase, supabaseConfigured, requireSupabase } from './client'
import { demoData } from './demo'

const result = (response) => {
  if (response.error) throw response.error
  return response.data
}
const userId = async () => {
  const { data, error } = await requireSupabase().auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('Please sign in to continue.')
  return data.user.id
}
export const getCurrentUserId = userId

export const repository = {
  mode: supabaseConfigured ? 'supabase' : 'demo',
  async list(table, { search, searchColumn = 'title', order = 'created_at', ascending = false, limit = 50 } = {}) {
    if (!supabaseConfigured) return demoData.list(table)
    let query = requireSupabase().from(table).select('*').order(order, { ascending }).limit(limit)
    if (search) query = query.ilike(searchColumn, `%${search}%`)
    return result(await query)
  },
  async insert(table, row) {
    if (!supabaseConfigured) return demoData.insert(table, row)
    return result(await requireSupabase().from(table).insert(row).select().single())
  },
  async update(table, id, changes) {
    if (!supabaseConfigured) return demoData.update(table, id, changes)
    return result(await requireSupabase().from(table).update(changes).eq('id', id).select().single())
  },
  async remove(table, id) {
    if (!supabaseConfigured) return demoData.remove(table, id)
    const { error } = await requireSupabase().from(table).delete().eq('id', id)
    if (error) throw error
    return true
  },
  async toggle(table, matches, row = {}) {
    if (!supabaseConfigured) return demoData.toggle(table, matches, row)
    const client = requireSupabase()
    let query = client.from(table).select('*')
    Object.entries(matches).forEach(([key, value]) => { query = query.eq(key, value) })
    const existing = result(await query.maybeSingle())
    if (existing) {
      let deletion = client.from(table).delete()
      Object.entries(matches).forEach(([key, value]) => { deletion = deletion.eq(key, value) })
      const { error } = await deletion
      if (error) throw error
      return false
    }
    result(await client.from(table).insert({ ...matches, ...row }))
    return true
  },
  async togglePostLike(postId) {
    if (!supabaseConfigured) return demoData.toggle('post_likes', { post_id: postId, user_id: 'demo-user' })
    const uid = await userId()
    return this.toggle('post_likes', { post_id: postId, user_id: uid })
  },
  async toggleBookmark(postId) {
    if (!supabaseConfigured) return demoData.toggle('bookmarks', { post_id: postId, user_id: 'demo-user' })
    const uid = await userId()
    return this.toggle('bookmarks', { post_id: postId, user_id: uid })
  },
  async voteInPoll(postId, optionIndex) {
    if (!supabaseConfigured) return demoData.insert('post_poll_votes', { post_id: postId, option_index: optionIndex })
    const { error } = await requireSupabase().from('post_poll_votes').upsert({ post_id: postId, user_id: await userId(), option_index: optionIndex }, { onConflict: 'post_id,user_id' })
    if (error) throw error
  },
  async toggleFollow(followingId) {
    if (!supabaseConfigured) return demoData.toggle('follows', { follower_id: 'demo-user', following_id: followingId })
    const uid = await userId()
    return this.toggle('follows', { follower_id: uid, following_id: followingId })
  },
  async toggleClubMembership(clubId) {
    if (!supabaseConfigured) return demoData.toggle('club_members', { user_id: 'demo-user', club_id: clubId })
    const uid = await userId(), client = requireSupabase()
    const { data: club, error } = await client.from('clubs').select('id').eq('slug', clubId).maybeSingle()
    if (error) throw error
    if (!club) throw new Error('This club is not available yet.')
    return this.toggle('club_members', { user_id: uid, club_id: club.id }, { role: 'member' })
  },
  async createComment(postId, content) {
    if (!supabaseConfigured) return demoData.insert('comments', { post_id: postId, content, author_name: 'Alex Morgan' })
    return this.insert('comments', { post_id: postId, content, author_id: await userId() })
  },
  async createPost({ content, imageUrl = null, hashtags = [], poll = null }) {
    if (!supabaseConfigured) return demoData.insert('posts', { content, image_url: imageUrl, hashtags, poll })
    return this.insert('posts', { author_id: await userId(), content, image_url: imageUrl, hashtags, poll })
  },
  async createIdea({ title, description, category, coverUrl = null }) {
    if (!supabaseConfigured) return demoData.insert('ideas', { title, description, category, cover_url: coverUrl })
    return this.insert('ideas', { author_id: await userId(), title, description, category, cover_url: coverUrl })
  },
  async voteIdea(ideaId) {
    if (!supabaseConfigured) return demoData.toggle('idea_votes', { idea_id: ideaId, user_id: 'demo-user' })
    return this.toggle('idea_votes', { idea_id: ideaId, user_id: await userId() })
  },
  async addIdeaComment(ideaId, content) {
    if (!supabaseConfigured) return demoData.insert('idea_comments', { idea_id: ideaId, content, author_name: 'Alex Morgan' })
    return this.insert('idea_comments', { idea_id: ideaId, content, author_id: await userId() })
  },
  async createClubProposal({ name, category, description, coverUrl = null }) {
    if (!supabaseConfigured) return demoData.insert('clubs', { name, category, description, cover_url: coverUrl, is_approved: false })
    return this.insert('clubs', { name, category, description, cover_url: coverUrl, created_by: await userId(), is_approved: false })
  },
  async createEvent(event) {
    if (!supabaseConfigured) return demoData.insert('events', event)
    return this.insert('events', { ...event, slug: null, organizer_id: await userId() })
  },
  async createMarketplaceItem(item) {
    if (!supabaseConfigured) return demoData.insert('marketplace_items', item)
    return this.insert('marketplace_items', { ...item, seller_id: await userId() })
  },
  async completeChallenge(slug) {
    if (!supabaseConfigured) return demoData.insert('user_challenges', { challenge_slug: slug, completed_at: new Date().toISOString() })
    const { data, error } = await requireSupabase().rpc('complete_challenge', { p_slug: slug })
    return result({ data: data?.[0] || data, error })
  },
  async recordGameScore(gameSlug, score) {
    if (!supabaseConfigured) return demoData.insert('game_scores', { game_slug: gameSlug, score })
    const { data, error } = await requireSupabase().rpc('submit_game_result', { p_game_slug: gameSlug, p_score: score })
    return result({ data: data?.[0] || data, error })
  },
  async setEventAttendance(eventId, status) {
    if (!supabaseConfigured) return demoData.insert('event_attendees', { event_id: eventId, status })
    const uid = await userId(), client = requireSupabase()
    const { data: event, error: lookupError } = await client.from('events').select('id').eq('slug', eventId).maybeSingle()
    if (lookupError) throw lookupError
    if (!event) throw new Error('This event is not available yet.')
    if (!status) {
      const { error } = await client.from('event_attendees').delete().eq('event_id', event.id).eq('user_id', uid)
      if (error) throw error
      return
    }
    const { error } = await client.from('event_attendees').upsert({ event_id: event.id, user_id: uid, status }, { onConflict: 'event_id,user_id' })
    if (error) throw error
  },
  async createConversation(recipientId) {
    const uid = await userId(), client = requireSupabase()
    const { data: thread, error } = await client.from('conversations').insert({ created_by: uid }).select().single()
    if (error) throw error
    const { error: memberError } = await client.from('conversation_members').insert([{ conversation_id: thread.id, user_id: uid }, { conversation_id: thread.id, user_id: recipientId }])
    if (memberError) throw memberError
    return thread
  },
  async sendMessage(conversationId, content) {
    if (!supabaseConfigured) return demoData.insert('messages', { conversation_id: conversationId, content, sender_name: 'Alex Morgan' })
    return this.insert('messages', { conversation_id: conversationId, content, sender_id: await userId() })
  },
  async listConversations() {
    if (!supabaseConfigured) return []
    const client = requireSupabase(), uid = await userId()
    const { data: memberships, error } = await client.from('conversation_members').select('conversation_id').eq('user_id', uid)
    if (error) throw error
    const ids = (memberships || []).map(row => row.conversation_id)
    if (!ids.length) return []
    const { data: threads, error: threadError } = await client.from('conversations').select('id,updated_at').in('id', ids).order('updated_at', { ascending: false })
    if (threadError) throw threadError
    return Promise.all((threads || []).map(async thread => {
      const { data: members, error: memberError } = await client.from('conversation_members').select('user_id,profile:profiles!conversation_members_user_id_fkey(id,full_name,avatar_url,department,university)').eq('conversation_id', thread.id).neq('user_id', uid)
      if (memberError) throw memberError
      return { id: thread.id, updated_at: thread.updated_at, person: members?.[0]?.profile }
    }))
  },
  async listMessages(conversationId) {
    if (!supabaseConfigured) return []
    return result(await requireSupabase().from('messages').select('id,conversation_id,sender_id,content,created_at').eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(100))
  },
  async upload(file, bucket = 'post-media') {
    if (!supabaseConfigured) {
      // Demo previews use a data URL and are saved only in the current browser.
      return await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error('Could not read this image.'))
        reader.readAsDataURL(file)
      })
    }
    const client = requireSupabase(), uid = await userId()
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
    const path = `${uid}/${crypto.randomUUID()}-${safeName}`
    const { data, error } = await client.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })
    if (error) throw error
    const { data: publicUrl } = client.storage.from(bucket).getPublicUrl(data.path)
    return publicUrl.publicUrl
  },
  async createProfile(profile) {
    if (!supabaseConfigured) return demoData.insert('profiles', profile)
    const uid = await userId()
    return result(await requireSupabase().from('profiles').insert({ id: uid, ...profile }).select().single())
  },
  async updateProfile(profile) {
    if (!supabaseConfigured) return demoData.update('profiles', 'demo-user', profile)
    const uid = await userId()
    return result(await requireSupabase().from('profiles').update(profile).eq('id', uid).select().single())
  },
  async saveChallenge(challengeSlug) { return this.completeChallenge(challengeSlug) },
  async searchProfiles(term, filters = {}) {
    if (!supabaseConfigured) return demoData.list('profiles')
    let query = requireSupabase().from('profiles').select('id,full_name,university,department,bio,avatar_url,interests,skills').ilike('full_name', `%${term}%`)
    if (filters.department) query = query.eq('department', filters.department)
    if (filters.university) query = query.eq('university', filters.university)
    return result(await query.limit(40))
  },
}

export const authApi = {
  async signUp({ email, password, fullName, university }) {
    const client = requireSupabase()
    const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName, university } } })
    if (error) throw error
    // The database trigger creates the matching profile row from auth metadata.
    return data
  },
  async signIn(email, password) {
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },
  async signOut() {
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
  },
  async resetPassword(email) {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
    if (error) throw error
  },
  async updatePassword(password) {
    const { data, error } = await requireSupabase().auth.updateUser({ password })
    if (error) throw error
    return data
  },
}

export { supabase, supabaseConfigured }
