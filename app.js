'use strict';
const C=CandyCore, SK=MainSkillMaster, KEY='pokesleep-candy-v1', $=id=>document.getElementById(id);
const methods={help:'アメ拾い',mew:'ミュウ',delibird:'デリバード',skill:'スキル',research:'睡眠リサーチ',social:'ソーシャルリサーチ'},names=Object.keys(candyMap);
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2);
const clone=x=>JSON.parse(JSON.stringify(x)), el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)nameText(n,text);if(cls)n.className=cls;return n;};
// 表示名だけを変更し、保存用の名前・内部IDは従来どおり保持します。
const displayNames=new Map();
const storedLabel=p=>p.nickname||C.speciesName(p.species)||'未確認';
const label=p=>{const species=C.speciesName(p.species)||'未確認',text=species+(p.nickname?'('+p.nickname+')':'');if(p.nickname)displayNames.set(text,{species,nickname:p.nickname});return text;};
function nameText(node,text){
 text=typeof text==='number'?text.toLocaleString('ja-JP'):String(text);node.replaceChildren();let rest=text;
 while(rest){let hit=null,at=rest.length;for(const [name,p] of displayNames){const i=rest.indexOf(name);if(i>=0&&(i<at||(i===at&&name.length>(hit?.name.length||0)))){at=i;hit={name,...p};}}
  if(!hit){node.append(document.createTextNode(rest));break;}
  node.append(document.createTextNode(rest.slice(0,at)+hit.species));const small=document.createElement('span');small.className='pokemon-nickname';small.textContent='('+hit.nickname+')';node.append(small);rest=rest.slice(at+hit.name.length);
 }return node;
}
// 表示専用。保存するスキル名やIDは変えません。
const mainSkillText=(p,skill=SK.forPokemon(p))=>p?.species==='ミュウ'?'オールマイティー('+SK.name(skill)+')':SK.name(skill);
function openIndividualEditor(p,origin='roster'){showTab('team');$('profile-select').value=p.id;editProfile();TeamUI.edit(origin);}
const position=n=>n===1?'1 R':String(n);
// 記録入力だけの枠表記。保存値・履歴・分析の位置表記には使用しない。
const recordPosition=n=>n===1?'1リーダー':String(n);
// 位置と個体名の見た目だけを分け、並び順と記録値は維持する。
function recordCardTitle(p,slot){const title=el('h3',undefined,'record-card-title');title.append(el('span',recordPosition(slot),'record-slot-number'),document.createTextNode(' · '),el('span',label(p),'record-card-name'));return title;}
const fresh=()=>({version:2,pokemon:[],team:[null,null,null,null,null],records:[],shardRecords:[],events:[],settings:C.aggregationSettings({mew:true,delibird:true})});
let state=fresh(),blocked=true,selected='',catalogOpen=false,activeTab='record',actors={mew:'',delibird:''};
const activeNotices=[];
// 全画面で共有。通知ごとに5秒表示し、3件目は一番古いものと入れ替える。
// 保存する記録の値から成功通知を構成。保存・集計の値は変更しない。
function resourceNotice(r,resource='candy',source=''){
 const actor=r.context?.actor||r.pokemonSnapshot;
 const who=p=>C.speciesName(p.species)+(p.nickname?.trim()?'('+p.nickname.trim()+')':'');
 if(!source)source=r.source==='nap_island'||r.otherKind==='nap_island'?'おひるね島':r.method==='help'?'アメ拾い'+(r.nickname?'('+r.nickname+')':''):r.method==='research'?'睡眠リサーチ':r.method==='cluster'?'ゆめのかたまり':actor?who(actor):r.species&&resource==='shards'?who(r):(typeof methods!=='undefined'&&methods[r.method])||'その他';
 const parts=[],amount=resource==='shards'?0:r.amount,shards=resource==='shards'?r.amount:r.shardAmount;
 if(shards>0)parts.push('ゆめのかけら ×'+shards.toLocaleString('ja-JP'));
 if(amount>0)parts.push((r.candy||'アメ')+' ×'+amount.toLocaleString('ja-JP'));
 return source+'：'+(parts.length?parts.join('、')+' を記録':['mew','delibird','skill','lucky'].includes(r.method)?'スキル発動のみを記録':(resource==='shards'?'ゆめのかけら':'アメ')+' ×0 を記録');
}
function sleepResourceNotice(next,date,number,resource){
 const row=SleepResearch.researchRows(next,date).find(r=>r.number===number),r=row?.record;
 if(!r)return '睡眠リサーチを記録';
 if(resource==='shards')return resourceNotice(r,'shards','睡眠リサーチ('+number+'回目)');
 const session=row.kind==='session'?r:row.sleepSession,amounts=new Map();
 for(const e of session?.entries||[])amounts.set(e.candy,(amounts.get(e.candy)||0)+e.amount);
 const parts=[...amounts].filter(([,n])=>n>0).map(([name,n])=>name+' ×'+n.toLocaleString('ja-JP'));
 return '睡眠リサーチ('+number+'回目)：'+(parts.length?parts.join('、')+' を記録':'アメ0個を記録');
}
function skillRecordHeading(p){
 const head=el('h3',undefined,'skill-record-heading');head.append(el('span',C.speciesName(p.species),'skill-species'));
 if(p.nickname?.trim())head.append(el('span',p.nickname.trim(),'skill-nickname'));
 return head;
}
function skillRecordDetail(p){return el('p',mainSkillText(p)+'　Lv.'+(typeof EventEffects==='undefined'?C.recordProfile(p).skillLevel:EventEffects.skill(p,EventEffects.recordDay()).effectiveLevel),'skill-record-detail');}
function notice(s,error=false){
 if(!error){
  const text=String(s),match=text.match(/^([\s\S]*?)(記録|保存|削除|更新|訂正|復元|登録|追加|取り込み|並べ替え|変更|解除|反映|書き出し)(?:しました|ました)[。！!]?$/);
  if(text==='編成を保存しました。')s='編成を更新';
  else if(text==='登録解除しました。')s='ポケモンの登録を解除';
  else if(match)s=match[1]?match[1]+match[2]:({記録:'記録を追加',保存:'記録を保存',削除:'記録を削除',更新:'表示を更新',並べ替え:'ポケモンの順序を更新'})[match[2]]||'記録を'+match[2];
 }
 const root=$('notice'),n=document.createElement('div'),entry={node:n,timer:null,removeTimer:null};n.className='toast';n.classList.toggle('record-error',error);n.dataset.kind=error?'error':'success';n.setAttribute('role',error?'alert':'status');n.setAttribute('aria-live',error?'assertive':'polite');n.setAttribute('aria-atomic','true');quantityText(n,s);
 entry.close=()=>{clearTimeout(entry.timer);clearTimeout(entry.removeTimer);n.remove();const index=activeNotices.indexOf(entry);if(index>=0)activeNotices.splice(index,1);};
 while(activeNotices.length>=2)activeNotices[0].close();
 root.append(n);activeNotices.push(entry);n.getBoundingClientRect();n.classList.add('shown');
 entry.timer=setTimeout(()=>{n.classList.remove('shown');entry.removeTimer=setTimeout(entry.close,180);},5000);
}
// 記録入力の表示だけを制御。集計は独立した設定を参照する。
const enabled=method=>Object.hasOwn(methods,method);
const recordSettingKeys={help:'showCandyHelp',mew:'mew',delibird:'delibird',skill:'showOtherCandy',research:'showCandyResearch'};
const recordVisible=method=>state.settings[recordSettingKeys[method]]!==false&&C.actionAllowed(state.settings,method==='skill'?'skills':method,'displayActions');
const allCandyRecords=()=>[...state.records.filter(r=>r.skillOnlyActivation!==true),...SleepResearch.candyRecords(state),...(typeof SocialResearch!=='undefined'?SocialResearch.records(state):[]),...Professor.candyRecords(state)];
const recordCount=rs=>typeof SleepResearch!=='undefined'?SleepResearch.countSessions(rs):rs.length;
const speciesEnabled=()=>true;
const special=p=>p.species==='ミュウ'||p.species==='デリバード';
const visibleRecord=r=>enabled(r.method)&&speciesEnabled(r.species);
const actorOf=c=>c?.actor||c?.team[c.actorSlot-1];
const actorPosition=c=>c.actorSlot?position(c.actorSlot):'編成外';
const groupRank=p=>p.species==='ミュウ'?0:p.species==='デリバード'?1:2;
const orderedPokemon=()=>state.pokemon.map((p,i)=>({p,i})).sort((a,b)=>groupRank(a.p)-groupRank(b.p)||(groupRank(a.p)<2?a.p.registrationOrder-b.p.registrationOrder:a.i-b.i)).map(x=>x.p);
let showOtherPokemon=false;
const relatedPokemon=p=>special(p)||ShardUI.isTarget(p);
let sorting=false,editingId=null,editPool=[],historyEditDone=null,historyEditCancel=null,historyInlineCancel=null;

