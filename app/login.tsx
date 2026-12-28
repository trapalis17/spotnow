import {LocalizedText as Text,LocalizedTextInput as TextInput} from '../lib/language';
import {useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {PrimaryButton,SecondaryButton} from '../components/PrimaryButton';
import {Colors,Spacing,Radius,Type} from '../constants/theme';
import {getDemoAccount,getPreferences,isOnboarded,setUser} from '../lib/storage';
import {backendEnabled,loginBackendAccount} from '../lib/backend-client';

export default function LoginScreen(){
 const router=useRouter();
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;getDemoAccount().then(account=>{if(active&&account)setEmail(account.email);}).catch(()=>undefined);return ()=>{active=false;};},[]);
 const login=async()=>{
  if(busy)return;const input=email.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)){setError('Βάλε ένα έγκυρο email.');return;}
  setBusy(true);setError('');
  try{
   if(backendEnabled){
     const result=await loginBackendAccount(input,password);
     const [preferences,done]=await Promise.all([getPreferences(),isOnboarded()]);
     await setUser({name:result.user.name,email:result.user.email,preferences});
     router.replace(done?'/(tabs)':'/onboarding');
     return;
   }
   const [account,preferences,done]=await Promise.all([getDemoAccount(),getPreferences(),isOnboarded()]);
   if(!account){setError('Δεν υπάρχει demo λογαριασμός. Επίλεξε Create a new profile.');return;}
   if(account.email.toLowerCase()!==input.toLowerCase()){setError('Αυτό το demo προφίλ έχει διαφορετικό email.');return;}
   await setUser({...account,preferences});
   router.replace(done?'/(tabs)':'/onboarding');
  }catch(error){setError(error instanceof Error?error.message:'Δεν ολοκληρώθηκε η είσοδος. Προσπάθησε ξανά.');}finally{setBusy(false);}
 };
 return <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
  <View style={s.top}><Text style={s.brand}>spot<Text style={{color:Colors.violet}}>now✳</Text></Text></View>
  <Pressable onPress={()=>router.back()} style={s.back} accessibilityRole="button"><Ionicons name="arrow-back" color={Colors.violet} size={18}/><Text style={s.backText}>Back</Text></Pressable>
  <View style={s.icon}><Ionicons name="person-outline" size={27} color={Colors.violet}/></View>
  <Text style={s.kicker}>WELCOME BACK</Text>
  <Text style={s.title}>Back to your<Text style={{color:Colors.violet}}> vibe.</Text></Text>
  <Text style={s.sub}>Your favorite places are waiting.</Text>
  <Text style={s.label}>Email address</Text>
  <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholderTextColor={Colors.subtle}/>
  {backendEnabled?<><Text style={s.label}>Password</Text>
    <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder="Your password" autoCapitalize="none" autoComplete="current-password" secureTextEntry placeholderTextColor={Colors.subtle}/></>:null}
  <View style={s.note}><Ionicons name="information-circle-outline" size={19} color={Colors.violet}/><Text style={s.noteText}>{backendEnabled?'Σύνδεση με πραγματικό λογαριασμό και API. Χρειάζεται να είναι ενεργός ο server.':'Demo login με email μόνο. Δεν υπάρχει ακόμη πραγματικός έλεγχος λογαριασμού.'}</Text></View>
  {error?<Text style={s.error}>{error}</Text>:null}
  <PrimaryButton label={busy?'Signing in…':'Continue'} onPress={login}/>
  <View style={s.footer}><SecondaryButton label="Create a new profile" onPress={()=>router.push('/register')}/></View>
  <Text style={s.foot}>{backendEnabled?'Connected Spotnow API · Password required':'Local interactive prototype · No password required'}</Text>
 </ScrollView>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:Colors.background},content:{flexGrow:1,paddingHorizontal:Spacing.lg,paddingTop:32,paddingBottom:37,justifyContent:'center'},
 top:{marginBottom:34},brand:{fontSize:34,fontWeight:'900',letterSpacing:-1.8,color:Colors.text},
 back:{alignSelf:'flex-start',paddingVertical:12,flexDirection:'row',gap:6,alignItems:'center',marginBottom:27},
 backText:{fontSize:13,fontWeight:'800',color:Colors.violet},
 icon:{width:55,height:55,backgroundColor:'#EDE7FB',borderRadius:18,alignItems:'center',justifyContent:'center',marginBottom:20},
 kicker:{fontSize:10,color:Colors.violet,fontWeight:'900',letterSpacing:1.4,marginBottom:9},
 title:{fontSize:Type.hero,fontWeight:'900',letterSpacing:-1.3,lineHeight:41,color:Colors.text},
 sub:{fontSize:14,color:Colors.muted,lineHeight:21,marginTop:10,marginBottom:28},
 label:{fontSize:12,fontWeight:'800',color:Colors.text,marginBottom:8},
 input:{backgroundColor:'#fff',borderWidth:1,borderColor:Colors.border,borderRadius:Radius.md,paddingHorizontal:16,minHeight:54,fontSize:15,color:Colors.text,marginBottom:18},
 note:{backgroundColor:'#F8EEE8',padding:14,borderRadius:14,flexDirection:'row',alignItems:'flex-start',gap:8,marginBottom:20},
 noteText:{flex:1,fontSize:12,color:Colors.muted,lineHeight:19},
 error:{fontSize:12,color:Colors.danger,marginBottom:14},
 footer:{marginTop:18},foot:{fontSize:11,color:Colors.muted,textAlign:'center',marginTop:24}
});