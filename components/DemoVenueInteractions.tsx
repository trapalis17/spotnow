import {useEffect,useState} from 'react';
import {Alert,Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Colors,Radius} from '../constants/theme';
import {getUser} from '../lib/storage';

type Review={stars:number;comment:string};
type Booking={date:string;time:string;guests:number};
type LocalData={review?:Review;booking?:Booking};
export function DemoVenueInteractions({placeId,venueName}:{placeId:string;venueName:string}){
 const [key,setKey]=useState('');
 const [data,setData]=useState<LocalData>({});
 const [stars,setStars]=useState(0);
 const [comment,setComment]=useState('');
 const [date,setDate]=useState('');
 const [time,setTime]=useState('20:00');
 const [guests,setGuests]=useState(2);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{let active=true;
  getUser().then(async user=>{
   if(!user) return;
   const k='spotnow:v2:venue:'+encodeURIComponent(user.email.toLowerCase())+':'+placeId;
   const raw=await AsyncStorage.getItem(k);
   if(!active)return;
   const next:LocalData=raw?JSON.parse(raw):{};
   setKey(k);setData(next);setStars(next.review?.stars??0);setComment(next.review?.comment??'');
  }).catch(()=>{if(active)setError('Δεν φορτώθηκαν τα τοπικά δεδομένα.');});
  return ()=>{active=false;};
 },[placeId]);
 const persist=async(next:LocalData)=>{
  if(!key||busy)return false;
  setBusy(true);setError('');
  try{await AsyncStorage.setItem(key,JSON.stringify(next));setData(next);return true;}
  catch{setError('Η αποθήκευση απέτυχε. Δοκίμασε ξανά.');return false;}
  finally{setBusy(false);}
 };
 const review=async()=>{
  if(stars<1||!comment.trim()){setError('Επίλεξε αστέρια και γράψε την αξιολόγησή σου.');return;}
  if(await persist({...data,review:{stars,comment:comment.trim()}}))Alert.alert('Αποθηκεύτηκε','Η δοκιμαστική αξιολόγηση αποθηκεύτηκε στη συσκευή.');
 };
 const book=async()=>{
  const parsed=new Date(date+'T'+time+':00');
  const valid=/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&!Number.isNaN(parsed.getTime())&&parsed.getTime()>Date.now();
  const actual=valid?parsed.getFullYear()+'-'+String(parsed.getMonth()+1).padStart(2,'0')+'-'+String(parsed.getDate()).padStart(2,'0'):'';
  if(!valid||actual!==date){setError('Συμπλήρωσε έγκυρη μελλοντική ημερομηνία και ώρα.');return;}
  if(await persist({...data,booking:{date,time,guests}}))Alert.alert('Δοκιμαστική κράτηση καταχωρίστηκε',venueName+' — δεν έχει σταλεί σε πραγματικό κατάστημα.');
 };
 return <View style={{gap:12,marginBottom:15}}>
  <View style={s.panel}>
   <Text style={s.title}>Αξιολογήσεις</Text>
   <Text style={s.note}>Ενδεικτική βαθμολογία 4,5/5 · δεδομένα πρωτοτύπου, όχι πραγματικές κριτικές.</Text>
   <Text style={s.label}>{data.review?'Επεξεργασία αξιολόγησης':'Γράψε την αξιολόγησή σου'}</Text>
   <View style={s.row}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n+' αστέρια'} accessibilityState={{selected:stars===n}} onPress={()=>setStars(n)}><Ionicons name={n<=stars?'star':'star-outline'} size={29} color={Colors.violet}/></Pressable>)}</View>
   <TextInput value={comment} onChangeText={setComment} placeholder="Πώς ήταν η εμπειρία σου;" placeholderTextColor={Colors.muted} multiline maxLength={500} style={[s.input,{minHeight:70,textAlignVertical:'top'}]}/>
   <Pressable disabled={!key||busy} onPress={review} style={s.button}><Text style={s.buttonText}>Αποθήκευση αξιολόγησης</Text></Pressable>
   {data.review?<Text style={s.note}>Η αξιολόγησή σου: {data.review.stars}/5 · {data.review.comment}</Text>:null}
  </View>
  <View style={s.panel}>
   <Text style={s.title}>Κράτηση τραπεζιού</Text>
   <Text style={s.note}>Δοκιμαστική κράτηση. Δεν ελέγχει πραγματική διαθεσιμότητα και δεν αποστέλλεται σε επιχείρηση.</Text>
   {data.booking?<View style={{gap:8}}><Text style={s.label}>Καταχωρισμένη δοκιμαστική κράτηση</Text><Text style={s.note}>{data.booking.date} · {data.booking.time} · {data.booking.guests} άτομα</Text><Pressable disabled={!key||busy} onPress={()=>persist({...data,booking:undefined})} style={s.secondary}><Text style={s.label}>Ακύρωση κράτησης</Text></Pressable></View>:<View style={{gap:8}}>
    <Text style={s.label}>Ημερομηνία (ΕΕΕΕ-ΜΜ-ΗΗ)</Text>
    <TextInput value={date} onChangeText={setDate} placeholder="2027-01-15" placeholderTextColor={Colors.muted} style={s.input} maxLength={10}/>
    <Text style={s.label}>Ώρα (ΩΩ:ΛΛ)</Text>
    <TextInput value={time} onChangeText={setTime} placeholder="20:00" placeholderTextColor={Colors.muted} style={s.input} maxLength={5}/>
    <Text style={s.label}>Άτομα</Text>
    <View style={s.row}><Pressable onPress={()=>setGuests(n=>Math.max(1,n-1))} style={s.secondary}><Text style={s.label}>−</Text></Pressable><Text style={s.label}>{guests}</Text><Pressable onPress={()=>setGuests(n=>Math.min(12,n+1))} style={s.secondary}><Text style={s.label}>+</Text></Pressable></View>
    <Pressable disabled={!key||busy} onPress={book} style={s.button}><Text style={s.buttonText}>Καταχώριση δοκιμαστικής κράτησης</Text></Pressable>
   </View>}
  </View>
  {error?<Text accessibilityRole="alert" style={{color:Colors.danger}}>{error}</Text>:null}
 </View>;
}
const s=StyleSheet.create({
 panel:{backgroundColor:'#fff',borderColor:Colors.border,borderWidth:1,borderRadius:22,padding:17,gap:10},
 title:{color:Colors.text,fontSize:19,fontWeight:'900'},label:{color:Colors.text,fontWeight:'800',fontSize:13},
 note:{color:Colors.muted,fontSize:12,lineHeight:19},row:{flexDirection:'row',alignItems:'center',gap:12},
 input:{borderWidth:1,borderColor:Colors.border,borderRadius:12,padding:12,color:Colors.text},
 button:{backgroundColor:Colors.violet,padding:13,borderRadius:Radius.md,alignItems:'center'},buttonText:{color:'#fff',fontWeight:'800',textAlign:'center'},
 secondary:{backgroundColor:Colors.cardSoft,padding:12,borderRadius:12,alignItems:'center'}
});
