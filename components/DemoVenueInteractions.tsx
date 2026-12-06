import {LocalizedText as Text,LocalizedTextInput as TextInput,useLanguage} from '../lib/language';
import {useEffect,useState} from 'react';
import {Alert,Pressable,View,StyleSheet,ScrollView} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Colors,Radius} from '../constants/theme';
import {getUser} from '../lib/storage';

type Review={stars:number;comment:string};
type Booking={date:string;time:string;guests:number};
type LocalData={review?:Review;booking?:Booking};
type Category='cafe'|'bar'|'restaurant';
const iso=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dates=()=>Array.from({length:14},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i);return d;});
const sampleReviews:Record<Category,{stars:number;comment:string;en:string}[]>={
 cafe:[{stars:5,comment:'Ωραία ατμόσφαιρα για καφέ με παρέα.',en:'Lovely atmosphere for coffee with friends.'},{stars:4,comment:'Άνετος χώρος και καλός καφές.',en:'Comfortable space and good coffee.'},{stars:4,comment:'Χαλαρό vibe, λίγο γεμάτο το απόγευμα.',en:'Relaxed vibe, a little busy in the afternoon.'}],
 bar:[{stars:5,comment:'Πολύ ωραίο vibe για βραδινή έξοδο.',en:'Great vibe for a night out.'},{stars:4,comment:'Ωραία ποτά και μουσική.',en:'Nice drinks and music.'},{stars:4,comment:'Ιδανικό για παρέα, αρκετός κόσμος.',en:'Ideal for friends, quite busy.'}],
 restaurant:[{stars:5,comment:'Όμορφος χώρος και πολύ καλό φαγητό.',en:'Beautiful space and very good food.'},{stars:4,comment:'Καλή επιλογή για ραντεβού.',en:'A nice choice for a date.'},{stars:4,comment:'Ωραία εξυπηρέτηση και ατμόσφαιρα.',en:'Nice service and atmosphere.'}]
};
const slotsFor=(date:string,category:Category)=>{
 const d=new Date(date+'T12:00:00');const day=d.getDay();
 const start=category==='bar'?18:day===0?10:9;
 const end=category==='bar'?24:(day===5||day===6?23:22);
 return Array.from({length:(end-start)*2},(_,i)=>String(start+Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00'))
 .filter(t=>new Date(date+'T'+t+':00').getTime()>Date.now());
};
export function DemoVenueInteractions({placeId,venueName,category}:{placeId:string;venueName:string;category:Category}){
 const {language,t}=useLanguage();
 const [key,setKey]=useState('');
 const [data,setData]=useState<LocalData>({});
 const [stars,setStars]=useState(0);
 const [comment,setComment]=useState('');
 const [date,setDate]=useState(()=>iso(new Date()));
 const [time,setTime]=useState('');
 const [expandedReviews,setExpandedReviews]=useState(false);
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
  if(await persist({...data,review:{stars,comment:comment.trim()}}))Alert.alert(language==='el'?'Αποθηκεύτηκε':'Saved',t('Η δοκιμαστική αξιολόγηση αποθηκεύτηκε στη συσκευή.'));
 };
 const book=async()=>{
  const parsed=new Date(date+'T'+time+':00');
  const valid=/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&!Number.isNaN(parsed.getTime())&&parsed.getTime()>Date.now();
  const actual=valid?parsed.getFullYear()+'-'+String(parsed.getMonth()+1).padStart(2,'0')+'-'+String(parsed.getDate()).padStart(2,'0'):'';
  if(!valid||actual!==date||!slotsFor(date,category).includes(time)){setError('Συμπλήρωσε έγκυρη μελλοντική ημερομηνία και ώρα.');return;}
  if(await persist({...data,booking:{date,time,guests}}))Alert.alert(t('Δοκιμαστική κράτηση καταχωρίστηκε'),venueName+(language==='el'?' — δεν έχει σταλεί σε πραγματικό κατάστημα.':' — no request was sent to a real venue.'));
 };
 return <View style={{gap:12,marginBottom:15}}>
  <View style={s.panel}>
   <Text style={s.title}>Αξιολογήσεις</Text>
   <View style={s.row}><Ionicons name="star" size={23} color="#A56B17"/><Text style={s.score}>{((sampleReviews[category].reduce((n,r)=>n+r.stars,0)+(data.review?.stars??0))/(sampleReviews[category].length+(data.review?1:0))).toFixed(1)} / 5</Text><Text style={s.note}>({sampleReviews[category].length+(data.review?1:0)})</Text></View>
   <Text style={s.note}>Ενδεικτικές κριτικές · όχι πραγματικοί χρήστες.</Text>
   <Pressable onPress={()=>setExpandedReviews(v=>!v)} accessibilityRole="button" accessibilityState={{expanded:expandedReviews}} style={s.secondary}><Text style={s.label}>{expandedReviews?'Απόκρυψη κριτικών':'Δες τις κριτικές'}</Text></Pressable>
   {expandedReviews?sampleReviews[category].map((r,i)=><View key={i} style={s.reviewCard}><View style={s.row}><Text style={s.label}>Demo reviewer {i+1}</Text><Text style={{color:'#A56B17',fontWeight:'800'}}>{'★'.repeat(r.stars)}{'☆'.repeat(5-r.stars)}</Text></View><Text style={s.note}>{language==='el'?r.comment:r.en}</Text></View>):null}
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
    <Text style={s.label}>Επίλεξε ημέρα</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
     {dates().map((d,i)=>{const id=iso(d),selected=date===id;return <Pressable key={id} onPress={()=>{setDate(id);setTime('');}} accessibilityRole="button" accessibilityState={{selected}} style={[s.dateChip,selected&&s.selected]}><Text style={[s.label,selected&&s.selectedText]}>{i===0?'Σήμερα':i===1?'Αύριο':d.toLocaleDateString(language==='el'?'el-GR':'en-GB',{weekday:'short'})}</Text><Text style={[s.dateNumber,selected&&s.selectedText]}>{d.getDate()}</Text><Text style={[s.note,selected&&s.selectedText]}>{d.toLocaleDateString(language==='el'?'el-GR':'en-GB',{month:'short'})}</Text></Pressable>})}
    </ScrollView>
    <Text style={s.label}>Επίλεξε ώρα</Text>
    <View style={s.slots}>{slotsFor(date,category).map(t=><Pressable key={t} onPress={()=>setTime(t)} accessibilityRole="button" accessibilityState={{selected:time===t}} style={[s.timeChip,time===t&&s.selected]}><Text style={[s.label,time===t&&s.selectedText]}>{t}</Text></Pressable>)}</View>
    {!slotsFor(date,category).length?<Text style={s.note}>Δεν υπάρχουν άλλες δοκιμαστικές ώρες για σήμερα. Επίλεξε άλλη ημέρα.</Text>:null}
    <Text style={s.label}>Άτομα</Text>
    <View style={s.row}><Pressable onPress={()=>setGuests(n=>Math.max(1,n-1))} style={s.secondary}><Text style={s.label}>−</Text></Pressable><Text style={s.label}>{guests}</Text><Pressable onPress={()=>setGuests(n=>Math.min(12,n+1))} style={s.secondary}><Text style={s.label}>+</Text></Pressable></View>
    <Pressable disabled={!key||busy||!time} onPress={book} style={[s.button,!time&&{opacity:.5}]}><Text style={s.buttonText}>Καταχώριση δοκιμαστικής κράτησης</Text></Pressable>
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
 score:{fontSize:27,fontWeight:'900',color:Colors.text},reviewCard:{padding:12,borderRadius:12,backgroundColor:'#F6F3FC',gap:6},
 dateChip:{minWidth:72,alignItems:'center',gap:3,borderRadius:14,borderWidth:1,borderColor:Colors.border,padding:10},dateNumber:{fontSize:22,fontWeight:'900',color:Colors.text},slots:{flexDirection:'row',flexWrap:'wrap',gap:8},timeChip:{paddingHorizontal:13,paddingVertical:10,borderRadius:11,borderWidth:1,borderColor:Colors.border},selected:{backgroundColor:Colors.violet,borderColor:Colors.violet},selectedText:{color:'#fff'},
 secondary:{backgroundColor:Colors.cardSoft,padding:12,borderRadius:12,alignItems:'center'}
});