async function load(){try{state=await JournalStorage.load(KEY,()=>{const next=fresh();for(let i=0;i<5;i++){const species=localStorage.getItem('pokemon-slot-'+i);if(names.includes(species)){const p={id:uid(),species,nickname:'',profile:null};next.pokemon.push(p);next.team[i]=p.id;}}return next;},raw=>C.migrate(raw,candyMap));blocked=false;}catch(e){blocked=true;notice('保存データを読み込めません。上書きを停止しました：'+e.message,true);}}
// 履歴と編成をまとめて保存。保存できた時だけ画面の状態を確定します。
let saving=false;
async function commit(next,message,refresh=true,settingsOnly=false){
 if(blocked||saving){notice(blocked?'保存を停止しています。再読み込みする前にバックアップを確認してください。':'前の保存が完了するまでお待ちください。',true);return false;}
 try{
  if(message!=='バックアップを復元しました。'&&Professor.linkedLosses(state,next).length&&!confirm('GETを取り消すと、紐付く博士送りまたは仮登録も取り消されます。続けますか？'))return false;
  const checked=C.migrate(settingsOnly||message==='バックアップを復元しました。'?next:Professor.reconcile(state,FieldHistory.syncSaved(state,next)),candyMap);
  const fieldSaved=JSON.stringify((checked.fieldHistory||[]).filter(r=>r.scope==='record'))!==JSON.stringify((state.fieldHistory||[]).filter(r=>r.scope==='record'));
  saving=true;await JournalStorage.save(checked);state=checked;saving=false;
  if(fieldSaved&&typeof FieldHistoryUI!=='undefined')FieldHistoryUI.saved();
  if(typeof SleepUI!=='undefined'&&message==='バックアップを復元しました。'){SleepUI.reset();if(typeof SocialUI!=='undefined')SocialUI.reset();}
  if(refresh)render();if(message)notice(message);if(typeof SaveFeedback!=='undefined')SaveFeedback.saved();return true;
 }catch(e){if(/別の画面|旧保存先/.test(e.message))blocked=true;notice('保存できませんでした：'+e.message,true);return false;}finally{saving=false;}
}
function button(text,action,cls){const b=el('button',text,cls);b.type='button';b.onclick=action;return b;}
function row(parent,name,value,cls){const r=el('div',undefined,'row '+(cls||''));r.append(el('span',name),qel('strong',value));parent.append(r);}
function quantityText(node,text,showUnit=true){
 node.replaceChildren();const re=/(\d[\d,]*(?:\.\d+)?)(個|回|匹)/g;let end=0;
 for(const m of String(text).matchAll(re)){node.append(document.createTextNode(String(text).slice(end,m.index)));const q=el('span',undefined,'quantity');q.append(el('span',Number(m[1].replace(/,/g,'')).toLocaleString('ja-JP'),'quantity-number'));if(showUnit)q.append(el('span',m[2],'quantity-unit'));node.append(q);end=m.index+m[0].length;}
 node.append(document.createTextNode(String(text).slice(end)));return node;
}
const qel=(tag,text,cls,showUnit=true)=>quantityText(el(tag,undefined,cls),text,showUnit);
function optionList(select,items,value,empty='選択してください'){select.replaceChildren(new Option(empty,''));for(const item of items)select.add(new Option(item.text,item.id));select.value=value||'';}
function currentTeam(){return state.team.map(id=>state.pokemon.find(p=>p.id===id)||null);}
function recordDate(){return $('auto-now').checked?new Date():C.fromInput($('datetime').value);}
function skillContext(method,actorId){const team=currentTeam(),p=method==='mew'?state.pokemon.find(p=>p.species==='ミュウ'&&(!actorId||p.id===actorId)):team.find(p=>p&&p.id===(actorId||actors[method]));const actorIndex=team.findIndex(member=>member&&member.id===p?.id);const date=recordDate();if(!p||!Number.isFinite(date.getTime()))return null;const actor={...clone(p),profile:clone(C.recordProfile(p))};const legacy=C.eventFor(state.events,C.gameDay(date),method),effect=typeof EventEffects==='undefined'?null:EventEffects.skill(actor,C.gameDay(date),null,undefined,EventEffects.recordField(C.gameDay(date),date),date),event={...legacy,boost:Math.max(legacy.boost,effect?.boost||0),...(effect?.bonuses.length?{name:[...new Set(effect.bonuses.map(b=>b.name))].join('・')}:{}),...(effect?.bonuses.length?{bonuses:effect.bonuses,date:effect.date,field:effect.field}:{})};return {rulesVersion:3,team:clone(team),actor,actorId:p.id,actorSlot:actorIndex>=0?actorIndex+1:null,event,...(typeof FieldHistoryUI!=='undefined'?{fieldContext:FieldHistoryUI.context(date)}:{}),effectiveLevel:Math.min(C.skillCap(p.species),actor.profile.skillLevel+event.boost)};}

function record(method,slot,amount,actorId){const date=recordDate();if(!Number.isFinite(date.getTime())){notice('記録日時を入力してください。',true);return;}const team=currentTeam(),p=team[slot-1],skillOnly=(method==='delibird'&&slot===6)||(method==='mew'&&slot===null);const context=method==='help'?{team:clone(team),actorId:null,actorSlot:null,event:null,effectiveLevel:null}:skillContext(method,actorId);
 if((!p&&!skillOnly)||!context){notice('編成とスキル個体の個体情報を設定してください。',true);return;}
 if(method==='help'&&typeof FieldHistoryUI!=='undefined')context.fieldContext=FieldHistoryUI.context(date);
 if(method==='mew'&&!skillOnly&&!C.mewAmounts(actorOf(context).profile.skillLevel).includes(amount)){renderRecord();notice('登録スキルLvに合わせてボタンを更新しました。もう一度選んでください。');return;}
 if($('auto-now').checked)$('datetime').value=C.localInput(date);
 const r={id:uid(),datetime:date.toISOString(),method,amount,slot,pokemonId:skillOnly?null:p.id,pokemon:skillOnly?'スキルのみ':storedLabel(p),species:skillOnly?null:p.species,nickname:skillOnly?'':p.nickname,candy:skillOnly?null:candyMap[p.species],context};
 if(method==='delibird')Object.assign(r,{registeredMainSkill:SK.value(SK.forPokemon(actorOf(context))),mainSkillId:SK.id(SK.forPokemon(actorOf(context)))});
 if(method==='mew'){try{Object.assign(r,MewUI.recordFields(context));}catch(e){notice(e.message,true);return;}}
 return commit({...state,records:[...state.records,r]},resourceNotice(r));
}
// 合計カードだけで使う表示用の表。集計済みの値を列に分けます。
function totalBreakdown(parent,amountLabel){const table=el('table',undefined,'total-breakdown'),head=el('thead'),tr=el('tr'),body=el('tbody');for(const text of ['', '回数',amountLabel]){const th=el('th',text);th.scope='col';tr.append(th);}head.append(tr);table.append(head,body);parent.append(table);return body;}
function totalBreakdownRow(body,name,count,amount,cls='',details=null){const tr=el('tr',undefined,cls),nameCell=el('th',name),countCell=qel('td',count===null?'―':count+'回');nameCell.scope='row';if(details!==null){const detail=el('span',undefined,'quantity');detail.append(el('span',String(details),'quantity-number'),el('span','件','quantity-unit'));countCell.append(' ',detail);}tr.append(nameCell,countCell,qel('td',amount+'個'));body.append(tr);}
function totals(parent,records,title,hideEmpty=false,sourceVisible=()=>true){parent.replaceChildren(el('small',title),qel('div',`${C.sum(records)}個`,'total'));const body=totalBreakdown(parent,'アメ');for(const [key,name] of SummaryExtras.candySources){if(!sourceVisible(key))continue;const rs=records.filter(r=>SummaryExtras.candySource(r)===key);if((key==='other'||hideEmpty)&&!rs.length)continue;const count=key==='social'?(rs.every(r=>r.groupId)?new Set(rs.map(r=>r.groupId)).size:null):recordCount(rs);totalBreakdownRow(body,key==='skills'?SummaryExtras.skillDisplayName('breakdown'):name,count,C.sum(rs),key,key==='social'?rs.length:null);}}


