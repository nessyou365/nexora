import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { browserLocalPersistence, onAuthStateChanged, setPersistence } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { authApi } from './repository'
import { auth, db, firebaseConfigured } from './client'

const AuthContext=createContext(null)
const normalizeUser=(user,profile)=>user?({...user,id:user.uid,user_metadata:{full_name:profile?.full_name||user.displayName||'',avatar_url:profile?.avatar_url||user.photoURL||'',university:profile?.university||''}}):null

export function AuthProvider({children}){
  const [session,setSession]=useState(null)
  const [profile,setProfile]=useState(null)
  const [loading,setLoading]=useState(firebaseConfigured)
  const [authError,setAuthError]=useState('')

  useEffect(()=>{
    if(!auth)return undefined
    let active=true
    setPersistence(auth,browserLocalPersistence).catch(error=>{if(active)setAuthError(error.message)})
    const unsubscribe=onAuthStateChanged(auth,async rawUser=>{
      if(!active)return
      if(!rawUser){setSession(null);setProfile(null);setLoading(false);return}
      try{
        const profileRef=doc(db,'profiles',rawUser.uid),snapshot=await getDoc(profileRef)
        const row=snapshot.exists()?snapshot.data():{id:rawUser.uid,full_name:rawUser.displayName||'',university:'',avatar_url:rawUser.photoURL||''}
        if(!snapshot.exists())await setDoc(profileRef,{...row,created_at:new Date().toISOString()},{merge:true})
        if(active){setProfile(row);setSession({user:normalizeUser(rawUser,row)});setLoading(false)}
      }catch(error){if(active){setAuthError(error.message||'Could not load your Firebase profile.');setProfile(null);setSession({user:normalizeUser(rawUser,null)});setLoading(false)}}
    },error=>{if(active){setAuthError(error.message||'Could not restore your Firebase session.');setLoading(false)}})
    return()=>{active=false;unsubscribe()}
  },[])

  const value=useMemo(()=>({
    configured:firebaseConfigured,loading,session,profile,user:session?.user||null,authError,
    updateProfileState:changes=>setProfile(current=>({...current,...changes})),
    clearProfileState:()=>setProfile(null),
    signUp:values=>authApi.signUp(values),
    signIn:(email,password)=>authApi.signIn(email,password),
    signOut:()=>authApi.signOut(),
    resetPassword:email=>authApi.resetPassword(email),
    updatePassword:password=>authApi.updatePassword(password),
  }),[session,profile,loading,authError])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error('useAuth must be used within AuthProvider');return value}
