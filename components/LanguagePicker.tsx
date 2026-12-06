import {Pressable,Text,View} from 'react-native';
import {Colors} from '../constants/theme';
import {useLanguage,type Language} from '../lib/language';
export function LanguagePicker(){
 const {language,setLanguage,t}=useLanguage();
 return <View style={{gap:9,marginBottom:18}}>
  <Text style={{fontWeight:'900',color:Colors.text}}>{language==='el'?'Γλώσσα εφαρμογής':'App language'}</Text>
  <View style={{flexDirection:'row',gap:9}}>
   {([{id:'el',label:'Ελληνικά'},{id:'en',label:'English'}] as {id:Language;label:string}[]).map(x=><Pressable key={x.id} onPress={()=>setLanguage(x.id)} accessibilityRole="button" accessibilityState={{selected:language===x.id}} style={{flex:1,padding:13,borderRadius:13,borderWidth:1,borderColor:language===x.id?Colors.violet:Colors.border,backgroundColor:language===x.id?Colors.violet:'#fff',alignItems:'center'}}><Text style={{fontWeight:'800',color:language===x.id?'#fff':Colors.text}}>{x.label}</Text></Pressable>)}
  </View>
 </View>;
}
