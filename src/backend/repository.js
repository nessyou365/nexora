import {
  confirmPasswordReset, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut as firebaseSignOut, updatePassword as firebaseUpdatePassword, updateProfile,
} from 'firebase/auth'
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, runTransaction,
  setDoc, updateDoc, where,
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { auth, db, firebaseConfigured, firebaseData, requireFirebase, storage } from './client'
import { demoData } from './demo'
import { demoAuth } from './demoAuth'

const demoName = () => { try { return JSON.parse(localStorage.getItem('nexora-profile')||'{}').full_name||'Student' } catch { return 'Student' } }
const currentUserId = async () => {
  if (!firebaseConfigured) return 'demo-user'
  const user = auth.currentUser
  if (!user) throw new Error('Please sign in to continue.')
  return user.uid
}
const resultData = async (promise) => { const {data,error}=await promise; if(error)throw error; return data }
const stableId = (table,matches) => `${table}_${Object.keys(matches).sort().map(key=>String(matches[key])).join('_')}`.replace(/[^\w-]/g,'_')
const today = () => new Date().toISOString().slice(0,10)

export const repository = {
  mode: firebaseConfigured ? 'firebase' : 'demo',
  async list(table,{search,searchColumn='title',order='created_at',ascending=false,limit=50}={}){
    let rows=await resultData(firebaseData.from(table).select('*'))
    if(search)rows=rows.filter(row=>String(row[searchColumn]||'').toLowerCase().includes(search.toLowerCase()))
    return rows.sort((a,b)=>String(a[order]||'').localeCompare(String(b[order]||''))*(ascending?1:-1)).slice(0,limit)
  },
  async insert(table,row){if(!firebaseConfigured)return demoData.insert(table,row);return resultData(firebaseData.from(table).insert(row).select().single())},
  async update(table,id,changes){if(!firebaseConfigured)return demoData.update(table,id,changes);return resultData(firebaseData.from(table).update(changes).eq('id',id).select().single())},
  async remove(table,id){if(!firebaseConfigured)return demoData.remove(table,id);const {error}=await firebaseData.from(table).delete().eq('id',id);if(error)throw error;return true},
  async toggle(table,matches,row={}){
    if(!firebaseConfigured)return demoData.toggle(table,matches,row)
    const path=stableId(table,matches),reference=doc(db,table,path),uid=await currentUserId()
    return runTransaction(db,async transaction=>{const existing=await transaction.get(reference);if(existing.exists()){transaction.delete(reference);return false}transaction.set(reference,{...matches,...row,created_at:new Date().toISOString(),owner_id:uid});return true})
  },
  async togglePostLike(postId){if(!firebaseConfigured)return demoData.toggle('post_likes',{post_id:postId,user_id:'demo-user'});return this.toggle('post_likes',{post_id:postId,user_id:await currentUserId()})},
  async toggleBookmark(postId){if(!firebaseConfigured)return demoData.toggle('bookmarks',{post_id:postId,user_id:'demo-user'});return this.toggle('bookmarks',{post_id:postId,user_id:await currentUserId()})},
  async voteInPoll(postId,optionIndex){if(!firebaseConfigured)return demoData.insert('post_poll_votes',{post_id:postId,option_index:optionIndex});const uid=await currentUserId();return firebaseData.from('post_poll_votes').upsert({post_id:postId,user_id:uid,option_index:optionIndex},{onConflict:'post_id,user_id'})},
  async toggleFollow(followingId){if(!firebaseConfigured)return demoData.toggle('follows',{follower_id:'demo-user',following_id:followingId});return this.toggle('follows',{follower_id:await currentUserId(),following_id:followingId})},
  async toggleClubMembership(clubId){if(!firebaseConfigured){const uid=demoAuth.getCurrentUserId();if(!uid)throw new Error('Sign in before joining a club.');return demoData.toggle('club_members',{user_id:uid,club_id:clubId},{role:'member'})}return this.toggle('club_members',{user_id:await currentUserId(),club_id:clubId},{role:'member'})},
  async getClubRole(clubId){const uid=firebaseConfigured?await currentUserId():demoAuth.getCurrentUserId();if(!uid)return '';if(!firebaseConfigured){const rows=await demoData.list('club_members');return rows.find(row=>row.club_id===clubId&&row.user_id===uid)?.role||''}const {data,error}=await firebaseData.from('club_members').select('role').eq('club_id',clubId).eq('user_id',uid).maybeSingle();if(error)throw error;return data?.role||''},
  async createComment(postId,content){if(!firebaseConfigured)return demoData.insert('comments',{post_id:postId,content,author_name:demoName()});return this.insert('comments',{post_id:postId,content,author_id:await currentUserId()})},
  async createPost({content,imageUrl=null,hashtags=[],poll=null}){if(!firebaseConfigured)return demoData.insert('posts',{content,image_url:imageUrl,hashtags,poll});return this.insert('posts',{author_id:await currentUserId(),content,image_url:imageUrl,hashtags,poll,created_at:new Date().toISOString()})},
  async createIdea({title,description,category,coverUrl=null}){if(!firebaseConfigured)return demoData.insert('ideas',{title,description,category,cover_url:coverUrl});return this.insert('ideas',{author_id:await currentUserId(),title,description,category,cover_url:coverUrl})},
  async listClubOpinions(clubId){if(!firebaseConfigured){const [opinions,votes]=await Promise.all([demoData.list('club_opinions'),demoData.list('club_opinion_votes')]);return opinions.filter(row=>row.club_id===clubId).map(row=>({...row,votes:votes.filter(vote=>vote.opinion_id===row.id).length,voted:votes.some(vote=>vote.opinion_id===row.id&&vote.user_id===demoAuth.getCurrentUserId())})).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))}const uid=await currentUserId(),[opinions,votes]=await Promise.all([firebaseData.from('club_opinions').select('id,club_id,title,content,category,author_id,author_name,created_at').eq('club_id',clubId).order('created_at',{ascending:false}).limit(50),firebaseData.from('club_opinion_votes').select('opinion_id,user_id')]);if(opinions.error)throw opinions.error;if(votes.error)throw votes.error;return opinions.data.map(row=>{const related=votes.data.filter(vote=>vote.opinion_id===row.id);return {...row,votes:related.length,voted:related.some(vote=>vote.user_id===uid)}})},
  async createClubOpinion({clubId,title,content,category='Opinion'}){if(!firebaseConfigured){const uid=demoAuth.getCurrentUserId();if(!uid)throw new Error('Sign in to share your opinion.');const members=await demoData.list('club_members');if(!members.some(row=>row.club_id===clubId&&row.user_id===uid))throw new Error('Join this club before starting a discussion.');const profile=demoAuth.listProfiles().find(row=>row.id===uid);return demoData.insert('club_opinions',{club_id:clubId,title:title.trim(),content:content.trim(),category,author_id:uid,author_name:profile?.full_name||'Student',created_at:new Date().toISOString()})}const uid=await currentUserId(),membership=await firebaseData.from('club_members').select('role').eq('club_id',clubId).eq('user_id',uid).maybeSingle();if(membership.error)throw membership.error;if(!membership.data)throw new Error('Join this club before starting a discussion.');const profile=await firebaseData.from('profiles').select('full_name').eq('id',uid).maybeSingle();return this.insert('club_opinions',{club_id:clubId,title:title.trim(),content:content.trim(),category,author_id:uid,author_name:profile.data?.full_name||'Student',created_at:new Date().toISOString()})},
  async toggleClubOpinionVote(opinionId){const uid=firebaseConfigured?await currentUserId():demoAuth.getCurrentUserId();if(!uid)throw new Error('Sign in to react to club opinions.');return this.toggle('club_opinion_votes',{opinion_id:opinionId,user_id:uid})},
  async voteIdea(ideaId){if(!firebaseConfigured)return demoData.toggle('idea_votes',{idea_id:ideaId,user_id:'demo-user'});return this.toggle('idea_votes',{idea_id:ideaId,user_id:await currentUserId()})},
  async addIdeaComment(ideaId,content){if(!firebaseConfigured)return demoData.insert('idea_comments',{idea_id:ideaId,content,author_name:demoName()});return this.insert('idea_comments',{idea_id:ideaId,content,author_id:await currentUserId()})},
  async createClubProposal({name,category,description,coverUrl=null}){if(!firebaseConfigured)return demoData.insert('clubs',{name,category,description,cover_url:coverUrl,is_approved:false});return this.insert('clubs',{name,category,description,cover_url:coverUrl,is_approved:false,created_by:await currentUserId()})},
  async createEvent(event){if(!firebaseConfigured)return demoData.insert('events',event);return this.insert('events',{...event,organizer_id:await currentUserId(),created_at:new Date().toISOString()})},
  async createMarketplaceItem(item){if(!firebaseConfigured)return demoData.insert('marketplace_items',item);return this.insert('marketplace_items',{...item,seller_id:await currentUserId()})},
  async completeChallenge(slug,xp=0,badge){
    if(!firebaseConfigured)return demoData.insert('user_challenges',{challenge_id:slug,completed_at:new Date().toISOString()})
    const uid=await currentUserId(),day=today(),challengeRef=doc(db,'user_challenges',stableId('challenge',{user_id:uid,challenge_id:slug,challenge_day:day})),profileRef=doc(db,'profiles',uid)
    return runTransaction(db,async transaction=>{const [challenge,profile]=await Promise.all([transaction.get(challengeRef),transaction.get(profileRef)]);if(challenge.exists())return {completed:false};transaction.set(challengeRef,{user_id:uid,challenge_id:slug,challenge_day:day,xp_earned:xp,completed_at:new Date().toISOString()});transaction.set(profileRef,{id:uid,xp:(profile.data()?.xp||0)+xp,weekly_xp:(profile.data()?.weekly_xp||0)+xp,updated_at:new Date().toISOString()},{merge:true});if(badge){const achievementRef=doc(db,'user_achievements',stableId('achievement',{user_id:uid,achievement_id:badge}));transaction.set(achievementRef,{user_id:uid,achievement_id:badge,awarded_at:new Date().toISOString()},{merge:true})}return {completed:true}})
  },
  async recordGameScore(gameSlug,score,xp=0,badge){if(!firebaseConfigured)return demoData.insert('game_scores',{game_slug:gameSlug,score});const uid=await currentUserId(),day=today(),refScore=doc(db,'game_scores',stableId('game',{user_id:uid,game_slug:gameSlug,played_day:day})),profileRef=doc(db,'profiles',uid);return runTransaction(db,async transaction=>{const [scoreSnap,profileSnap]=await Promise.all([transaction.get(refScore),transaction.get(profileRef)]),awarded=!scoreSnap.exists()&&xp>0;transaction.set(refScore,{user_id:uid,game_slug:gameSlug,played_day:day,score:Math.max(scoreSnap.data()?.score||0,score),xp_earned:scoreSnap.data()?.xp_earned||(awarded?xp:0),played_at:new Date().toISOString()},{merge:true});if(awarded){transaction.set(profileRef,{id:uid,xp:(profileSnap.data()?.xp||0)+xp,weekly_xp:(profileSnap.data()?.weekly_xp||0)+xp,updated_at:new Date().toISOString()},{merge:true});if(badge)transaction.set(doc(db,'user_achievements',stableId('achievement',{user_id:uid,achievement_id:badge})),{user_id:uid,achievement_id:badge,awarded_at:new Date().toISOString()},{merge:true})}return {id:refScore.id,game_slug:gameSlug,score,awarded}})},
  async setEventAttendance(eventId,status){if(!firebaseConfigured)return demoData.insert('event_attendees',{event_id:eventId,status});const uid=await currentUserId(),attendance=doc(db,'event_attendees',stableId('attendee',{user_id:uid,event_id:eventId}));if(!status){await deleteDoc(attendance);return}await setDoc(attendance,{user_id:uid,event_id:eventId,status,created_at:new Date().toISOString()},{merge:true})},
  async createConversation(recipientId){
    if(!firebaseConfigured){const uid=demoAuth.getCurrentUserId();if(!uid)throw new Error('Create or sign in to a demo account before messaging.');if(uid===recipientId)throw new Error('You cannot message your own account.');const conversationId=`demo-${[uid,recipientId].sort().join('--')}`,created_at=new Date().toISOString();await demoData.update('conversations',conversationId,{user_ids:[uid,recipientId],created_at,updated_at:created_at});for(const user_id of [uid,recipientId])await demoData.update('conversation_members',`${conversationId}_${user_id}`,{conversation_id:conversationId,user_id,joined_at:created_at});return {id:conversationId,created_at,updated_at:created_at}}
    const uid=await currentUserId(),threadRef=doc(collection(db,'conversations')),created_at=new Date().toISOString()
    const memberA=doc(db,'conversation_members',stableId('member',{conversation_id:threadRef.id,user_id:uid})),memberB=doc(db,'conversation_members',stableId('member',{conversation_id:threadRef.id,user_id:recipientId}))
    await setDoc(threadRef,{created_by:uid,updated_at:created_at,created_at})
    await Promise.all([setDoc(memberA,{conversation_id:threadRef.id,user_id:uid,joined_at:created_at}),setDoc(memberB,{conversation_id:threadRef.id,user_id:recipientId,joined_at:created_at})])
    return {id:threadRef.id,created_by:uid,created_at,updated_at:created_at}
  },
  async sendMessage(conversationId,content){const created_at=new Date().toISOString();if(!firebaseConfigured){const uid=demoAuth.getCurrentUserId(),members=await demoData.list('conversation_members');if(!uid||!members.some(row=>row.conversation_id===conversationId&&row.user_id===uid))throw new Error('You are not a member of this conversation.');const row=await demoData.insert('messages',{conversation_id:conversationId,sender_id:uid,content:content.trim(),created_at});await demoData.update('conversations',conversationId,{updated_at:created_at});return row}const uid=await currentUserId(),row=await this.insert('messages',{conversation_id:conversationId,sender_id:uid,content:content.trim(),created_at});await updateDoc(doc(db,'conversations',conversationId),{updated_at:created_at});return row},
  async listConversations(){if(!firebaseConfigured){const uid=demoAuth.getCurrentUserId();if(!uid)return [];const [members,conversations]=await Promise.all([demoData.list('conversation_members'),demoData.list('conversations')]),profiles=demoAuth.listProfiles();return members.filter(row=>row.user_id===uid).map(row=>{const other=members.find(item=>item.conversation_id===row.conversation_id&&item.user_id!==uid),thread=conversations.find(item=>item.id===row.conversation_id);return other?{id:other.user_id,conversationId:row.conversation_id,updated_at:thread?.updated_at,person:profiles.find(profile=>profile.id===other.user_id)||null}:null}).filter(Boolean).sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')))}const uid=await currentUserId(),members=await getDocs(query(collection(db,'conversation_members'),where('user_id','==',uid)));return Promise.all(members.docs.map(async member=>{const row=member.data(),thread=await getDoc(doc(db,'conversations',row.conversation_id));if(!thread.exists())return null;const others=await getDocs(query(collection(db,'conversation_members'),where('conversation_id','==',row.conversation_id)));const other=others.docs.map(item=>item.data()).find(item=>item.user_id!==uid);if(!other)return null;const profile=await getDoc(doc(db,'profiles',other.user_id));return {id:other.user_id,conversationId:row.conversation_id,updated_at:thread.data().updated_at,person:profile.exists()?{id:profile.id,...profile.data()}:null}})).then(rows=>rows.filter(Boolean).sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||''))))},
  async listMessages(conversationId){if(!firebaseConfigured)return (await demoData.list('messages')).filter(row=>row.conversation_id===conversationId).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));return resultData(firebaseData.from('messages').select('id,conversation_id,sender_id,content,created_at').eq('conversation_id',conversationId).order('created_at',{ascending:true}).limit(100))},
  async upload(file,bucket='post-media'){
    if(!firebaseConfigured)return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read this image.'));reader.readAsDataURL(file)})
    const uid=await currentUserId(),safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'-'),path=`${bucket}/${uid}/${crypto.randomUUID()}-${safeName}`,fileRef=ref(storage,path)
    await uploadBytes(fileRef,file,{contentType:file.type});return getDownloadURL(fileRef)
  },
  async createProfile(profile){if(!firebaseConfigured)return demoData.insert('profiles',profile);const uid=await currentUserId();await setDoc(doc(db,'profiles',uid),{id:uid,...profile},{merge:true});return {id:uid,...profile}},
  async updateProfile(profile){if(!firebaseConfigured)return demoData.update('profiles','demo-user',profile);const uid=await currentUserId();await setDoc(doc(db,'profiles',uid),{id:uid,...profile,updated_at:new Date().toISOString()},{merge:true});if(profile.full_name||profile.avatar_url)await updateProfile(auth.currentUser,{displayName:profile.full_name||auth.currentUser.displayName,photoURL:profile.avatar_url||auth.currentUser.photoURL});return {id:uid,...profile}},
  async saveChallenge(slug,xp,badge){return this.completeChallenge(slug,xp,badge)},
  async searchProfiles(term='',filters={}){let rows;if(!firebaseConfigured)rows=demoAuth.listProfiles();else rows=await resultData(firebaseData.from('profiles').select('id,full_name,university,department,bio,avatar_url,interests,skills'));const queryText=term.trim().toLowerCase();rows=rows.filter(row=>!queryText||`${row.full_name||''} ${row.university||''} ${row.department||''} ${row.bio||''} ${(row.interests||[]).join(' ')} ${(row.skills||[]).join(' ')}`.toLowerCase().includes(queryText));if(filters.department)rows=rows.filter(row=>row.department===filters.department);if(filters.university)rows=rows.filter(row=>row.university===filters.university);return rows.slice(0,40)},
}

export const authApi={
  async signUp({email,password,fullName,university}){requireFirebase();const {user}=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(user,{displayName:fullName});const profile={id:user.uid,full_name:fullName,university,department:'',bio:'',avatar_url:'',interests:[],skills:[],xp:0,weekly_xp:0,current_streak:0,created_at:new Date().toISOString()};await setDoc(doc(db,'profiles',user.uid),profile,{merge:true});return {user,session:{user}}},
  async signIn(email,password){requireFirebase();return signInWithEmailAndPassword(auth,email,password)},
  async signOut(){if(!firebaseConfigured)return;return firebaseSignOut(auth)},
  async resetPassword(email){requireFirebase();return sendPasswordResetEmail(auth,email,{url:`${location.origin}/login`,handleCodeInApp:false})},
  async confirmPasswordReset(code,password){requireFirebase();return confirmPasswordReset(auth,code,password)},
  async updatePassword(password){requireFirebase();if(!auth.currentUser)throw new Error('Please sign in again before changing your password.');return firebaseUpdatePassword(auth.currentUser,password)},
}

export { firebaseConfigured, firebaseData }

