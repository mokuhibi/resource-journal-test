'use strict';
const SleepUI=(()=>{
 let date='',draft=null,number=1,loaded=false,mode='candy',query='',showOtherTypes=false,historyKind='all',historyDay='',researchSource=null,inputMode='candy',recordView=false,socialView=false,professorRecordView=false,historyView=false,skillHistoryView=false,socialHistoryView=false,fieldView=false,professorHistoryView=false,navigationReady=false,pickupOnly=false,calendarMonth='',calendarOpen=true,searchViewportCleanup=null;
 const fields=(typeof FieldHistory!=='undefined'?FieldHistory:require('./field-history.js')).fields;
 const editing=new Set(),sessions=()=>state.sleepSessions||[],draftKey=()=>date+':'+number,editKey=()=>draftKey()+':'+mode;
 function savedComponent(){const r=rowFor(),s=r?.kind==='session'?r.record:r?.sleepSession;return mode==='candy'?Boolean(s&&s.candyRecorded!==false):Boolean(r&&(r.kind==='legacy'||r.record.shardsRecorded!==false));}
 const readOnly=()=>savedComponent()&&!editing.has(editKey());
 function beginEdit(){editing.add(editKey());draft=loadDraft();researchSource=null;render();}
 async function cancelEdit(){const fresh=SleepResearch.getDraft({...state,sleepDrafts:{}},date,number,draft.id);draft=mode==='candy'?{...draft,field:fresh.field,sleepType:fresh.sleepType,candyMultiplier:fresh.candyMultiplier??1,entries:clone(fresh.entries)}:{...draft,baseAmount:fresh.baseAmount,researchExp:fresh.researchExp,researchRank:fresh.researchRank};if(!await keep())return;editing.delete(editKey());draft=loadDraft();researchSource=null;render();}
 const rowFor=()=>SleepResearch.researchRows(state,date).find(r=>r.number===number);
 function firstCount(){const row=SleepResearch.researchRows(state,date).find(r=>r.number===1),saved=row?.kind==='session'?row.record:row?.sleepSession;return saved?.candyRecorded!==false&&saved?.entries?saved.entries.length:state.sleepDrafts?.[date+':1']?.entries?.length??saved?.entries?.length??0;}
 const reduced=index=>number===2&&firstCount()+index>=10;
 function loadDraft(){const d=SleepResearch.getDraft(readOnly()?{...state,sleepDrafts:{}}:state,date,number,uid()),row=rowFor(),saved=row?.kind==='session'?row.record:row?.sleepSession;if((number===2&&(!saved||saved.candyRecorded===false)||!row&&SleepResearch.isExField(d.field)))d.entries=d.entries.map((e,i)=>SleepResearch.changeStars(e,e.stars,number===2?Math.max(1,SleepPickups.bonus(date,d.field,number,e.species)):d.candyMultiplier??1,d.field,reduced(i)));return {...d,...((!row||row.kind==='session'&&row.record.shardsRecorded===false)&&(d.researchExp==='0'||d.researchExp===0)?{researchExp:''}:{}),candyMultiplier:number===1?(d.candyMultiplier??SleepResearch.candyMultiplier(state,date)):1};}
 const effectiveMultiplier=()=>number===1?(draft?.candyMultiplier??SleepResearch.candyMultiplier(state,date)):1;
 const entryMultiplier=species=>Math.max(effectiveMultiplier(),SleepPickups.bonus(date,draft.field,number,species));
 const changeEntry=(e,stars,index)=>SleepResearch.changeStars(e,stars,entryMultiplier(e.species),draft.field,reduced(index));
 const recalculateEntries=()=>{draft.entries=draft.entries.map((e,i)=>changeEntry(e,e.stars,i));};
 function updateEventLabel(){if(typeof document==='undefined'||typeof document.querySelector!=='function')return;const select=document.querySelector('#sleep-root .sleep-bonus select');if(!select||!draft)return;for(const option of select.options)option.textContent='×'+option.value;const bonus=Math.max(SleepPickups.bonus(date,draft.field,number),...draft.entries.map(e=>SleepPickups.bonus(date,draft.field,number,e.species)));if(bonus>1&&Number(select.value)<=bonus)select.selectedOptions[0].textContent='イベント';const caption=select.parentElement?.querySelector('.sleep-select-caption');if(caption)caption.textContent=select.selectedOptions[0]?.textContent||'';}
 function baseMultiplier(){
  // イベントの自動倍率を通常日の引き継ぎ元にしない。保存済みデータ自体は変更しない。
  const clean=s=>{if(!s||state.settings.sleepCandyMultipliers?.[s.date]!==undefined||SleepPickups.bonus(s.date,s.field,s.number)!==s.candyMultiplier||s.candyMultiplier<=1)return s;const {candyMultiplier,...rest}=s;return rest;};
  return SleepResearch.candyMultiplier({...state,sleepDrafts:Object.fromEntries(Object.entries(state.sleepDrafts||{}).map(([k,s])=>[k,clean(s)])),sleepSessions:sessions().map(clean)},date);
 }
 function applyBonus(){const eventBonus=SleepPickups.bonus(date,draft.field,number),multiplier=number===1?(eventBonus>1?eventBonus:baseMultiplier()):1;draft.candyMultiplier=multiplier;recalculateEntries();}
 let pendingDraft=Promise.resolve(true);
 function keep(){
  if(!draft||readOnly())return pendingDraft;
  const snapshot=clone(draft),key=draftKey();
  pendingDraft=pendingDraft.then(async()=>{
   try{const drafts={...(state.sleepDrafts||{})};if(snapshot.entries.length||snapshot.baseAmount!==''||Number(snapshot.researchExp)>0)drafts[key]=snapshot;else delete drafts[key];
    if(JSON.stringify(drafts)===JSON.stringify(state.sleepDrafts||{}))return true;
    SleepResearch.validateDrafts(drafts,candyMap);
    if(!await commit({...state,sleepDrafts:drafts},null,false))throw Error('下書きを保存できませんでした。');return true;
   }catch(e){notice('入力途中の保存ができません：'+e.message,true);return false;}
  });return pendingDraft;
 }
 async function choose(n){if(!await keep())return;number=n;researchSource=null;draft=loadDraft();loaded=true;if(!rowFor())applyBonus();render();}
 async function switchMode(next){if(mode!=='history'&&next!=='history'&&!await keep())return;mode=inputMode=next;draft=loadDraft();researchSource=null;render();}
 function input(value,change,attrs={}){const l=el('label'),i=el('input');Object.assign(i,{type:'number',inputMode:'numeric',min:'0',max:'1000000000',step:'1',value,...attrs});i.oninput=()=>{change(i.value);keep();updateTotal();};l.append(i);return l;}
 function options(label,values,value,change){const s=el('select');s.setAttribute('aria-label',label);const placeholder=new Option(label,'');placeholder.disabled=true;placeholder.hidden=true;s.add(placeholder);for(const name of values)s.add(new Option(name,name));if(value&&!values.includes(value)){const legacy=new Option(value==='とくちょうなし'?'旧設定：すべて':value,value);legacy.hidden=true;legacy.disabled=true;s.add(legacy);}s.value=value;s.dataset.empty=String(!value);s.onchange=()=>{s.dataset.empty=String(!s.value);change(s.value);keep();updateTotal();};return s;}
 function pokemonName(species){
  const root=el('strong',undefined,'sleep-pokemon-name'),name=SleepResearch.candidateName(C.speciesName(species)),match=name.match(/^(.*?)([（(])(.*?)([）)])$/);root.dataset.species=name;
  const dex=typeof nationalDex!=='undefined'?nationalDex[species]:null;if(Number.isInteger(dex)&&dex>0)root.append(el('small',String(dex).padStart(4,'0'),'sleep-dex'));
  root.append(el('span',match?match[1]:name));if(match)root.append(el('small',match[2]+match[3]+match[4],'sleep-form-name'));return root;
 }
 function entryRow(e,{onStar,onAmount,onRemove,onName,onGet,onShiny,onDrag}){
  const row=el('div',undefined,'sleep-entry'),name=pokemonName(e.species),status=SleepResearch.rewardStatus(e.species,e.stars);name.title=C.speciesName(e.species)+'・'+e.candy+(status==='unknown'?'(報酬未確認)':'');
    const legacy=Object.hasOwn(SleepResearch.starOverrides,e.species)&&!SleepResearch.displayStars(e.species).includes(e.stars);if(legacy){name.style.whiteSpace='normal';name.append(el('small',' ・保存値★'+e.stars,'sleep-form-name'));name.title+='・保存値★'+e.stars+'(現在の選択対象外)';}
    const star=button(legacy?'変更':'★'+e.stars,onStar);star.classList.add('sleep-star-button');star.setAttribute('aria-pressed',String(!legacy));star.setAttribute('aria-label',e.species+(legacy?'の保存値★'+e.stars+'(現在の選択対象外)を変更':'の寝顔★'+e.stars+'を切り替える'));
    const amount=input(e.amount,onAmount,{required:true,placeholder:status==='unknown'||SleepResearch.isExField(draft.field)?'手入力':''});amount.className='sleep-entry-amount';amount.onclick=event=>{if(event.target===amount){event.preventDefault();amount.querySelector('input:not([hidden])')?.focus({preventScroll:true});}};const i=amount.querySelector('input');i.setAttribute('aria-label',e.species+'のアメ個数');i.title=e.candy+'の実獲得数(修正可)'+(status==='unknown'?'・報酬未確認':SleepResearch.isExField(draft.field)?'・EXは手入力':'');
    const remove=button('×',onRemove,'sleep-entry-remove');remove.setAttribute('aria-label',e.species+'を削除');if(onDrag){const dex=name.querySelector('.sleep-dex'),handle=button('',null,'sleep-entry-drag');handle.setAttribute('aria-label',e.species+'を並べ替え');handle.append(el('span','≡'),el('small',dex?.textContent||''));dex?.remove();row.classList.add('sleep-entry-sortable');row.dataset.entryId=e.id;row.append(handle);onDrag(handle,row);}if(onName){const edit=button('',onName,'sleep-entry-name');edit.setAttribute('aria-label',e.species+'の名前を変更');edit.append(name);row.append(edit);}else row.append(name);if(onShiny){const shiny=button('',onShiny,'sleep-shiny-button');shiny.setAttribute('aria-label',e.species+(e.shiny===true?'の色違いを取り消す':'を色違いとして記録'));shiny.setAttribute('aria-pressed',String(e.shiny===true));if(typeof TabIcons!=='undefined')TabIcons.add(shiny,'sparkles');row.append(shiny);}if(onGet){const get=button('GET',onGet,'sleep-get-button');get.setAttribute('aria-label',e.species+(e.got?'のGETを取り消す':'をGETとして記録'));get.setAttribute('aria-pressed',String(e.got===true));row.append(get);}row.append(star,amount,remove);return row;
 }
 function updateTotal(){const total=$('sleep-candy-total');if($('sleep-entry-count'))quantityText($('sleep-entry-count'),draft.entries.length+'匹');if(total)quantityText(total,mode==='candy'&&draft.entries.some(e=>e.amount==null||String(e.amount).trim()==='')?'未入力':(mode==='candy'?draft.entries.reduce((n,e)=>n+(Number(e.amount)||0),0):(Number(draft.baseAmount)||0)+(draft.researchRank===70?(Number(draft.researchExp)||0):0)).toLocaleString('ja-JP')+'個');updateSaveStatus();}
 function saveStatus(){
  const row=rowFor(),r=row?.record,saved=row?.kind==='session'?r:row?.sleepSession;
  const num=v=>v===''||v===null||v===undefined?'':Number(v);
  let exists=false,equal=false;
  if(mode==='candy'){
   exists=Boolean(saved&&saved.candyRecorded!==false);
   const sleepType=v=>!v||v==='特徴なし'?'とくちょうなし':v;
   const view=(s,bonus)=>[s.field||'',sleepType(s.sleepType),bonus,(s.entries||[]).map(e=>[e.id,e.species,e.stars,num(e.amount),e.got===true,e.shiny===true])];
   equal=exists&&JSON.stringify(view(draft,effectiveMultiplier()))===JSON.stringify(view(saved,saved.candyMultiplier??1));
  }else if(mode==='shards'){
   exists=Boolean(row&&(row.kind==='legacy'||r.shardsRecorded!==false));
   equal=exists&&num(draft.baseAmount)===num(r.baseAmount)&&num(draft.researchExp)===num(r.researchExp)&&draft.researchRank===(row.kind==='legacy'?r.researchLevel:r.researchRank);
  }
  return {saved:exists,equal,label:readOnly()?'編集':'記録'};
 }
 function updateSaveStatus(){
  if(!draft||!['candy','shards'].includes(mode))return;const value=saveStatus(),save=$('sleep-save');if(save){save.textContent=value.label;const dirty=!readOnly()&&(!value.saved?draft.entries.length>0||draft.baseAmount!=='' :!value.equal);save.classList.toggle('save-dirty',dirty);save.classList.toggle('save-idle',!dirty);save.setAttribute('aria-label',number+'回目の'+(mode==='candy'?'アメ':'ゆめのかけら')+'を'+value.label);}
  const total=$('sleep-candy-total');if(total){total.dataset.saved=String(value.saved);if($('sleep-entry-count'))$('sleep-entry-count').dataset.saved=String(value.saved);}
 }
 function pickupsChanged(){if(draft&&!rowFor()){applyBonus();keep();}if(loaded)render();}
 async function remove(id){if(!confirm('この睡眠リサーチのアメとゆめのかけらを削除しますか？'))return;const item=sessions().find(s=>s.id===id),drafts={...(state.sleepDrafts||{})};if(item)delete drafts[item.date+':'+item.number];const next={...state,sleepSessions:sessions().filter(s=>s.id!==id),sleepDrafts:drafts,...(item?.legacyResearchId?{shardRecords:state.shardRecords.filter(r=>r.id!==item.legacyResearchId)}:{})};if(await commit(next,'睡眠リサーチを削除しました。')){draft=null;loaded=false;render();}}
 // Move the existing screen as a sibling: its IDs, sticky header and form handlers stay intact.
 function initNavigation(){
  for(const [hostId,title] of [['record','記録'],['history','履歴']]){
   const host=$(hostId),content=el('div');content.id=hostId+'-main-view';
   for(const child of [...host.children])if(!child.classList.contains('editorial-page-title'))content.append(child);
   const items=hostId==='record'?[['main','記録'],['sleep','睡眠リサーチ'],...(typeof SocialUI!=='undefined'?[['social','ソーシャルリサーチ']]:[]),['professor','博士に送る']]:[['main','記録'],['sleep','睡眠リサーチ'],['skills','メインスキル'],['field','マップ']];
   const choices=tabs(items,'main',key=>{if(hostId==='history'&&key==='skills'){selectSkillHistory();return;}if(key==='professor'){selectProfessor(hostId);return;}if(key==='social'){if(hostId==='record')selectSocial();else selectSocialHistory();return;}if(hostId==='history'&&key==='field')selectFieldHistory();else selectView(hostId,key==='sleep');},title+'の表示');choices.id=hostId+'-view-switch';if(typeof TabIcons!=='undefined')items.forEach(([key],i)=>{if(hostId==='record')TabIcons.recordTab(choices.children[i],key);else TabIcons.add(choices.children[i],key==='main'?'history':key==='field'?'map':key==='skills'?'sparkles':key==='professor'?'arrow-right-left':key==='social'?'mail':'moon');if(key==='sleep'||key==='social'||key==='professor'){const label=choices.children[i].querySelector('.tab-label'),parts={sleep:['睡眠','リサーチ'],social:['ソーシャル','リサーチ'],professor:['博士','に送る']}[key];label.replaceChildren(...parts.map(part=>el('span',part)));if(key==='social')choices.children[i].dataset.socialTab='true';}});host.append(choices,content);
   if(hostId==='history'){const filters=content.querySelector('.filters');if(filters)choices.after(filters);for(const key of ['social','field','skill']){const pane=el('div');pane.id='history-'+key+'-view';pane.hidden=true;host.append(pane);}}
   const professorPane=el('div');professorPane.id=hostId+'-professor-view';professorPane.hidden=true;host.append(professorPane);
  }
  $('sleep').querySelector('.editorial-page-title').hidden=true;navigationReady=true;syncNavigation();
 }
 function syncNavigation(){
  if(!navigationReady)return;
  if(socialView&&state.settings.displayActions?.social===false)socialView=false;
  if(professorRecordView&&state.settings.displayActions?.professor===false)professorRecordView=false;
  const enabled=SleepResearch.visible(state);if(!enabled&&activeTab!=='record')recordView=false;
  for(const [hostId,on] of [['record',recordView],['history',historyView]]){
   $(hostId+'-main-view').hidden=on||(hostId==='record'&&(socialView||professorRecordView))||(hostId==='history'&&(skillHistoryView||fieldView));const buttons=$(hostId+'-view-switch').children;
   const current=hostId==='record'?(professorRecordView?'professor':socialView?'social':on?'sleep':'main'):(fieldView?'field':skillHistoryView?'skills':on?'sleep':'main');
   for(const b of buttons){const selected=b.dataset.view===current;b.setAttribute('aria-selected',String(selected));b.setAttribute('aria-pressed',String(selected));}
   if(hostId==='record'){
    buttons[1].hidden=!enabled&&!(typeof SummaryExtras!=='undefined'&&SummaryExtras.shardVisible('research'))&&!recordView;
    if(typeof SocialUI!=='undefined'&&buttons[2])buttons[2].hidden=state.settings.displayActions?.social===false;
    if(buttons[3])buttons[3].hidden=state.settings.displayActions?.professor===false;

    if(typeof SkillActions!=='undefined')SkillActions.show();
   }
  }
  const historyFilters=$('history-period')?.closest('.period-picker')||$('history-period')?.closest('.filters');if(historyFilters)historyFilters.hidden=skillHistoryView||fieldView||historyView;
  $('history-skill-view').hidden=!skillHistoryView;if(skillHistoryView&&activeTab==='history')SkillTimeline.show($('history-skill-view'),state);
  $('history-social-view').hidden=!socialHistoryView;if(socialHistoryView&&activeTab==='history'&&typeof SocialUI!=='undefined')SocialUI.renderHistory($('history-social-view'),historyRange());
  $('history-field-view').hidden=!fieldView;if(fieldView&&activeTab==='history')FieldHistoryUI.showHistory($('history-field-view'));
  $('record-professor-view').hidden=!professorRecordView;$('history-professor-view').hidden=!professorHistoryView;if(typeof ProfessorUI!=='undefined')ProfessorUI.sync(professorRecordView,professorHistoryView);
  const host=activeTab==='history'&&historyView?'history':activeTab==='record'&&recordView?'record':null;
  $('sleep').hidden=!host;if(typeof SocialUI!=='undefined')SocialUI.sync(activeTab==='record'&&socialView);
  if(host&&$(host).nextElementSibling!==$('sleep'))$(host).after($('sleep'));
 }
 async function selectSocial(){if(!await keep())return;socialView=true;recordView=professorRecordView=false;showTab('record');}
 async function selectProfessor(host){if(!await keep())return;if(host==='record'){professorRecordView=true;recordView=socialView=false;}else{professorHistoryView=true;historyView=skillHistoryView=socialHistoryView=fieldView=false;}showTab(host);}
 async function navigate(tab){
  if(draft&&$('sleep')?.hidden===false&&mode==='candy'&&(tab!=='record'||!recordView)&&!readOnly()&&!draft.entries.length){const fresh=SleepResearch.getDraft({...state,sleepDrafts:{}},date,number,draft.id);draft={...draft,field:fresh.field,sleepType:fresh.sleepType,candyMultiplier:fresh.candyMultiplier??SleepResearch.candyMultiplier({...state,sleepDrafts:{}},date)};if(await keep()){editing.delete(editKey());date='';draft=null;loaded=false;number=1;researchSource=null;}}
  if(mode!=='history')inputMode=mode;
  mode=tab==='history'&&historyView?'history':inputMode;syncNavigation();render();
 }
 function selectResearch(day,round){if(!SleepResearch.validDate(day)||![1,2].includes(round))return;date=day;number=round;draft=loadDraft();loaded=true;researchSource=null;if(!rowFor())applyBonus();}
 function selectFieldHistory(){historyView=skillHistoryView=socialHistoryView=false;fieldView=true;professorHistoryView=false;showTab('history');}
 function selectSkillHistory(){historyView=fieldView=socialHistoryView=professorHistoryView=false;skillHistoryView=true;showTab('history');}
 function selectSocialHistory(){historyView=fieldView=professorHistoryView=false;socialHistoryView=true;showTab('history');}
 function selectView(host,sleep){if(host==='record'){if(recordView&&!sleep&&date&&(readOnly()||draft?.entries.length))SleepShards.selectResearch(date,number);if(!recordView&&sleep){const selected=SleepShards.selection();if(selected)selectResearch(selected.date,selected.number);}recordView=sleep;socialView=professorRecordView=false;}else{if(sleep&&!historyView){historyKind='week';historyDay=C.gameDay(new Date());calendarMonth=historyDay.slice(0,7);}historyView=sleep;skillHistoryView=socialHistoryView=fieldView=professorHistoryView=false;}showTab(host);}
 async function openResearch(day,round,nextMode){
  if(mode!=='history'&&!keep())return;date=day;number=round;mode=inputMode=nextMode;draft=loadDraft();loaded=true;researchSource=null;recordView=true;socialView=professorRecordView=false;showTab('record');
 }
 function edit(id){const item=sessions().find(s=>s.id===id);if(item){openResearch(item.date,item.number,'candy');beginEdit();}}
 function syncResearch(){
  const row=rowFor(),saved=row?.record,cached=readOnly()?null:state.sleepDrafts?.[draftKey()],rank=row?.kind==='legacy'?saved.researchLevel:saved?.researchRank;
  const key=JSON.stringify([saved?[saved.id,saved.baseAmount,saved.researchExp,rank]:null,cached?[cached.id,cached.baseAmount,cached.researchExp,cached.researchRank]:null]);
  if(researchSource!==null&&key!==researchSource){const source=cached||saved;if(source)draft={...draft,id:cached?.id||(row?.kind==='session'?saved.id:row?.sleepSession?.id)||draft.id,baseAmount:source.baseAmount,researchExp:source.researchExp,researchRank:cached?cached.researchRank:rank};}
  researchSource=key;
 }
 function tabs(items,current,change,label){const root=el('div',undefined,'period-quick-buttons sleep-switch');root.setAttribute('role','tablist');root.setAttribute('aria-label',label);for(const [key,title] of items){const b=button(title,()=>change(key));b.dataset.view=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(current===key));b.setAttribute('aria-pressed',String(current===key));if(typeof TabIcons!=='undefined'&&!['day','week','month','all'].includes(key))TabIcons.add(b,({candy:'candy',shards:'diamond'})[key]);root.append(b);}return root;}
 async function home(host){if(recordView&&mode!=='history'&&!await keep())return false;if(host==='record'){mode=inputMode='candy';}selectView(host,false);return true;}
 function reset(){editing.clear();date='';draft=null;loaded=false;number=1;researchSource=null;mode=inputMode='candy';recordView=socialView=professorRecordView=historyView=skillHistoryView=socialHistoryView=fieldView=professorHistoryView=false;query='';showOtherTypes=false;historyKind='all';historyDay='';pickupOnly=false;calendarMonth='';calendarOpen=true;}
 function renderHistory(root){
  if(!historyDay)historyDay=date||C.gameDay(new Date());
  const input=el('input');Object.assign(input,{type:'date',value:historyDay,id:'sleep-history-date'});input.setAttribute('aria-label','睡眠履歴の基準日');input.onchange=()=>{if(C.dateOnly(input.value)){historyDay=input.value;calendarMonth=historyDay.slice(0,7);render();}};
  const header=PeriodPicker.dayHeader(input,historyKind),choices=tabs([['day','日'],['week','週'],['month','月'],['all','全期間']],historyKind,key=>{historyKind=key;render();},'睡眠履歴の期間'),today=button('今日',()=>{historyDay=C.gameDay(new Date());calendarMonth=historyDay.slice(0,7);render();});today.className='sleep-history-today';choices.classList.add('sleep-history-periods');choices.append(today);header.append(choices);root.append(header);renderCalendar(root);renderSavedHistory(root);
 }
 function renderCalendar(root){
  if(!calendarMonth)calendarMonth=historyDay.slice(0,7);
  const details=el('details',undefined,'sleep-history-calendar'),summary=el('summary','カレンダー'),bar=el('div',undefined,'sleep-calendar-head'),grid=el('div',undefined,'sleep-calendar-grid');details.open=calendarOpen;details.ontoggle=()=>{calendarOpen=details.open;};
  const move=n=>{calendarMonth=PeriodPicker.shift(calendarMonth+'-01','month',n).slice(0,7);render();};
  const prev=button('＜',()=>move(-1)),next=button('＞',()=>move(1));prev.setAttribute('aria-label','カレンダーの前月');next.setAttribute('aria-label','カレンダーの翌月');bar.append(prev,el('strong',calendarMonth.replace('-','年')+'月'),next);
  const days=new Set([...sessions().map(s=>s.date),...(state.shardRecords||[]).filter(r=>r.method==='research').map(r=>r.targetDate||C.gameDay(r.datetime))]);
  for(const text of ['月','火','水','木','金','土','日'])grid.append(el('small',text));const first=calendarMonth+'-01',offset=(new Date(first).getUTCDay()+6)%7,last=new Date(Date.UTC(Number(first.slice(0,4)),Number(first.slice(5,7)),0)).getUTCDate();
  for(let i=0;i<offset;i++)grid.append(el('span'));
  for(let d=1;d<=last;d++){const day=calendarMonth+'-'+String(d).padStart(2,'0'),b=button(String(d),()=>{historyDay=day;historyKind='day';render();});b.setAttribute('aria-label',C.displayDate(day)+(days.has(day)?'・記録あり':''));b.setAttribute('aria-pressed',String(historyKind==='day'&&historyDay===day));if(days.has(day))b.append(el('span','●','sleep-calendar-dot'));grid.append(b);}
  details.append(summary,bar,grid);root.append(details);
 }
 function confirmRemoveHistory(day,key){
  AppPanels.open('削除の確認',body=>{
   const actions=el('div',undefined,'history-actions');actions.append(button('キャンセル',()=>AppPanels.close()),button('削除する',async()=>{
    try{const next=SleepResearch.removeResearch(state,day,key);if(await commit(next,'睡眠リサーチを削除しました。')){draft=null;loaded=false;researchSource=null;render();AppPanels.close();}}catch(e){notice(e.message,true);}
   },'danger'));body.append(el('p','この睡眠リサーチ履歴を削除しますか？'),actions);
  });
 }
 function renderSavedHistory(root){
  const dates=[...new Set([...sessions().map(s=>s.date),...(state.shardRecords||[]).filter(r=>r.method==='research').map(r=>r.targetDate||C.gameDay(r.datetime))])].sort().reverse(),list=el('div',undefined,'sleep-history');
  const range=C.range(historyKind,historyDay);
  for(const day of dates.filter(day=>!range||day>=range[0]&&day<range[1]))for(const row of SleepResearch.researchRows(state,day)){
   const s=row.kind==='session'?row.record:row.sleepSession,shard=row.record,box=el('section',undefined,'sleep-history-entry'),head=el('div',undefined,'sleep-session-head');
   const actions=el('div',undefined,'history-actions');actions.append(button('開く',()=>openResearch(day,row.number,s?.candyRecorded!==false&&s?'candy':'shards')),button('削除',()=>confirmRemoveHistory(day,row.key),'danger'));head.append(el('h3',C.displayDate(day)+' '+row.number+'回目'),actions);box.append(head);
   const bonus=s?(s.candyMultiplier??1):null;box.append(el('p',[(s?.field||'フィールド未記録'),s?.sleepType==='とくちょうなし'?'すべて':(s?.sleepType||'睡眠タイプ未記録'),bonus===null?'倍率未記録':bonus===1?'－(1倍)':bonus+'倍'].join(' / '),'sleep-note'));
   const candySaved=s&&s.candyRecorded!==false;box.append(qel('strong','アメ '+(candySaved?C.sum(s.entries).toLocaleString('ja-JP')+'個':'未入力')));
   if(candySaved&&s.entries.length){const entries=el('ul',undefined,'sleep-history-pokemon');for(const e of s.entries){const line=el('li');line.append(el('span',C.speciesName(e.species)),el('span','★'+e.stars),qel('span',e.amount.toLocaleString('ja-JP')+'個'));entries.append(line);}box.append(entries);}
   if(shard.shardsRecorded!==false){const total=el('div');total.append(qel('strong','ゆめのかけら '+shard.amount.toLocaleString('ja-JP')+'個'));box.append(total);}
   box.append(qel('p','ゆめのかけら '+(shard.shardsRecorded===false?'未入力':(shard.baseAmount??shard.amount).toLocaleString('ja-JP')+'個')+(shard.shardsRecorded!==false&&shard.researchExp!==undefined?' ／ EXP '+shard.researchExp.toLocaleString('ja-JP'):''),'sleep-note'));list.append(box);
  }
  if(!list.children.length)list.append(el('p','保存済みの睡眠リサーチはありません。','sleep-note'));root.append(list);if(typeof historyActionIcons==='function')historyActionIcons(list);
 }
 // 表示領域の変化だけを監視し、スクロール位置や保存データは操作しない。
 function bindSearchViewport(root,header,q){
  if(typeof window==='undefined'||typeof document==='undefined')return;
  const viewport=window.visualViewport,host=$('sleep');if(!viewport||!host)return;
  let baseHeight=Math.max(window.innerHeight,document.documentElement.clientHeight,viewport.height),baseWidth=window.innerWidth,wasKeyboard=false;
  const refresh=()=>{
   if(Math.abs(window.innerWidth-baseWidth)>80){baseWidth=window.innerWidth;baseHeight=Math.max(window.innerHeight,document.documentElement.clientHeight,viewport.height);}
   const touch=window.matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
   const focused=document.activeElement===q&&!host.hidden;
   if(!focused)baseHeight=Math.max(window.innerHeight,document.documentElement.clientHeight,viewport.height);
   const keyboard=focused&&touch&&Math.abs(viewport.scale-1)<.05&&Math.max(baseHeight,window.innerHeight,document.documentElement.clientHeight)-viewport.height>100;
   if(keyboard&&!wasKeyboard)host.style.setProperty('--sleep-workspace-height',root.getBoundingClientRect().height+'px');
   host.classList.toggle('sleep-keyboard-open',keyboard);wasKeyboard=keyboard;
   if(!keyboard){host.style.removeProperty('--sleep-entry-height');host.style.removeProperty('--sleep-visible-top');host.style.removeProperty('--sleep-visible-height');host.style.removeProperty('--sleep-workspace-height');return;}
   host.style.setProperty('--sleep-visible-top',Math.max(0,viewport.offsetTop)+'px');host.style.setProperty('--sleep-visible-height',viewport.height+'px');
   const available=Math.max(0,viewport.height-header.getBoundingClientRect().height-root.querySelector('.sleep-search-row').getBoundingClientRect().height-8);
   const entryHeight=available>=188?44:0;
   host.style.setProperty('--sleep-entry-height',entryHeight+'px');
  };
  q.addEventListener('focus',refresh);q.addEventListener('blur',refresh);
  viewport.addEventListener('resize',refresh);viewport.addEventListener('scroll',refresh);window.addEventListener('resize',refresh);
  searchViewportCleanup=()=>{q.removeEventListener('focus',refresh);q.removeEventListener('blur',refresh);viewport.removeEventListener('resize',refresh);viewport.removeEventListener('scroll',refresh);window.removeEventListener('resize',refresh);host.classList.remove('sleep-keyboard-open');for(const key of ['--sleep-entry-height','--sleep-visible-top','--sleep-visible-height','--sleep-workspace-height'])host.style.removeProperty(key);};
  refresh();
 }
 function render(){
  if(typeof SkillActions!=='undefined')SkillActions.show();
  searchViewportCleanup?.();searchViewportCleanup=null;
  const root=$('sleep-root');if(!root||$('sleep')?.hidden===true)return;
  if(mode==='history'){root.replaceChildren();renderHistory(root);return;}
  if(!date)date=SleepResearch.initialDate(state,C.gameDay(new Date()));
  if($('sleep')?.hidden===false&&!Object.hasOwn(state.settings.sleepCandyMultipliers||{},date)&&!blocked){const next={...state,settings:{...state.settings,sleepCandyMultipliers:{...(state.settings.sleepCandyMultipliers||{}),[date]:SleepResearch.candyMultiplier(state,date)}}};void commit(next,null,false);}
  if(!loaded){number=1;draft=loadDraft();loaded=true;if(!rowFor())applyBonus();}
  if(readOnly())draft=loadDraft();syncResearch();if(!rowFor()||rowFor().kind==='session'&&rowFor().record.shardsRecorded===false)draft.researchRank=DreamClusters.validRank(state.settings.researchRank)?state.settings.researchRank:null;
  root.replaceChildren();const dateInput=el('input');Object.assign(dateInput,{type:'date',value:date});dateInput.setAttribute('aria-label','リサーチ日');dateInput.onchange=async()=>{if(!SleepResearch.validDate(dateInput.value))return;if(!await keep())return;date=dateInput.value;loaded=false;draft=null;researchSource=null;render();};
  const header=PeriodPicker.dayHeader(dateInput),actions=el('div',undefined,'sleep-sticky-actions'+(mode==='shards'?' sleep-shard-actions':'')),total=el('div',undefined,'sleep-sticky-total'),value=el('strong');value.id='sleep-candy-total';if(mode!=='candy')total.append(el('span','ゆめのかけら'));total.append(value);if(mode==='candy'){const count=el('span',draft.entries.length+'匹','sleep-entry-count');count.id='sleep-entry-count';total.append(count);total.setAttribute('aria-label','選択中のリサーチのアメ個数と匹数');}
  const save=el('button','記録','sleep-save');save.id='sleep-save';save.type='submit';save.setAttribute('form',mode==='candy'?'sleep-form':'sleep-shard-form');save.setAttribute('aria-label',number+'回目の'+(mode==='candy'?'アメ':'ゆめのかけら')+'を保存');const rounds=tabs([[1,'1回目'],[2,'2回目']],number,choose,'睡眠の回数');rounds.classList.add('sleep-rounds');actions.append(total,rounds);if(editing.has(editKey())){const cancel=button('キャンセル',cancelEdit);cancel.id='sleep-cancel';actions.append(cancel);}actions.append(save);if(readOnly()){save.type='button';save.onclick=beginEdit;}root.append(header);
  header.append(tabs([['candy','アメ'],['shards','ゆめのかけら']],mode,switchMode,'睡眠の記録項目'));header.append(actions);
  const form=el('form');form.id='sleep-form';form.hidden=mode!=='candy';let editEntryId=null;
  const selectedHead=el('div',undefined,'sleep-research-heading'),entries=el('div');entries.id='sleep-entries';entries.setAttribute('aria-label','リサーチしたポケモン');selectedHead.hidden=mode!=='candy';header.append(selectedHead);form.append(entries);
  function bindEntryDrag(handle,row){
   let startY=0,pointerId=null,moved=false;
   const finish=async cancel=>{if(pointerId===null)return;pointerId=null;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',cancelDrag);row.classList.remove('sleep-entry-dragging');if(cancel){renderEntries();return;}if(!moved)return;const previous=draft.entries,byId=new Map(previous.map(e=>[e.id,e]));draft.entries=[...entries.querySelectorAll('.sleep-entry')].map(item=>byId.get(item.dataset.entryId));if(number===2)recalculateEntries();if(!await keep())draft.entries=previous;renderEntries();updateTotal();};
   const move=e=>{if(e.pointerId!==pointerId)return;if(!moved&&Math.abs(e.clientY-startY)<5)return;moved=true;row.classList.add('sleep-entry-dragging');const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('#sleep-entries .sleep-entry');if(!target||target===row)return;if(row.compareDocumentPosition(target)&Node.DOCUMENT_POSITION_FOLLOWING)target.after(row);else target.before(row);};
   const up=e=>{if(e.pointerId===pointerId)finish(false);},cancelDrag=e=>{if(e.pointerId===pointerId)finish(true);};
   handle.onpointerdown=e=>{if(readOnly()||e.button!==0)return;pointerId=e.pointerId;startY=e.clientY;moved=false;document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',cancelDrag);};
   handle.onkeydown=e=>{if(readOnly()||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const target=e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling;if(!target?.classList.contains('sleep-entry'))return;if(e.key==='ArrowUp')target.before(row);else target.after(row);moved=true;pointerId=-1;finish(false);entries.querySelector('[data-entry-id="'+e.currentTarget.closest('.sleep-entry').dataset.entryId+'"] .sleep-entry-drag')?.focus({preventScroll:true});};
  }
  function renderEntries(){
   const scroll=entries.scrollTop;entries.replaceChildren();if(!draft.entries.length)entries.append(el('p','まだ選択されていません。','sleep-note'));
   for(const e of draft.entries){const row=entryRow(e,{onDrag:readOnly()?null:bindEntryDrag,onName:()=>{editEntryId=editEntryId===e.id?null:e.id;renderEntries();},onGet:()=>{if(readOnly())return;e.got=!e.got;keep();renderEntries();updateTotal();},onShiny:()=>{if(readOnly())return;e.shiny=!e.shiny;keep();renderEntries();updateTotal();},onStar:()=>{Object.assign(e,changeEntry(e,SleepResearch.nextStars(e.species,e.stars),draft.entries.indexOf(e)));if(e.ocrSource)e.ocrSource.review=false;keep();renderEntries();updateTotal();},onAmount:v=>{e.amount=v;e.manualAmount=true;if(e.ocrSource)e.ocrSource.review=false;row.classList.toggle('sleep-entry-review',false);row.setAttribute('aria-label','');},onRemove:()=>{if(editEntryId===e.id)editEntryId=null;draft.entries=draft.entries.filter(x=>x.id!==e.id);if(number===2)recalculateEntries();keep();renderEntries();updateTotal();}});if(e.ocrSource?.review){row.classList.add('sleep-entry-review');row.setAttribute('aria-label',e.species+'：写真との重複とアメ数を確認');}if(editEntryId===e.id)row.classList.add('sleep-entry-selected');entries.append(row);}
   entries.scrollTop=scroll;updateEventLabel();
  }
  renderEntries();
  const settings=el('div',undefined,'sleep-fields'),search=el('div',undefined,'sleep-search'),q=el('input'),results=el('div',undefined,'sleep-candidates'),filterInfo=el('div',undefined,'sleep-filter-info');
  settings.append(options('フィールド',fields,draft.field,v=>{const previousBonus=SleepPickups.bonus(date,draft.field,number),previousMultiplier=effectiveMultiplier();draft.field=v;applyBonus();exNote.style.display=SleepResearch.isExField(v)?'':'none';if(number===1&&previousBonus<=1&&SleepPickups.bonus(date,v,number)<=1){draft.candyMultiplier=previousMultiplier;recalculateEntries();}multiplier.value=String(effectiveMultiplier());renderCandidates();renderEntries();updateTotal();}),options('睡眠タイプ',['うとうと','すやすや','ぐっすり','特徴なし'],draft.sleepType,v=>{draft.sleepType=v;renderCandidates();renderEntries();}));const multiplier=el('select');multiplier.setAttribute('aria-label','アメ獲得量');for(const [value,title] of [[1,'×1'],[1.5,'×1.5'],[2,'×2'],[3,'×3']])multiplier.add(new Option(title,String(value)));multiplier.value=String(effectiveMultiplier());multiplier.title='アメ獲得量(1回目のみ)';multiplier.onchange=()=>{draft.candyMultiplier=number===1?Number(multiplier.value):1;recalculateEntries();keep();renderEntries();updateTotal();};const multiplierLabel=el('label',undefined,'sleep-bonus');multiplierLabel.append(multiplier);settings.append(multiplierLabel);const exNote=el('p','EXのアメ数は現在自動計算できません。アメ数を入力してください。','sleep-note');exNote.style.gridColumn='1 / -1';exNote.style.margin='0';exNote.style.display=SleepResearch.isExField(draft.field)?'':'none';settings.append(exNote);for(const select of settings.querySelectorAll('select')){const compact=el(select===multiplier?'span':'label',undefined,'sleep-compact-select'),caption=el('span');caption.className='sleep-select-caption';caption.setAttribute('aria-hidden','true');const sync=()=>{caption.textContent=(select===multiplier?(select.selectedOptions?.[0]?.textContent||'×'+select.value):select.value==='とくちょうなし'?'特徴なし':select.value||select.getAttribute('aria-label')).replace('ワカクサ本島','ワカクサ').replace('シアンの砂浜','シアン').replace('ラピスラズリ湖畔','ラピス').replace('ゴールド旧発電所','ゴールド').replace('ウノハナ雪原','ウノハナ').replace('トープ洞窟','トープ').replace('アンバー渓谷','アンバー');};const change=select.onchange;select.onchange=()=>{change();sync();};select.after(compact);compact.append(caption,select);sync();}q.type='search';q.autocomplete='off';q.value=query;q.placeholder='ポケモン名を検索';q.setAttribute('aria-label','睡眠リサーチのポケモン名');const clear=button('×',()=>{q.value=query='';pickupOnly=false;renderCandidates();q.focus({preventScroll:true});},'sleep-search-clear');clear.setAttribute('aria-label','ポケモン検索の文字を消去');clear.onpointerdown=preserveSearchFocus;search.append(q,clear);results.setAttribute('aria-label','ポケモン一覧');
  function preserveSearchFocus(event){if(typeof document!=='undefined'&&document.activeElement===q&&event.isPrimary!==false&&(event.button===undefined||event.button===0))event.preventDefault();}
  function keepSearchFocusOn(b){let focused=false;const add=b.onclick;b.onpointerdown=e=>{focused=typeof document!=='undefined'&&document.activeElement===q;preserveSearchFocus(e);};b.onpointercancel=()=>{focused=false;};b.onclick=()=>{const refocus=focused||typeof document!=='undefined'&&document.activeElement===q;focused=false;add();if(refocus)q.focus({preventScroll:true});};}
  function addEntry(species,stars){if(SleepResearch.rewardStatus(species,stars)==='absent')return;if(!editEntryId&&draft.entries.length>=100){notice('1回に追加できるのは100匹までです。',true);return;}draft.candyMultiplier=effectiveMultiplier();const index=editEntryId?draft.entries.findIndex(e=>e.id===editEntryId):draft.entries.length,entry=changeEntry({id:editEntryId||uid(),species,candy:candyMap[species],amount:'',calculatedAmount:null},stars,index);if(editEntryId){const i=draft.entries.findIndex(e=>e.id===editEntryId);if(i>=0)draft.entries[i]={...entry,got:draft.entries[i].got===true,shiny:draft.entries[i].shiny===true,...(draft.entries[i].ocrSource?{ocrSource:{...draft.entries[i].ocrSource,review:false}}:{})};editEntryId=null;}else draft.entries.push(entry);keep();renderEntries();updateTotal();}
  function renderCandidates(){
   clear.hidden=!q.value;results.replaceChildren();filterInfo.replaceChildren();const text=normalize(q.value),target=pickupOnly?new Set(SleepPickups.candidates(names,date,draft.field,number)):null;const pool=SleepResearch.candidateGroups((target?[...target]:names).filter(n=>normalize(n).includes(text)&&(!target||target.has(n)))).map(variants=>{const options=variants.map(species=>({species,status:text||target?'all':SleepEncounters.status(species,draft.field,showOtherTypes||draft.sleepType==='特徴なし'?'':draft.sleepType)}));return options.find(x=>['all','confirmed'].includes(x.status))||options[0];});
   if(draft.sleepType&&draft.sleepType!=='とくちょうなし'){const toggle=button('他タイプ',()=>{showOtherTypes=!showOtherTypes;renderCandidates();});toggle.setAttribute('aria-label','他の睡眠タイプを表示');toggle.setAttribute('title','他の睡眠タイプを表示');toggle.setAttribute('aria-pressed',String(showOtherTypes));filterInfo.append(toggle);}
   const pickup=button('ピックアップ',()=>{pickupOnly=!pickupOnly;if(pickupOnly)q.value=query='';renderCandidates();});pickup.setAttribute('aria-pressed',String(pickupOnly));filterInfo.append(pickup);
   for(const {species,status:appearance} of pool){if(appearance==='different_type'||appearance==='unknown')continue;
    const row=el('div',undefined,'sleep-candidate'),label=pokemonName(species),choices=el('div',undefined,'sleep-candidate-stars');row.dataset.appearance=appearance;if(target)label.append(el('small',SleepPickups.candidateEvents(date,draft.field).filter(e=>SleepPickups.rankedTargets([e],date,draft.field,number).has(species)).map(e=>e.name).join('・'),'sleep-pickup-origin'));row.append(label);
    for(const stars of SleepResearch.displayStars(species)){const status=SleepResearch.rewardStatus(species,stars),b=button('★'+stars,()=>addEntry(species,stars));b.classList.add('sleep-star-button');b.disabled=status==='absent';keepSearchFocusOn(b);b.dataset.rewardStatus=status;b.setAttribute('aria-label',species+'の★'+stars+'を追加');b.title=status==='absent'?'資料に不存在の記載がある寝顔':status==='unknown'?'未確認の寝顔・個数は手入力':SleepResearch.isExField(draft.field)?'EXのアメ数は現在自動計算できません。手入力してください。':species+' ★'+stars+'・アメ'+(reduced(editEntryId?draft.entries.findIndex(e=>e.id===editEntryId):draft.entries.length)?1:Math.ceil(SleepResearch.estimate(species,stars)*entryMultiplier(species)))+'個';choices.append(b);}row.append(choices);results.append(row);
   }
   if(!results.children.length)results.append(el('p',target?'この日付・フィールドに該当するピックアップはありません。':'確認済みの候補はありません。条件を変更してください。','sleep-note'));
   if(target&&draft.field&&typeof SleepPickups.candidateEvents==='function'){const eligible=new Set(SleepPickups.candidateEvents(date,draft.field).map(e=>e.id));for(const event of SleepPickups.candidateEvents(date,'').filter(e=>!eligible.has(e.id)))results.append(el('p',event.name+'の対象フィールド：'+event.fields.join('・'),'sleep-note'));}
  }
  q.oninput=()=>{if(query===q.value)return;query=q.value;renderCandidates();};q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229)e.preventDefault();};selectedHead.append(settings);const searchRow=el('div',undefined,'sleep-search-row');searchRow.append(search,filterInfo);if(typeof SleepOCRUI!=='undefined'){const screenshot=button('',async()=>{if(await keep())SleepOCRUI.open({date,number,field:draft.field});},'sleep-screenshot');screenshot.setAttribute('aria-label','スクショ読み取り');TabIcons.add(screenshot,'image-plus');searchRow.append(screenshot);}form.append(searchRow,results);renderCandidates();updateEventLabel();
  form.onsubmit=async e=>{e.preventDefault();if(readOnly())return;try{if(!await keep())return;let next=SleepResearch.saveCandy(state,draft,candyMap,new Date().toISOString());if(number===1)next={...next,settings:{...next.settings,sleepCandyMultipliers:{...next.settings.sleepCandyMultipliers,[date]:effectiveMultiplier()}}};if(await commit(next,sleepResourceNotice(next,date,number,'candy'))){editing.delete(editKey());draft=loadDraft();researchSource=null;render();}}catch(err){notice(err.message,true);}};
  const shardForm=el('form');shardForm.id='sleep-shard-form';shardForm.hidden=mode!=='shards';
  const shardFields=SleepShards.fields('sleep-shard',draft,(key,v)=>{draft[key]=v;keep();updateTotal();});shardForm.append(shardFields);
  const rewardInput=el('input');rewardInput.type='file';rewardInput.accept='image/png,image/jpeg,image/webp';rewardInput.hidden=true;rewardInput.setAttribute('aria-label','リサーチ報酬のスクショ');const rewardButton=button('',()=>rewardInput.click(),'sleep-screenshot');rewardButton.type='button';rewardButton.setAttribute('aria-label','スクショ読み取り');if(typeof TabIcons!=='undefined')TabIcons.add(rewardButton,'image-plus');if(mode==='shards')save.before(rewardButton);shardForm.append(rewardInput);
  const rewardDebug=typeof location!=='undefined'&&new URLSearchParams(location.search).get('rewardOcrDebug')==='1'&&((location.hostname==='mokuhibi.github.io'&&location.pathname.startsWith('/resource-journal-test/'))||location.hostname==='localhost'||location.hostname==='127.0.0.1');
  const diagnosticPanel=rewardDebug?el('details',undefined,'reward-ocr-diagnostics'):null,diagnosticText=rewardDebug?el('textarea'):null;
  if(diagnosticPanel){diagnosticPanel.hidden=true;diagnosticPanel.append(el('summary','OCR診断（端末内）'),el('p','読み取り結果だけを表示します。画像は送信しません。','sleep-note'));diagnosticText.readOnly=true;diagnosticText.rows=12;diagnosticText.setAttribute('aria-label','OCR診断情報');const copy=button('診断情報をコピー',async()=>{try{await navigator.clipboard.writeText(diagnosticText.value);notice('診断情報をコピーしました。');}catch{diagnosticText.focus();diagnosticText.select();let copied=false;try{copied=document.execCommand('copy');}catch{}notice(copied?'診断情報をコピーしました。':'選択した診断情報をコピーしてください。');}});copy.type='button';diagnosticPanel.append(diagnosticText,copy);shardForm.append(diagnosticPanel);}
  rewardInput.onchange=async()=>{const file=rewardInput.files?.[0];rewardInput.value='';if(!file)return;const currentDate=date,currentNumber=number,currentDraft=draft,trace=[];rewardButton.disabled=true;try{notice('スクショを読み取っています…');const values=await ShardRewardOCR.read(file,rewardDebug?event=>trace.push(event):undefined);if(date!==currentDate||number!==currentNumber||draft!==currentDraft){trace.push({stage:'apply',reason:'対象日または入力状態が変更されたため反映なし'});notice('読み取り中に対象が変わりました。もう一度選んでください。',true);return;}for(const [field,id] of [['researchExp','sleep-shard-exp'],['baseAmount','sleep-shard-base']]){const input=shardFields.querySelector('#'+id);if(values[field]!==null){input.value=String(values[field]);input.dispatchEvent(new Event('input',{bubbles:true}));}if(rewardDebug)trace.push({stage:'apply',field,ocrValue:values[field],inputValue:input?.value??null,draftValue:draft[field]??null});}const missing=[values.researchExp===null?'リサーチEXP':'',values.baseAmount===null?'ゆめのかけら':''].filter(Boolean);notice(missing.length?'読み取れなかった項目（'+missing.join('・')+'）は入力欄で確認してください。':'リサーチ報酬を入力欄に反映しました。',Boolean(missing.length));}catch(err){trace.push({stage:'error',message:String(err?.message||err).slice(0,200)});notice(err.message,true);}finally{rewardButton.disabled=false;if(diagnosticPanel){diagnosticText.value=JSON.stringify(trace,null,2);diagnosticPanel.hidden=false;diagnosticPanel.open=true;}}};
  if(!draft.researchRank)shardForm.append(el('p','設定でリサーチランクを設定してください。','rank-hint'));
  shardForm.onsubmit=async e=>{e.preventDefault();if(readOnly())return;try{if(!await keep())return;const values={baseAmount:whole(draft.baseAmount),researchExp:whole(draft.researchExp===''?0:draft.researchExp)},row=rowFor(),next=SleepResearch.updateResearch(state,date,row?.key||'new:'+number,values,candyMap,draft.id,new Date().toISOString(),draft.field);if(await commit(next,sleepResourceNotice(next,date,number,'shards'))){editing.delete(editKey());draft=loadDraft();researchSource=null;SleepShards.selectResearch(date,number);render();}}catch(err){notice(err.message,true);}};
  root.append(form,shardForm);
  root.classList.toggle('sleep-readonly',readOnly());if(readOnly()){searchRow.hidden=true;results.hidden=true;for(const control of [...settings.querySelectorAll('select'),...entries.querySelectorAll('button,input'),...shardForm.querySelectorAll('input,select,button'),rewardButton])control.disabled=true;for(const b of entries.querySelectorAll('.sleep-entry-remove'))b.hidden=true;}
  bindSearchViewport(root,header,q);updateTotal();
 }
 function whole(raw){if(raw===''||!Number.isSafeInteger(Number(raw))||Number(raw)<0||Number(raw)>1000000000)throw Error('個数は0以上の整数で入力してください。');return Number(raw);}
 function appendHistory(root,period){for(const saved of sessions()){
  const legacy=saved.legacyResearchId&&(state.shardRecords||[]).find(r=>r.id===saved.legacyResearchId),s=legacy?{...saved,baseAmount:legacy.baseAmount,researchExp:legacy.researchExp,researchRank:legacy.researchLevel,amount:legacy.amount,shardsRecorded:true}:saved,shardsOnly=s.candyRecorded===false;
  const r={id:'sleep:'+s.id,recordedAt:s.recordedAt,datetime:SleepResearch.datetime(s),amount:shardsOnly?s.amount:C.sum(s.entries),method:'research',sleepSession:s},card=el('div',undefined,'card research'+(shardsOnly?' shards':'')),actions=el('div',undefined,'history-actions');if(!C.inRange(r,period))continue;card.dataset.datetime=r.datetime;if(shardsOnly)card.dataset.shardSource='research';actions.append(button('訂正',()=>edit(s.id)),button('削除',()=>remove(s.id),'danger'));
  historyCard(card,r,'睡眠リサーチ',shardsOnly?'ゆめのかけら':'アメ',s.number+'回目'+(!shardsOnly&&s.shardsRecorded!==false?' · ゆめのかけら '+s.amount.toLocaleString('ja-JP')+'個':''),actions);finishHistoryCard(card);root.append(card);
 }}
 function matchingOCR(rows){const hashes=new Set(rows.map(r=>r.imageHash).filter(Boolean));return draft.entries.filter(e=>hashes.has(e.ocrSource?.imageHash)).length;}
 async function appendOCR(rows,expected,replaceMatching=false,preserveSelected=false,sourceRows=rows){if(date!==expected.date||number!==expected.number)throw Error('日付・回数が変更されました。選び直してください。');const hashes=new Set(sourceRows.map(r=>r.imageHash).filter(Boolean)),retained=replaceMatching?draft.entries.filter(e=>!hashes.has(e.ocrSource?.imageHash)):draft.entries,result=SleepOCR.draftEntries(rows,{...draft,entries:retained},candyMap,uid,preserveSelected),previous=draft;draft={...draft,entries:[...retained,...result.entries]};if(number===2)recalculateEntries();if(!await keep()){draft=previous;throw Error('入力途中の保存ができません。読み取りを再実行してください。');}render();return {...result,total:draft.entries.length};}
 function invalidateOCR(){draft=null;loaded=false;researchSource=null;}
 return {selectSocial,appendOCR,matchingOCR,entryRow,invalidateOCR,selectFieldHistory,selectResearch,render,edit,appendHistory,reset,initNavigation,syncNavigation,navigate,selectView,home,pickupsChanged,saveStatus};
})();
