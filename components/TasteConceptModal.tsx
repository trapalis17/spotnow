import {LocalizedText as Text} from '../lib/language';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Image,Modal,PanResponder,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {trackDemoEvent} from '../lib/demo-analytics';
import {getDemoPlaces,getDemoPlaceById} from '../lib/demo-places';
import {getSelectedArea,type SearchArea,DEFAULT_AREA} from '../lib/places';
import {getPreferences,getDailyVenueSwipeState,saveDailyVenueSwipeState,
 getTasteFeedback,getSavedVenueIds,getVisitFeedback,saveTopSwipeVenue} from '../lib/storage';
import {ensureDailyVenueBatch,recordDailyVenueVote,resetDailyVenueDNA,
 getDailyVenueDnaSummary,remainingDailyMs,DAILY_SWIPE_LIMIT,
 type DailyVenueSwipeState} from '../lib/daily-venue-swipe';
import {rankSwipeRecommendations,explainSwipeRecommendation} from '../lib/swipe-recommendations';
import {defaultPreferences} from '../lib/storage';
import type {TasteDecision,TasteFeedback} from '../lib/vibe-dna';
import type {UserPreferences} from '../types';
import {Colors,Gradients,Radius} from '../constants/theme';

/**
 * The Discover swipe deck now shares its fictional demo venues with For You and Saved.
 * Every daily batch is ranked locally by onboarding, taste and prior venue votes.
 */
