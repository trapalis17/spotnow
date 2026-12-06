import {Pressable,ScrollView,Text,View} from 'react-native';
import {Colors,Radius} from '../constants/theme';
import {OCCASIONS,type Occasion} from '../lib/occasion';
export function OccasionPicker({value,onChange}:{value:Occasion;onChange:(o:Occasion)=>void}){
 return <View style={{marginBottom:14}}>
  <Text style={{fontWeight:'900',color:Colors.text,marginBottom:8}}>Τι έχεις κανονίσει;</Text>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
   {OCCASIONS.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:value===o.id}} onPress={()=>onChange(o.id)} style={{paddingHorizontal:13,paddingVertical:10,borderRadius:Radius.pill,borderWidth:1,borderColor:value===o.id?Colors.violet:Colors.border,backgroundColor:value===o.id?Colors.violet:'#fff'}}><Text style={{fontWeight:'800',color:value===o.id?'#fff':Colors.text}}>{o.label}</Text></Pressable>)}
  </ScrollView>
 </View>;
}