function renderRecord(){

 ShardUI.renderInputs();
 SummaryExtras.recordSummary();
 const root=$('record-methods');root.replaceChildren();const team=currentTeam();
 for(const [method,name] of Object.entries(methods)){
  if(['skill','research','social'].includes(method)||!recordVisible(method))continue;
  const section=el('div',undefined,method);section.id=method+'-section';section.append(el('h2',name,'record-subheading'));let context=null;
  if(method==='help'&&typeof SkillActions!=='undefined'&&SkillActions.setupGuide(section)){root.append(section);continue;}
  if(method!=='help'){
   const candidates=method==='mew'?state.pokemon.filter(p=>p.species==='ミュウ').slice(0,1).map(p=>({id:p.id,text:label(p)})):team.map((p,i)=>p&&p.species===name?{id:p.id,text:`${recordPosition(i+1)} · ${label(p)}`} : null).filter(Boolean);
   if(!candidates.some(p=>p.id===actors[method]))actors[method]=candidates.length===1?candidates[0].id:'';
   const l=el('label','スキル個体'),s=el('select');s.id=method+'-actor';optionList(s,candidates,actors[method]);s.onchange=()=>{actors[method]=s.value;renderRecord();};l.append(s);if(method!=='mew')section.append(l);
   context=skillContext(method);
   if(!context){section.append(el('p',candidates.length?(method==='delibird'&&!actors[method]?'スキル個体未選択':'個体情報未設定'):name+'未設定','muted'));}
   else{if(method==='delibird')section.append(el('p',mainSkillText(actorOf(context))));if(method!=='mew')section.append(el('p',`スキルLv.${method==='mew'?actorOf(context).profile.skillLevel:context.effectiveLevel} · 確率${context.event.multiplier}倍 · ${context.event.name}`,'muted'));}
  }
  if(method==='mew'&&context)MewUI.renderRecord(section,context);
  const grid=el('div',undefined,'record-slots');grid.id=method+'-slots';
  team.forEach((p,i)=>{
   if(p&&!speciesEnabled(p.species))return;
   const box=el(method==='mew'?'div':'button',undefined,'help-card candy-target-row'+(i===0?' leader-slot':'')),content=el('span',undefined,'record-row-content');
   content.append(el('strong',p?(method==='help'?(p.nickname?.trim()||C.speciesName(p.species)):candyMap[p.species]):'未設定'));
   if(p){box.title=recordPosition(i+1)+' · '+label(p)+' · '+candyMap[p.species];if(method==='help')box.setAttribute('aria-label',box.title+'を2個記録');}
   box.append(el('small',recordPosition(i+1)),content);if(method==='delibird')box.append(qel('span','4個','record-row-action'));
   if(method==='mew'){const actions=el('div',undefined,'mew-actions');for(const amount of context?C.mewAmounts(actorOf(context).profile.skillLevel):[1]){const b=button('',()=>record(method,i+1,amount));quantityText(b,amount+'個');b.disabled=!p||!Object.hasOwn(candyMap,p.species)||!context;actions.append(b);}box.append(actions);}
   else{box.type='button';box.disabled=!p||!Object.hasOwn(candyMap,p.species)||(method!=='help'&&!context);box.onclick=()=>record(method,i+1,method==='help'?2:4);}
   grid.append(box);
  });
  if(method==='delibird'){const b=button('',()=>record('delibird',6,0),'help-card');b.append(el('small','6 · アメなし'),el('strong','スキルのみ'));b.disabled=!context;grid.append(b);}
  section.append(grid);root.append(section);
 }
 if(recordVisible('skill')){const other=el('div');other.id='other-section';other.append(el('h2','その他','record-subheading'));CopySkills.render(other,'candy');if(other.children.length>1)root.append(other);}
 if(typeof NapIsland!=='undefined')NapIsland.render();
 $('record-candy-heading').hidden=!root.children.length&&$('nap-island-section').hidden;
 if(typeof SkillActions!=='undefined')SkillActions.render();
}
function headingTotal(id,amount,unit='個'){const body=$(id),heading=body?.parentElement?.querySelector('h3');if(!heading)return;heading.classList.add('heading-with-total');let target=heading;if(typeof SummaryPie!=='undefined'&&body.closest?.('#summary,#shards')){target=id==='candy-list'?body.querySelector('.summary-view-head'):body.parentElement.querySelector('.section-total-row');if(!target&&id!=='candy-list'){target=el('div',undefined,'section-total-row');(heading.parentElement.classList.contains('summary-section-head')?heading.parentElement:heading).after(target);}target=target||heading;}let total=target.querySelector('.heading-total');if(!total){total=el('span',undefined,'heading-total');target.prepend(total);}quantityText(total,'合計 '+amount.toLocaleString('ja-JP')+unit);}
function historicalActors(method){const species=methods[method],map=new Map();for(const p of state.pokemon)if(p.species===species)map.set(p.id,label(p));for(const r of state.records)if(r.method===method&&r.context?.actorId){const p=actorOf(r.context);if(!map.has(p.id))map.set(p.id,label(p)+'(登録解除済み)');}return [...map].map(([id,text],i)=>({id,text}));}
function renderActorFilters(){
 const m=$('analysis-method'),old=m.value;m.replaceChildren();for(const method of ['mew','delibird'])if(enabled(method))m.add(new Option(methods[method],method));if([...m.options].some(o=>o.value===old))m.value=old;
 let choices=$('analysis-method-buttons');if(!choices){choices=el('div',undefined,'analysis-method-buttons');choices.id='analysis-method-buttons';m.closest('label').before(choices);}m.closest('label').hidden=true;choices.replaceChildren();for(const option of m.options){const item=el('div',undefined,'candy-source-choice'),choice=button(option.textContent,()=>{m.value=option.value;m.onchange();});choice.type='button';choice.dataset.source=option.value;choice.style.setProperty('--source-color',SummaryExtras.sourceColor('skills'));choice.setAttribute('aria-pressed',String(option.value===m.value));item.append(choice);choices.append(item);}
 const a=$('analysis-actor');optionList(a,historicalActors(m.value),a.value,'全個体');a.closest('label').hidden=m.value==='mew';
 $('analysis-card').hidden=!enabled('mew')&&!enabled('delibird');
}
function filteredRecords(){const period=RangePicker.get('period');return allCandyRecords().filter(r=>C.inRange(r,period));}

