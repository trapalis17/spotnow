import {LocalizedText as Text} from '../lib/language';
import {Pressable,View} from 'react-native';
import {Colors,Radius} from '../constants/theme';
import {OCCASIONS,ACTIVITY_OPTIONS,COMPANY_OPTIONS,toggleOccasion,type Occasion} from '../lib/occasion';
const groups=[{title:'Τι θέλεις να κάνεις;',options:ACTIVITY_OPTIONS},{title:'Με ποιον βγαίνεις;',options:COMPANY_OPTIONS}];
export function OccasionPicker({value,onChange}:{value:Occasion[];onChange:(o:Occasion[])=>void}){
 return <View style={{gap:15,marginBottom:15}}>
  {groups.map(group=>{
   const active=value.filter(o=>group.options.includes(o));
   const chip=(label:string,selected:boolean,onPress:()=>void,key:string)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={{paddingHorizontal:13,paddingVertical:10,borderRadius:Radius.pill,borderWidth:1,borderColor:selected?Colors.violet:Colors.border,backgroundColor:selected?Colors.violet:'#fff'}}><Text style={{fontWeight:'800',color:selected?'#fff':Colors.text}}>{label}</Text></Pressable>;
   return <View key={group.title} style={{gap:8}}>
    <Text style={{fontSize:15,fontWeight:'900',color:Colors.text}}>{group.title}</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
     {chip('Όλα',active.length===0,()=>onChange(value.filter(o=>!group.options.includes(o))),'all')}
     {OCCASIONS.filter(o=>group.options.includes(o.id)).map(o=>chip(o.label,value.includes(o.id),()=>onChange(toggleOccasion(value,o.id)),o.id))}
    </View>
   </View>
  })}
 </View>;
}
