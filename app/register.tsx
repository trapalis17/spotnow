import {LanguagePicker} from '../components/LanguagePicker';
import {LocalizedText as Text,LocalizedTextInput as TextInput} from '../lib/language';
import {useRouter} from 'expo-router';
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {PrimaryButton,SecondaryButton} from '../components/PrimaryButton';
import {Colors,Spacing,Radius,Type} from '../constants/theme';
import {defaultPreferences,setOnboarded,setPreferences,setUser} from '../lib/storage';
import {backendEnabled,registerBackendAccount} from '../lib/backend-client';

export default function RegisterScreen(){
 const router=useRouter();
 const [name,setName]=useState('');const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [partner,setPartner]=useState(false);
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const register=async()=>{
  if(busy)return;
  if(!name.trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){setError('Συμπλήρωσε όνομα και έγκυρο email.');return;}
  if(backendEnabled&&password.length<12){setError('Ο κωδικός πρέπει να έχει τουλάχιστον 12 χαρακτήρες.');return;}
  setBusy(true);setError('');
  try{
   if(backendEnabled){
     const result=await registerBackendAccount(name.trim(),email.trim(),password,partner?'venue_owner':'user');
     await setOnboarded(false);
     await setPreferences(defaultPreferences);
     await setUser({name:result.user.name,email:result.user.email,preferences:defaultPreferences});
     router.replace('/onboarding');
     return;
   }
   // Create a local demo profile BEFORE collecting taste preferences.
   await setOnboarded(false);
   await setPreferences(defaultPreferences);
   await setUser({name:name.trim(),email:email.trim(),preferences:defaultPreferences});
   router.replace('/onboarding');
  }
  catch(error){setError(error instanceof Error?error.message:'Δεν ολοκληρώθηκε η εγγραφή.');}finally{setBusy(false);}
 };
 return <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
  <View style={s.top}><Text style={s.brand}>spot<Text style={{color:Colors.violet}}>now✳</Text></Text></View>
  <Pressable onPress={()=>router.back()} style={s.back} accessibilityRole="button"><Ionicons name="arrow-back" color={Colors.violet} size={18}/><Text style={s.backText}>Back</Text></Pressable>
  <View style={s.icon}><Ionicons name="sparkles-outline" size={28} color={Colors.violet}/></View>
  <Text style={s.kicker}>JOIN SPOTNOW</Text>
  <Text style={s.title}>Join<Text style={{color:Colors.violet}}> spotnow.</Text></Text>
  <Text style={s.sub}>Δημιούργησε πρώτα το demo προφίλ σου και μετά διάλεξε τα vibes σου.</Text>
  <LanguagePicker/>
  <Text style={s.label}>Your name</Text>
  <TextInput style={s.input} value={name} onChangeText={setName} placeholder="How should we call you?" autoCapitalize="words" placeholderTextColor={Colors.subtle}/>
  <Text style={s.label}>Email address</Text>
  <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholderTextColor={Colors.subtle}/>
  {backendEnabled?<><Text style={s.label}>Password (12+ characters)</Text>
    <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder="Create a strong password" autoCapitalize="none" autoComplete="new-password" secureTextEntry placeholderTextColor={Colors.subtle}/>
    <Pressable onPress={()=>setPartner(v=>!v)} accessibilityRole="checkbox" accessibilityState={{checked:partner}} style={{flexDirection:'row',alignItems:'center',gap:9,marginBottom:15}}>
      <Ionicons name={partner?'checkbox':'square-outline'} size={23} color={Colors.violet}/>
      <Text style={s.noteText}>Εγγραφή ως υπεύθυνος καταστήματος (απαιτείται έγκριση πριν τη δημοσίευση)</Text>
    </Pressable></>:null}
  <View style={s.note}><Ionicons name="shield-checkmark-outline" size={19} color={Colors.violet}/><Text style={s.noteText}>{backendEnabled?'Η εγγραφή δημιουργεί λογαριασμό στον Spotnow API. Το demo περιεχόμενο παραμένει ενδεικτικό.':'Το προφίλ είναι demo. Οι επιλογές σου μένουν σε αυτή τη συσκευή.'}</Text></View>
  {error?<Text style={s.error}>{error}</Text>:null}
  <PrimaryButton label={busy?'Creating profile…':'Create account & continue'} onPress={register}/>
  <View style={s.footer}><SecondaryButton label="Already have a profile?" onPress={()=>router.push('/login')}/></View>
  <Text style={s.foot}>{backendEnabled?'Connected Spotnow API · Account registration':'No backend · No real registration'}</Text>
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