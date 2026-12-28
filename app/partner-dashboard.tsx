import {LocalizedText as Text,LocalizedTextInput as TextInput} from '../lib/language';
import {useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {backendAccount,backendEnabled,backendRequest} from '../lib/backend-client';
import {Colors,Radius,Spacing} from '../constants/theme';

type Venue={id:string;name:string;category:'cafe'|'bar'|'restaurant';neighborhood:string;address:string;description:string;capacity:number;status:string};
type Booking={id:string;startAt:string;partySize:number;status:string;guestName:string;guestEmail:string;notes:string};
export default function PartnerDashboard(){
 const router=useRouter();
 const [role,setRole]=useState('');
 const [venues,setVenues]=useState<Venue[]>([]);
 const [pending,setPending]=useState<Venue[]>([]);
 const [bookings,setBookings]=useState<Record<string,Booking[]>>({});
 const [name,setName]=useState('');
 const [category,setCategory]=useState<'cafe'|'bar'|'restaurant'>('cafe');
 const [neighborhood,setNeighborhood]=useState('');
 const [address,setAddress]=useState('');
 const [description,setDescription]=useState('');
 const [capacity,setCapacity]=useState('20');
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(false);
 const [message,setMessage]=useState('');
 const refresh=async(roleOverride?:string)=>{
  const which=roleOverride??role;
  const result=await backendRequest<{venues:Venue[]}>('/owner/venues');
  setVenues(result.venues);
  if(which==='admin'){
   const moderation=await backendRequest<{venues:Venue[]}>('/admin/venues');
   setPending(moderation.venues);
  }
 };
 useEffect(()=>{
  if(!backendEnabled)return;
  let alive=true;setLoading(true);
  backendAccount().then(async account=>{
   if(!alive)return;
   setRole(account.role);
   if(account.role==='admin'||account.role==='venue_owner')await refresh(account.role);
  }).catch(e=>{if(alive)setMessage(e instanceof Error?e.message:'Πρέπει να συνδεθείς');})
   .finally(()=>{if(alive)setLoading(false);});
  return ()=>{alive=false;};
 },[]);
 const create=async()=>{
  setBusy(true);setMessage('');
  try{
   const result=await backendRequest<{venue:Venue}>('/owner/venues',{method:'POST',
    body:{name,category,neighborhood,address,description,capacity:Number(capacity)}});
   await refresh();
   setMessage('Το '+result.venue.name+' αποθηκεύτηκε ως προσχέδιο. Πάτησε Υποβολή για έλεγχο.');
   setName('');setNeighborhood('');setAddress('');setDescription('');
  }catch(e){setMessage(e instanceof Error?e.message:'Αποτυχία αποθήκευσης');}
  finally{setBusy(false);}
 };
 const submit=async(id:string)=>{
  setBusy(true);setMessage('');
  try{await backendRequest('/owner/venues/'+id+'/submit',{method:'POST'});await refresh();
   setMessage('Υποβλήθηκε για έγκριση διαχειριστή.');}
  catch(e){setMessage(e instanceof Error?e.message:'Δεν έγινε η υποβολή');}
  finally{setBusy(false);}
 };
 const loadBookings=async(id:string)=>{
  try{
   const result=await backendRequest<{reservations:Booking[]}>('/owner/venues/'+id+'/reservations');
   setBookings(prev=>({...prev,[id]:result.reservations}));
  }catch(e){setMessage(e instanceof Error?e.message:'Δεν φορτώθηκαν οι κρατήσεις');}
 };
 const respond=async(id:string,status:'confirmed'|'rejected'|'cancelled',venueId:string)=>{
  setBusy(true);setMessage('');
  try{
   await backendRequest('/owner/reservations/'+id,{method:'PATCH',body:{status}});
   await loadBookings(venueId);
   setMessage('Η αίτηση ενημερώθηκε.');
  }catch(e){setMessage(e instanceof Error?e.message:'Αποτυχία ενημέρωσης');}
  finally{setBusy(false);}
 };
 const publish=async(id:string)=>{
  setBusy(true);setMessage('');
  try{
   await backendRequest('/admin/venues/'+id+'/publish',{method:'POST'});
   await refresh('admin');setMessage('Το κατάστημα δημοσιεύτηκε.');
  }catch(e){setMessage(e instanceof Error?e.message:'Η έγκριση απέτυχε');}
  finally{setBusy(false);}
 };
 return <ScrollView style={s.page} contentContainerStyle={s.content}>
  <Pressable onPress={()=>router.back()} style={s.back} accessibilityRole="button"><Ionicons name="arrow-back" size={18} color={Colors.violet}/><Text style={s.link}>Πίσω</Text></Pressable>
  <Text style={s.kicker}>SPOTNOW FOR VENUES</Text>
  <Text style={s.title}>Partner dashboard</Text>
  <Text style={s.note}>Για καταστήματα και διαχειριστές. Η δημοσίευση απαιτεί επιβεβαίωση διαχειριστή. Οι αιτήσεις κρατήσεων χρειάζονται δική σου απάντηση.</Text>
  {loading?<ActivityIndicator color={Colors.violet}/>:null}
  {!backendEnabled?<Text style={s.warning}>Ο backend server δεν είναι ενεργοποιημένος στο Expo.</Text>:null}
  {message?<Text style={s.warning}>{message}</Text>:null}
  {backendEnabled&&!loading&&!['admin','venue_owner'].includes(role)?<Text style={s.warning}>Απαιτείται λογαριασμός διαχειριστή καταστήματος ή admin.</Text>:null}
  {['admin','venue_owner'].includes(role)?<>
   <View style={s.card}>
    <Text style={s.heading}>Νέο κατάστημα</Text>
    <Text style={s.label}>Όνομα</Text><TextInput value={name} onChangeText={setName} placeholder="Venue name" style={s.input}/>
    <Text style={s.label}>Κατηγορία</Text>
    <View style={s.types}>{(['cafe','bar','restaurant'] as const).map(x=>
     <Pressable key={x} onPress={()=>setCategory(x)} style={[s.chip,category===x&&s.selected]}><Text style={[s.label,category===x&&s.selectedText]}>{x}</Text></Pressable>)}</View>
    <Text style={s.label}>Περιοχή</Text><TextInput value={neighborhood} onChangeText={setNeighborhood} style={s.input} placeholder="Κουκάκι"/>
    <Text style={s.label}>Διεύθυνση</Text><TextInput value={address} onChangeText={setAddress} style={s.input} placeholder="Οδός, αριθμός, Αθήνα"/>
    <Text style={s.label}>Σύντομη περιγραφή</Text><TextInput value={description} onChangeText={setDescription} style={s.input} maxLength={1500} multiline/>
    <Text style={s.label}>Συνολική χωρητικότητα καθισμάτων</Text><TextInput keyboardType="number-pad" value={capacity} onChangeText={setCapacity} style={s.input}/>
    <Pressable disabled={busy} onPress={()=>void create()} style={s.action}><Text style={s.actionText}>Αποθήκευση ως draft</Text></Pressable>
   </View>
   <Text style={s.heading}>Καταστήματα</Text>
   {venues.map(venue=><View key={venue.id} style={s.card}>
    <Text style={s.heading}>{venue.name}</Text>
    <Text style={s.note}>{venue.address} · {venue.capacity} θέσεις</Text>
    <Text style={s.status}>Status: {venue.status}</Text>
    {venue.status==='draft'?<Pressable disabled={busy} onPress={()=>void submit(venue.id)} style={s.action}><Text style={s.actionText}>Υποβολή για έλεγχο</Text></Pressable>:null}
    <Pressable onPress={()=>void loadBookings(venue.id)} style={s.secondary}><Text style={s.link}>Προβολή αιτημάτων κράτησης</Text></Pressable>
    {bookings[venue.id]?.length===0?<Text style={s.note}>Δεν υπάρχουν αιτήματα.</Text>:null}
    {bookings[venue.id]?.map(booking=><View key={booking.id} style={s.request}>
     <Text style={s.label}>{booking.guestName} · {booking.guestEmail}</Text>
     <Text style={s.note}>{new Date(booking.startAt).toLocaleString('el-GR')} · {booking.partySize} άτομα</Text>
     <Text style={s.note}>{booking.notes}</Text><Text style={s.status}>{booking.status}</Text>
     {booking.status==='pending'?<View style={s.types}>
      <Pressable disabled={busy} onPress={()=>void respond(booking.id,'confirmed',venue.id)} style={s.action}><Text style={s.actionText}>Επιβεβαίωση</Text></Pressable>
      <Pressable disabled={busy} onPress={()=>void respond(booking.id,'rejected',venue.id)} style={s.secondary}><Text style={s.link}>Απόρριψη</Text></Pressable>
     </View>:null}
     {booking.status==='confirmed'?<Pressable disabled={busy} onPress={()=>void respond(booking.id,'cancelled',venue.id)} style={s.secondary}><Text style={s.link}>Ακύρωση από κατάστημα</Text></Pressable>:null}
    </View>)}
   </View>)}
   {role==='admin'?<><Text style={s.heading}>Αιτήματα έγκρισης</Text>
    {pending.map(venue=><View key={venue.id} style={s.card}>
     <Text style={s.heading}>{venue.name}</Text>
     <Text style={s.note}>{venue.address} · {venue.category}</Text>
     <Pressable disabled={busy} onPress={()=>void publish(venue.id)} style={s.action}><Text style={s.actionText}>Έγκριση και δημοσίευση</Text></Pressable>
    </View>)}
   </>:null}
  </>:null}
 </ScrollView>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:Colors.background},content:{paddingHorizontal:Spacing.lg,paddingVertical:30,paddingBottom:110,gap:12},
 back:{flexDirection:'row',alignItems:'center',gap:6,marginBottom:15},link:{color:Colors.violet,fontWeight:'800',fontSize:13},
 kicker:{fontSize:11,color:Colors.violet,fontWeight:'900',letterSpacing:1},
 title:{fontSize:28,color:Colors.text,fontWeight:'900'},
 heading:{fontSize:18,color:Colors.text,fontWeight:'900'},
 label:{fontSize:13,color:Colors.text,fontWeight:'800'},note:{fontSize:12,lineHeight:19,color:Colors.muted},
 status:{fontWeight:'900',color:Colors.violet,fontSize:13},
 warning:{backgroundColor:'#F7EAF7',color:Colors.text,padding:14,borderRadius:12,fontSize:13,lineHeight:20},
 card:{padding:17,backgroundColor:'#fff',borderColor:Colors.border,borderWidth:1,borderRadius:Radius.lg,gap:9},
 input:{borderWidth:1,borderColor:Colors.border,borderRadius:11,padding:12,color:Colors.text},
 types:{flexDirection:'row',gap:8,flexWrap:'wrap'},chip:{padding:12,borderRadius:12,backgroundColor:Colors.cardSoft},
 selected:{backgroundColor:Colors.violet},selectedText:{color:'#fff'},
 action:{padding:12,backgroundColor:Colors.violet,borderRadius:12,alignItems:'center'},
 actionText:{color:'#fff',fontWeight:'800',fontSize:12},
 secondary:{padding:12,backgroundColor:Colors.cardSoft,borderRadius:12,alignItems:'center'},
 request:{backgroundColor:'#F5F1FC',padding:13,gap:7,borderRadius:12}
});
