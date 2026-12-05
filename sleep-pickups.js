'use strict';
// Standard events are read-only distribution data. Personal events live in existing settings/CSV.
// Optional dailyTiers: [{date:gameDay, tiers:{special|large|medium|small:[species]}}].
// Optional fieldPokemon: {field:[species]}; limits a global pickup to officially listed fields.
// gameDayHours displays the JST04:00 window; fullMoon marks a game date. No implicit resource bonuses.
// Optional skillBonuses: {boost, pokemon:[verified members], type?:display name}.
// Optional shardBonuses: {scope:skill|sleep, multiplier, rounding:ceil|floor|round, firstOnly?, pokemon?, type?}.
// Optional candyBonuses: {start, end, multiplier, firstOnly?, specialty?, mainSkillIncludes?}.
// Type names never infer membership. Enter confirmed species/form keys explicitly; no fictional standard effects.
const SleepPickups=(()=>{
 const fieldData=typeof FieldHistory!=='undefined'?FieldHistory:require('./field-history.js'),fields=fieldData.fields;
 let standard=[],status='',editor=null;
 const tierKeys=['special','large','medium','small'];
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 function validate(events,map,standardData=false){
  if(!Array.isArray(events)||events.length>1000)throw Error('イベント一覧の形式が不正です。');const ids=new Set();
  for(const e of events){
   const announced=standardData?e?.announcedPokemon:undefined;
   if(announced!==undefined&&(!announced||typeof announced!=='object'||Array.isArray(announced)||Object.entries(announced).some(([name,at])=>(!Array.isArray(e.pokemon)||!e.pokemon.includes(name))||typeof at!=='string'||!Number.isFinite(Date.parse(at))||eventDay(at)<e.start||eventDay(at)>e.end)))throw Error('発表済みポケモンの出現開始日時');
   if(!e||typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(e.id)||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||e.name.length>100||!validDay(e.start)||!validDay(e.end)||e.start>e.end||!Array.isArray(e.fields)||!e.fields.length||new Set(e.fields).size!==e.fields.length||e.fields.some(f=>f!=='*'&&!fields.includes(f))||e.fields.includes('*')&&e.fields.length!==1||!Array.isArray(e.pokemon)||(!e.pokemon.length&&!e.skillBonuses?.length&&!e.shardBonuses?.length&&!e.candyBonuses?.length)||new Set(e.pokemon).size!==e.pokemon.length||e.pokemon.some(n=>!Object.hasOwn(map,n)&&!Object.hasOwn(announced||{},n)))throw Error('ピックアップイベントの内容を確認してください。');const checkTiers=tiers=>{if(!tiers||typeof tiers!=='object'||Array.isArray(tiers)||Object.entries(tiers).some(([key,xs])=>!tierKeys.includes(key)||!Array.isArray(xs)||xs.some(n=>!e.pokemon.includes(n)))||new Set(Object.values(tiers).flat()).size!==Object.values(tiers).flat().length)throw Error('ピックアップ区分');};
   if(e.skillSpecialtyBonus!==undefined){
    const b=e.skillSpecialtyBonus;
    if(!standardData||!b||!['berry','ingredient','skill','all'].includes(b.specialty)||!Number.isFinite(b.triggerMultiplier)||b.triggerMultiplier<=1||
       !Number.isInteger(b.levelBoost)||b.levelBoost<1||b.levelBoost>7||b.capped!==true||typeof b.firstActivationMayBeUnboosted!=='boolean')throw Error('とくいなもの別メインスキル補正');
   }
   if(e.tiers!==undefined)checkTiers(e.tiers);
   if(e.fieldPokemon!==undefined&&(!e.fieldPokemon||typeof e.fieldPokemon!=='object'||Array.isArray(e.fieldPokemon)||Object.keys(e.fieldPokemon).some(f=>!fields.includes(f))||Object.values(e.fieldPokemon).some(xs=>!Array.isArray(xs)||new Set(xs).size!==xs.length||xs.some(n=>!e.pokemon.includes(n)))))throw Error('フィールド別ピックアップ');
   if(e.dailyTiers!==undefined){if(!Array.isArray(e.dailyTiers)||e.dailyTiers.length>1000||new Set(e.dailyTiers.map(x=>x?.date)).size!==e.dailyTiers.length)throw Error('日別ピックアップ');for(const entry of e.dailyTiers){if(!entry||!validDay(entry.date)||entry.date<e.start||entry.date>e.end)throw Error('日別ピックアップの日付');checkTiers(entry.tiers);const members=[...Object.values(e.tiers||{}).flat(),...Object.values(entry.tiers).flat()];if(new Set(members).size!==members.length)throw Error('日別ピックアップの重複');}}
   if(e.gameDayHours!==undefined&&typeof e.gameDayHours!=='boolean'||e.fullMoon!==undefined&&(!validDay(e.fullMoon)||e.fullMoon<e.start||e.fullMoon>e.end))throw Error('イベントの開催日時');
   if(e.candyBonuses!==undefined&&(!Array.isArray(e.candyBonuses)||e.candyBonuses.some(b=>!b||!validDay(b.start)||!validDay(b.end)||b.start>b.end||b.start<e.start||b.end>e.end||![1.5,2,3].includes(b.multiplier)||b.firstOnly!==undefined&&typeof b.firstOnly!=='boolean'||b.specialty!==undefined&&!['ingredient','berry','skill','all'].includes(b.specialty)||b.mainSkillIncludes!==undefined&&(typeof b.mainSkillIncludes!=='string'||!b.mainSkillIncludes.trim()))))throw Error('イベントのアメ倍率');if(e.skillBonuses!==undefined&&(!Array.isArray(e.skillBonuses)||e.skillBonuses.some(b=>!b||!Number.isInteger(b.boost)||b.boost<1||b.boost>7||!Array.isArray(b.pokemon)||!b.pokemon.length||new Set(b.pokemon).size!==b.pokemon.length||b.pokemon.some(n=>!Object.hasOwn(map,n))||b.type!==undefined&&(typeof b.type!=='string'||!b.type.trim()||b.type.length>30))))throw Error('メインスキルLv補正の対象と上昇量を確認してください。');
   if(e.shardBonuses!==undefined&&(!Array.isArray(e.shardBonuses)||e.shardBonuses.some(b=>!b||!['sleep','skill'].includes(b.scope)||!Number.isFinite(b.multiplier)||b.multiplier<=1||b.multiplier>10||!['ceil','floor','round'].includes(b.rounding)||b.firstOnly!==undefined&&typeof b.firstOnly!=='boolean'||b.scope==='skill'&&b.firstOnly===true||b.pokemon!==undefined&&(!Array.isArray(b.pokemon)||!b.pokemon.length||b.pokemon.some(n=>!Object.hasOwn(map,n)))||b.type!==undefined&&(typeof b.type!=='string'||!b.type.trim()||!b.pokemon?.length))))throw Error('ゆめのかけらボーナスの適用条件・倍率・端数処理を確認してください。');ids.add(e.id);}
  return events;
 }
 function documentData(json,map){if(!json||json.schemaVersion!==1)throw Error('未対応のイベントJSON形式です。');return validate(json.events,map,true);}
 // Date arguments are already game dates; timestamps are converted at JST 04:00.
 function eventDay(value){if(validDay(value))return value;const d=new Date(value);return Number.isFinite(d.getTime())?fieldData.day(d):'';}
 function tiersFor(event,value){const tiers={};for(const source of [event.tiers||{},event.dailyTiers?.find(x=>x.date===eventDay(value))?.tiers||{}])for(const [key,xs] of Object.entries(source))tiers[key]=[...(tiers[key]||[]),...xs];return tiers;}
 function eventMembers(e,day,field,number){
  if(e.firstResearchOnly&&number===2)return [];
  if(e.pokemonReleaseAt&&typeof day==='string'&&day.includes('T')&&Date.parse(day)<Date.parse(e.pokemonReleaseAt))return [];
  const members=e.dailyTiers?Object.values(tiersFor(e,day)).flat():e.pokemon;
  // 日付だけの入力では出現開始日の時刻を確定できないため、次の睡眠日から候補にする。
  const earliest=validDay(day)?Date.parse(day+'T04:00:00+09:00'):new Date(day).getTime();
  return members.filter(n=>(!field||!e.fieldPokemon||e.fieldPokemon[field]?.includes(n))&&
   (!Object.hasOwn(e.announcedPokemon||{},n)||earliest>=Date.parse(e.announcedPokemon[n])));
 }
 function targets(events,day,field,number){return [...new Set(matching(events,day,field).flatMap(e=>eventMembers(e,day,field,number)))];}
 function periodText(event){if(!event.gameDayHours)return C.displayDate(event.start)+' 〜 '+C.displayDate(event.end);const end=new Date(Date.parse(event.end)+86400000).toISOString().slice(0,10);return C.displayDate(event.start)+' 4:00 〜 '+C.displayDate(end)+' 3:59';}
 function list(){return [...standard.map(e=>({...e,standard:true})),...(state.settings.sleepPickupEvents||[]).map(e=>({...e,standard:false}))].sort((a,b)=>b.start.localeCompare(a.start)||a.name.localeCompare(b.name));}
 function matching(events,day,field){day=eventDay(day);return events.filter(e=>e.start<=day&&day<=e.end&&(e.fields.includes('*')||Boolean(field)&&e.fields.includes(field)));}
 function multiplier(events,day,field,number=1,species=''){
  day=eventDay(day);
  const specialties=typeof pokemonSpecialties!=='undefined'?pokemonSpecialties:require('./pokemon-specialties.js');
  const skills=typeof MainSkillMaster!=='undefined'?MainSkillMaster:require('./main-skill-master.js');
  return Math.max(1,...matching(events,day,field).flatMap(e=>(e.candyBonuses||[]).filter(b=>b.start<=day&&day<=b.end&&(b.firstOnly===false||number===1)&&(!b.specialty&&!b.mainSkillIncludes||species&&(specialties[species]===b.specialty||skills.name(skills.defaultId(species)).includes(b.mainSkillIncludes)))).map(b=>b.multiplier)));
 }
 function bonus(day,field,number=1,species=''){return multiplier(typeof state==='undefined'?standard:list(),day,field,number,species);}
 // OCR review threshold only. A first-research special pickup requires evidence of an actual encounter.
 function researchLimit(day,events=list()){day=eventDay(day);return events.some(e=>!e.firstResearchOnly&&e.start<=day&&day<=e.end&&/(?:グッドスリープデー|ニュームーンデー)/.test(e.name))?11:10;}
 function current(day,field){return targets(list(),day,field);}
 // Candidate browsing may show all active fields when no field has been selected.
 // Reward/bonus matching continues to require the actual field.
 function candidateEvents(day,field){return list().filter(e=>e.start<=eventDay(day)&&eventDay(day)<=e.end&&(!field||e.fields.includes('*')||e.fields.includes(field)));}
 function rankedTargets(events,day,field,number){const rank=new Map();for(const e of events){const tiers=tiersFor(e,day);for(const n of eventMembers(e,day,field,number)){const i=tierKeys.findIndex(k=>tiers[k]?.includes(n));rank.set(n,Math.min(rank.get(n)??4,i<0?4:i));}}return rank;}
 function candidates(names,day,field,number){const rank=rankedTargets(candidateEvents(day,field),day,field,number);return names.filter(n=>rank.has(n)).sort((a,b)=>rank.get(a)-rank.get(b));}
 async function load(){
  const key=KEY+'-pickup-standard';try{const cached=localStorage.getItem(key);if(cached)standard=documentData(JSON.parse(cached),candyMap);}catch(_){}
  try{const response=await fetch('sleep-pickups.json?t='+Date.now(),{cache:'no-store'});if(!response.ok)throw Error('取得失敗');const next=documentData(await response.json(),candyMap);standard=next;status='';try{localStorage.setItem(key,JSON.stringify({schemaVersion:1,events:standard}));}catch(_){} }
  catch(_){status='標準イベントを取得できませんでした。'+(standard.length?'前回の情報を表示しています。':'');}
  if(typeof SleepUI!=='undefined')SleepUI.pickupsChanged();if(typeof EventsUI!=='undefined')EventsUI.render();if(typeof renderRecord==='function')renderRecord();
 }
 function saveEvent(item){const events=[...(state.settings.sleepPickupEvents||[]).filter(e=>e.id!==item.id),item];validate(events,candyMap);return commit({...state,settings:{...state.settings,sleepPickupEvents:events}},'イベントを保存しました。');}
 function removeEvent(id){return commit({...state,settings:{...state.settings,sleepPickupEvents:(state.settings.sleepPickupEvents||[]).filter(e=>e.id!==id)}},'イベントを削除しました。');}
 function tierLines(tiers){return tierKeys.filter(key=>tiers[key]).map(key=>{
  const xs=[...tiers[key]].sort((a,b)=>(nationalDex[a]??Infinity)-(nationalDex[b]??Infinity)||a.localeCompare(b,'ja'));
  return ({special:'特別',large:'大',medium:'中',small:'小'})[key]+'ピックアップ：'+[...new Set(xs.map(n=>C.speciesName(n).replace(/[（(](ちゅうだま|こだま|おおだま|ギガだま)(しゅ)?[）)]/,'')))].join('・');
 });}
 function effectNotes(event,day){
  const notes=[];
  if(event.newMoon===day)notes.push('新月の日');
  const skill=event.skillSpecialtyBonus,pickup=event.specialPickup;
  if(skill)notes.push('とくいなもの：スキル｜発生確率 ×'+skill.triggerMultiplier+'・発動時Lv＋'+skill.levelBoost+'（上限まで。初回は適用されない場合あり）');
  if(event.mixedSleepTypes&&(skill||pickup))notes.push('他の睡眠タイプのポケモンも出現');
  if(pickup)notes.push('特別ピックアップは1回目のみ。出現時は対象＋'+pickup.additionalEncounters+'匹、フレンドポイント＋'+pickup.friendPoints+'、報酬減少は'+pickup.reducedRewardsFrom+'匹目から。');
  if(event.firstSnackTimeLessLikelyFull)notes.push('1日1回目のおやつタイムは満腹になりづらくなります。');
  if(event.shinyPossible)notes.push('色違いのポケモンに出会えることがあります。');
  for(const at of new Set(Object.values(event.announcedPokemon||{})))notes.push('ヒスイのすがたは'+C.displayDate(at.slice(0,10))+' '+at.slice(11,16)+'から出現');
  return notes;
 }
 function render(root,refresh,day,field,options={}){
  day=eventDay(day);
  const head=el('div',undefined,'pickup-heading');if(!options.browse)head.append(el('h3','ピックアップ'));head.append(button('イベントを追加',()=>{editor={id:uid(),name:'',start:'',end:'',fields:['*'],pokemon:[]};refresh();}));root.append(head);
  if(status)root.append(el('p',status,'sleep-note'));
  if(editor){
   const form=el('form'),row=el('div',undefined,'pickup-dates'),error=el('p');form.className='pickup-form';error.setAttribute('role','alert');
   for(const [key,title,type] of [['name','イベント名','text'],['start','開始日','date'],['end','終了日','date']]){const label=el('label',title),input=el('input');Object.assign(input,{type,value:editor[key],required:true});if(key==='name')input.maxLength=100;input.setAttribute('aria-label',title);input.oninput=()=>editor[key]=input.value;label.append(input);if(key==='name')form.append(label);else row.append(label);}form.append(row);
   const fieldset=el('fieldset'),legend=el('legend','対象フィールド');fieldset.append(legend);for(const f of ['*',...fields]){const l=el('label'),i=el('input');Object.assign(i,{type:'checkbox',checked:editor.fields.includes(f)});i.onchange=()=>{editor.fields=f==='*'?(i.checked?['*']:[]):[...editor.fields.filter(x=>x!=='*'&&x!==f),...(i.checked?[f]:[])];for(const label of fieldset.querySelectorAll('label'))label.querySelector('input').checked=editor.fields.includes(label.dataset.field);};l.dataset.field=f;l.append(i,el('span',f==='*'?'すべて':f));fieldset.append(l);}form.append(fieldset);
   const selected=el('div',undefined,'pickup-selected'),search=el('input'),results=el('div',undefined,'pickup-results');search.type='search';search.placeholder='対象ポケモンを検索';search.setAttribute('aria-label','対象ポケモンを検索');
   const update=()=>{selected.replaceChildren();for(const n of editor.pokemon)selected.append(button(C.speciesName(n)+' ×',()=>{editor.pokemon=editor.pokemon.filter(x=>x!==n);update();}));results.replaceChildren();const text=normalize(search.value);if(text)for(const n of names.filter(n=>normalize(C.speciesName(n)).includes(text)&&!editor.pokemon.includes(n)))results.append(button(C.speciesName(n),()=>{editor.pokemon.push(n);update();}));};search.oninput=update;update();
   const label=el('label','ピックアップ対象ポケモン');label.append(search);form.append(label,selected,results);
   const bonuses=el('div',undefined,'event-bonus-editor');
   const drawBonuses=()=>{bonuses.replaceChildren();for(const bonus of editor.skillBonuses||[]){const section=el('fieldset'),legend=el('legend','メインスキルLv補正'),boost=el('input'),type=el('input'),query=el('input'),chosen=el('div',undefined,'pickup-selected'),found=el('div',undefined,'pickup-results');Object.assign(boost,{type:'number',min:'1',max:'7',step:'1',value:String(bonus.boost),placeholder:'上昇Lv'});boost.setAttribute('aria-label','上昇Lv');boost.oninput=()=>bonus.boost=Number(boost.value);Object.assign(type,{value:bonus.type||'',placeholder:'対象タイプ(任意)',maxLength:30});type.setAttribute('aria-label','確認済みの対象タイプ名');type.oninput=()=>{if(type.value.trim())bonus.type=type.value.trim();else delete bonus.type;};Object.assign(query,{type:'search',placeholder:'補正対象ポケモンを検索'});query.setAttribute('aria-label',query.placeholder);const update=()=>{chosen.replaceChildren();for(const n of bonus.pokemon)chosen.append(button(C.speciesName(n)+' ×',()=>{bonus.pokemon=bonus.pokemon.filter(x=>x!==n);update();}));found.replaceChildren();if(query.value)for(const n of names.filter(n=>normalize(C.speciesName(n)).includes(normalize(query.value))&&!bonus.pokemon.includes(n)))found.append(button(C.speciesName(n),()=>{bonus.pokemon.push(n);update();}));};query.oninput=update;update();const fields=el('div',undefined,'event-bonus-fields');fields.append(type,boost);section.append(legend,fields,query,chosen,found,button('補正を削除',()=>{editor.skillBonuses=editor.skillBonuses.filter(b=>b!==bonus);drawBonuses();},'danger'));bonuses.append(section);}};
   drawBonuses();form.append(bonuses,button('スキルLv補正を追加',()=>{editor.skillBonuses=[...(editor.skillBonuses||[]),{boost:1,pokemon:[]}];drawBonuses();}),error);const save=el('button','イベントを保存');save.type='submit';form.append(save,button('キャンセル',()=>{editor=null;refresh();}));form.onsubmit=async e=>{e.preventDefault();try{const value={...editor,name:editor.name.trim(),fields:[...editor.fields],pokemon:[...editor.pokemon]};if(await saveEvent(value)){editor=null;refresh();}}catch(err){error.textContent=err.message;}};root.append(form);
  }
  const events=list().filter(e=>options.browse?e.start<=day&&day<=e.end:!e.standard||!day||matching([e],day,field).length);for(const event of events){const row=el('section',undefined,'pickup-event'),head=el('div',undefined,'pickup-heading');head.append(el('strong',event.name),el('small',event.standard?'標準':'端末登録'));if(!event.standard)head.append(button('編集',()=>{editor=JSON.parse(JSON.stringify(event));delete editor.standard;refresh();}),button('削除',async()=>{if(confirm('このイベントを削除しますか？')){if(await removeEvent(event.id)){if(editor?.id===event.id)editor=null;refresh();}}},'danger'));row.append(head,el('p',periodText(event),'sleep-note'),el('p',event.fields.includes('*')?'すべてのフィールド':event.fields.join('・'),'sleep-note'),...((event.tiers||event.dailyTiers?tierLines(tiersFor(event,day)):[event.pokemon.map(C.speciesName).join('・')]).filter(Boolean).map(text=>el('p',text,'sleep-note'))));for(const note of effectNotes(event,day))row.append(el('p',note,'sleep-note'));if(event.fullMoon===day)row.append(el('p','満月の日','sleep-note'));for(const bonus of event.skillBonuses||[])row.append(el('p',(bonus.type?bonus.type+'タイプ：':'')+'メインスキルLv＋'+bonus.boost+'('+bonus.pokemon.map(C.speciesName).join('・')+')','sleep-note'));for(const bonus of event.shardBonuses||[])row.append(el('p',(bonus.scope==='sleep'?'睡眠リサーチ':'メインスキル')+'のゆめのかけら ×'+bonus.multiplier+(bonus.firstOnly?'(1回目のみ)':'')+(bonus.type?'・'+bonus.type+'タイプ':'')+(bonus.pokemon?'：'+bonus.pokemon.map(C.speciesName).join('・'):''),'sleep-note'));for(const bonus of event.candyBonuses||[])row.append(el('p',C.displayDate(bonus.start)+'〜'+C.displayDate(bonus.end)+'：睡眠リサーチのアメ ×'+bonus.multiplier+(bonus.firstOnly===false?'':'(1回目のみ)')+(bonus.specialty&&bonus.mainSkillIncludes?'・食材とくいまたは'+bonus.mainSkillIncludes+'を含むメインスキル':bonus.specialty?'・食材とくい':bonus.mainSkillIncludes?'・'+bonus.mainSkillIncludes+'を含むメインスキル':''),'sleep-note'));root.append(row);}
  if(!events.length)root.append(el('p',options.browse?'この日のイベントはありません。':'登録済みのイベントはありません。','sleep-note'));
 }
 return {researchLimit,candidateEvents,rankedTargets,candidates,eventDay,tiersFor,periodText,tierLines,fields,validate,documentData,targets,matching,multiplier,bonus,current,list,load,render,saveEvent,removeEvent};
})();
if(typeof module!=='undefined')module.exports=SleepPickups;
