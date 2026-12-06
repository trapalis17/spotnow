import {LocalizedText as Text} from '../lib/language';
import {Pressable,ScrollView,View} from 'react-native';
import {Colors,Radius} from '../constants/theme';
import {OCCASIONS,toggleOccasion,type Occasion} from '../lib/occasion';
export function OccasionPicker({value,onChange}:{value:Occasion[];onChange:(o:Occasion[])=>void}){
 return <View style={{marginBottom:14}}>
  <Text style={{fontWeight:'900',color:Colors.text,marginBottom:8}}>Τι έχεις κανονίσει; (πολλαπλή επιλογή)</Text>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
   {OCCASIONS.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:(o.id==='all'?value.length===0:value.includes(o.id))}} onPress={()=>onChange(toggleOccasion(value,o.id))} style={{paddingHorizontal:13,paddingVertical:10,borderRadius:Radius.pill,borderWidth:1,borderColor:(o.id==='all'?value.length===0:value.includes(o.id))?Colors.violet:Colors.border,backgroundColor:(o.id==='all'?value.length===0:value.includes(o.id))?Colors.violet:'#fff'}}><Text style={{fontWeight:'800',color:(o.id==='all'?value.length===0:value.includes(o.id))?'#fff':Colors.text}}>{o.label}</Text></Pressable>)}
  </ScrollView>
 </View>;
}