export function TasteConceptModal({visible,onClose,initialView='cards'}:{
 visible:boolean;onClose:()=>void;initialView?:'cards'|'dna';
}){
 const [deck,setDeck]=useState<DailyVenueSwipeState|null>(null);
 const [preferences,setPreferences]=useState<UserPreferences>(defaultPreferences);
 const [area,setArea]=useState<SearchArea>(DEFAULT_AREA);
 const [taste,setTaste]=useState<TasteFeedback>({});
 const [view,setView]=useState<'cards'|'dna'>('cards');
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 const [photoFailed,setPhotoFailed]=useState(false);
 const [clock,setClock]=useState(Date.now());
 const drag=useRef(new Animated.ValueXY()).current;
 const animating=useRef(false);

 useEffect(()=>{
  if(!visible)return;
  let alive=true;setView(initialView);setReady(false);setPhotoFailed(false);setError('');
  drag.setValue({x:0,y:0});animating.current=false;setClock(Date.now());
  const timer=setInterval(()=>setClock(Date.now()),30000);
  void Promise.all([getDailyVenueSwipeState(),getPreferences(),getSelectedArea(),
   getTasteFeedback(),getSavedVenueIds(),getVisitFeedback()])
   .then(async ([existing,prefs,currentArea,tasteVotes,saved,visits])=>{
    const ranked=rankSwipeRecommendations(getDemoPlaces(currentArea),prefs,currentArea,
      tasteVotes,existing.votes,saved,visits);
    const next=ensureDailyVenueBatch(existing,currentArea,Date.now(),ranked.map(item=>item.place.id));
    if(JSON.stringify(existing)!==JSON.stringify(next))await saveDailyVenueSwipeState(next);
    if(!alive)return;
    setDeck(next);setPreferences(prefs);setArea(currentArea);setTaste(tasteVotes);setReady(true);
   }).catch(()=>{if(alive){setError('Δεν φορτώθηκαν οι προτάσεις. Δοκίμασε ξανά.');setReady(true);}});
  return ()=>{alive=false;clearInterval(timer);};
 },[visible,initialView,drag]);

 const summary=useMemo(()=>getDailyVenueDnaSummary(deck?.votes??{}),[deck?.votes]);
 const reviewed=Object.keys(deck?.batchVotes??{}).length;
 const remaining=Math.max(0,DAILY_SWIPE_LIMIT-reviewed);
 const activeId=deck?.batchIds.find(id=>!(id in deck.batchVotes));
 const place=activeId?getDemoPlaceById(activeId):null;
 const current=place?{
  id:place.id,title:place.name,
  subtitle:place.address??'Εικονικό κατάστημα',image:place.demoPhoto??'',
  tags:place.tasteTags??[],
  colors:(place.category==='cafe'?['#A06D56','#D6B4A3']:
    place.category==='bar'?['#78564A','#AC7564']:['#88A8A0','#D0A99A']) as readonly [string,string],
  reason:explainSwipeRecommendation(place,preferences,area,taste,deck?.votes??{}),
  category:place.category==='cafe'?'Coffee':place.category==='bar'?'Drinks':'Food'
 }:null;
 const location=current?.subtitle.split('·').pop()?.trim()??area.label;
 const hoursLeft=deck?remainingDailyMs(deck,clock):0;
 const nextHours=hoursLeft>0?Math.ceil(hoursLeft/3600000)+' ώρες':'λίγο';
 const deckRef=useRef(deck);deckRef.current=deck;
 const activeRef=useRef(current);activeRef.current=current;

 useEffect(()=>setPhotoFailed(false),[current?.id]);

 const vote=async(decision:TasteDecision):Promise<void>=>{
  const snapshot=deckRef.current;
  const active=activeRef.current;
  if(!snapshot||!active||snapshot.batchVotes[active.id])return;
  const next=recordDailyVenueVote(snapshot,active.id,decision);
  try{
   // Do not advance the card until Top Swipes has actually been written.
   if(decision==='like')await saveTopSwipeVenue('google-'+active.id);
   await saveDailyVenueSwipeState(next);
   deckRef.current=next;
   setDeck(next);setError('');
   trackDemoEvent('recommended_swipe_'+(decision==='like'?'liked':
    decision==='dislike'?'disliked':'skipped'),active.id);
  }catch{setError('Δεν αποθηκεύτηκε το swipe. Έλεγξε τον χώρο αποθήκευσης και δοκίμασε ξανά.');}
 };
 const voteRef=useRef(vote);voteRef.current=vote;
 const choose=(decision:TasteDecision)=>{
  if(!activeRef.current||animating.current)return;
  animating.current=true;
  const x=decision==='like'?430:decision==='dislike'?-430:0;
  Animated.timing(drag,{toValue:{x,y:0},duration:decision==='skip'?130:190,useNativeDriver:false})
   .start(({finished})=>{
    drag.setValue({x:0,y:0});
    if(!finished){animating.current=false;return;}
    void voteRef.current(decision).finally(()=>{animating.current=false;});
   });
 };
 const chooseRef=useRef(choose);chooseRef.current=choose;
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>18&&Math.abs(g.dx)>Math.abs(g.dy)*1.2,
  onPanResponderMove:(_,g)=>{if(!animating.current)drag.setValue({x:g.dx,y:g.dy*.14});},
  onPanResponderRelease:(_,g)=>{
   if(g.dx>95)chooseRef.current('like');
   else if(g.dx< -95)chooseRef.current('dislike');
   else Animated.spring(drag,{toValue:{x:0,y:0},friction:7,tension:65,useNativeDriver:false}).start();
  },
  onPanResponderTerminate:()=>Animated.spring(drag,{toValue:{x:0,y:0},friction:7,useNativeDriver:false}).start(),
 }),[drag]);

 const reset=async()=>{
  if(!deck||animating.current)return;
  try{const next=resetDailyVenueDNA(deck);await saveDailyVenueSwipeState(next);setDeck(next);}
  catch{setError('Δεν έγινε επαναφορά του Vibe DNA.');}
 };
 const rotate=drag.x.interpolate({inputRange:[-260,0,260],outputRange:['-9deg','0deg','9deg'],extrapolate:'clamp'});
 const progress=Math.round(100*reviewed/DAILY_SWIPE_LIMIT);

 return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
  <View style={s.page}>
   <View style={s.header}>
    <View>
     <Text style={s.brand}>spot<Text style={{color:Colors.violet}}>now✳</Text></Text>
     <Text style={s.headerSub}>PERSONALIZED SPOTS, JUST FOR YOU</Text>
    </View>
    <Pressable style={s.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Κλείσιμο Vibe Swipe">
     <Ionicons name="close" size={23} color={Colors.text}/>
    </Pressable>
   </View>
   <View style={s.tabs}>
    <Pressable onPress={()=>setView('cards')} style={[s.tab,view==='cards'&&s.tabOn]}
     accessibilityRole="button" accessibilityState={{selected:view==='cards'}}>
     <Text style={[s.tabText,view==='cards'&&s.tabTextOn]}>For your taste</Text>
    </Pressable>
    <Pressable onPress={()=>setView('dna')} style={[s.tab,view==='dna'&&s.tabOn]}
     accessibilityRole="button" accessibilityState={{selected:view==='dna'}}>
     <Text style={[s.tabText,view==='dna'&&s.tabTextOn]}>My Vibe DNA</Text>
    </Pressable>
   </View>

   {!ready?<View style={s.loading}><Text style={s.body}>Finding your spots…</Text></View>
   :error&&!deck?<View style={s.loading}><Text style={s.body}>{error}</Text></View>
   :view==='cards'?<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
    <View style={s.topLine}><Text style={s.kicker}>CURATED FOR YOU</Text>
     <Text style={s.count}>{reviewed}<Text style={{color:Colors.subtle}}> / 8 spots</Text></Text>
    </View>
    <View style={s.progress}><LinearGradient colors={Gradients.primary} start={{x:0,y:0}}
     end={{x:1,y:0}} style={[s.progressFill,{width:progress+'%'}]}/></View>
    <View style={s.intro}>
     <Text style={s.title}>Spots that <Text style={{color:Colors.violet}}>get you.</Text></Text>
     <Text style={s.body}>8 προσωπικές προτάσεις. Swipe right για αποθήκευση στα Top Swipes.</Text>
    </View>
    {error?<Text style={s.errorText}>{error}</Text>:null}

    {current?<View>
     <Animated.View style={[s.card,{transform:[{translateX:drag.x},{translateY:drag.y},{rotate}]}]} {...pan.panHandlers}>
      <View style={s.venueImage}>
       <LinearGradient colors={[current.colors[0],current.colors[1]]}
        style={StyleSheet.absoluteFill} start={{x:0,y:0}} end={{x:1,y:1}}/>
       {!photoFailed&&current.image?<Image source={{uri:current.image}} style={StyleSheet.absoluteFill}
        resizeMode="cover" onError={()=>setPhotoFailed(true)}
        accessibilityLabel="Ενδεικτική φωτογραφία ατμόσφαιρας, όχι του συγκεκριμένου καταστήματος"/>:null}
       <LinearGradient colors={['rgba(35,27,79,.22)','rgba(35,27,79,.08)','rgba(27,19,58,.85)']}
        locations={[0,.34,1]} style={StyleSheet.absoluteFill}/>
       <View style={s.imageTop}>
        <View style={s.editionPill}><Ionicons name="sparkles-outline" size={13} color={Colors.text}/>
         <Text style={s.editionText}>PICKED FOR YOU</Text></View>
        <View style={s.indexPill}><Text style={s.indexText}>{String(reviewed+1).padStart(2,'0')}</Text></View>
       </View>
       <View style={s.imageBottom}>
        <View style={s.photoCategory}><Text style={s.photoCategoryText}>{current.category}</Text></View>
        <Text style={s.venueName} numberOfLines={2}>{current.title}</Text>
        <View style={s.locationRow}><Ionicons name="location-outline" size={14} color="#fff"/>
         <Text style={s.locationText}>{location}</Text></View>
        <Text style={s.photoCredit}>Εικονικό demo spot · Ενδεικτική φωτογραφία</Text>
       </View>
      </View>
      <View style={s.cardBody}>
       <View style={s.cardBodyTop}><Text style={s.cardLabel}>YOUR MATCH</Text><Text style={s.cardHint}>Swipe left or right</Text></View>
       <View style={s.tagRow}>
        {current.tags.slice(0,3).map(tag=><View key={tag} style={s.tagPill}>
         <Text style={s.tagText}>{tag.replace(/-/g,' ')}</Text>
        </View>)}
       </View>
       <View style={s.whyBox}>
        <View style={s.whySparkle}><Ionicons name="sparkles" size={17} color={Colors.limeInk}/></View>
        <View style={{flex:1}}><Text style={s.whyKicker}>WHY THIS SPOT</Text>
         <Text style={s.whyText}>{current.reason}</Text></View>
       </View>
      </View>
     </Animated.View>
     <View style={s.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Δεν είναι το vibe μου"
       onPress={()=>choose('dislike')} style={s.decision}>
       <View style={[s.decisionCircle,s.passCircle]}><Ionicons name="close" color={Colors.rose} size={28}/></View>
       <Text style={s.actionText}>Not my vibe</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Παράλειψη"
       onPress={()=>choose('skip')} style={s.decision}>
       <View style={[s.decisionCircle,s.skipCircle]}><Ionicons name="play-skip-forward-outline" color={Colors.muted} size={22}/></View>
       <Text style={s.actionText}>Skip</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Μου αρέσει · Αποθήκευση στο Top Swipes"
       onPress={()=>choose('like')} style={s.decision}>
       <View style={[s.decisionCircle,s.likeCircle]}>
        <Ionicons name="heart" color={Colors.limeInk} size={27}/>
       </View>
       <Text style={[s.actionText,s.likeText]}>Save to Top Swipes</Text>
      </Pressable>
     </View>
     <Text style={s.hint}><Ionicons name="arrow-back" size={13} color={Colors.muted}/>  Pass  ·  Swipe  ·  Save  <Ionicons name="arrow-forward" size={13} color={Colors.muted}/></Text>
    </View>:<View style={s.complete}>
     <View style={s.completeIcon}><Ionicons name="sparkles" size={30} color={Colors.violet}/></View>
     <Text style={s.completeTitle}>{reviewed>=DAILY_SWIPE_LIMIT?'8/8 for today ✳':'More spots coming soon'}</Text>
     <Text style={[s.body,{textAlign:'center'}]}>
      {'Νέες προτάσεις σε περίπου '+nextHours+'. Όσα έκανες like βρίσκονται στα Saved → Top Swipes.'}
     </Text>
     <Pressable onPress={()=>setView('dna')} style={s.completeButton} accessibilityRole="button">
      <Text style={s.completeButtonText}>Explore my Vibe DNA</Text>
      <Ionicons name="arrow-forward" color="#fff" size={17}/>
     </Pressable>
    </View>}
    <Text style={s.disclaimer}>Εξατομίκευση από προτιμήσεις και swipes · Εικονικά demo spots, όχι πραγματικές καταχωρίσεις</Text>
   </ScrollView>:<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
    <Text style={s.kicker}>YOUR PERSONAL TASTE</Text>
    <Text style={s.title}>Your Vibe <Text style={{color:Colors.violet}}>DNA ✳</Text></Text>
    <Text style={s.body}>{summary.meaningfulCount} meaningful swipes · Όσα μαθαίνει το spotnow από τις επιλογές σου.</Text>
    <LinearGradient colors={Gradients.secondary} style={s.summaryCard}>
     <View style={s.dnaIcon}><Ionicons name="finger-print-outline" size={28} color={Colors.violet}/></View>
     <View style={{flex:1}}><Text style={s.summaryTitle}>{summary.likes} likes · {summary.dislikes} passes</Text>
      <Text style={s.body}>Your taste is unique to you.</Text></View>
    </LinearGradient>
    <Text style={s.subheading}>Your top vibes</Text>
    {summary.positives.length?summary.positives.slice(0,6).map(x=><View key={x.tag} style={s.dnaItem}>
      <Text style={s.dnaLabel}>{x.label}</Text>
      <Ionicons name="sparkles" size={16} color={Colors.violet}/>
     </View>):<Text style={s.body}>Κάνε μερικά likes για να εμφανιστούν τα αγαπημένα σου vibes.</Text>}
    <Text style={s.subheading}>Less your vibe</Text>
    {summary.negatives.length?summary.negatives.slice(0,4).map(x=><View key={x.tag} style={s.dnaItem}>
      <Text style={s.dnaLabel}>{x.label}</Text>
      <Ionicons name="remove-circle-outline" size={17} color={Colors.muted}/>
     </View>):<Text style={s.body}>No dislikes yet.</Text>}
    <Pressable style={s.reset} onPress={()=>{void reset();}} accessibilityRole="button">
     <Text style={s.resetText}>Reset learned preferences</Text>
    </Pressable>
    {error?<Text style={s.errorText}>{error}</Text>:null}
    <Text style={s.disclaimer}>Taste preferences only · Όχι ψυχολογική αξιολόγηση. Το reset δεν αλλάζει το όριο των 8 swipes.</Text>
   </ScrollView>}
  </View>
 </Modal>;
}

const s=StyleSheet.create({
 page:{flex:1,backgroundColor:Colors.background},
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:20,paddingTop:23,paddingBottom:17},
 brand:{fontSize:29,fontWeight:'900',color:Colors.text,letterSpacing:-1.4},
 headerSub:{fontSize:9,fontWeight:'800',letterSpacing:1.05,color:Colors.muted,marginTop:3},
 close:{width:43,height:43,borderRadius:15,backgroundColor:Colors.cardSoft,alignItems:'center',justifyContent:'center'},
 tabs:{flexDirection:'row',backgroundColor:'#F0EBF9',padding:4,borderRadius:Radius.pill,marginHorizontal:20,gap:4},
 tab:{flex:1,paddingVertical:12,paddingHorizontal:8,borderRadius:Radius.pill,alignItems:'center'},
 tabOn:{backgroundColor:'#fff',shadowColor:'#34265E',shadowOpacity:.07,shadowRadius:4,elevation:1},
 tabText:{fontSize:12,fontWeight:'800',color:Colors.muted},
 tabTextOn:{color:Colors.violet},
 loading:{padding:30},
 content:{paddingHorizontal:20,paddingTop:21,paddingBottom:46},
 topLine:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 kicker:{fontSize:10,letterSpacing:1.45,fontWeight:'900',color:Colors.violet},
 count:{fontSize:12,fontWeight:'900',color:Colors.text},
 progress:{height:5,backgroundColor:'#E6E0F2',borderRadius:99,marginTop:11,marginBottom:20,overflow:'hidden'},
 progressFill:{height:'100%',backgroundColor:Colors.violet,borderRadius:99},
 intro:{marginBottom:0},
 title:{fontSize:29,fontWeight:'900',letterSpacing:-.95,color:Colors.text,lineHeight:36},
 body:{fontSize:13,color:Colors.muted,lineHeight:20,marginTop:6},
 card:{backgroundColor:'#fff',borderRadius:27,marginTop:19,overflow:'hidden',
  shadowColor:'#35265D',shadowOpacity:.13,shadowOffset:{width:0,height:10},shadowRadius:22,elevation:5},
 venueImage:{height:348,justifyContent:'space-between',overflow:'hidden',backgroundColor:'#A88677'},
 imageTop:{padding:15,flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start'},
 editionPill:{backgroundColor:Colors.limeAccent,borderRadius:Radius.pill,flexDirection:'row',
  alignItems:'center',gap:5,paddingVertical:9,paddingHorizontal:12},
 editionText:{fontSize:10,fontWeight:'900',color:Colors.text,letterSpacing:.45},
 indexPill:{backgroundColor:'rgba(246,241,255,.23)',borderColor:'rgba(255,255,255,.55)',borderWidth:1,
  borderRadius:Radius.pill,width:37,height:37,alignItems:'center',justifyContent:'center'},
 indexText:{color:'#fff',fontSize:11,fontWeight:'900'},
 imageBottom:{paddingHorizontal:19,paddingBottom:17},
 photoCategory:{alignSelf:'flex-start',backgroundColor:'rgba(255,255,255,.20)',borderWidth:1,
  borderColor:'rgba(255,255,255,.30)',borderRadius:Radius.pill,paddingHorizontal:12,paddingVertical:7,marginBottom:11},
 photoCategoryText:{fontSize:11,color:'#fff',fontWeight:'800'},
 venueName:{color:'#fff',fontSize:34,fontWeight:'900',letterSpacing:-1.2,lineHeight:38},
 locationRow:{flexDirection:'row',alignItems:'center',gap:6,marginTop:10},
 locationText:{color:'#fff',fontSize:13,fontWeight:'700'},
 photoCredit:{marginTop:18,color:'rgba(255,255,255,.84)',fontSize:10,fontWeight:'700'},
 cardBody:{paddingHorizontal:16,paddingTop:13,paddingBottom:16},
 whyBox:{marginTop:14,padding:13,borderRadius:16,backgroundColor:'#F3EEFF',borderLeftWidth:3,borderLeftColor:Colors.limeAccent,
  flexDirection:'row',alignItems:'flex-start',gap:10},
 whySparkle:{width:30,height:30,borderRadius:10,backgroundColor:Colors.limeAccent,alignItems:'center',justifyContent:'center'},
 whyKicker:{fontSize:10,fontWeight:'900',letterSpacing:.8,color:Colors.violet,marginBottom:4},
 whyText:{fontSize:12,fontWeight:'700',color:Colors.text,lineHeight:18},
 errorText:{fontSize:12,color:Colors.danger,marginTop:13,lineHeight:18},
 cardBodyTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 cardLabel:{fontSize:10,color:Colors.violet,fontWeight:'900',letterSpacing:1.25},
 cardHint:{fontSize:10,color:Colors.muted,fontWeight:'700'},
 tagRow:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:12},
 tagPill:{backgroundColor:'#F3EFFC',borderRadius:Radius.pill,paddingHorizontal:12,paddingVertical:8},
 tagText:{color:Colors.violet,fontSize:12,fontWeight:'800'},
 actions:{flexDirection:'row',alignItems:'flex-start',justifyContent:'center',gap:29,marginTop:24},
 decision:{alignItems:'center',justifyContent:'center',gap:8,minWidth:72},
 decisionCircle:{width:58,height:58,borderRadius:29,alignItems:'center',justifyContent:'center',
  borderWidth:1,borderColor:Colors.border,backgroundColor:'#fff'},
 passCircle:{backgroundColor:'#F9F6FF'},
 skipCircle:{backgroundColor:'#F4F2FA'},
 likeCircle:{width:68,height:68,borderRadius:34,borderWidth:0,marginTop:-5,
  backgroundColor:Colors.limeAccent,shadowColor:Colors.lime,shadowOpacity:.17,shadowRadius:9,
  shadowOffset:{width:0,height:5},elevation:3},
 actionText:{fontSize:11,fontWeight:'800',color:Colors.muted},
 likeText:{color:Colors.violet},
 hint:{fontSize:11,color:Colors.muted,textAlign:'center',marginTop:19},
 disclaimer:{fontSize:10,color:Colors.muted,lineHeight:17,textAlign:'center',marginTop:25},
 complete:{backgroundColor:'#fff',borderRadius:24,padding:27,alignItems:'center',marginTop:25,gap:10},
 completeIcon:{backgroundColor:Colors.sand,borderRadius:20,padding:16,marginBottom:7},
 completeTitle:{fontSize:21,fontWeight:'900',color:Colors.text,textAlign:'center'},
 completeButton:{backgroundColor:Colors.violet,borderRadius:14,paddingHorizontal:19,paddingVertical:13,
  flexDirection:'row',gap:9,alignItems:'center',marginTop:12},
 completeButtonText:{color:'#fff',fontWeight:'900',fontSize:13},
 summaryCard:{marginTop:22,padding:17,borderRadius:22,flexDirection:'row',gap:13,alignItems:'center'},
 dnaIcon:{width:50,height:50,borderRadius:16,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},
 summaryTitle:{fontSize:15,fontWeight:'900',color:Colors.text},
 subheading:{fontSize:18,fontWeight:'900',color:Colors.text,marginTop:29,marginBottom:13},
 dnaItem:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',
  paddingVertical:14,borderBottomWidth:1,borderBottomColor:Colors.border},
 dnaLabel:{fontSize:14,fontWeight:'700',color:Colors.text},
 reset:{marginTop:34,backgroundColor:Colors.cardSoft,borderRadius:15,padding:16,alignItems:'center'},
 resetText:{fontSize:13,color:Colors.violet,fontWeight:'800'}
});
