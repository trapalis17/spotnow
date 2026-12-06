import {useLanguage} from '../../lib/language';
import { Redirect, useFocusEffect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../../constants/theme';
import { getUser } from '../../lib/storage';

export default function TabLayout(){
 const {t}=useLanguage();
 const [session,setSession]=useState<'checking'|'active'|'signed-out'>('checking');
 useFocusEffect(useCallback(()=>{
  let active=true;
  getUser().then(user=>{
   if(active)setSession(user?'active':'signed-out');
  }).catch(()=>{if(active)setSession('signed-out');});
  return ()=>{active=false;};
 },[]));
 if(session==='checking')return <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:Colors.background}}>
  <ActivityIndicator color={Colors.violet}/>
 </View>;
 if(session==='signed-out')return <Redirect href="/login"/>;
 return <Tabs screenOptions={{
   headerShown:false,tabBarActiveTintColor:Colors.violet,tabBarInactiveTintColor:Colors.muted,
   tabBarLabelStyle:{fontWeight:'800',fontSize:11,marginTop:3},
   tabBarStyle:{backgroundColor:'#FFFFFF',borderTopWidth:1,borderTopColor:Colors.border,height:76,paddingTop:11,paddingBottom:13},
   tabBarItemStyle:{borderRadius:16},
 }}>
   <Tabs.Screen name="index" options={{title:'Discover',tabBarIcon:({color,size})=><Ionicons name="compass-outline" color={typeof color==='string'?color:Colors.violet} size={size}/>}}/>
   <Tabs.Screen name="for-you" options={{title:"For You",tabBarIcon:({color,size})=><Ionicons name="sparkles-outline" color={typeof color==="string"?color:Colors.violet} size={size}/>}}/>
   <Tabs.Screen name="saved" options={{title:t('Saved'),tabBarIcon:({color,size})=><Ionicons name="heart-outline" color={typeof color==='string'?color:Colors.violet} size={size}/>}}/>
   <Tabs.Screen name="profile" options={{title:t('Profile'),tabBarIcon:({color,size})=><Ionicons name="person-circle-outline" color={typeof color==='string'?color:Colors.violet} size={size}/>}}/>
   <Tabs.Screen name="explore" options={{href:null}}/>
 </Tabs>;
}