function calendar(parent,month,cell){parent.replaceChildren();if(!/^\d{4}-\d{2}$/.test(month))return;for(const d of ['月','火','水','木','金','土','日'])parent.append(el('span','('+d+')','weekday'));const first=month+'-01',offset=(new Date(first).getUTCDay()+6)%7;for(let i=0;i<offset;i++)parent.append(el('span'));for(let day=first;day.startsWith(month);day=C.addDays(day,1)){const date=day;parent.append(cell(date));}}
// 終了日は翌朝4時のため、見出しではその前日を表示します。
function summaryTitle(period){if(!period)return '全期間のアメ';const short=C.displayDate;const end=C.addDays(period[1],-1);return (period[0]===end?short(period[0]):short(period[0])+'〜'+short(end))+'のアメ';}
function renderSummary(){
 PeriodPicker.sync();
 $('create-mew-image').hidden=!enabled('mew')&&!enabled('delibird');
 const all=filteredRecords(),rs=SummaryExtras.candyRecords(all,'breakdown'),period=RangePicker.get('period');$('range-label').textContent=period?`${C.displayDate(period[0])} 04:00 〜 ${C.displayDate(period[1])} 04:00`:'全期間';let filters=$('candy-breakdown-filters');totals($('summary-total'),rs,SummaryExtras.periodCaption(period),false,key=>SummaryExtras.candySourceVisible(key,'breakdown'));if(!filters?.isConnected){filters=el('div');filters.id='candy-breakdown-filters';}SummaryExtras.filterControls(filters,'breakdown',all);
 if(typeof SummaryPie!=='undefined'){SummaryPie.attach('candy-sources',$('summary-total'),$('summary-total').querySelector('.total-breakdown'),SummaryExtras.visibleCandySources('breakdown').map(([key,name])=>({name,value:C.sum(rs.filter(r=>SummaryExtras.candySource(r)===key)),color:SummaryExtras.sourceColor(key)})));$('summary-total').insertBefore(filters,$('summary-total').querySelector('.total-breakdown'));}
 const calendarRs=SummaryExtras.candyRecords(allCandyRecords());SummaryExtras.filterControls($('candy-week-filters'),'week',calendarRs.filter(r=>C.inRange(r,C.range('week',$('summary-date').value||C.gameDay(new Date())))));SummaryExtras.filterControls($('candy-month-filters'),'month',calendarRs.filter(r=>C.gameDay(r.datetime).startsWith(($('summary-date').value||C.gameDay(new Date())).slice(0,7))));
 const month=($('summary-date').value||C.gameDay(new Date())).slice(0,7);$('candy-month').textContent=month.replace('-','年')+'月';
 WeeklyChart.render($('candy-weekly-chart'),calendarRs,$('summary-date').value||C.gameDay(new Date()));
 SummaryExtras.monthly('candy',calendarRs,$('summary-date').value||C.gameDay(new Date()));
 renderSlotCounts(SummaryExtras.candyRecords(all));
 SummaryExtras.candyList(all);
 headingTotal('slot-counts',C.sum(SummaryExtras.candyRecords(all).filter(r=>r.method==='help')));headingTotal('candy-list',C.sum(SummaryExtras.candyRecords(all,'types')));
 renderAnalysis();
}
// 全体集計設定を適用した選択期間のアメ拾い。個別フィルターには連動しない。
function renderSlotCounts(records){
 const root=$('slot-counts');root.replaceChildren();
 const source=records.filter(r=>r.method==='help');
 const heading=root.closest('.card')?.querySelector('h3');if(heading){let target=heading.closest('.card')?.querySelector('.section-total-row');if(!target){target=el('div',undefined,'section-total-row');heading.after(target);}let count=heading.querySelector('.heading-count')||target.querySelector('.heading-count');if(!count)count=el('span',undefined,'heading-count');target.prepend(count);quantityText(count,source.length+'回');}
 if(!source.length){root.append(el('p','この期間の記録はありません。'));return;}
 const group=el('div',undefined,'slot-group help');
 const table=el('table',undefined,'slot-table slot-horizontal'),head=el('thead'),headRow=el('tr'),body=el('tbody');
 const denominator=source.filter(r=>r.slot>=1&&r.slot<=5).length;
 const cells=Array.from({length:5},(_,i)=>({name:i===0?'1R':String(i+1),xs:source.filter(r=>r.slot===i+1)}));
 const unknown=source.filter(r=>r.slot===null&&r.amount!==0);if(unknown.length)cells.push({name:'位置不明',xs:unknown,unknown:true});
 const corner=el('th','');corner.scope='col';headRow.append(corner);
 for(const c of cells){const th=el('th',c.name);th.scope='col';headRow.append(th);}head.append(headRow);table.append(head,body);
 for(const [name,value] of [['回数',c=>c.xs.length+'回'],['割合',c=>c.unknown||!denominator?'―':(100*c.xs.length/denominator).toFixed(1)+'%'],['アメ',c=>C.sum(c.xs)+'個']]){const tr=el('tr'),th=el('th',name);th.scope='row';tr.append(th);for(const c of cells)tr.append(qel('td',value(c)));body.append(tr);}
 group.append(table);root.append(group);
}
let analysisMetric='percent';
function renderAnalysis(){
 const method=$('analysis-method').value,actor='',amount='';
 const source=SummaryExtras.candyRecords(filteredRecords()).filter(r=>r.method===method&&(method!=='mew'||r.amount>0));
 const amountSelect=$('analysis-amount');amountSelect.closest('label').hidden=true;$('analysis-actor').closest('label').hidden=true;
 for(const option of amountSelect.options)option.hidden=option.value!==''&&!source.some(r=>r.amount===Number(option.value));
 const result=AnalysisData.prepare(source,method,actor,amount,candyMap),rs=result.records;
 const analysisHeading=$('analysis-card').querySelector('h3');analysisHeading.firstChild.textContent='メインスキルの記録';
 headingTotal('analysis',C.sum(rs));const root=$('analysis');root.className=method;
 root.replaceChildren();
 const metrics=el('div',undefined,'analysis-metrics');for(const [key,label] of [['count','発動回数'],['candy','獲得アメ数'],['percent','割合（%）']]){const choice=button(label,()=>{analysisMetric=key;renderAnalysis();});choice.type='button';choice.setAttribute('aria-pressed',String(analysisMetric===key));metrics.append(choice);}root.append(metrics);
 if(rs.length)renderMewPositions(root,result,analysisMetric);else root.append(el('p','この条件の記録はありません。'));
 if(result.excluded)root.append(qel('p','発動した場所・個数不明 '+result.excluded+'回','analysis-note'));

}
// 発動位置ごとの獲得数の割合と、獲得先の回数を分けて表示します。
function renderMewPositions(root,result,metric='combined'){

 function targets(rows,distribution=false){
  const table=el('table',undefined,'mew-target-table'),head=el('thead'),tr=el('tr'),body=el('tbody');table.append(el('caption',distribution?'アメゲット場所':'アメゲット場所(回数)'));if(distribution)table.className='mew-target-table mew-distribution'+(result.destinations.length>5?' mew-six-targets':'');
  tr.append(el('th',distribution?'分類':'アメ'));for(const j of result.destinations){const th=el('th',j===1?'1R':j===6?'アメなし':String(j));th.scope='col';tr.append(th);}head.append(tr);table.append(head,body);
  for(const data of rows){const line=el('tr',undefined,data.amount===null?'mew-all':''),name=el('th',data.name);name.scope='row';line.append(name);for(const cell of data.cells){const td=el('td');if(distribution){if(metric==='count')td.append(el('strong',cell.count+'回'));else if(metric==='candy')td.append(el('strong',cell.candyAmount+'個'));else{td.append(el('strong',cell.percent===null?'―':cell.percent.toFixed(1)+'%'));if(metric==='combined'){td.append(qel('small',cell.count+'回'));if(data.amount!==null&&data.amount!==1)td.append(qel('small',cell.candyAmount+'個','mew-cell-amount'));}}}else td.textContent=cell.count.toLocaleString('ja-JP');line.append(td);}body.append(line);if(distribution&&data.amount===null&&metric==='combined'){const totals=el('tr',undefined,'mew-totals');totals.append(el('th','アメ合計'));for(const cell of data.cells)totals.append(qel('td',cell.candyAmount+'個'));body.append(totals);}}
  return table;
 }
 for(const block of result.blocks){
  const section=el('div',undefined,'mew-position'),head=el('div',undefined,'mew-position-head');
  head.append(el('h4','発動した場所 '+(block.position===1?'1R':block.position)),qel('span',block.denominator+'回'));section.append(head);
  section.append(targets(block.distributions,true));
  const rates=el('div',undefined,'mew-amount-note');
  for(const data of block.rates)rates.append(el('span',`${data.name} ${data.percent.toFixed(1)}%(${data.count.toLocaleString('ja-JP')}回)`));
  section.append(qel('p','場所がわかる記録 '+block.distributions[0].count+'回'+(block.unknown?'・場所不明 '+block.unknown+'回':''),'analysis-note'));
  if(result.method==='mew')section.append(el('h5','ゲットした個数'),rates);
  // 従来の1・4個の補足比較はミュウのみ保持します。
  if(result.method==='mew'){
   const row=result.groups[2].rows.find(r=>r.position===block.position);
   const comparison=el('details',undefined,'mew-comparison'),summary=qel('summary',`1個・4個 合計 · ${row.count}回 · ${row.percent.toFixed(1)}%`);
   comparison.append(summary,targets([{...row,name:'1・4個'}]));if(row.unknown)comparison.append(qel('p','場所不明 '+row.unknown+'回'));section.append(comparison);
  }
  root.append(section);
 }

}
function historicalPokemon(r){
 const snapshot=r.pokemonSnapshot||r.context?.team?.find(p=>p?.id===r.pokemonId);
 if(snapshot)return snapshot;
 const species=r.species||r.pokemon||'',raw=String(r.pokemon||'').replace(/ · #[a-zA-Z0-9-]+$/,'').replace('（'+species+'）','');
 return {species,nickname:typeof r.nickname==='string'?r.nickname:(raw&&raw!==species&&raw!==C.speciesName(species)?raw:'')};
}
function oldLabel(r){return r.amount===0?'スキルのみ':label(historicalPokemon(r));}
function profileText(p){if(!p.profile)return '個体情報不明';const v=p.profile;return `Lv.${v.level} · ${v.nature} · スキルLv.${v.skillLevel}\n`+v.subskills.map((s,i)=>`${[10,25,50,70,80][i]}: ${s||'未入力'}${v.level<[10,25,50,70,80][i]?'(未解放)':''}`).join(' / ');}
// 履歴の日時・配置だけを整え、保存日時やスナップショットは変更しない。
function historyTime(value){return DateUI.datetime(value).replace(/^(\d{2})(\d{2}\/\d{2}\/\d{2})[^ ]* /,'$2 ');}
function historyPlace(slot){return slot===1?'1R':slot>=2&&slot<=5?slot+'番':slot===6?'アメなし':'獲得位置不明';}
function historyCard(card,r,method,primary,target,actions){
 // 分類は保存済みの入手方法で判定。名称や獲得数からスキルを推測しない。
 const skillOnly=r.skillOnlyActivation===true,mewShards=r.method==='mew'&&SK.id(r.firedSkill)==='dream_shard_s',shards=card.classList.contains('shards')||mewShards;
 if(mewShards){card.classList.add('shards');card.dataset.shardSource='skill';const actor=actorOf(r.context);target=historyPlace(r.context?.actorSlot)+(actor?'　'+label(actor):'');}
 const categoryMethod=shards?(mewShards||['mew','delibird','skill','lucky'].includes(r.method)?'スキル':r.method==='research'?'睡眠リサーチ':r.method==='other'&&r.otherKind==='nap_island'?'おひるね島':r.method==='cluster'?'ゆめのかたまり':r.method==='other'?'その他':'入手方法不明'):(C.isNapRecord(r)?'おひるね島':r.skillOnlyActivation===true||r.activationVersion===1||['mew','delibird','skill'].includes(r.method)?'スキル':method||'入手方法不明');
 card.dataset.historySource=categoryMethod==='アメ拾い'?'help':categoryMethod==='スキル'?'skills':categoryMethod==='ソーシャルリサーチ'?'social':categoryMethod==='睡眠リサーチ'?'research':['その他','おひるね島','ゆめのかたまり'].includes(categoryMethod)?'other':'';
 const displayTime=r.method==='social'?r.datetime:r.recordedAt||r.datetime,stamp=historyTime(displayTime).split(' '),head=el('div',undefined,'history-topline'),time=el('time',undefined,'history-time');time.dateTime=displayTime;time.append(el('span',stamp[0].slice(3)),el('span',stamp[1]||''));head.append(el('strong',skillOnly?'メインスキル':shards?'ゆめのかけら':'アメ','history-category'),time);
 const meta=el('div',undefined,'history-meta'),amount=qel('strong',skillOnly?'1回':(mewShards?r.shardAmount:r.amount)+'個','history-amount');meta.append(el('strong',categoryMethod,'history-method'),amount);
 if(!shards&&primary&&!['アメ','スキルのみ'].includes(primary)){const name=el('span',primary,'history-primary');name.title=primary;amount.append(name);}
 card.append(head,meta);
 // 過去のスナップショットを優先し、現在の登録名・編成を参照しない。
 const actor=skillOnly||['mew','delibird'].includes(r.method)?actorOf(r.context):null,pokemon=actor||((r.method==='research'||r.method==='mew'&&r.amount===0)?null:historicalPokemon(r)),species=pokemon?.species?C.speciesName(pokemon.species):'',nickname=pokemon?.nickname?.trim()||'',slot=actor?r.context?.actorSlot:r.slot,place=Number.isInteger(slot)&&slot>=1&&slot<=5?(slot===1?'1R':slot+'番'):'';
 if(species){
  const line=el('p',[place,nickname||species].filter(Boolean).join('　'),'history-target');line.title=line.textContent;card.append(line);
  if(nickname){const speciesLine=el('p',species,'history-target history-species');speciesLine.title=species;card.append(speciesLine);}
 }else if(target){const line=el('p',target,'history-target');line.title=target;card.append(line);}
 card.historyActions=actions;card.historyInfo={r,method:categoryMethod,detailMethod:method,primary:mewShards?'ゆめのかけら':primary,target,shards};
}
// 省略した名称・補足を詳細に残し、既存操作をカード下部へ移します。
function finishHistoryCard(card){
 const footer=el('div',undefined,'history-footer'),edit=card.historyActions.children[0],detail=HistoryDetails.button(card.historyInfo,edit.onclick);if(detail.openEdit)edit.onclick=()=>detail.openEdit(edit);footer.append(detail,card.historyActions);card.append(footer);
}
function historyActionIcons(root){if(!root.querySelectorAll)return;for(const b of root.querySelectorAll('.history-actions button, .field-history-change button')){const name=b.textContent.trim(),icon=name==='編集'||name==='訂正'?'pencil':name==='削除'||name==='取り消す'?'x':'';if(!icon)continue;b.setAttribute('aria-label',name);b.title=name;TabIcons.add(b,icon);b.classList.add('history-icon-action');}}

let historyFilter=null;
function renderHistory(){
 PeriodPicker.sync();const period=historyRange();$('history-day').textContent=period?C.displayDate(period[0])+' 〜 '+C.displayDate(C.addDays(period[1],-1)):'全期間';
 const root=$('history-list'),controls=$('history-source-filters')||el('div');controls.id='history-source-filters';controls.className='history-source-filters candy-source-switches';controls.replaceChildren();if(!controls.isConnected)root.before?.(controls);
 for(const [key,name] of [['social','フレンド'],['help','アメ拾い'],['skills','スキル'],['professor','博士'],['other','その他']]){const item=el('div',undefined,'candy-source-choice'),b=button(name,()=>{historyFilter=historyFilter===key?null:key;renderHistory();});b.dataset.source=key;b.style?.setProperty?.('--source-color',SummaryExtras.sourceColor(key));b.setAttribute('aria-pressed',String(historyFilter===key));item.append(b);controls.append(item);}
 root.replaceChildren();for(const r of [...state.records].filter(r=>visibleRecord(r)&&C.inRange(r,period)).reverse().sort((a,b)=>Date.parse(b.datetime)-Date.parse(a.datetime))){
  if(r.activationVersion===1||r.skillOnlyActivation===true){SkillActions.history(root,r);continue;}
  const card=el('div',undefined,'card '+r.method);card.dataset.datetime=r.datetime;const actions=el('div',undefined,'history-actions');
  actions.append(button('訂正',(host,done,cancel)=>openHistoryEditor(r,host,done,cancel)),button('削除',()=>{if(confirm('この記録を削除しますか？'))commit({...state,records:state.records.filter(x=>x.id!==r.id)},'削除しました。');},'danger'));
  historyCard(card,r,C.isNapRecord(r)?'おひるね島':methods[r.method],r.amount===0?'スキルのみ':r.candy||'アメ',C.isNapRecord(r)?C.speciesName(r.species):r.amount===0?historyPlace(r.slot):historyPlace(r.slot)+'　'+oldLabel(r),actions);finishHistoryCard(card);root.append(card);
 }
 ShardUI.appendHistory(root,period);for(const card of [...root.children])if(card.dataset.historySource==='research')card.remove();
 if(typeof SocialUI!=='undefined')SocialUI.appendHistory(root,period);
 if(typeof ProfessorUI!=='undefined'){const holder=el('div');ProfessorUI.renderHistory(holder,()=>renderHistory());for(const card of [...holder.children])if(C.inRange({datetime:card.dataset.datetime},period))root.append(card);}
 const cards=[...root.children].filter(card=>card.dataset.datetime&&(!historyFilter||card.dataset.historySource===historyFilter));cards.sort((a,b)=>Date.parse(b.dataset.datetime)-Date.parse(a.dataset.datetime));root.replaceChildren(...cards);
 if($('history-period').value!=='day'){let previous;for(const card of cards){const day=C.gameDay(new Date(card.dataset.datetime));if(day!==previous){root.insertBefore(el('h3',C.displayDate(day),'history-date-divider'),card);previous=day;}}}
 if(!cards.length)root.append(el('p','履歴なし'));historyActionIcons(root);
}
function movePokemon(id,delta){const xs=state.pokemon.filter(p=>!special(p)),i=xs.findIndex(p=>p.id===id);if(i<0||i+delta<0||i+delta>=xs.length)return;[xs[i],xs[i+delta]]=[xs[i+delta],xs[i]];commit({...state,pokemon:[...state.pokemon.filter(special),...xs]},'並べ替えました。');}
function renderTeam(){const root=$('team-slots');root.replaceChildren();state.team.forEach((id,i)=>{const l=el('div',undefined,'team-slot-row'),current=state.pokemon.find(p=>p.id===id);l.append(el('span',i===0?'1R':String(i+1)));if(i===0)l.classList.add('leader-slot');const b=button('',()=>TeamPicker.open(i),'team-slot-button');b.append(current?TeamUI.cardInfo(current,false):TeamUI.name(current));TeamUI.typeBorder(b,current);b.setAttribute('aria-expanded','false');b.title=current?label(current):'未設定';b.id='team-slot-'+i;b.setAttribute('aria-label','チーム位置'+(i===0?'1R':i+1)+'のポケモンを選択');b.setAttribute('aria-haspopup','dialog');l.append(b);if(current){const actions=el('div',undefined,'team-slot-actions'),edit=button('',()=>openIndividualEditor(current,'team'),'team-slot-edit'),remove=button('',()=>commit({...state,team:state.team.map((id,n)=>n===i?null:id)},null),'team-slot-remove');TabIcons.add(edit,'file-pen-line');TabIcons.add(remove,'x');edit.setAttribute('aria-label',label(current)+'を編集');remove.setAttribute('aria-label',label(current)+'を編成から外す');actions.append(edit,remove);l.append(actions);}root.append(l);});TeamUI.renderSavedTeams();TeamPicker.refresh();

 TeamUI.renderRoster();}

function normalize(s){return s.normalize('NFKC').trim().replace(/[\u3041-\u3096]/g,c=>String.fromCharCode(c.charCodeAt(0)+96));}
function selectRegistrationSpecies(name){selected=name;catalogOpen=false;$('pokemon-search').value=C.speciesName(name);$('selected-name').textContent=C.speciesName(name);$('add-pokemon').disabled=false;SkillUI.registration(name);$('pokemon-search-results').hidden=true;TeamUI.registration();}
function renderCatalog(){const q=normalize($('pokemon-search').value),root=$('pokemon-search-results');root.replaceChildren();root.hidden=!!selected||!catalogOpen;TeamUI.registration();if(selected||!catalogOpen)return;const matches=names.filter(n=>speciesEnabled(n)&&(normalize(n).includes(q)||normalize(C.speciesName(n)).includes(q))).sort((a,b)=>(nationalDex[a]??Infinity)-(nationalDex[b]??Infinity)||a.localeCompare(b,'ja'));for(const name of matches){const b=button('No.'+String(nationalDex[name]).padStart(3,'0')+' '+C.speciesName(name),()=>selectRegistrationSpecies(name));b.disabled=name==='ミュウ'&&state.pokemon.some(p=>p.species==='ミュウ');root.append(b);}if(!root.children.length)root.append(el('p','該当するポケモンがありません。'));}
const natures='がんばりや さみしがり ゆうかん いじっぱり やんちゃ ずぶとい すなお のんき わんぱく のうてんき おくびょう せっかち まじめ ようき むじゃき ひかえめ おっとり れいせい てれや うっかりや おだやか おとなしい なまいき しんちょう きまぐれ'.split(' ');
const subskills='きのみの数S おてつだいボーナス スキルレベルアップS スキルレベルアップM スキル確率アップS スキル確率アップM おてつだいスピードS おてつだいスピードM 食材確率アップS 食材確率アップM 最大所持数アップS 最大所持数アップM 最大所持数アップL げんき回復ボーナス 睡眠EXPボーナス リサーチEXPボーナス ゆめのかけらボーナス'.split(' ');
function editProfile(){const p=state.pokemon.find(p=>p.id===$('profile-select').value);$('profile-form').hidden=!p;if(!p)return;const v=p.profile||{...(p.provisional?{level:'',skillLevel:'',nature:''}:C.profileDefault(p.species)),...p.importedIndividual,subskills:(p.importedIndividual?.subskills||Array(5).fill('')).map(v=>v||'')};nameText($('profile-species'),label(p));$('profile-species-select').value=p.species;ProfileForm.extra('profile-',p);SkillUI.editProfile(p);$('profile-form').className=p.species==='ミュウ'?'mew':p.species==='デリバード'?'delibird':'';$('profile-nickname').value=p.nickname;$('profile-level').value=v.level;$('profile-nature').value=p.species==='ミュウ'?'きまぐれ':v.nature;$('profile-nature').disabled=p.species==='ミュウ';ProfileForm.skillLevels('profile-skill',p,v.skillLevel);v.subskills.forEach((s,i)=>$('subskill-'+i).value=s);SkillUI.refreshDetails(p);IndividualImportUI.editor(p);if(typeof IndividualDev!=='undefined')IndividualDev.sync();if(typeof SaveFeedback!=='undefined')SaveFeedback.reset($('profile-form'));}
function renderSettings(){ SummaryExtras.settings();$('show-nap-island').checked=state.settings.showNapIsland===true;$('show-sleep-tab').checked=SleepResearch.visible(state);$('sleep-mode').value=state.settings.sleepMode==='split'?'split':'bulk';$('sleep-mode-description').textContent=state.settings.sleepMode==='split'?'記録日の初期値は当日です。':'記録日の初期値は前日です。'; $('enable-help').checked=recordVisible('help'); $('show-other-candy').checked=state.settings.showOtherCandy!==false; $('enable-mew').checked=recordVisible('mew');$('enable-delibird').checked=recordVisible('delibird');const p=$('profile-select'),old=p.value;optionList(p,orderedPokemon().filter(p=>speciesEnabled(p.species)).map((p,i)=>({id:p.id,text:label(p)})),old);editProfile();TeamUI.sync();if(typeof SettingsUI!=='undefined')SettingsUI.sync();}
function showTab(id){if(id==='sleep'){SleepUI.selectView('record',true);return;}activeTab=id;for(const name of ['record','summary','shards','history','team','settings'])$(name).hidden=name!==id;for(const b of document.querySelectorAll('[data-tab]')){if(b.dataset.tab===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}if(id==='record')renderRecord();if(id==='summary')renderSummary();if(id==='history')renderHistory();if(id==='shards')ShardUI.renderSummary();SleepUI.navigate(id);window.scrollTo({top:0});}
function render(){SleepUI.syncNavigation();if(typeof SleepUI!=='undefined')SleepUI.render();ShardUI.renderSummary();renderRecord();renderActorFilters();renderSummary();renderHistory();renderTeam();renderSettings();renderCatalog();DateUI.update();}
// 訂正は履歴のコピーを編集し、保存時だけ置き換えます。
function openHistoryEditor(r,host,done,cancel){
 if(r.activationVersion===1){SkillActions.edit(r,host,done,cancel);return;}
 if(C.isNapRecord(r)){NapIsland.edit(r,host,done,cancel);return;}
 if(r.method==='skill'){CopySkills.edit(r,host,done,cancel);return;}
 editingId=r.id;const pool=new Map();for(const p of [...(r.context?.team||[]),actorOf(r.context),...state.pokemon])if(p&&!pool.has(p.id))pool.set(p.id,clone(p));if(r.method==='mew'&&r.species&&!pool.has(r.pokemonId))pool.set(r.pokemonId,{id:r.pokemonId,species:r.species,nickname:r.nickname||''});editPool=[...pool.values()];
 $('edit-error').textContent='';$('edit-datetime').value=C.localInput(r.datetime);
 const method=$('edit-method');method.replaceChildren();for(const [key,name] of Object.entries(methods))if(!['skill','research','social'].includes(key)&&enabled(key))method.add(new Option(name,key));method.value=r.method;
 const species=$('edit-species');species.replaceChildren();for(const name of names.filter(speciesEnabled))species.add(new Option(C.speciesName(name),name));species.value=r.species||names[0];
 let recipient=$('edit-recipient');if(!recipient){const row=el('label','アメの獲得先'),select=el('select');select.id='edit-recipient';row.append(select);$('edit-slot').closest('label').after(row);recipient=select;}const recipients=[...state.pokemon];if(r.pokemonId&&!recipients.some(p=>p.id===r.pokemonId)){const saved=r.pokemonSnapshot||r.context?.team?.find(p=>p?.id===r.pokemonId);if(saved)recipients.unshift(saved);}optionList(recipient,recipients.map(p=>({id:p.id,text:label(p)})),r.pokemonId||'','獲得先を選択');recipient.closest('label').hidden=r.method==='mew'||r.amount===0;
 $('edit-context').checked=!!r.context;const root=$('edit-team');root.replaceChildren();
 for(let i=0;i<5;i++){const l=el('label',i===0?'1R':String(i+1)),s=el('select');s.id='edit-team-'+i;optionList(s,editPool.map((p,n)=>({id:p.id,text:speciesEnabled(p.species)?label(p):'非表示'})),r.context?.team[i]?.id||'','未設定');s.onchange=()=>refreshHistoryEditor();l.append(s);root.append(l);}
 $('edit-multiplier').value=r.context?.event?.multiplier||1;$('edit-boost').value=r.context?.event?.boost||0;
 MewUI.openEditor(r);refreshHistoryEditor(r.slot,r.amount,r.context?.actorId||'');if(host){const form=$('history-edit-form');form.querySelector('.section-head').hidden=true;historyInlineCancel=button('キャンセル',()=>finishHistoryEdit(false));form.append(historyInlineCancel);host.append(form);historyEditDone=done;historyEditCancel=cancel;return ()=>{if(historyEditDone){$('history-editor').append(form);form.querySelector('.section-head').hidden=false;historyInlineCancel.remove();historyInlineCancel=historyEditDone=historyEditCancel=null;}};}else $('history-editor').showModal();
}
function finishHistoryEdit(saved){if(!historyEditDone)return $('history-editor').close();const action=saved?historyEditDone:historyEditCancel,form=$('history-edit-form');$('history-editor').append(form);form.querySelector('.section-head').hidden=false;historyInlineCancel.remove();historyInlineCancel=historyEditDone=historyEditCancel=null;action();}
function editTeam(){return Array.from({length:5},(_,i)=>clone(editPool.find(p=>p.id===$('edit-team-'+i).value)||null));}
function refreshHistoryEditor(slot,amount,actorId){
 const method=$('edit-method').value,s=$('edit-slot'),oldSlot=slot===undefined?s.value:(method==='mew'&&amount===0?'none':String(slot??''));s.replaceChildren(new Option('不明',''));if(method==='mew')s.add(new Option('アメなし','none'));for(let i=1;i<=(method==='delibird'?6:5);i++)s.add(new Option(i===6?'6 · アメなし':position(i),String(i)));s.value=oldSlot;
 const team=editTeam(),actor=$('edit-actor'),oldActor=actorId===undefined?actor.value:actorId;
 optionList(actor,editPool.filter(p=>p.species===methods[method]&&(method==='mew'||team.some(x=>x?.id===p.id))).map(p=>({id:p.id,text:label(p)})),oldActor,'不明');
 if(!actor.value&&actor.options.length===2)actor.selectedIndex=1;
 const profile=editPool.find(p=>p.id===actor.value)?.profile,lv=profile?Math.min(method==='delibird'?7:8,profile.skillLevel+Number($('edit-boost').value)):null;
 const values=method==='help'?[2]:method==='delibird'?s.value==='6'?[0]:[4]:s.value==='none'?[0]:C.mewAmounts(Number($('edit-mew-level').value)||1);
 const a=$('edit-amount'),oldAmount=amount===undefined?Number(a.value):amount;if(method==='mew'&&[1,2,3,4].includes(oldAmount)&&!values.includes(oldAmount)&&s.value!=='none')values.push(oldAmount);a.replaceChildren();for(const n of values)a.add(new Option(n+'個',String(n)));a.value=values.includes(oldAmount)?String(oldAmount):String(values[0]);
 const p=team[Number(s.value)-1];if($('edit-context').checked&&p)$('edit-species').value=p.species;
 $('edit-species-label').hidden=method==='mew'||s.value==='6'||s.value==='none';$('edit-species').disabled=$('edit-context').checked;$('edit-recipient').closest('label').hidden=method==='mew'||s.value==='6'||s.value==='none';
 $('edit-actor').closest('label').hidden=method==='help';$('edit-multiplier').closest('.filters').hidden=method==='help';$('edit-event-date').hidden=method==='help';
 for(let i=0;i<5;i++)$('edit-team-'+i).disabled=!$('edit-context').checked;
 actor.disabled=!$('edit-context').checked;MewUI.refreshEditor();
}
$('edit-mew-level').onchange=()=>refreshHistoryEditor(undefined,1);
$('edit-cancel').onclick=()=>finishHistoryEdit(false);
for(const id of ['edit-method','edit-slot','edit-actor','edit-boost','edit-context'])$(id).onchange=()=>{refreshHistoryEditor();if(id==='edit-slot'&&$('edit-method').value==='mew'){const p=editTeam()[Number($('edit-slot').value)-1];if(p)$('edit-mew-target').value=p.id;}};
$('edit-event-date').onclick=()=>{const date=C.fromInput($('edit-datetime').value);if(!Number.isFinite(date.getTime()))return;const e=C.eventFor(state.events,C.gameDay(date),$('edit-method').value);$('edit-multiplier').value=e.multiplier;$('edit-boost').value=e.boost;refreshHistoryEditor();$('edit-error').textContent=e.name+'の補正を適用しました。';};
$('history-edit-form').onsubmit=async e=>{
 e.preventDefault();const original=state.records.find(r=>r.id===editingId);if(!original)return;
 try{
  const datetime=C.fromInput($('edit-datetime').value);if(!Number.isFinite(datetime.getTime()))throw Error('日時を入力してください。');
  const method=$('edit-method').value,slot=$('edit-slot').value&&$('edit-slot').value!=='none'?Number($('edit-slot').value):null,amount=Number($('edit-amount').value),noCandy=(method==='delibird'&&slot===6)||(method==='mew'&&slot===null&&amount===0);
  let context=null,p=null,species=$('edit-species').value;
  if($('edit-context').checked){
   const team=editTeam(),ids=team.filter(Boolean).map(p=>p.id);if(new Set(ids).size!==ids.length)throw Error('同じ個体を複数の位置に設定できません。');
   p=team[slot-1];if(method!=='mew'&&!noCandy&&!p&&!$('edit-recipient').value)throw Error('アメの獲得先を選んでください。');
   context={rulesVersion:3,team,actor:null,actorId:null,actorSlot:null,event:null,effectiveLevel:null};
   if(method!=='help'){
    const rawActor=editPool.find(p=>p.id===$('edit-actor').value);if(!rawActor)throw Error('スキル個体を選んでください。');const actor={...clone(rawActor),profile:clone(C.recordProfile(rawActor))};actor.profile.skillLevel=Math.min(C.skillCap(actor.species),actor.profile.skillLevel);
    const index=team.findIndex(p=>p?.id===actor.id);if(index<0&&method!=='mew')throw Error('デリバードを編成に入れてください。');if(index>=0)context.team[index]=clone(actor);
    const event={...(original.context?.event||{id:null,name:'訂正'}),multiplier:Number($('edit-multiplier').value),boost:Number($('edit-boost').value)};
    if(original.context?.event&&(event.multiplier!==original.context.event.multiplier||event.boost!==original.context.event.boost))event.name='訂正';
    Object.assign(context,{actor,actorId:actor.id,actorSlot:index<0?null:index+1,event,effectiveLevel:Math.min(C.skillCap(actor.species),actor.profile.skillLevel+event.boost)});
   }
   if(p)species=p.species;
  }
  if(method!=='mew'&&!noCandy){p=editPool.find(x=>x.id===$('edit-recipient').value)||p;if(!p)throw Error('アメの獲得先を選んでください。');species=p.species;}
  if(method==='mew'&&!noCandy){p=clone(editPool.find(x=>x.id===$('edit-mew-target').value)||null);if(!p)throw Error('アメの対象ポケモンを選んでください。');species=p.species;}
  const next={...original,datetime:datetime.toISOString(),method,slot,amount,context,species:noCandy?null:species,candy:noCandy?null:candyMap[species],pokemonId:noCandy?null:p?.id||(original.species===species?original.pokemonId:'unknown-'+uid()),pokemon:noCandy?'スキルのみ':p?storedLabel(p):species,nickname:noCandy?'':p?p.nickname:(original.species===species?original.nickname||'':''),pokemonSnapshot:noCandy?null:p?clone(p):original.pokemonSnapshot,updatedAt:new Date().toISOString()};
  MewUI.applyEdit(next);
  const data={...state,records:state.records.map(r=>r.id===original.id?next:r)};C.migrate(data,candyMap);
  if(await commit(data,'履歴を訂正しました。'))finishHistoryEdit(true);else $('edit-error').textContent='保存できませんでした。';
 }catch(error){$('edit-error').textContent=error.message;}
};

// 通常タップは状態を保持。350ms以内の同じタブへの2タップだけ初期表示へ戻す。
let lastMainTab='',lastMainTap=0;const mainTabScroll=new Map();
async function mainTabTap(id,now=Date.now()){
 const twice=activeTab===id&&lastMainTab===id&&now-lastMainTap>=0&&now-lastMainTap<=350;
 lastMainTab=twice?'':id;lastMainTap=now;
 if(twice){if(['record','history'].includes(id)&&await SleepUI.home(id)===false)return;if(id==='team')TeamUI.show('team');if(id==='settings'&&typeof EventsUI!=='undefined')EventsUI.show('settings');for(const details of $(id).querySelectorAll('details'))details.open=false;mainTabScroll.set(id,0);window.scrollTo({top:0});return;}
 if(activeTab!==id){mainTabScroll.set(activeTab,window.scrollY||0);showTab(id);window.scrollTo({top:mainTabScroll.get(id)||0});}
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>mainTabTap(b.dataset.tab);
$('datetime').oninput=()=>{$('auto-now').checked=false;renderRecord();};$('auto-now').onchange=()=>{if($('auto-now').checked)$('datetime').value=C.localInput();renderRecord();};
$('pokemon-search').onfocus=()=>{catalogOpen=true;renderCatalog();};$('pokemon-search').oninput=()=>{selected='';catalogOpen=true;SkillUI.registration('');$('add-pokemon').disabled=true;$('selected-name').textContent='一覧から選んでください。';renderCatalog();};
$('add-pokemon').onclick=async ()=>{if(!names.includes(selected)||!speciesEnabled(selected))return;const targetId=typeof ProfessorUI!=='undefined'?ProfessorUI.registrationTarget():null,original=targetId?state.pokemon.find(p=>p.id===targetId):null;if(targetId&&!original){notice('採用した個体が見つかりません。',true);return;}if(selected==='ミュウ'&&state.pokemon.some(p=>p.species==='ミュウ'&&p.id!==original?.id)){notice('ミュウは登録済みです。');return;}let profile,importedIndividual;try{profile=$('register-details').hidden?null:ProfileForm.read('register-',selected,true);importedIndividual=ProfileForm.supplemental('register-');}catch(e){notice(e.message,true);return;}const p={...(original||{}),id:original?.id||uid(),species:selected,nickname:$('nickname').value.trim(),profile,provisional:profile===null,importedIndividual,...SK.fields($('register-main-skill').value),registrationOrder:original?.registrationOrder??Math.max(-1,...state.pokemon.map(p=>p.registrationOrder))+1};if(await commit({...state,pokemon:original?state.pokemon.map(x=>x.id===original.id?p:x):[...state.pokemon,p]},label(p)+'を登録しました。')){if(original)ProfessorUI.finishRegistration();else{$('nickname').value='';selected='';$('pokemon-search').value='';ProfileForm.reset('');TeamUI.registration();}}};
for(const id of ['period','summary-date','analysis-amount','analysis-actor'])$(id).onchange=renderSummary;
function historyRange(){return C.range($('history-period').value,$('history-date').value||C.gameDay(new Date()));}
for(const id of ['history-period','history-date'])$(id).onchange=()=>{renderHistory();DateUI.update();};
$('roster-other-toggle').onclick=()=>{showOtherPokemon=!showOtherPokemon;renderTeam();};

$('analysis-method').onchange=()=>{$('analysis-actor').value='';renderActorFilters();renderSummary();};
for(const method of ['help','mew','delibird'])$('enable-'+method).onchange=()=>commit({...state,settings:{...state.settings,[recordSettingKeys[method]]:$('enable-'+method).checked}},null);
optionList($('profile-nature'),natures.map(n=>({id:n,text:n})),'');for(let i=0;i<5;i++){const l=el('label',`サブスキル · Lv.${[10,25,50,70,80][i]}`),s=el('select');s.id='subskill-'+i;optionList(s,subskills.map(n=>({id:n,text:n})),'','未入力');l.append(s);$('subskill-fields').append(l);}
$('profile-select').onchange=editProfile;
$('profile-form').onsubmit=async e=>{e.preventDefault();const p=state.pokemon.find(p=>p.id===$('profile-select').value);if(!p)return;const species=$('profile-species-select').value;if(p.provisional&&!species){try{const patch={nickname:$('profile-nickname').value.trim(),...($('profile-level').value!==''?{level:Number($('profile-level').value)}:{}),subskills:Array.from({length:5},(_,i)=>$('subskill-'+i).value||null)},next=IndividualPhoto.patchIndividual(p,patch,candyMap,uid);if(await commit({...state,pokemon:state.pokemon.map(q=>q.id===p.id?next:q)},'仮登録の情報を保存'))TeamUI.finishEdit();}catch(e){notice(e.message,true);}return;}if(!names.includes(species)){notice('ポケモンの種類を選択してください。',true);return;}if(species==='ミュウ'&&state.pokemon.some(x=>x.id!==p.id&&x.species==='ミュウ')){notice('ミュウは1匹だけ登録できます。',true);return;}let profile,importedIndividual;try{profile=ProfileForm.read('profile-',species);importedIndividual=ProfileForm.supplemental('profile-',p);}catch(e){notice(e.message,true);return;}if(await commit({...state,pokemon:state.pokemon.map(x=>x.id===p.id?{...p,species,provisional:false,nickname:$('profile-nickname').value.trim(),profile,importedIndividual,...SkillUI.savedFields({...p,species},$('profile-main-skill').value)}:x)},'個体情報を保存'))TeamUI.finishEdit();};
const pokemonBackupArea=el('div',undefined,'backup-actions'),pokemonBackupInfo=el('p','育成リソースノート専用のバックアップ形式です。他のツールとの互換性はありません。','settings-intro'),pokemonBackupInput=el('input');pokemonBackupInput.type='file';pokemonBackupInput.accept='.json,application/json';pokemonBackupInput.hidden=true;const pokemonExport=button('ポケモン一覧を保存',()=>{let url;try{url=URL.createObjectURL(new Blob([PokemonBackup.encode(state.pokemon)],{type:'application/json'}));const a=el('a');a.href=url;a.download='resource-journal-pokemon-'+C.gameDay(new Date())+'.json';document.body.append(a);a.click();a.remove();}catch(e){notice('ポケモン一覧を保存できません。',true);}finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),1000);}}),pokemonImport=button('ポケモン一覧を復元',()=>pokemonBackupInput.click());pokemonBackupInput.onchange=async()=>{const file=pokemonBackupInput.files[0];if(!file)return;try{const pokemon=PokemonBackup.decode(await file.text()),next=PokemonBackup.restore(state,pokemon,candyMap,C);if(confirm('現在の登録'+state.pokemon.length+'匹を、バックアップの'+pokemon.length+'匹で置き換えます。よろしいですか？'))commit(next,'ポケモン一覧を復元しました。');}catch(e){notice('復元できませんでした：'+e.message,true);}finally{pokemonBackupInput.value='';}};pokemonBackupArea.append(pokemonExport,pokemonImport);$('export').closest('.card').append(pokemonBackupInfo,pokemonBackupArea,pokemonBackupInput);
$('export').onclick=()=>BackupReminder.exportCSV();
$('restore-backup').onclick=()=>$('import').click();
$('import').onchange=async ()=>{const file=$('import').files[0];if(!file)return;try{const data=CandyBackup.read(await file.text());const next=C.migrate(data,candyMap);if(confirm(`登録${next.pokemon.length}匹・アメ履歴${next.records.length}件・ゆめのかけら履歴${next.shardRecords.length}件・睡眠${(next.sleepSessions||[]).length}件・ソーシャル${(next.socialResearch||[]).length}件で現在のデータを置き換えますか？`)){const wasBlocked=blocked;blocked=false;if(!await commit(next,'バックアップを復元しました。'))blocked=wasBlocked||blocked;}}catch(e){notice('復元できませんでした：'+e.message);}$('import').value='';};
window.addEventListener('storage',e=>{if(e.key===KEY){blocked=true;notice('旧保存先が別の画面で変更されました。上書きを停止しました。',true);}});
// 朝4時やイベント期間が切り替わった場合も、開いたままの記録画面を更新します。
let lastDay=C.gameDay(new Date());setInterval(()=>{const day=C.gameDay(new Date());if(day!==lastDay){lastDay=day;renderRecord();renderSummary();renderHistory();ShardUI.renderSummary();}},30000);
async function boot(){await load();ProfileForm.init();TeamUI.init();IndividualDev.init();IndividualImportUI.init();MewUI.init();SkillUI.registration('');DateUI.init();FieldHistoryUI.init();NapIsland.init();SleepUI.initNavigation();SocialUI.init();$('history-date').value=C.gameDay(new Date());ShardUI.init();$('datetime').value=C.localInput();$('summary-date').value=C.gameDay(new Date());renderCatalog();render();DateUI.update();

// 画像用の集計は履歴を読むだけで、保存データを変更しません。
$('create-mew-image').onclick=async()=>{
 try{
  if(typeof SectionImages!=='undefined')await SectionImages.readyFonts();
  const period=RangePicker.get('period');
  const method=$('analysis-method').value,records=filteredRecords().filter(r=>r.method===method&&(method!=='mew'||r.amount>0));
  const title=period?`${C.displayDate(period[0])} 04:00 〜 ${C.displayDate(period[1])} 04:00`:'全期間';
  const analysis=AnalysisData.prepare(records,method,$('analysis-actor').value,$('analysis-amount').value,candyMap);
  ImagePreview.open('アメゲット記録',[MewImage.png(analysis,title,methods[method])]);
 }catch(e){notice('画像を作成できませんでした：'+e.message);}
};

// 期間の種類は維持し、カレンダー・位置分析を含む集計全体を再描画します。
$('summary-today').onclick=()=>{$('summary-date').value=C.gameDay(new Date());renderSummary();};


// 既存の初期化が済んだ後、共通の期間選択UIに置き換えます。
PeriodPicker.init();

RecordPicker.init();

NumberInput.init();

$('show-sleep-tab').onchange=()=>commit({...state,settings:{...state.settings,showSleepTab:$('show-sleep-tab').checked}},null);

$('show-other-candy').onchange=()=>commit({...state,settings:{...state.settings,showOtherCandy:$('show-other-candy').checked}},null);

SummaryExtras.init();

TeamPicker.init();

$('sleep-mode').onchange=()=>commit({...state,settings:{...state.settings,sleepMode:$('sleep-mode').value}},null);

SleepPickups.load();

SaveFeedback.init();

// 非同期の保存データ読込後、登録フォームなどの初期化が終わってから入力補助を付ける。
if(typeof TextClear!=='undefined')TextClear.init();

}
boot();
