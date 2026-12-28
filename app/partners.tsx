import {LocalizedText as Text,LocalizedTextInput as TextInput} from '../lib/language';
import {useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {backendEnabled,backendRequest,hasBackendSession} from '../lib/backend-client';
import {Colors,Radius,Spacing} from '../constants/theme';

type Venue={id:string;name:string;category:string;neighborhood:string;address:string;description:string;capacity:number;status:string};
type Booking={id:string;venueId:string;venueName:string|null;startAt:string;partySize:number;status:string;notes:string};
type Availability={available:boolean;remainingSeats:number;disclaimer:string};

const nextDay=()=>new Date(Date.now()+86400000).toISOString().slice(0,10);
export default function PartnersScreen(){
 const router=useRouter();
 const [venues,setVenues]=useState<Venue[]>([]);
 const [reservations,setReservations]=useState<Booking[]>([]);
 const [selected,setSelected]=useState<Venue|null>(null);
 const [date,setDate]=useState(nextDay);
 const [time,setTime]=useState('19:00');
 const [party,setParty]=useState(2);
 const [notes,setNotes]=useState('');
 const [available,setAvailable]=useState<Availability|null>(null);
 const [message,setMessage]=useState('');
 const [loading,setLoading]=useState(false);
 const [busy,setBusy]=useState(false);
 const [signedIn,setSignedIn]=useState(false);
 useEffect(()=>{
  if(!backendEnabled)return;
  let alive=true;setLoading(true);
  void Promise.all([
   backendRequest<{venues:Venue[]}>('/venues',{auth:false}),
   hasBackendSession()
  ]).then(([list,session])=>{
   if(alive){setVenues(list.venues);setSignedIn(session);}
   if(session)void backendRequest<{reservations:Booking[]}>('/me/reservations')
     .then(bookings=>{if(alive)setReservations(bookings.reservations);})
     .catch(e=>{if(alive)setMessage(e instanceof Error?e.message:'Δεν φορτώθηκαν οι κρατήσεις');});
  }).catch(e=>{if(alive)setMessage(e instanceof Error?e.message:'Αποτυχία φόρτωσης API');})
   .finally(()=>{if(alive)setLoading(false);});
  return ()=>{alive=false;};
 },[]);
 const startAt=()=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return null;
  const parsed=new Date(date+'T'+time+':00');
  return Number.isFinite(parsed.getTime())?parsed.toISOString():null;
 };
 const check=async()=>{
  if(!selected)return;const start=startAt();
  if(!start){setMessage('Δώσε έγκυρη ημέρα και ώρα.');return;}
  setBusy(true);setMessage('');setAvailable(null);
  try{
   const result=await backendRequest<Availability>(
    '/venues/'+encodeURIComponent(selected.id)+'/availability?startAt='+encodeURIComponent(start)+'&partySize='+party,
    {auth:false});
   setAvailable(result);
  }catch(e){setMessage(e instanceof Error?e.message:'Αποτυχία ελέγχου');}
  finally{setBusy(false);}
 };
 const book=async()=>{
  if(!selected)return;const start=startAt();
  if(!start){setMessage('Δώσε έγκυρη ημέρα και ώρα.');return;}
  if(!signedIn){router.push('/login');return;}
  setBusy(true);setMessage('');
  try{
   await backendRequest('/venues/'+encodeURIComponent(selected.id)+'/reservations',{
    method:'POST',body:{startAt:start,partySize:party,notes}});
   const bookings=await backendRequest<{reservations:Booking[]}>('/me/reservations');
   setReservations(bookings.reservations);
   setMessage('Το αίτημα στάλθηκε. Εκκρεμεί επιβεβαίωση από το κατάστημα — δεν υπάρχει ακόμη εξασφαλισμένο τραπέζι.');
   setSelected(null);setAvailable(null);
  }catch(e){setMessage(e instanceof Error?e.message:'Δεν αποθηκεύτηκε το αίτημα');}
  finally{setBusy(false);}
 };
 const cancel=async(id:string)=>{
  setBusy(true);setMessage('');
  try{
   await backendRequest('/me/reservations/'+encodeURIComponent(id),{method:'PATCH',body:{status:'cancelled'}});
   const result=await backendRequest<{reservations:Booking[]}>('/me/reservations');
   setReservations(result.reservations);
   setMessage('Η αίτηση ακυρώθηκε.');
  }catch(e){setMessage(e instanceof Error?e.message:'Δεν έγινε η ακύρωση');}
  finally{setBusy(false);}
 };
 return <ScrollView style={s.page} contentContainerStyle={s.content}>
  <Pressable onPress={()=>router.back()} style={s.back} accessibilityRole="button"><Ionicons name="arrow-back" size={18} color={Colors.violet}/><Text style={s.backText}>Πίσω</Text></Pressable>
  <Text style={s.eyebrow}>SPOTNOW · PARTNERS</Text>
  <Text style={s.title}>Συνεργαζόμενα spots</Text>
  <Text style={s.body}>Μόνο εγκεκριμένα καταστήματα εμφανίζονται εδώ. Το demo Discover έχει ξεχωριστά, φανταστικά καταστήματα.</Text>
  {!backendEnabled?<Text style={s.notice}>Για πραγματικά API δεδομένα πρέπει να ορίσεις EXPO_PUBLIC_API_URL.</Text>:null}
  {message?<Text style={s.notice}>{message}</Text>:null}
  {loading?<ActivityIndicator color={Colors.violet} style={{marginVertical:25}}/>:null}
  {!loading&&backendEnabled&&venues.length===0?<Text style={s.notice}>Δεν υπάρχουν ακόμη εγκεκριμένα συνεργαζόμενα καταστήματα. Δεν εμφανίζουμε ψεύτικη διαθεσιμότητα.</Text>:null}
  {!selected?venues.map(v=><View style={s.card} key={v.id}>
    <Text style={s.venue}>{v.name}</Text>
    <Text style={s.body}>{v.category} · {v.neighborhood}</Text>
    <Text style={s.body}>{v.address}</Text>
    <Text style={s.body}>{v.description}</Text>
    <Pressable onPress={()=>{setSelected(v);setAvailable(null);setMessage('');}} style={s.button}><Text style={s.buttonText}>Προβολή / Αίτημα κράτησης</Text></Pressable>
   </View>):<View style={s.card}>
    <Pressable onPress={()=>{setSelected(null);setAvailable(null);}}><Text style={s.backText}>← Όλα τα καταστήματα</Text></Pressable>
    <Text style={s.venue}>{selected.name}</Text>
    <Text style={s.body}>{selected.neighborhood} · {selected.address}</Text>
    <Text style={s.label}>Ημερομηνία (YYYY-MM-DD)</Text>
    <TextInput value={date} onChangeText={v=>{setDate(v);setAvailable(null);}} style={s.input} placeholder="2027-01-15"/>
    <Text style={s.label}>Ώρα (HH:MM) · Τοπική ώρα συσκευής</Text>
    <TextInput value={time} onChangeText={v=>{setTime(v);setAvailable(null);}} style={s.input} placeholder="19:00"/>
    <Text style={s.label}>Άτομα</Text>
    <View style={s.counter}>
     <Pressable onPress={()=>{setParty(n=>Math.max(1,n-1));setAvailable(null);}} style={s.step}><Text style={s.label}>−</Text></Pressable>
     <Text style={s.label}>{party}</Text>
     <Pressable onPress={()=>{setParty(n=>Math.min(12,n+1));setAvailable(null);}} style={s.step}><Text style={s.label}>+</Text></Pressable>
    </View>
    <Text style={s.label}>Σημείωση (προαιρετικά)</Text>
    <TextInput value={notes} onChangeText={setNotes} maxLength={500} multiline style={s.input} placeholder="Προτιμήσεις τραπεζιού"/>
    <Pressable disabled={busy} onPress={check} style={s.secondary}><Text style={s.backText}>Έλεγχος ενδεικτικής χωρητικότητας</Text></Pressable>
    {available?<Text style={s.notice}>{available.available?'Ενδεικτικά διαθέσιμες θέσεις: ':'Χωρίς επαρκή ελεύθερη χωρητικότητα: '}{available.remainingSeats}. Δεν έχει ελεγχθεί το ωράριο ή η επιβεβαίωση της επιχείρησης.</Text>:null}
    <Pressable disabled={busy} onPress={book} style={[s.button,busy&&{opacity:.5}]}><Text style={s.buttonText}>{signedIn?'Αποστολή αιτήματος κράτησης':'Σύνδεση για αίτημα'}</Text></Pressable>
    <Text style={s.body}>Δεν αποτελεί επιβεβαίωση κράτησης. Το κατάστημα πρέπει να αποδεχτεί το αίτημα.</Text>
   </View>}
  {signedIn?<View style={s.section}>
   <Text style={s.sectionTitle}>Οι αιτήσεις μου</Text>
   {reservations.length===0?<Text style={s.body}>Δεν έχεις στείλει αιτήσεις.</Text>:null}
   {reservations.map(r=><View style={s.card} key={r.id}>
    <Text style={s.venue}>{r.venueName||r.venueId}</Text>
    <Text style={s.body}>{new Date(r.startAt).toLocaleString('el-GR')} · {r.partySize} άτομα</Text>
    <Text style={s.status}>{r.status==='pending'?'Αναμονή επιβεβαίωσης':r.status==='confirmed'?'Επιβεβαιωμένη':r.status==='rejected'?'Απορρίφθηκε':'Ακυρώθηκε'}</Text>
    {['pending','confirmed'].includes(r.status)?<Pressable disabled={busy} onPress={()=>void cancel(r.id)} style={s.secondary}><Text style={s.backText}>Ακύρωση αίτησης</Text></Pressable>:null}
   </View>)}
  </View>:null}
 </ScrollView>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:Colors.background},content:{paddingHorizontal:Spacing.lg,paddingVertical:32,paddingBottom:110,gap:12},
 back:{flexDirection:'row',alignItems:'center',gap:7,marginBottom:15},backText:{fontSize:13,fontWeight:'800',color:Colors.violet},
 eyebrow:{color:Colors.violet,fontWeight:'900',fontSize:11,letterSpacing:1.2},
 title:{fontSize:29,fontWeight:'900',color:Colors.text,marginBottom:4},
 section:{gap:10,marginTop:16},sectionTitle:{fontSize:21,fontWeight:'900',color:Colors.text},
 body:{fontSize:13,color:Colors.muted,lineHeight:20},
 notice:{padding:14,backgroundColor:'#F7EBFF',borderRadius:12,color:Colors.text,fontSize:13,lineHeight:20},
 card:{padding:18,backgroundColor:'#fff',borderColor:Colors.border,borderWidth:1,borderRadius:Radius.lg,gap:10},
 venue:{fontSize:18,fontWeight:'900',color:Colors.text},
 label:{fontSize:13,fontWeight:'800',color:Colors.text},
 input:{borderWidth:1,borderColor:Colors.border,padding:12,borderRadius:12,color:Colors.text},
 counter:{flexDirection:'row',alignItems:'center',gap:18},step:{backgroundColor:Colors.cardSoft,padding:12,borderRadius:10},
 button:{backgroundColor:Colors.violet,padding:14,borderRadius:12,alignItems:'center'},
 buttonText:{color:'#fff',fontWeight:'900',fontSize:13},
 secondary:{backgroundColor:Colors.cardSoft,padding:13,borderRadius:12,alignItems:'center'},
 status:{fontWeight:'900',color:Colors.violet}
});
