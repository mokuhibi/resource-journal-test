'use strict';
// Eligibility uses verified event members, never inferred Pokémon types or current team history.
// Automatic fixed rewards use shards(); manually entered amounts are actual acquired quantities and are not multiplied again.
const EventEffects=(()=>{
 // 開始前にストックされた最初の発動は補正されない場合がある。
 // 同じ個体が期間内に先に発動したことを記録から確認できる場合だけ自動適用する。
 function hasEarlierActivation(actor,event,when){
  if(!actor.id||typeof state==='undefined')return false;
  const start=Date.parse(event.start+'T04:00:00+09:00'),end=Number(when);
  const within=r=>{const time=Date.parse(r.datetime);return start<=time&&time<end;};
  return (state.records||[]).some(r=>['skill','mew','delibird'].includes(r.method)&&r.context?.actorId===actor.id&&r.context.actor?.species===actor.species&&within(r))||
   (state.shardRecords||[]).some(r=>['skill','lucky'].includes(r.method)&&r.pokemonId===actor.id&&r.species===actor.species&&within(r));
 }
 function skill(actor,date,source=null,events=SleepPickups.list(),field=recordField(date),when=typeof recordDate==='function'?recordDate():null){
  const base=C.recordProfile(actor).skillLevel,cap=SK.copyCap(source||actor)||C.skillCap((source||actor).species),applied=[];
  for(const event of events){
   if(!(event.start<=date&&date<=event.end&&(event.fields.includes('*')||!!field&&event.fields.includes(field))))continue;
   const entry={id:event.id,name:event.name,start:event.start,end:event.end,fields:[...event.fields]};
   for(const bonus of event.skillBonuses||[])if(bonus.pokemon.includes(actor.species))applied.push({...entry,...JSON.parse(JSON.stringify(bonus))});
   const bonus=event.standard&&event.skillSpecialtyBonus;
   if(bonus&&typeof pokemonSpecialties!=='undefined'&&pokemonSpecialties[actor.species]===bonus.specialty&&when&&C.gameDay(when)===date&&
      (!bonus.firstActivationMayBeUnboosted||hasEarlierActivation(actor,event,when)))applied.push({...entry,boost:bonus.levelBoost,pokemon:[actor.species]});
  }
  // 同じLv効果は最大値を使い、重複登録や重複期間で掛け重ねない。
  const boost=Math.max(0,...applied.map(b=>b.boost));return {baseLevel:base,effectiveLevel:Math.min(cap,base+boost),cap,boost,date,field,bonuses:applied};
 }
 function shards(amount,actor,date,scope='skill',field=recordField(date),number=1,events=SleepPickups.list()){
  const bonuses=[];
  for(const event of events)if(event.start<=date&&date<=event.end&&(event.fields.includes('*')||!!field&&event.fields.includes(field)))for(const bonus of event.shardBonuses||[])if(bonus.scope===scope&&(!bonus.firstOnly||number===1)&&(!bonus.pokemon||bonus.pokemon.includes(actor?.species)))bonuses.push({id:event.id,name:event.name,start:event.start,end:event.end,fields:[...event.fields],...JSON.parse(JSON.stringify(bonus))});
  const multiplier=Math.max(1,...bonuses.map(b=>b.multiplier)),matching=bonuses.filter(b=>b.multiplier===multiplier),rounding=matching[0]?.rounding;
  // 端数処理はイベントデータで確認済みの規則を明記。同率で規則が競合する場合は適用しない。
  if(matching.some(b=>b.rounding!==rounding))return {amount,baseAmount:amount,date,field,bonuses:[],conflict:true};
  return {amount:multiplier===1?amount:Math[rounding](amount*multiplier),baseAmount:amount,date,field,number,multiplier,bonuses};
 }
 function recordDay(date=recordDate()){return Number.isFinite(date.getTime())?C.gameDay(date):'';}
 function recordField(date,when){
  if(typeof state==='undefined')return '';
  if(typeof FieldHistory==='undefined')return state.settings.recordFields?.[date]||'';
  const current=when||recordDate();if(!Number.isFinite(current.getTime())||C.gameDay(current)!==date)return '';const value=current;
  if(typeof FieldHistoryUI!=='undefined'&&typeof value!=='string')return FieldHistoryUI.field(value);
  const resolved=FieldHistory.resolve(state,value);return resolved.confirmed||resolved.status==='sleep'?resolved.field:'';
 }
 function renderField(){if(typeof FieldHistoryUI!=='undefined')FieldHistoryUI.sync();}

 return {skill,shards,recordDay,recordField,renderField};
})();
if(typeof module!=='undefined')module.exports=EventEffects;
