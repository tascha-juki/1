import {studentRecords,weekdays,lessonRecords,vacationPeriods,packageOptions,appSettings,optionColors,optionColorPalette,generatePastLessons,formatLocalDate,formatDisplayDate,parseLocalDate,compareDateValues,isValidDateValue,isVacationDate,saveAppData,applyVacationExtensions,getScheduleForDate} from "../data.js?v=20261222-1";
import {escapeStudentText} from "../utils.js";
import {formatDateInput,parseDateInput,setDateInput} from "../date-inputs.js";
import {refreshSchedule,notifyVacationConflicts,hasScheduleConflict} from "../schedule/schedule.js?v=20261222-1";

let currentStudent=studentRecords[0];
let navigateToPage;
let calculatedPackageDates=[];
let calculatedPackageEndDate="";
let calculatedPackageBaseEndDate="";
let packageScheduleDraft=[];
let activationPromptedFor=null;
let pendingActivationId=null;
let packageBuilderMode="active";

function renderStudentGroups(){
 const host=document.getElementById("studentsAll");
 const ordered=[...studentRecords].sort((a,b)=>{
  const rank=s=>s.status==="На паузе"?2:s.frequency===2?0:1;
  return rank(a)-rank(b);
 });
 host.innerHTML=ordered.length?ordered.map(student=>{
  const days=(student.schedule||[]).map(item=>'<span class="student-list-day" style="background:'+optionColor("weekdays",item.day)+'">'+item.day+'</span>').join(" ");
  return '<button class="student-card" type="button" data-student-id="'+student.id+'"><strong>'+(student.emoji?escapeStudentText(student.emoji)+" ":"")+escapeStudentText(student.name)+'</strong><p>Статус: <span class="student-list-status" style="background:'+optionColor("status",student.status)+'">'+escapeStudentText(student.status)+'</span></p><p>Дни недели: '+(days||"—")+'</p><p>Уроков в неделю: '+student.frequency+'</p><p>Абонемент: '+student.packageSize+' занятий</p></button>';
 }).join(""):'<div class="student-empty">Пока нет учеников</div>';
 host.querySelectorAll("[data-student-id]").forEach(button=>button.addEventListener("click",()=>showStudent(button.dataset.studentId)));
}

const statusOptions=["Активный","На паузе","Неактивный"];

function optionColor(group,name){
 return optionColors[group]?.[name]||"#eee7f5";
}

function syncStatusPicker(){
 const select=document.getElementById("studentStatus");
 const trigger=document.getElementById("studentStatusTrigger");
 if(trigger&&select){trigger.textContent=select.value.toLocaleLowerCase("ru-RU");trigger.style.setProperty("background",optionColor("status",select.value),"important");}
}

function renderColorPalette(group,name){
 return '<div class="option-palette" role="group" aria-label="Выберите цвет">'+optionColorPalette.map(color=>'<button type="button" class="option-palette-swatch" data-option-color-choice data-color-group="'+group+'" data-color-name="'+name+'" data-color-value="'+color+'" style="background:'+color+'" aria-label="Выбрать цвет '+color+'" aria-pressed="'+(optionColor(group,name)===color)+'">'+(optionColor(group,name)===color?'<span aria-hidden="true">✓</span>':'')+'</button>').join("")+'</div>';
}

function formatProfilePackagePrice(value){
 const input=document.getElementById("profilePackagePrice");
 if(!input)return;
 const normalized=String(value??"").replace(/\s/g,"");
 input.value=normalized===""?"":Number(normalized).toLocaleString("ru-RU",{maximumFractionDigits:0});
}

function renderStatusMenu(){
 const menu=document.getElementById("studentStatusMenu");
 if(!menu)return;
 menu.innerHTML=statusOptions.map(name=>'<div class="option-menu-row"><button type="button" class="option-choice" data-status-choice="'+name+'"><span class="option-color-chip" style="background:'+optionColor("status",name)+'">'+name.toLowerCase()+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет варианта '+name+'" aria-expanded="false">•••</button>'+renderColorPalette("status",name)+'</div>').join("");
}

function renderDaysMenu(){
 const menu=document.getElementById("studentDaysMenu");
 if(!menu)return;
 menu.innerHTML=weekdays.map(day=>'<div class="option-menu-row"><button type="button" class="option-choice day-option-choice" data-day-choice="'+day+'" aria-pressed="false"><span class="option-color-chip" style="background:'+optionColor("weekdays",day)+'">'+day+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет дня '+day+'" aria-expanded="false">•••</button>'+renderColorPalette("weekdays",day)+'</div>').join("");
}

function renderPackageMenu(){
 const select=document.getElementById("profilePackageSize");
 const menu=document.getElementById("profilePackageMenu");
 const trigger=document.getElementById("profilePackageTrigger");
 if(!select||!menu)return;
 const values=[...select.options].filter(option=>option.value!=="").map(option=>({value:option.value,label:option.textContent}));
 const packageSizeLocked=!!getActivePackage();
 menu.innerHTML=values.map(item=>'<div class="option-menu-row"><button type="button" class="option-choice" data-package-choice="'+item.value+'" '+(packageSizeLocked?'disabled':'')+'><span class="option-color-chip" style="background:'+optionColor("packages",item.value)+'">'+item.label+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет варианта '+item.label+'" aria-expanded="false">•••</button>'+renderColorPalette("packages",item.value)+'</div>').join("");
 if(trigger){const selected=values.find(item=>item.value===select.value);trigger.textContent=selected?.label||"";trigger.style.setProperty("background",selected?optionColor("packages",select.value):"transparent","important");}
}

function syncDayOptions(schedule){
 const selected=new Set(schedule.map(item=>item.day));
 document.querySelectorAll("#studentDaysMenu [data-day-choice]").forEach(button=>{
  const active=selected.has(button.dataset.dayChoice);
  button.classList.toggle("is-selected",active);
  button.setAttribute("aria-pressed",String(active));
 });
 const label=document.getElementById("studentDaysLabel");
 if(label){
  const days=schedule.map(item=>item.day);
  label.innerHTML=days.length?days.map(day=>'<span class="selected-day-chip" style="background:'+optionColor("weekdays",day)+'">'+day+'</span>').join(""):'<span class="days-placeholder">Выбрать дни</span>';
 }
}

function renderPackageSelect(id,selected){
 const select=document.getElementById(id);
 if(!select)return;
 const values=[...new Set([...packageOptions,Number(selected)].filter(value=>Number.isInteger(value)&&value>0))].sort((a,b)=>a-b);
 const hasSelection=selected!==null&&selected!==undefined&&selected!=="";
 const hasPlaceholder=(id==="profilePackageSize"||id==="newPackageSize")&&!hasSelection;
 select.innerHTML=(hasPlaceholder?'<option value="" disabled selected hidden>Выбрать количество</option>':"")+values.map(value=>'<option value="'+value+'">'+value+' занятий</option>').join("");
 select.value=hasSelection?String(selected):"";
 if(id==="profilePackageSize")renderPackageMenu();
}

function renderProfilePackageOptions(selected){
 renderPackageSelect("profilePackageSize",selected);
}

function formatProfileDateValue(value){
 if(!value)return "";
 return isValidDateValue(String(value))?String(value):"";
}
function parseProfileDateValue(value){
 const raw=String(value||"").trim();
 if(!raw)return "";
 const parsed=parseDateInput(raw);
 return parsed||null;
}
function setProfileDateField(id,value){
 const field=document.getElementById(id);
 if(field)setDateInput(field,value);
}
function getProfileDateFieldValue(id){
 const field=document.getElementById(id);
 return field?(parseDateInput(field.value)||(field.value.trim()===""?"":null)):"";
}

function renderScheduleEditor(schedule){
 const host=document.getElementById("studentScheduleEditor");
 host.innerHTML=schedule.map((slot,index)=>{
  const options=weekdays.map(day=>'<div class="option-menu-row"><button type="button" class="option-choice day-option-choice" data-schedule-day-choice="'+index+'" data-day="'+day+'" aria-pressed="'+(slot.day===day)+'"><span class="option-color-chip" style="background:'+optionColor("weekdays",day)+'">'+day+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет дня '+day+'" aria-expanded="false">•••</button>'+renderColorPalette("weekdays",day)+'</div>').join("");
  return '<div class="student-schedule-row"><div class="multi-wrap student-days-wrap schedule-day-picker"><button type="button" class="multi-trigger schedule-day-trigger" data-schedule-day-trigger="'+index+'" data-selected-day="'+slot.day+'"><span class="selected-day-chip" data-selected-day="'+slot.day+'" style="background:'+optionColor("weekdays",slot.day)+'">'+slot.day+'</span></button><div class="multi-menu student-days-menu schedule-day-menu" data-schedule-day-menu="'+index+'">'+options+'</div></div><input type="text" inputmode="numeric" maxlength="5" data-time-input placeholder="ЧЧ:ММ" data-schedule-start value="'+(slot.start||'')+'" aria-label="Начало занятия"><span>–</span><input type="text" inputmode="numeric" maxlength="5" data-time-input placeholder="ЧЧ:ММ" data-schedule-end value="'+(slot.end||'')+'" aria-label="Окончание занятия"></div>';
 }).join("");
 host.querySelectorAll("[data-schedule-day-trigger]").forEach(trigger=>trigger.addEventListener("click",()=>{
  const picker=trigger.closest(".schedule-day-picker");
  host.querySelectorAll(".schedule-day-picker.open").forEach(item=>{if(item!==picker)item.classList.remove("open");});
  picker.classList.toggle("open");
 }));
 host.querySelectorAll("[data-schedule-day-choice]").forEach(choice=>choice.addEventListener("click",()=>{
  const index=Number(choice.dataset.scheduleDayChoice),day=choice.dataset.day;
  const rows=readScheduleEditor(false);
  if(rows.some((item,rowIndex)=>rowIndex!==index&&item.day===day)){alert("Каждый день недели можно выбрать только один раз.");return;}
  rows[index].day=day;
  renderScheduleEditor(rows);
  syncDayOptions(rows);
  document.getElementById("profileFrequency").textContent=String(rows.length);
 }));
 host.querySelectorAll("[data-schedule-day-menu]").forEach(menu=>{
  const selected=schedule[Number(menu.dataset.scheduleDayMenu)]?.day;
  menu.querySelectorAll("[data-schedule-day-choice]").forEach(choice=>choice.setAttribute("aria-pressed",String(choice.dataset.day===selected)));
 });
}

function readScheduleEditor(validate=true){
 const result=[...document.querySelectorAll("#studentScheduleEditor .student-schedule-row")].map(row=>({
  day:row.querySelector("[data-schedule-day-trigger]").dataset.selectedDay,
  start:row.querySelector("[data-schedule-start]").value,
  end:row.querySelector("[data-schedule-end]").value
 }));
 if(validate&&result.some(item=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.end)||item.start>=item.end))throw new Error("Введите время в формате ЧЧ:ММ и проверьте, что окончание позже начала.");
 if(new Set(result.map(item=>item.day)).size!==result.length)throw new Error("Каждый день недели можно выбрать только один раз.");
 return result.sort((a,b)=>weekdays.indexOf(a.day)-weekdays.indexOf(b.day));
}

function findScheduleConflict(schedule,effectiveDate,deletedLessonIds){
 const start=parseLocalDate(effectiveDate);
 if(!start)return {studentName:"",date:effectiveDate,start:"",end:""};
 const activePackage=getPackages(currentStudent).find(item=>item.status==="Активный");
 const activePackageEnd=activePackage?getPackageEndDate(activePackage):"";
 let end=activePackageEnd?parseLocalDate(activePackageEnd):null;
 if(!end||compareDateValues(formatLocalDate(end),effectiveDate)<0){
  end=new Date(start);
  end.setDate(end.getDate()+6);
 }
 const excluded=new Set(deletedLessonIds);
 for(let cursor=new Date(start);cursor<=end;cursor.setDate(cursor.getDate()+1)){
  const date=formatLocalDate(cursor);
  const day=weekdays[(cursor.getDay()+6)%7];
  const proposed=schedule.find(item=>item.day===day);
  if(!proposed)continue;
  for(const student of studentRecords){
   if(student.id===currentStudent.id||student.status!=="Активный")continue;
   if((student.pauseStartDate&&compareDateValues(date,student.pauseStartDate)>=0&&student.status==="На паузе")||(student.pausePeriods||[]).some(period=>compareDateValues(date,period.from)>=0&&compareDateValues(date,period.to)<=0))continue;
   const existing=getScheduleForDate(student,date).find(item=>item.day===day);
   if(existing&&proposed.start<existing.end&&proposed.end>existing.start){
    return {studentName:student.name||"Другой ученик",date,start:existing.start,end:existing.end};
   }
  }
  const lesson=lessonRecords.find(item=>{
   if(excluded.has(item.id)||item.date!==date)return false;
   return proposed.start<item.end&&proposed.end>item.start;
  });
  if(lesson){
   const owner=studentRecords.find(item=>item.id===lesson.studentId);
   return {studentName:owner?.name||"Ученик",date,start:lesson.start,end:lesson.end};
  }
 }
 return null;
}

function getPackages(student){
 if(Array.isArray(student.packages))return student.packages;
 const records=lessonRecords.filter(item=>item.studentId===student.id&&!item.packageId);
 const first=records.map(item=>item.originalDate||item.date).filter(Boolean).sort(compareDateValues)[0]||"";
 return [{
  id:"legacy-"+student.id,number:null,size:student.packageSize||8,price:student.packagePrice??null,
  status:"Активный",firstLessonDate:first,endDate:"",schedule:student.schedule||[],legacy:true
 }];
}

function packageLessons(pkg){
 return lessonRecords.filter(item=>item.studentId===currentStudent.id&&(item.packageId===pkg.id||(pkg.legacy&&!item.packageId)));
}

function packageCounts(pkg){
 if(pkg.historical){
  const remainingLessons=pkg.remainingLessons||[];
  const done=(Number(pkg.completedCount)||0)+remainingLessons.filter(item=>item.status==="Проведено").length;
  const burned=(pkg.burnedDates?.length?pkg.burnedDates.length:Number(pkg.burnedCount)||0)+remainingLessons.filter(item=>item.status==="Сгорело").length;
  const remaining=Math.max(0,(Number(pkg.size)||0)-done-burned);
  const transferRecords=Array.isArray(pkg.transferRecords)?pkg.transferRecords:[];
  const legacyDetailedTransfers=transferRecords.filter(item=>item.additional!==true).length;
  const newDetailedTransfers=transferRecords.filter(item=>item.additional===true).length;
  const recordedTransfers=Math.max(Number(pkg.transferredCount)||0,legacyDetailedTransfers)+newDetailedTransfers;
  const remainingTransfers=remainingLessons.filter(item=>item.transferCounted===true);
  const transferRecordDates=new Map();
  transferRecords.forEach(item=>transferRecordDates.set(item.actualDate,(transferRecordDates.get(item.actualDate)||0)+1));
  let additionalRemainingTransfers=0;
  remainingTransfers.forEach(item=>{
   const date=item.date;
   const matchingRecords=transferRecordDates.get(date)||0;
   if(date&&matchingRecords>0)transferRecordDates.set(date,matchingRecords-1);
   else additionalRemainingTransfers++;
  });
  return {lessons:[],done,burned,used:done+burned,remaining,transferred:recordedTransfers+additionalRemainingTransfers};
 }
 const lessons=packageLessons(pkg);
 const done=lessons.filter(item=>item.status==="Проведено").length;
 const burned=lessons.filter(item=>item.status==="Сгорело").length;
 return {lessons,done,burned,used:done+burned,remaining:Math.max(0,(Number(pkg.size)||0)-done-burned)};
}

function getActivePackage(){
 const packages=getPackages(currentStudent);
 return packages.find(item=>item.status==="Активный")||(!currentStudent.packages?.length?packages[0]:null);
}

function getPackageEndDate(pkg){
 if(appSettings.durationLimitEnabled===false||pkg.durationLimitEnabled===false)return "";
 if(pkg.endDate)return pkg.endDate;
 if(!pkg.firstLessonDate)return "";
 const date=parseLocalDate(pkg.firstLessonDate);
 if(!date)return "";
 date.setDate(date.getDate()+39);
 return formatLocalDate(date);
}

function isStudentPausedOnDate(date){
 const activePause=currentStudent.status==="На паузе"&&currentStudent.pauseStartDate&&compareDateValues(date,currentStudent.pauseStartDate)>=0;
 const completedPause=(currentStudent.pausePeriods||[]).some(period=>compareDateValues(period.from,date)<=0&&compareDateValues(date,period.to)<=0);
 return Boolean(activePause||completedPause);
}

function nextPackageScheduleSlot(pkg,afterDate,excludeLessonIds){
 const endDate=getPackageEndDate(pkg);
 if(!Array.isArray(pkg.schedule)||!pkg.schedule.length)return null;
 const cursor=parseLocalDate(afterDate);
 if(!cursor)return null;
 const dayLabels=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
 for(let guard=0;guard<370;guard++){
  cursor.setDate(cursor.getDate()+1);
  const date=formatLocalDate(cursor);
  if(endDate&&compareDateValues(date,endDate)>0)return null;
  const day=dayLabels[cursor.getDay()];
  const slot=pkg.schedule.find(item=>item.day===day);
  if(!slot||!slot.start||!slot.end||isVacationDate(date)||isStudentPausedOnDate(date))continue;
  const probe={id:"package-transfer-probe",studentId:currentStudent.id,originalDate:date};
  if(hasScheduleConflict(probe,date,slot.start,slot.end,{ignoreStudentScheduleId:currentStudent.id,excludeLessonIds}))continue;
  return {date,start:slot.start,end:slot.end};
 }
 return null;
}

function packageScheduleSlotOnDate(pkg,date,excludeLessonIds,allowAfterExpiry=false){
 const endDate=getPackageEndDate(pkg);
 if(!isValidDateValue(date)||!pkg.firstLessonDate||compareDateValues(date,pkg.firstLessonDate)<0||(endDate&&!allowAfterExpiry&&compareDateValues(date,endDate)>0))return null;
 const parsed=parseLocalDate(date);
 if(!parsed||formatLocalDate(parsed)!==date||!Array.isArray(pkg.schedule)||!pkg.schedule.length)return null;
 const dayLabels=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
 const slot=pkg.schedule.find(item=>item.day===dayLabels[parsed.getDay()]);
 if(!slot||!slot.start||!slot.end)return null;
 if(isStudentPausedOnDate(date)||isVacationDate(date))return null;
 const probe={id:"package-transfer-probe",studentId:currentStudent.id,originalDate:date};
 if(hasScheduleConflict(probe,date,slot.start,slot.end,{ignoreStudentScheduleId:currentStudent.id,excludeLessonIds}))return null;
 return {date,start:slot.start,end:slot.end};
}

function buildPackageTransferPlan(pkg,lesson,targetDate,targetStart="",targetEnd="",allowAfterExpiry=false){
 const lessons=packageLessons(pkg).slice().sort((a,b)=>compareDateValues(a.originalDate||a.date,b.originalDate||b.date));
 const index=lessons.findIndex(item=>item.id===lesson.id);
 if(index<0)return null;
 const endDate=getPackageEndDate(pkg);
 const isAfterExpiry=!!(allowAfterExpiry&&endDate&&compareDateValues(targetDate,endDate)>0);
 const following=isAfterExpiry?[]:lessons.slice(index+1).filter(item=>!["Проведено","Сгорело"].includes(item.status));
 const affected=[lesson,...following];
 const excludedLessonIds=affected.map(item=>item.id);
 const firstSlot=packageScheduleSlotOnDate(pkg,targetDate,excludedLessonIds,isAfterExpiry);
 if(!firstSlot)return null;
 if(targetStart||targetEnd){
  if(!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(targetStart)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(targetEnd)||targetStart>=targetEnd)return null;
  if(hasScheduleConflict({id:lesson.id,studentId:currentStudent.id},targetDate,targetStart,targetEnd,{ignoreStudentScheduleId:currentStudent.id,excludeLessonIds:excludedLessonIds}))return null;
  firstSlot.start=targetStart;firstSlot.end=targetEnd;
 }
 const changes=[{lesson:affected[0],...firstSlot}];
 let afterDate=firstSlot.date;
 for(const item of affected.slice(1)){
  const slot=nextPackageScheduleSlot(pkg,afterDate,excludedLessonIds);
  if(!slot)return null;
  changes.push({lesson:item,...slot});
  afterDate=slot.date;
 }
 return changes;
}

function packageTransferLimit(pkg){
 return Number(pkg.size)===8?1:Number(pkg.size)===12?2:0;
}

function packageTransferStats(pkg,lessons){
 const events=Array.isArray(pkg.transferEvents)?pkg.transferEvents:[];
 const eventLessonIds=new Set(events.flatMap(item=>[item.lessonId,...(item.affectedLessonIds||[])]));
 const legacyMoved=lessons.filter(item=>item.status==="Перенесено"&&!eventLessonIds.has(item.id)).length;
 const ordinary=events.filter(item=>item.reason!=="Форс-мажор").length+legacyMoved;
 const force=events.filter(item=>item.reason==="Форс-мажор").length;
 return {ordinary,force,total:ordinary+force};
}
function packageTransferCount(pkg,lessons){
 return packageTransferStats(pkg,lessons).ordinary;
}

function packageStatusColor(status){
 if(status==="Проведено")return "#d8edda";
 if(status==="Сгорело")return "#f8d7d7";
 if(status==="Перенесено"||status==="Перенести на")return "#dce9f8";
 return "#eee7f5";
}

function appendTransferHistory(lesson,entry){
 if(!Array.isArray(lesson.transferHistory))lesson.transferHistory=[];
 lesson.transferHistory.push({...entry,changedAt:formatLocalDate(new Date())});
}
function commitPackageTransfer(pkg,lesson,plan,targetDate,reason){
 const lessons=packageLessons(pkg);
 const limit=packageTransferLimit(pkg);
 if(!Array.isArray(pkg.transferEvents))pkg.transferEvents=[];
 const events=pkg.transferEvents;
 const existingEvent=events.find(item=>item.lessonId===lesson.id);
 const originalDate=lesson.originalDate||lesson.date;
 const restoringOriginal=targetDate===originalDate&&lesson.date!==originalDate;
 const changingSlot=targetDate!==lesson.date||plan[0].start!==lesson.start||plan[0].end!==lesson.end;
 const counts=packageTransferStats(pkg,lessons);
 const isLegacyExisting=!existingEvent&&lesson.status==="Перенесено";
 const ordinaryBefore=counts.ordinary-(isLegacyExisting?1:0);
 const isBecomingOrdinary=reason!=="Форс-мажор"&&(!existingEvent||existingEvent.reason==="Форс-мажор");
 if(isBecomingOrdinary&&!restoringOriginal&&limit&&ordinaryBefore>=limit){
  const accepted=confirm("Лимит переносов (обычных) для этого абонемента исчерпан. Подтвердить дополнительный перенос?");
  if(!accepted){renderActivePackage();return false;}
 }
 const snapshots=plan.map(item=>({lesson:item.lesson,values:JSON.parse(JSON.stringify(item.lesson))}));
 const previousEvents=JSON.parse(JSON.stringify(events));
 const previousHistory=JSON.parse(JSON.stringify(lesson.transferHistory||[]));
 if(!restoringOriginal){
  let transferEvent=existingEvent;
  if(!transferEvent){
   transferEvent={id:"transfer-"+lesson.id+"-"+Date.now()+"-"+events.length,lessonId:lesson.id,createdAt:formatLocalDate(new Date()),affectedLessonIds:plan.map(item=>item.lesson.id),history:[],previousStatus:lesson.status==="Перенесено"?"Не отмечено":lesson.status};
   pkg.transferEvents.push(transferEvent);
  }
  transferEvent.reason=reason;
  transferEvent.affectedLessonIds=plan.map(item=>item.lesson.id);
  if(!Array.isArray(transferEvent.history))transferEvent.history=[];
  if(changingSlot||!existingEvent){
   transferEvent.history.push({fromDate:lesson.date,toDate:targetDate,fromStart:lesson.start,toStart:plan[0].start,reason,changedAt:formatLocalDate(new Date())});
   appendTransferHistory(lesson,{fromDate:lesson.date,toDate:targetDate,fromStart:lesson.start,toStart:plan[0].start,status:"Перенесено",reason});
  }else if(lesson.transferReason!==reason){
   transferEvent.history.push({fromDate:lesson.date,toDate:lesson.date,reason,changedAt:formatLocalDate(new Date())});
   appendTransferHistory(lesson,{fromDate:lesson.date,toDate:lesson.date,status:"Причина изменена",reason});
  }
  plan.forEach((item,index)=>{
   const target=item.lesson;
   if(!target.originalDate){target.originalDate=target.date;target.originalStart=target.start;target.originalEnd=target.end;}
   target.date=item.date;target.start=item.start;target.end=item.end;
   if(index===0){target.status="Перенесено";target.transferEventId=transferEvent.id;target.transferReason=reason;
    if(getPackageEndDate(pkg)&&compareDateValues(target.date,getPackageEndDate(pkg))>0)target.authorizedAfterExpiry=true;else delete target.authorizedAfterExpiry;
   }
  });
 }else{
  const previousStatus=existingEvent?.previousStatus||"Не отмечено";
  pkg.transferEvents=events.filter(item=>item.lessonId!==lesson.id);
  plan.forEach((item,index)=>{
   const target=item.lesson;
   target.date=item.date;target.start=item.start;target.end=item.end;
   if(index===0){
    appendTransferHistory(target,{fromDate:lesson.date,toDate:targetDate,status:"Возврат к исходной дате",reason:lesson.transferReason||reason});
    target.status=previousStatus;
    delete target.transferEventId;delete target.transferReason;
   }
  });
 }
 if(!saveAppData()){
  snapshots.forEach(({lesson:target,values})=>{Object.keys(target).forEach(key=>delete target[key]);Object.assign(target,values);});
  lesson.transferHistory=previousHistory;
  pkg.transferEvents=previousEvents;
  renderActivePackage();refreshSchedule();return false;
 }
 renderActivePackage();refreshSchedule();return true;
}

function applyPackageLessonUpdate(student,lesson,payload){
 const packages=getPackages(student);
 const pkg=packages.find(item=>item.id===lesson.packageId)||(lesson.packageId?null:{id:"legacy-"+student.id,size:student.packageSize||8,status:"Активный",firstLessonDate:lesson.originalDate||lesson.date,schedule:student.schedule||[],legacy:true,transferEvents:[]});
 if(!pkg)return false;
 if(!Array.isArray(pkg.transferEvents))pkg.transferEvents=[];
 const events=pkg.transferEvents;
 const activeEvent=events.find(item=>item.lessonId===lesson.id);
 if(payload.status==="Перенесено"){
  if(!["Перенос","Форс-мажор"].includes(payload.reason))return false;
  if(!payload.date||!payload.start||!payload.end||payload.start>=payload.end)return false;
  if(lesson.status==="Перенесено"&&payload.date===lesson.date&&payload.start===lesson.start&&payload.end===lesson.end&&activeEvent){
   const previousReason=lesson.transferReason;
   const previousEvents=JSON.parse(JSON.stringify(events));
   const previousHistory=JSON.parse(JSON.stringify(lesson.transferHistory||[]));
   const limit=packageTransferLimit(pkg);
   const counts=packageTransferStats(pkg,packageLessons(pkg));
   if(payload.reason!=="Форс-мажор"&&activeEvent.reason==="Форс-мажор"&&limit&&counts.ordinary>=limit){
    const accepted=confirm("Лимит переносов (обычных) для этого абонемента исчерпан. Подтвердить дополнительный перенос?");
    if(!accepted)return false;
   }
   activeEvent.reason=payload.reason;
   if(!Array.isArray(activeEvent.history))activeEvent.history=[];
   lesson.transferReason=payload.reason;
   if(previousReason!==payload.reason){
    activeEvent.history.push({fromDate:lesson.date,toDate:lesson.date,reason:payload.reason,changedAt:formatLocalDate(new Date())});
    appendTransferHistory(lesson,{fromDate:lesson.date,toDate:lesson.date,status:"Причина изменена",reason:payload.reason});
   }
   if(!saveAppData()){lesson.transferReason=previousReason;lesson.transferHistory=previousHistory;pkg.transferEvents=previousEvents;return false;}
   renderActivePackage();refreshSchedule();return true;
  }
  const endDate=getPackageEndDate(pkg);
  const afterExpiry=!!(endDate&&compareDateValues(payload.date,endDate)>0);
  if(afterExpiry&&!confirm("Разрешить провести только это занятие после окончания срока абонемента? Остальные неиспользованные занятия сгорят по окончании срока."))return false;
  const plan=buildPackageTransferPlan(pkg,lesson,payload.date,payload.start,payload.end,afterExpiry);
  if(!plan)return false;
  return commitPackageTransfer(pkg,lesson,plan,payload.date,payload.reason);
 }
 const previous=JSON.parse(JSON.stringify(lesson));
 const previousEvents=JSON.parse(JSON.stringify(events));
 // Transfer events remain in the package statistics after the lesson receives a later status.
 if(lesson.status==="Перенесено"||activeEvent)appendTransferHistory(lesson,{fromDate:lesson.date,toDate:lesson.date,status:"Статус изменён: "+payload.status,reason:lesson.transferReason||""});
 lesson.status=payload.status;
 delete lesson.transferEventId;delete lesson.transferReason;
 if(!saveAppData()){
  Object.keys(lesson).forEach(key=>delete lesson[key]);Object.assign(lesson,previous);
  pkg.transferEvents=previousEvents;
  renderActivePackage();refreshSchedule();return false;
 }
 renderActivePackage();refreshSchedule();return true;
}

function handleSharedLessonUpdate(payload){
 const lesson=lessonRecords.find(item=>item.id===payload.lessonId);
 if(!lesson)return false;
 const student=studentRecords.find(item=>item.id===lesson.studentId);
 if(!student)return false;
 const previousStudent=currentStudent;
 currentStudent=student;
 let success=false;
 try{success=applyPackageLessonUpdate(student,lesson,payload);}
 finally{currentStudent=previousStudent;}
 return success;
}

function renderPackageStatusPicker(item,selected,statusClass){
 const options=[
  {value:"Проведено",label:"Проведено",color:packageStatusColor("Проведено")},
  {value:"Запланировано",label:"Запланировано",color:packageStatusColor("Запланировано")},
  {value:"Сгорело",label:"Сгорело",color:packageStatusColor("Сгорело")},
  {value:"Перенести на",label:"Перенесено",color:packageStatusColor("Перенесено")}
 ];
 const display=options.find(option=>option.value===selected)||options[1];
 return '<div class="option-select-wrap package-status-picker"><select class="option-native-select package-status-select '+statusClass+'" data-package-status="'+item.id+'" aria-label="Статус занятия '+item.id+'">'+options.map(option=>'<option value="'+option.value+'" '+(selected===option.value?'selected':'')+'>'+option.label+'</option>').join('')+'</select><button type="button" class="option-value-trigger package-status-trigger" data-package-status-trigger style="background:'+display.color+' !important">'+display.label+'</button><div class="option-menu package-status-menu">'+options.map(option=>'<div class="option-menu-row"><button type="button" class="option-choice" data-package-status-choice="'+option.value+'"><span class="option-color-chip" style="background:'+option.color+'">'+option.label+'</span></button></div>').join('')+'</div></div>';
}

function renderActivePackage(){
 const host=document.getElementById("activePackageCard");
 if(!host||!currentStudent)return;

 const pkg=getActivePackage();
 if(!pkg){
  host.innerHTML="";
  document.getElementById("profilePackageSize").value=currentStudent.packageSize==null?"":String(currentStudent.packageSize);
  document.getElementById("profilePackageSize").disabled=false;
  const packageTrigger=document.getElementById("profilePackageTrigger");if(packageTrigger)packageTrigger.disabled=false;
  renderPackageMenu();
  formatProfilePackagePrice(currentStudent.packagePrice);
  return;
 }
 const counts=packageCounts(pkg);
 const lessons=counts.lessons.slice().sort((a,b)=>compareDateValues(a.originalDate||a.date,b.originalDate||b.date));
 const transferStats=packageTransferStats(pkg,lessons);
 const price=pkg.price===null||pkg.price===""||pkg.price===undefined?"Не указана":Number(pkg.price).toLocaleString("ru-RU")+" руб.";
 const endDate=getPackageEndDate(pkg);
 const period=pkg.firstLessonDate?(formatDisplayDate(pkg.firstLessonDate)+(endDate?" — "+formatDisplayDate(endDate):"")):"Дата начала не указана";
 const dots=Array.from({length:Number(pkg.size)||0},(_,index)=>{
  const lesson=lessons[index];
  const status=lesson?lesson.status:"Не отмечено";
  const cls=status==="Проведено"?"done":status==="Сгорело"?"burned":status==="Перенесено"?"moved":"unmarked";
  return '<button type="button" class="package-lesson-dot '+cls+'" '+(lesson?'data-package-lesson="'+lesson.id+'"':'disabled')+' title="'+(lesson?status:"Занятие ещё не создано")+'">'+(index+1)+'</button>';
 }).join("");
 const dateList=lessons.length?'<div class="package-lesson-list">'+lessons.map((item,index)=>{
  const originalDate=item.originalDate||item.date;
  const moved=item.status==="Перенесено";
  const hasMovedDate=!!item.originalDate&&(item.date!==item.originalDate||item.start!==item.originalStart||item.end!==item.originalEnd);
  const selected=moved?"Перенести на":item.status==="Проведено"?"Проведено":item.status==="Сгорело"?"Сгорело":"Запланировано";
  const currentDate='<span class="package-lesson-moved-date" data-transfer-preview="'+item.id+'" '+(hasMovedDate?"":'hidden')+'>'+(hasMovedDate?formatDisplayDate(item.date):"")+'</span>';
  const transferControls='<div class="package-transfer-controls" data-transfer-controls="'+item.id+'" hidden><input type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-date-input aria-label="Новая дата занятия '+item.id+'" data-transfer-date-input="'+item.id+'" value="'+(moved?formatDateInput(item.date):"")+'"><select data-transfer-reason="'+item.id+'" aria-label="Причина переноса"><option value="">Выберите причину</option><option value="Перенос" '+(item.transferReason==="Перенос"?'selected':'')+'>Перенос</option><option value="Форс-мажор" '+(item.transferReason==="Форс-мажор"?'selected':'')+'>Форс-мажор</option></select><button type="button" class="package-transfer-confirm" aria-label="Подтвердить перенос" title="Подтвердить перенос" data-confirm-package-transfer="'+item.id+'">✓</button></div>';
  const statusClass=moved?"moved":selected==="Проведено"?"done":selected==="Сгорело"?"burned":"planned";
  return '<div class="package-lesson-row" data-package-row="'+item.id+'" data-package-index="'+(index+1)+'"><span class="package-lesson-number">'+(index+1)+'.</span><div class="package-lesson-date"><strong>'+formatDisplayDate(originalDate)+'</strong></div><div class="package-lesson-status">'+renderPackageStatusPicker(item,selected,statusClass)+currentDate+transferControls+'</div></div>';
 }).join("")+'</div>':'<span>Даты занятий пока не рассчитаны.</span>';
 host.innerHTML='<div class="active-package-heading"><div><h3>Действующий абонемент'+(pkg.number?" № "+pkg.number:"")+'</h3><div class="active-package-subtitle">'+period+'</div></div><div class="package-price">Стоимость · '+price+'</div></div><div class="package-contents package-size-'+Number(pkg.size)+'"><div class="package-lesson-grid">'+dots+'</div><div class="package-date-list">'+dateList+'</div></div><div class="package-stats"><div class="package-stat done"><strong>'+counts.done+'</strong>Проведено</div><div class="package-stat burned"><strong>'+counts.burned+'</strong>Сгорело</div><div class="package-stat remaining"><strong>'+counts.remaining+'</strong>Осталось</div><div class="package-stat"><strong>'+transferStats.ordinary+'</strong>Обычные переносы</div><div class="package-stat"><strong>'+transferStats.force+'</strong>Форс-мажор</div><div class="package-stat"><strong>'+transferStats.total+'</strong>Всего переносов</div></div>';
 renderProfilePackageOptions(pkg.size);
 document.getElementById("profilePackageSize").disabled=true;
 const packageTrigger=document.getElementById("profilePackageTrigger");if(packageTrigger)packageTrigger.disabled=false;
 formatProfilePackagePrice(pkg.price);
 host.querySelectorAll("[data-package-lesson]").forEach(button=>button.addEventListener("click",()=>document.dispatchEvent(new CustomEvent("open-student-lesson",{detail:{id:button.dataset.packageLesson}}))));
 host.querySelectorAll("[data-package-status-trigger]").forEach(trigger=>trigger.addEventListener("click",()=>{
  const picker=trigger.closest(".package-status-picker");
  host.querySelectorAll(".package-status-picker.open").forEach(item=>{if(item!==picker)item.classList.remove("open");});
  picker.classList.toggle("open");
 }));
 host.querySelectorAll("[data-package-status-choice]").forEach(choice=>choice.addEventListener("click",()=>{
  const picker=choice.closest(".package-status-picker");
  const select=picker?.querySelector("[data-package-status]");
  if(!select)return;
  select.value=choice.dataset.packageStatusChoice;
  const selectedOption=choice.querySelector(".option-color-chip");
  const trigger=picker.querySelector("[data-package-status-trigger]");
  if(trigger&&selectedOption){
   trigger.textContent=selectedOption.textContent;
   trigger.style.setProperty("background-color",selectedOption.style.backgroundColor,"important");
  }
  picker.classList.remove("open");
  select.dispatchEvent(new Event("change",{bubbles:true}));
 }));
 host.querySelectorAll("[data-package-status]").forEach(select=>select.addEventListener("change",()=>{
  const lesson=lessonRecords.find(item=>item.id===select.dataset.packageStatus);
  if(!lesson)return;
  const transferControls=host.querySelector('[data-transfer-controls="'+lesson.id+'"]');
  if(select.value==="Перенести на"){
   if(transferControls)transferControls.hidden=false;
   const datePreview=host.querySelector('[data-transfer-preview="'+lesson.id+'"]');
   if(datePreview)datePreview.hidden=true;
   return;
  }
  if(transferControls)transferControls.hidden=true;
  const status=select.value==="Запланировано"?"Не отмечено":select.value;
  if(status==="Сгорело"||status==="Проведено"||status==="Не отмечено")applyPackageLessonUpdate(currentStudent,lesson,{status});
  else renderActivePackage();
 }));
 host.querySelectorAll("[data-confirm-package-transfer]").forEach(button=>button.addEventListener("click",()=>{
  const lesson=lessonRecords.find(item=>item.id===button.dataset.confirmPackageTransfer);
  const input=host.querySelector('[data-transfer-date-input="'+button.dataset.confirmPackageTransfer+'"]');
  if(!lesson||!input)return;
  const targetDate=parseDateInput(input.value);
  const reason=host.querySelector('[data-transfer-reason="'+lesson.id+'"]')?.value||"";
  if(!targetDate){alert("Укажите дату переноса в формате ДД.ММ.ГГГГ.");return;}
  if(!["Перенос","Форс-мажор"].includes(reason)){alert("Выберите причину переноса.");return;}
  if(lesson.status==="Перенесено"&&targetDate===lesson.date){
   applyPackageLessonUpdate(currentStudent,lesson,{status:"Перенесено",date:targetDate,start:lesson.start,end:lesson.end,reason});
   return;
  }
  const endDate=getPackageEndDate(pkg);
  const afterExpiry=!!(endDate&&compareDateValues(targetDate,endDate)>0);
  if(afterExpiry&&!confirm("Разрешить провести только это занятие после окончания срока абонемента? Остальные неиспользованные занятия сгорят по окончании срока."))return;
  const plan=buildPackageTransferPlan(pkg,lesson,targetDate,"","",afterExpiry);
  if(!plan){alert("Нельзя перенести занятие: нет подходящей свободной даты по расписанию. Проверьте выбранную дату и конфликты.");return;}
  commitPackageTransfer(pkg,lesson,plan,targetDate,reason);
 }));
}
function resizeStudentNotes(){
 document.querySelectorAll("#student-card .student-notes").forEach(field=>{
  field.style.height="auto";
  field.style.height=Math.max(36,field.scrollHeight)+"px";
 });
}

function applyProfilePanelStates(){
 const states=currentStudent?.profilePanels||{};
 document.querySelectorAll("#student-card [data-profile-panel]").forEach(panel=>{
  const key=panel.dataset.profilePanel;
  const expanded=states[key]!==false;
  panel.classList.toggle("is-collapsed",!expanded);
  const button=panel.querySelector(".profile-panel-toggle");
  if(button){
   button.setAttribute("aria-expanded",String(expanded));
   button.setAttribute("aria-label",expanded?"Свернуть блок":"Развернуть блок");
  }
 });
 resizeStudentNotes();
}

function pauseDayCount(from,to){
 const start=parseLocalDate(from),end=parseLocalDate(to);
 if(!start||!end)return 0;
 return Math.round((Date.UTC(end.getFullYear(),end.getMonth(),end.getDate())-Date.UTC(start.getFullYear(),start.getMonth(),start.getDate()))/86400000);
}

function isValidPauseDate(value){
 if(!isValidDateValue(value))return false;
 const parsed=parseLocalDate(value);
 return !!parsed&&formatLocalDate(parsed)===value;
}

function changeStudentStatus(nextStatus){
 const previousStatus=currentStudent.status;
 const today=formatLocalDate(new Date());
 if(nextStatus==="На паузе"&&previousStatus!=="На паузе"){
  const start=promptDate("Укажите дату начала паузы.",today);
  if(start===null){document.getElementById("studentStatus").value=previousStatus;return}
  if(!isValidPauseDate(start)||compareDateValues(start,today)>0){alert("Укажите корректную дату начала паузы — не позднее сегодняшнего дня.");document.getElementById("studentStatus").value=previousStatus;return}
  const savedVersions=currentStudent.scheduleVersions||[];
  const effectiveVersion=savedVersions
   .filter(version=>compareDateValues(version.from,start)<=0)
   .sort((a,b)=>compareDateValues(a.from,b.from))
   .at(-1);
  let snapshot=(effectiveVersion?.schedule||[]).map(item=>({...item}));
  const versions=savedVersions
   .filter(version=>compareDateValues(version.from,start)<0)
   .map(version=>({from:version.from,schedule:(version.schedule||[]).map(item=>({...item}))}));
  if(!savedVersions.length&&currentStudent.schedule?.length){
   const firstDate=currentStudent.scheduleStartDate||currentStudent.historyStartDate||start;
   if(compareDateValues(firstDate,start)<0)snapshot=currentStudent.schedule.map(item=>({...item}));
   if(compareDateValues(firstDate,start)<0)versions.push({from:firstDate,schedule:snapshot.map(item=>({...item}))});
  }
  versions.push({from:start,schedule:[]});
  currentStudent.pauseScheduleSnapshot=snapshot;
  currentStudent.scheduleVersions=versions;
  currentStudent.pauseStartDate=start;
  currentStudent.status="На паузе";
  currentStudent.schedule=[];
  currentStudent.days=[];
  currentStudent.frequency=0;
  renderScheduleEditor([]);
  syncDayOptions([]);
  document.getElementById("profileFrequency").textContent="0";
  if(!saveAppData()){showStudent(currentStudent.id);return;}
  renderStudentGroups();
  refreshSchedule();
  return;
 }
 if(previousStatus==="На паузе"&&nextStatus!=="На паузе"){
  const start=currentStudent.pauseStartDate;
  const end=promptDate("Укажите дату окончания паузы.",today);
  if(end===null){document.getElementById("studentStatus").value=previousStatus;return}
  if(!isValidPauseDate(end)||!start||compareDateValues(end,start)<0||compareDateValues(end,today)>0){
   alert("Дата окончания должна быть корректной и не раньше даты начала паузы.");
   document.getElementById("studentStatus").value=previousStatus;
   return;
  }
  const restore=confirm("Восстановить прежнее расписание ученика? Если отказаться, можно будет составить новое вручную.");
  let firstLesson="";
  if(restore){
   firstLesson=promptDate("Укажите дату первого занятия после паузы.",today);
   if(firstLesson===null){document.getElementById("studentStatus").value=previousStatus;return}
   if(!isValidPauseDate(firstLesson)||compareDateValues(firstLesson,today)<0){
    alert("Укажите корректную дату первого занятия — не раньше сегодняшнего дня.");
    document.getElementById("studentStatus").value=previousStatus;
    return;
   }
  }
  const days=pauseDayCount(start,end);
  currentStudent.pausePeriods=currentStudent.pausePeriods||[];
  currentStudent.pausePeriods.push({from:start,to:end});
  if(days>0){
   materializeLegacyPackage();
   (currentStudent.packages||[]).filter(pkg=>pkg.status==="Активный"&&pkg.endDate).forEach(pkg=>{
    if(!pkg.baseEndDate)pkg.baseEndDate=pkg.endDate;
    pkg.pauseExtensionDays=(Number(pkg.pauseExtensionDays)||0)+days;
   });
   applyVacationExtensions();
  }
  currentStudent.pauseStartDate="";
  currentStudent.status=nextStatus;
  currentStudent.scheduleVersions=(currentStudent.scheduleVersions||[])
   .filter(version=>compareDateValues(version.from,today)<0)
   .map(version=>({from:version.from,schedule:(version.schedule||[]).map(item=>({...item}))}));
  currentStudent.scheduleVersions.push({from:today,schedule:[]});
  currentStudent.scheduleVersions.sort((a,b)=>compareDateValues(a.from,b.from));
  currentStudent.schedule=[];
  currentStudent.days=[];
  currentStudent.frequency=0;
  currentStudent.scheduleStartDate=restore?firstLesson:today;
  currentStudent.scheduleRestorePending=restore;
  if(restore){
   const snapshot=(currentStudent.pauseScheduleSnapshot||[]).map(item=>({...item}));
   renderScheduleEditor(snapshot);
   syncDayOptions(snapshot);
   document.getElementById("profileFrequency").textContent=String(snapshot.length);
   setProfileDateField("scheduleStartDate",firstLesson);
   alert("Прежнее расписание подготовлено. При необходимости измените дни и время, затем нажмите «Сохранить расписание».");
  }else{
   currentStudent.pauseScheduleSnapshot=[];
   renderScheduleEditor([]);
   syncDayOptions([]);
   document.getElementById("profileFrequency").textContent="0";
   setProfileDateField("scheduleStartDate",today);
  }
  if(!saveAppData()){showStudent(currentStudent.id);return;}
  document.getElementById("studentStatus").value=nextStatus;
  renderStudentGroups();
  refreshSchedule();
  return;
 }
 currentStudent.status=nextStatus;
 if(!saveAppData()){showStudent(currentStudent.id);return;}
 renderStudentGroups();
 refreshSchedule();
}

function renderStudentVacations(){
 const host=document.getElementById("studentVacationDates");
 if(!host)return;
 const periods=vacationPeriods.slice().sort((a,b)=>compareDateValues(a.from,b.from));
 host.innerHTML=periods.length?periods.map(item=>'<p>'+formatDisplayDate(item.from)+(item.from===item.to?"":" — "+formatDisplayDate(item.to))+'</p>').join(""):'<p class="muted">Даты отпуска не добавлены.</p>';
}

function renderStudentLessonDurations(){
 const select=document.getElementById("studentLessonDuration"),menu=document.getElementById("studentLessonDurationMenu"),trigger=document.getElementById("studentLessonDurationTrigger");
 if(!select||!menu||!trigger||!currentStudent)return;
 const enabled=(appSettings.enabledLessonDurations||[]).map(Number),selected=currentStudent.lessonDuration==null?"":String(currentStudent.lessonDuration);
 const values=[...new Set([...enabled,...(selected?[Number(selected)]:[])])].sort((a,b)=>a-b);
 select.innerHTML='<option value="">Выбрать</option>'+values.map(value=>'<option value="'+value+'"'+(String(value)===selected?' selected':'')+(!enabled.includes(value)?' disabled':'')+'>'+value+' минут</option>').join("");
 menu.innerHTML=values.map(value=>'<div class="option-menu-row"><button type="button" class="option-choice" data-student-duration-choice="'+value+'" '+(!enabled.includes(value)?'disabled':'')+'><span class="option-color-chip">'+value+' минут'+(!enabled.includes(value)?' (отключено)':'')+'</span></button></div>').join("");
 trigger.textContent=selected?selected+" минут":"Выбрать";
}

function showStudent(id){
 currentStudent=studentRecords.find(student=>student.id===id)||studentRecords[0];
 if(!currentStudent)return;
 renderStudentName();
 renderStudentLessonDurations();
 document.getElementById("studentStatus").value=currentStudent.status;
 syncStatusPicker();
 renderStatusMenu();
 const schedule=currentStudent.scheduleRestorePending?(currentStudent.pauseScheduleSnapshot||[]):(currentStudent.schedule||[]);
 syncDayOptions(schedule);
 renderScheduleEditor(schedule);
 document.getElementById("profileFrequency").textContent=String(schedule.length||currentStudent.frequency||0);
 renderProfilePackageOptions(getActivePackage()?.size??currentStudent.packageSize);
 formatProfilePackagePrice(getActivePackage()?.price??currentStudent.packagePrice);
 setProfileDateField("scheduleStartDate",currentStudent.scheduleStartDate||(currentStudent.scheduleVersions||[]).slice(-1)[0]?.from||"");
 setProfileDateField("historyStartDate",currentStudent.historyStartDate||"");
 document.getElementById("studentGoals").value=currentStudent.goals||"";
 document.getElementById("studentFeatures").value=currentStudent.features||"";
 document.getElementById("studentDiagnostics").value=currentStudent.diagnostics||"";
 document.getElementById("studentExperience").value=currentStudent.previousExperience||"";
 document.getElementById("student-card").dataset.studentId=currentStudent.id;
 renderStudentVacations();
 applyProfilePanelStates();
 renderActivePackage();
 navigateToPage("student-card");
 refreshSchedule();
}

function saveStudentNotes(){
 if(!currentStudent)return;
 currentStudent.goals=document.getElementById("studentGoals").value;
 currentStudent.features=document.getElementById("studentFeatures").value;
 currentStudent.diagnostics=document.getElementById("studentDiagnostics").value;
 currentStudent.previousExperience=document.getElementById("studentExperience").value;
 if(!saveAppData()){
  document.getElementById("studentGoals").value=currentStudent.goals||"";
  document.getElementById("studentFeatures").value=currentStudent.features||"";
  document.getElementById("studentDiagnostics").value=currentStudent.diagnostics||"";
  document.getElementById("studentExperience").value=currentStudent.previousExperience||"";
 }
}

function planActivePackageScheduleChange(schedule,effectiveDate){
 const pkg=getPackages(currentStudent).find(item=>item.status==="Активный");
 if(!pkg)return {pkg:null,updates:[]};
 const lessons=packageLessons(pkg)
  .filter(lesson=>lesson.originalDate&&compareDateValues(lesson.date,effectiveDate)>=0&&!["Проведено","Сгорело"].includes(lesson.status))
  .sort((a,b)=>compareDateValues(a.originalDate||a.date,b.originalDate||b.date));
 if(!lessons.length)return {pkg,updates:[]};
 const endDate=getPackageEndDate(pkg);
 const packageStartDate=pkg.firstLessonDate&&compareDateValues(effectiveDate,pkg.firstLessonDate)<0?pkg.firstLessonDate:effectiveDate;
 const cursor=parseLocalDate(packageStartDate);
 if(!cursor)return {error:"Не удалось рассчитать даты будущих занятий абонемента."};
 const updates=[];
 for(let guard=0;guard<740&&updates.length<lessons.length;guard++){
  const date=formatLocalDate(cursor);
  if(endDate&&compareDateValues(date,endDate)>0)break;
  const day=weekdays[(cursor.getDay()+6)%7];
  const slot=schedule.find(item=>item.day===day);
  if(slot&&!isVacationDate(date)&&!isStudentPausedOnDate(date)){
   updates.push({lesson:lessons[updates.length],date,start:slot.start,end:slot.end});
  }
  cursor.setDate(cursor.getDate()+1);
 }
 if(updates.length!==lessons.length){
  return {error:"Не удалось разместить все будущие занятия активного абонемента по новому расписанию до окончания срока действия. Расписание не сохранено."};
 }
 return {pkg,updates};
}

function saveStudentSchedule(){
 let schedule;
 try{schedule=readScheduleEditor(true)}catch(error){alert(error.message);return}
 if(schedule.length!==2&&schedule.length!==3){alert("В расписании должно быть 2 или 3 дня в неделю.");return}
 const previousSchedule=currentStudent.scheduleRestorePending?(currentStudent.pauseScheduleSnapshot||[]):(currentStudent.schedule||[]);
 const changed=!!currentStudent.scheduleRestorePending||JSON.stringify(schedule)!==JSON.stringify(previousSchedule);
 const today=formatLocalDate(new Date());
 const enteredDate=getProfileDateFieldValue("scheduleStartDate");
 if(enteredDate===null){alert("Введите дату начала расписания в формате ДД.ММ.ГГГГ.");return}
 // При восстановлении после паузы поле может отсутствовать: используем выбранную дату, сохранённую при подтверждении возобновления.
 let effectiveDate=enteredDate||currentStudent.scheduleStartDate||today;
 const futureLessons=lessonRecords.some(item=>item.studentId===currentStudent.id&&compareDateValues(item.date,today)>=0&&!["Проведено","Сгорело"].includes(item.status));
 if(changed&&futureLessons&&!currentStudent.scheduleRestorePending){
  const answer=promptDate("С какой даты применить новое расписание?",effectiveDate);
  if(answer===null)return;
  if(!isValidDateValue(answer)){alert("Введите дату в формате ДД.ММ.ГГГГ.");return}
  const parsed=parseLocalDate(answer);
  if(Number.isNaN(parsed.getTime())||formatLocalDate(parsed)!==answer){alert("Укажите существующую календарную дату.");return}
  effectiveDate=answer;
 }
 const versions=(currentStudent.scheduleVersions||[]).map(version=>({from:version.from,schedule:version.schedule}));
 if(!versions.length){
  let firstDate=getProfileDateFieldValue("historyStartDate");
  if(firstDate===null){alert("Введите дату заполнения истории в формате ДД.ММ.ГГГГ.");return}
  firstDate=firstDate||currentStudent.historyStartDate||currentStudent.scheduleStartDate||effectiveDate;
  if(changed&&compareDateValues(firstDate,effectiveDate)>=0){
   const answer=promptDate("С какой даты действовало прежнее расписание?",currentStudent.scheduleStartDate||today);
   if(answer===null)return;
   const parsed=parseLocalDate(answer);
   if(!isValidDateValue(answer)||!parsed||formatLocalDate(parsed)!==answer||compareDateValues(answer,effectiveDate)>=0){alert("Укажите корректную дату начала прежнего расписания, которая раньше даты нового расписания.");return}
   firstDate=answer;
  }
  versions.push({from:firstDate,schedule:previousSchedule});
 }
 let packagePlan={pkg:null,updates:[]};
 if(changed){
  versions.sort((a,b)=>compareDateValues(a.from,b.from));
  const latest=versions[versions.length-1];
  if(compareDateValues(effectiveDate,latest.from)<0){alert("Дата нового расписания не может быть раньше начала последней версии.");return}
  const deletedLessonIds=lessonRecords
   .filter(lesson=>lesson.studentId===currentStudent.id&&!lesson.packageId&&compareDateValues(lesson.date,effectiveDate)>=0&&!["Проведено","Сгорело"].includes(lesson.status))
   .map(lesson=>lesson.id);
  packagePlan=planActivePackageScheduleChange(schedule,effectiveDate);
  if(packagePlan.error){alert(packagePlan.error);return}
  const excludedLessonIds=[...deletedLessonIds,...packagePlan.updates.map(item=>item.lesson.id)];
  const conflict=findScheduleConflict(schedule,effectiveDate,excludedLessonIds);
  if(conflict){
   alert("Новое расписание не сохранено: обнаружен конфликт.\n\n"+conflict.studentName+" — "+formatDisplayDate(conflict.date)+", "+conflict.start+"–"+conflict.end+".\n\nПрежнее расписание и занятия не изменены.");
   return;
  }
  if(effectiveDate===latest.from)latest.schedule=schedule;
  else versions.push({from:effectiveDate,schedule});
  for(let i=lessonRecords.length-1;i>=0;i--){
   const lesson=lessonRecords[i];
   if(deletedLessonIds.includes(lesson.id))lessonRecords.splice(i,1);
  }
  if(packagePlan.pkg){
   packagePlan.pkg.schedule=schedule.map(item=>({...item}));
   packagePlan.updates.forEach(({lesson,date,start,end})=>{
    const previous={date:lesson.date,start:lesson.start,end:lesson.end};
    const relatedEvent=(packagePlan.pkg.transferEvents||[]).find(event=>event.lessonId===lesson.id||(event.affectedLessonIds||[]).includes(lesson.id));
    lesson.date=date;lesson.start=start;lesson.end=end;
    lesson.originalDate=date;lesson.originalStart=start;lesson.originalEnd=end;
    if(relatedEvent){
     if(!Array.isArray(relatedEvent.history))relatedEvent.history=[];
     relatedEvent.history.push({lessonId:lesson.id,fromDate:previous.date,toDate:date,fromStart:previous.start,toStart:start,reason:"Изменение расписания",type:"schedule-change",changedAt:today});
    }
    if(relatedEvent||lesson.status==="Перенесено"||lesson.transferEventId){
     if(!Array.isArray(lesson.transferHistory))lesson.transferHistory=[];
     lesson.transferHistory.push({fromDate:previous.date,toDate:date,fromStart:previous.start,toStart:start,status:"Расписание изменено",reason:"Изменение расписания",changedAt:today});
    }
   });
  }
 }
 versions.sort((a,b)=>compareDateValues(a.from,b.from));
 if(!currentStudent.historyStartDate&&versions.length)currentStudent.historyStartDate=versions[0].from;
 currentStudent.scheduleVersions=versions;
 currentStudent.schedule=schedule;
 currentStudent.days=schedule.map(item=>item.day);
 currentStudent.frequency=schedule.length;
 currentStudent.scheduleStartDate=versions[versions.length-1].from;
 currentStudent.scheduleRestorePending=false;
 currentStudent.pauseScheduleSnapshot=[];
 currentStudent.historyStartDate=getProfileDateFieldValue("historyStartDate")||currentStudent.historyStartDate||versions[0].from;
 if(!saveAppData()){showStudent(currentStudent.id);return;}
 syncDayOptions(schedule);
 renderScheduleEditor(schedule);
 document.getElementById("profileFrequency").textContent=String(schedule.length);
 setProfileDateField("scheduleStartDate",currentStudent.scheduleStartDate);
 setProfileDateField("historyStartDate",currentStudent.historyStartDate);
 renderStudentGroups();
 refreshSchedule();
 alert("Расписание сохранено.");
}
function fillStudentHistory(){
 const enteredFromDate=getProfileDateFieldValue("historyStartDate");
 if(enteredFromDate===null){alert("Введите дату в формате ДД.ММ.ГГГГ.");return}
 const fromDate=enteredFromDate||currentStudent.historyStartDate;
 if(!(currentStudent.scheduleVersions||[]).length){alert("Сначала сохраните дату начала действия расписания.");return}
 if(!fromDate){alert("Укажите дату, с которой заполнить историю занятий.");return}
 if(compareDateValues(fromDate,formatLocalDate(new Date()))>0){alert("Дата начала истории не может быть в будущем.");return}
 const firstVersion=currentStudent.scheduleVersions.slice().sort((a,b)=>compareDateValues(a.from,b.from))[0];
 if(compareDateValues(fromDate,firstVersion.from)<0){alert("Нельзя заполнить историю раньше начала сохранённой версии расписания.");return}
 const confirmed=confirm("Приложение рассчитает занятия по расписанию с "+formatDisplayDate(fromDate)+" по сегодня, пропустит даты отпуска и предложит отметить все найденные занятия как «Проведено». Продолжить?");
 if(!confirmed)return;
 const created=generatePastLessons(currentStudent,fromDate);
 if(!saveAppData()){refreshSchedule();return;}
 refreshSchedule();
 alert(created.length?"Добавлено занятий в историю: "+created.length+". Все они отмечены как «Проведено». Вы можете изменить статус каждого занятия в расписании.":"Новых занятий для истории не найдено.");
}

function addMinutesToTime(value,minutes){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)||!Number.isInteger(minutes)||minutes<=0)return "";
 const [hours,mins]=value.split(":").map(Number),total=hours*60+mins+minutes;
 if(total>=1440)return "";
 return String(Math.floor(total/60)).padStart(2,"0")+":"+String(total%60).padStart(2,"0");
}
function updatePackageEndTime(row){
 const start=row?.querySelector("[data-package-start]"),end=row?.querySelector("[data-package-end]");
 if(!start||!end)return;
 const duration=Number(currentStudent?.lessonDuration)||0;
 end.value=duration?addMinutesToTime(start.value,duration):"";
}
function renderPackageScheduleEditor(schedule){
 const host=document.getElementById("packageScheduleEditor"),duration=Number(currentStudent?.lessonDuration)||0;
 host.innerHTML=schedule.map(slot=>{
  const options=weekdays.map(day=>'<div class="option-menu-row"><button type="button" class="option-choice day-option-choice" data-package-day-choice="'+day+'" aria-pressed="'+(slot.day===day)+'"><span class="option-color-chip" style="background:'+optionColor("weekdays",day)+'">'+day+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет дня '+day+'" aria-expanded="false">•••</button>'+renderColorPalette("weekdays",day)+'</div>').join("");
  const day=slot.day||"",label=day||"Выбрать день",background=day?optionColor("weekdays",day):"var(--soft)",end=duration?addMinutesToTime(slot.start||"",duration):"";
  return '<div class="student-schedule-row package-schedule-row"><div class="multi-wrap student-days-wrap schedule-day-picker package-schedule-day-picker"><button type="button" class="multi-trigger schedule-day-trigger" data-package-day data-day="'+day+'" data-selected-day="'+day+'"><span class="selected-day-chip option-color-chip" style="background:'+background+'">'+label+'</span></button><div class="multi-menu student-days-menu schedule-day-menu">'+options+'</div></div><input type="text" inputmode="numeric" maxlength="5" data-time-input placeholder="ЧЧ:ММ" data-package-start value="'+(slot.start||'')+'" aria-label="Начало занятия"><span>–</span><input type="text" maxlength="5" data-time-input data-package-end value="'+end+'" aria-label="Окончание занятия" readonly></div>';
 }).join("");
 packageScheduleDraft=schedule.map(item=>({...item}));
}

function renderPackageBuilderSelects(){
 [["newPackageSize","packages"],["newPackageFrequency","frequency"]].forEach(([id,colorGroup])=>{
  const select=document.getElementById(id),menu=document.getElementById(id+"Menu"),trigger=document.getElementById(id+"Trigger");
  if(!select||!menu||!trigger)return;
  menu.innerHTML=[...select.options].filter(option=>option.value!=="").map(option=>{
   const background=optionColor(colorGroup,option.value);
   return '<div class="option-menu-row"><button type="button" class="option-choice" data-builder-select-choice="'+id+'" data-value="'+option.value+'"><span class="option-color-chip" style="background:'+background+'">'+option.textContent+'</span></button><button type="button" class="option-color-control" data-open-color-palette aria-label="Изменить цвет варианта '+option.textContent+'" aria-expanded="false">•••</button>'+renderColorPalette(colorGroup,option.value)+'</div>';
  }).join("");
  const selected=[...select.options].find(option=>option.value===select.value&&option.value!=="");
  trigger.textContent=selected?.textContent||"";
  trigger.style.setProperty("background",selected?optionColor(colorGroup,select.value):"transparent","important");
 });
}

function readPackageScheduleDraft(){
 return [...document.querySelectorAll("#packageScheduleEditor .package-schedule-row")].map(row=>({
  day:row.querySelector("[data-package-day]")?.dataset.day||"",
  start:row.querySelector("[data-package-start]")?.value||"",
  end:row.querySelector("[data-package-end]")?.value||""
 }));
}

function readPackageSchedule(){
 const rows=[...document.querySelectorAll("#packageScheduleEditor .package-schedule-row")],duration=Number(currentStudent?.lessonDuration)||0;
 const schedule=rows.map(row=>{const start=row.querySelector("[data-package-start]").value;return {day:row.querySelector("[data-package-day]").dataset.day,start,end:duration?addMinutesToTime(start,duration):""};});
 if(schedule.length!==2&&schedule.length!==3)throw new Error("Выберите 2 или 3 дня занятий в неделю.");
 if(schedule.some(item=>!item.day))throw new Error("Выберите день недели для каждой строки расписания.");
 if(new Set(schedule.map(item=>item.day)).size!==schedule.length)throw new Error("Дни недели не должны повторяться.");
 if(schedule.some(item=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.start)||(duration&&!item.end)||(item.end&&item.start>=item.end)))throw new Error("Введите корректное время начала занятия.");
 return schedule.sort((a,b)=>weekdays.indexOf(a.day)-weekdays.indexOf(b.day));
}

function makePackageDates(firstDate,schedule,count,duration){
 const start=parseLocalDate(firstDate);
 if(Number.isNaN(start.getTime())||formatLocalDate(start)!==firstDate)throw new Error("Укажите корректную дату первого занятия.");
 if(!Number.isInteger(duration)||duration<1)throw new Error("Укажите срок действия абонемента в целых днях.");
 const baseEnd=new Date(start);baseEnd.setDate(baseEnd.getDate()+duration-1);
 const baseEndDate=formatLocalDate(baseEnd);
 let vacationDays=0;
 for(let cursor=new Date(start);cursor<=baseEnd;cursor.setDate(cursor.getDate()+1))if(isVacationDate(formatLocalDate(cursor)))vacationDays++;
 const end=new Date(baseEnd);end.setDate(end.getDate()+vacationDays);
 const endDate=formatLocalDate(end);
 const dayLabels=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
 if(!schedule.some(item=>item.day===dayLabels[start.getDay()]))throw new Error("Дата первого занятия должна совпадать с одним из выбранных дней недели.");
 const dates=[];let conflictSkipped=false;const cursor=new Date(start);
 for(let guard=0;dates.length<count&&cursor<=end&&guard<730;guard++,cursor.setDate(cursor.getDate()+1)){
  const date=formatLocalDate(cursor),slot=schedule.find(item=>item.day===dayLabels[cursor.getDay()]);
  if(!slot||isVacationDate(date)||isStudentPausedOnDate(date))continue;
  if(hasScheduleConflict({id:"package-calculation-probe",studentId:currentStudent.id,originalDate:date},date,slot.start,slot.end,{ignoreStudentScheduleId:currentStudent.id})){conflictSkipped=true;continue;}
  dates.push({date,start:slot.start,end:slot.end});
 }
 if(dates.length!==count){
  const reason=conflictSkipped?" из-за отпусков, пауз или конфликтов времени":" по выбранным дням недели";
  throw new Error("Не удалось разместить все "+count+" занятий в пределах срока действия"+reason+". Измените срок или расписание. Изменения не сохранены.");
 }
 return {dates,baseEndDate,endDate};
}
function renderPackagePreview(){
 const host=document.getElementById("packagePreview");
 if(!calculatedPackageDates.length||(appSettings.durationLimitEnabled!==false&&!calculatedPackageEndDate)){host.innerHTML="";return}
 const expiry=appSettings.durationLimitEnabled===false?"Срок действия не ограничен":'Последний день действия: '+formatDisplayDate(calculatedPackageEndDate);
 host.innerHTML='<strong>'+expiry+'</strong><p class="muted">Рассчитанные занятия</p><ol class="package-preview-list">'+calculatedPackageDates.map(item=>'<li>'+formatDisplayDate(item.date)+' · '+item.start+'–'+item.end+'</li>').join("")+'</ol>';
 document.getElementById("saveNewPackage").disabled=false;
}

function renderPackageHistory(){
 const host=document.getElementById("packageHistoryList");
 const packages=getPackages(currentStudent);
 host.innerHTML=packages.slice().sort((a,b)=>(b.number||0)-(a.number||0)).map(pkg=>{
  if(pkg.periodOnly){
   return '<div class="package-history-row historical-package-row"><div><strong>Исторический абонемент</strong><p>'+formatDisplayDate(pkg.firstLessonDate)+' — '+(pkg.endDate?formatDisplayDate(pkg.endDate):"дата окончания не указана")+'</p></div></div>';
  }
  const counts=packageCounts(pkg);
  if(pkg.historical){
   const burnedDates=(pkg.burnedDates||[]).map((date,index)=>'<div class="historical-date-row"><input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-burn-date="'+pkg.id+'" data-index="'+index+'" value="'+formatDateInput(date)+'"><button class="btn" type="button" data-hist-delete-burn="'+pkg.id+'" data-index="'+index+'">Удалить</button></div>').join("");
   const transferDates=(pkg.transferRecords||[]).map((item,index)=>'<div class="historical-date-row"><label>Первоначальная<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-transfer-original="'+pkg.id+'" data-index="'+index+'" value="'+formatDateInput(item.originalDate)+'"></label><label>Фактическая<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-transfer-actual="'+pkg.id+'" data-index="'+index+'" value="'+formatDateInput(item.actualDate)+'"></label><button class="btn" type="button" data-hist-delete-transfer="'+pkg.id+'" data-index="'+index+'">Удалить</button></div>').join("");
   const remaining=(pkg.remainingLessons||[]).map((item,index)=>{
    const status=item.status||"Осталось";
    const transfer=status==="Перенести на";
    return '<div class="historical-remaining-row" data-historical-remaining="'+pkg.id+'" data-index="'+index+'"><span>Занятие '+(index+1)+'</span><select data-hist-remaining-status="'+pkg.id+'" data-index="'+index+'"><option value="Осталось" '+(status==="Осталось"?"selected":"")+'>Осталось</option><option value="Проведено" '+(status==="Проведено"?"selected":"")+'>Проведено</option><option value="Сгорело" '+(status==="Сгорело"?"selected":"")+'>Сгорело</option><option value="Перенести на" '+(transfer?"selected":"")+'>Перенести на</option></select><div class="historical-transfer-fields" '+(transfer?"":"hidden")+'><label>Дата<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-remaining-date="'+pkg.id+'" data-index="'+index+'" value="'+formatDateInput(item.date||"")+'"></label><label>Начало<input type="time" data-hist-remaining-start="'+pkg.id+'" data-index="'+index+'" value="'+(item.start||"")+'"></label><label>Окончание<input type="time" data-hist-remaining-end="'+pkg.id+'" data-index="'+index+'" value="'+(item.end||"")+'"></label><button class="btn" type="button" data-hist-save-transfer="'+pkg.id+'" data-index="'+index+'">Сохранить</button></div></div>';
   }).join("");
   return '<div class="package-history-row historical-package-row"><div><strong>Исторический абонемент · '+pkg.size+' занятий</strong><p>Исторический · Проведено: '+counts.done+' · Сгорело: '+counts.burned+' · Осталось: '+counts.remaining+'</p><p>'+formatDisplayDate(pkg.firstLessonDate)+' — '+formatDisplayDate(pkg.endDate)+' · Стоимость: '+Number(pkg.price).toLocaleString("ru-RU")+' руб. · Переносов: '+counts.transferred+'</p><details><summary>Подробности и оставшиеся занятия</summary><div class="historical-details"><strong>Сгоревшие даты</strong>'+burnedDates+'<button class="btn" type="button" data-hist-add-burn="'+pkg.id+'">Добавить дату сгорания</button><strong>Перенесённые занятия</strong>'+transferDates+'<button class="btn" type="button" data-hist-add-transfer="'+pkg.id+'">Добавить перенос</button><strong>Оставшиеся занятия</strong>'+remaining+'</div></details></div></div>';
  }
  const pendingOrder=packages.filter(item=>item.status==="Ожидает активации").sort((a,b)=>(Number(a.number)||0)-(Number(b.number)||0));
  const activeForActivation=getActivePackage();
  const canActivate=pkg.status==="Ожидает активации"&&pendingOrder[0]?.id===pkg.id&&(!activeForActivation||packageCounts(activeForActivation).used>=Number(activeForActivation.size));
  const action=canActivate?'<button class="btn primary" type="button" data-activate-package="'+pkg.id+'">Активировать</button>':"";
  const durationDays=Number.isInteger(Number(pkg.durationDays))&&Number(pkg.durationDays)>0?Number(pkg.durationDays):40;
  const needsDurationDecision=pkg.status==="Ожидает активации"&&appSettings.durationLimitEnabled!==false&&durationDays!==Number(appSettings.packageDurationDays||40)&&Number(pkg.durationChangeDecisionFor)!==Number(appSettings.packageDurationDays||40);
  const durationDecision=needsDurationDecision?'<div class="package-duration-decision"><p>Стандартный срок изменён: для этого абонемента указано '+durationDays+' дней, новый стандарт — '+Number(appSettings.packageDurationDays||40)+' дней.</p><button class="btn primary" type="button" data-accept-duration-change="'+pkg.id+'">Применить '+Number(appSettings.packageDurationDays||40)+' дней</button> <button class="btn" type="button" data-reject-duration-change="'+pkg.id+'">Оставить '+durationDays+' дней</button></div>':"";
  return '<div class="package-history-row"><div><strong>'+(pkg.number?"Абонемент № "+pkg.number:"Действующий абонемент")+' · '+pkg.size+' занятий</strong><p>'+pkg.status+' · Проведено: '+counts.done+' · Сгорело: '+counts.burned+' · Осталось: '+counts.remaining+'</p><p>Первое занятие: '+(pkg.firstLessonDate?formatDisplayDate(pkg.firstLessonDate):"не указано")+' · Стоимость: '+(pkg.price===null||pkg.price===undefined?"не указана":Number(pkg.price).toLocaleString("ru-RU")+" руб.")+'</p>'+durationDecision+'</div>'+action+'</div>';
 }).join("");
 bindHistoricalPackageEvents();
 host.querySelectorAll("[data-activate-package]").forEach(button=>button.addEventListener("click",()=>activatePackage(button.dataset.activatePackage)));
 host.querySelectorAll("[data-accept-duration-change],[data-reject-duration-change]").forEach(button=>button.addEventListener("click",()=>{
  const pkg=packages.find(item=>item.id===(button.dataset.acceptDurationChange||button.dataset.rejectDurationChange));
  if(!pkg||pkg.status!=="Ожидает активации")return;
  const newDuration=Number(appSettings.packageDurationDays)||40;
  if(button.hasAttribute("data-accept-duration-change"))pkg.durationDays=newDuration;
  pkg.durationChangeDecisionFor=newDuration;
  if(!saveAppData())return;
  renderPackageHistory();
 }));
}

function addHistoricalDateRow(kind,values={}){
 const host=document.getElementById(kind==="burn"?"histBurnedDates":"histTransferDates");
 const row=document.createElement("div");
 row.className="historical-date-row";
 if(kind==="burn"){
  row.innerHTML='<label>Дата сгорания<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-new-burn value="'+formatDateInput(values.date||"")+'"></label><button class="btn" type="button" data-hist-remove-new>Удалить</button>';
 }else{
  row.innerHTML='<label>Первоначальная дата<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-new-original value="'+formatDateInput(values.originalDate||"")+'"></label><label>Фактическая дата<input type="text" data-date-input inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" data-hist-new-actual value="'+formatDateInput(values.actualDate||"")+'"></label><button class="btn" type="button" data-hist-remove-new>Удалить</button>';
 }
 row.querySelector("[data-hist-remove-new]").addEventListener("click",()=>{row.remove();syncHistoricalCountFields()});
 host.appendChild(row);
 syncHistoricalCountFields();
}

function syncHistoricalCountFields(){
 const burnedDates=document.querySelectorAll("#histBurnedDates [data-hist-new-burn]");
 const transferDates=document.querySelectorAll("#histTransferDates [data-hist-new-original]");
 const burnedCount=document.getElementById("histBurnedCount");
 const transferredCount=document.getElementById("histTransferredCount");
 burnedCount.disabled=burnedDates.length>0;
 transferredCount.disabled=transferDates.length>0;
 if(burnedDates.length)burnedCount.value="";
 if(transferDates.length)transferredCount.value="";
}

function savePeriodOnlyHistoricalPackage(){
 if(!isHistoricalPackagePeriod()||appSettings.historyPackageMode==="detailed"){alert("Укажите полностью прошедший период и проверьте режим истории в настройках.");return}
 const firstDate=parsePackageDateInput(document.getElementById("histFirstDate").value);
 const lastDate=parseDateInput(document.getElementById("histLastDate").value);
 const paymentDate=parseDateInput(document.getElementById("packagePaymentDate").value);
 if(!paymentDate){alert("Укажите дату оплаты абонемента.");document.getElementById("packagePaymentDate").focus();return}
 const pkg={id:"historical-period-"+currentStudent.id+"-"+Date.now(),historical:true,periodOnly:true,status:"Завершён",firstLessonDate:firstDate,endDate:lastDate,paymentDate};
 currentStudent.packages=currentStudent.packages||[];
 currentStudent.packages.push(pkg);
 if(!saveAppData())return;
 pendingActivationId=null;packageBuilderMode="active";document.getElementById("newPackageSize").disabled=false;const sizeTrigger=document.getElementById("newPackageSizeTrigger");if(sizeTrigger)sizeTrigger.disabled=false;
 document.getElementById("packageBuilder").classList.remove("open");
 renderPackageHistory();
 alert("Исторический абонемент добавлен.");
}

function saveHistoricalPackage(){
 if(!isHistoricalPackagePeriod()||appSettings.historyPackageMode!=="detailed"){alert("Подробное заполнение доступно только для исторического периода при выбранном подробном режиме.");return}
 const firstDate=parsePackageDateInput(document.getElementById("histFirstDate").value);
 const lastDate=parseDateInput(document.getElementById("histLastDate").value);
 const size=Number(document.getElementById("histSize").value);
 const priceValue=document.getElementById("histPrice").value;
 const paymentDate=parseDateInput(document.getElementById("packagePaymentDate").value);
 const completed=Number(document.getElementById("histCompleted").value);
 const burnedRows=[...document.querySelectorAll("#histBurnedDates [data-hist-new-burn]")];
 const transferRows=[...document.querySelectorAll("#histTransferDates .historical-date-row")];
 const burnedDates=burnedRows.map(input=>parseDateInput(input.value));
 const transferRecords=transferRows.map(row=>({originalDate:parseDateInput(row.querySelector("[data-hist-new-original]").value),actualDate:parseDateInput(row.querySelector("[data-hist-new-actual]").value)}));
 const validDate=value=>isValidDateValue(value)&&formatLocalDate(parseLocalDate(value))===value;
 const burnedCount=burnedDates.length?burnedDates.length:(document.getElementById("histBurnedCount").value===""?0:Number(document.getElementById("histBurnedCount").value));
 const transferredCount=transferRecords.length?transferRecords.length:(document.getElementById("histTransferredCount").value===""?0:Number(document.getElementById("histTransferredCount").value));
 if(!validDate(firstDate)||!validDate(lastDate)||compareDateValues(firstDate,lastDate)>0){alert("Укажите корректные даты первого и последнего занятия.");return}
 if(!validDate(paymentDate)){alert("Укажите корректную дату оплаты абонемента.");document.getElementById("packagePaymentDate").focus();return}
 if(!Number.isInteger(size)||size<1){alert("Укажите общее количество занятий — целое число больше нуля.");return}
 if(priceValue===""||!Number.isFinite(Number(priceValue))||Number(priceValue)<0){alert("Укажите стоимость исторического абонемента.");return}
 if(!Number.isInteger(completed)||completed<0||!Number.isInteger(burnedCount)||burnedCount<0||!Number.isInteger(transferredCount)||transferredCount<0){alert("Количество занятий должно быть целым неотрицательным числом.");return}
 if(transferredCount>completed){alert("Количество перенесённых занятий не может превышать количество проведённых: переносы входят в проведённые.");return}
 if(completed+burnedCount>size){alert("Проведённые и сгоревшие занятия не могут превышать общее количество занятий.");return}
 if(burnedDates.some(date=>!validDate(date))||transferRecords.some(item=>!validDate(item.originalDate)||!validDate(item.actualDate))){alert("Заполните все даты или удалите незаполненные строки.");return}
 if(new Set(burnedDates).size!==burnedDates.length){alert("Дата сгоревшего занятия не должна повторяться.");return}
 if(new Set(transferRecords.map(item=>item.originalDate)).size!==transferRecords.length){alert("Первоначальная дата перенесённого занятия не должна повторяться.");return}
 const remainingCount=size-completed-burnedCount;
 const pkg={
  id:"historical-"+currentStudent.id+"-"+Date.now(),historical:true,status:"Исторический",
  firstLessonDate:firstDate,endDate:lastDate,paymentDate,size,price:Number(priceValue),completedCount:completed,
  burnedCount:burnedDates.length?null:burnedCount,burnedDates,
  transferredCount:transferRecords.length?null:transferredCount,transferRecords,
  remainingLessons:Array.from({length:remainingCount},(_,index)=>({id:"historical-remaining-"+index,status:"Осталось"}))
 };
 currentStudent.packages=currentStudent.packages||[];
 currentStudent.packages.push(pkg);
 if(!saveAppData())return;
 document.getElementById("packageBuilder").classList.remove("open");
 renderPackageHistory();
 alert("Исторический абонемент добавлен.");
}

function syncHistoricalRemainingLessons(pkg){
 const baseBurned=pkg.burnedDates?.length?pkg.burnedDates.length:Number(pkg.burnedCount)||0;
 const target=Math.max(0,Number(pkg.size)-Number(pkg.completedCount)-baseBurned);
 pkg.remainingLessons=Array.isArray(pkg.remainingLessons)?pkg.remainingLessons:[];
 while(pkg.remainingLessons.length>target){
  const index=pkg.remainingLessons.findLastIndex(item=>!item.status||item.status==="Осталось");
  if(index<0)return false;
  pkg.remainingLessons.splice(index,1);
 }
 while(pkg.remainingLessons.length<target){
  const index=pkg.remainingLessons.length;
  pkg.remainingLessons.push({id:"historical-remaining-"+pkg.id+"-"+index+"-"+Date.now(),status:"Осталось"});
 }
 return true;
}

function updateHistoricalPackage(pkgId,mutate){
 const pkg=(currentStudent.packages||[]).find(item=>item.id===pkgId&&item.historical);
 if(!pkg)return false;
 const before=JSON.stringify(pkg);
 mutate(pkg);
 if(!syncHistoricalRemainingLessons(pkg)){
  Object.assign(pkg,JSON.parse(before));
  alert("Нельзя уменьшить остаток: сначала измените статус одного из оставшихся занятий обратно на «Осталось».");
  return false;
 }
 const counts=packageCounts(pkg);
 const validDate=value=>isValidDateValue(value)&&formatLocalDate(parseLocalDate(value))===value;
 const burnedDates=pkg.burnedDates||[];
 const transfers=pkg.transferRecords||[];
 const datesValid=burnedDates.every(validDate)&&transfers.every(item=>validDate(item.originalDate)&&validDate(item.actualDate));
 const uniqueBurned=new Set(burnedDates).size===burnedDates.length;
 const uniqueTransfers=new Set(transfers.map(item=>item.originalDate)).size===transfers.length;
 if(counts.done+counts.burned>Number(pkg.size)||counts.transferred>counts.done||!datesValid||!uniqueBurned||!uniqueTransfers){
  Object.assign(pkg,JSON.parse(before));
  alert(counts.done+counts.burned>Number(pkg.size)?"Проведённые и сгоревшие занятия не могут превышать общее количество занятий.":counts.transferred>counts.done?"Количество перенесённых занятий не может превышать количество проведённых: переносы входят в проведённые.":"Проверьте даты: они должны быть заполнены, корректны и не повторяться.");
  return false;
 }
 if(!saveAppData())return false;
 renderPackageHistory();
 return true;
}

function bindHistoricalPackageEvents(){
 const host=document.getElementById("packageHistoryList");
 host.querySelectorAll("[data-hist-add-burn]").forEach(button=>button.addEventListener("click",()=>{
  const pkg=(currentStudent.packages||[]).find(item=>item.id===button.dataset.histAddBurn);
  if(!pkg)return;
  if(!pkg.burnedDates?.length&&Number(pkg.burnedCount)>0){alert("Для этого абонемента сгоревшие занятия сохранены общим количеством. Нельзя смешивать количество без дат и отдельные даты.");return}
  const date=promptDate("Укажите дату сгоревшего занятия.",formatLocalDate(new Date()));
  if(date===null)return;
  updateHistoricalPackage(button.dataset.histAddBurn,pkg=>{pkg.burnedDates=pkg.burnedDates||[];pkg.burnedCount=null;pkg.burnedDates.push(date);});
 }));
 host.querySelectorAll("[data-hist-add-transfer]").forEach(button=>button.addEventListener("click",()=>{
  const pkg=(currentStudent.packages||[]).find(item=>item.id===button.dataset.histAddTransfer);
  if(!pkg)return;
  const originalDate=promptDate("Укажите первоначальную дату занятия.",formatLocalDate(new Date()));
  if(originalDate===null)return;
  const actualDate=promptDate("Укажите дату фактического проведения.",formatLocalDate(new Date()));
  if(actualDate===null)return;
  updateHistoricalPackage(button.dataset.histAddTransfer,pkg=>{pkg.transferRecords=pkg.transferRecords||[];pkg.transferRecords.push({originalDate,actualDate,additional:true});});
 }));
 host.querySelectorAll("[data-hist-delete-burn]").forEach(button=>button.addEventListener("click",()=>updateHistoricalPackage(button.dataset.histDeleteBurn,pkg=>{pkg.burnedDates.splice(Number(button.dataset.index),1);})));
 host.querySelectorAll("[data-hist-delete-transfer]").forEach(button=>button.addEventListener("click",()=>updateHistoricalPackage(button.dataset.histDeleteTransfer,pkg=>{pkg.transferRecords.splice(Number(button.dataset.index),1);})));
 host.querySelectorAll("[data-hist-burn-date]").forEach(input=>input.addEventListener("change",()=>updateHistoricalPackage(input.dataset.histBurnDate,pkg=>{pkg.burnedDates[Number(input.dataset.index)]=parseDateInput(input.value);})));
 host.querySelectorAll("[data-hist-transfer-original],[data-hist-transfer-actual]").forEach(input=>input.addEventListener("change",()=>updateHistoricalPackage(input.dataset.histTransferOriginal||input.dataset.histTransferActual,pkg=>{const row=pkg.transferRecords[Number(input.dataset.index)];if(input.dataset.histTransferOriginal)row.originalDate=parseDateInput(input.value);else row.actualDate=parseDateInput(input.value);})));
 host.querySelectorAll("[data-hist-remaining-status]").forEach(select=>select.addEventListener("change",()=>updateHistoricalPackage(select.dataset.histRemainingStatus,pkg=>{pkg.remainingLessons[Number(select.dataset.index)].status=select.value;})));
 host.querySelectorAll("[data-hist-save-transfer]").forEach(button=>button.addEventListener("click",()=>{
  const id=button.dataset.histSaveTransfer,index=Number(button.dataset.index);
  const row=host.querySelector('[data-historical-remaining="'+id+'"][data-index="'+index+'"]');
  if(!row)return;
  const date=parseDateInput(row.querySelector("[data-hist-remaining-date]").value),start=row.querySelector("[data-hist-remaining-start]").value,end=row.querySelector("[data-hist-remaining-end]").value;
  if(!date||!start||!end||start>=end){alert("Укажите корректные дату и время переноса.");return}
  updateHistoricalPackage(id,pkg=>{const item=pkg.remainingLessons[index];item.date=date;item.start=start;item.end=end;if(item.status==="Перенести на")item.transferCounted=true;});
 }));
}

function materializeLegacyPackage(){
 if(Array.isArray(currentStudent.packages))return;
 const legacy=getPackages(currentStudent)[0];
 currentStudent.packages=[{...legacy,legacy:false}];
 lessonRecords.filter(item=>item.studentId===currentStudent.id&&!item.packageId).forEach(item=>item.packageId=legacy.id);
}

function applyPackageScheduleVersion(pkg){
 if(!pkg.schedule?.length||!pkg.firstLessonDate)return;
 const versions=(currentStudent.scheduleVersions||[])
  .filter(version=>compareDateValues(version.from,pkg.firstLessonDate)<0)
  .map(version=>({from:version.from,schedule:(version.schedule||[]).map(item=>({...item}))}));
 versions.push({from:pkg.firstLessonDate,schedule:pkg.schedule.map(item=>({...item}))});
 currentStudent.scheduleVersions=versions.sort((a,b)=>compareDateValues(a.from,b.from));
 currentStudent.schedule=pkg.schedule.map(item=>({...item}));
 currentStudent.days=currentStudent.schedule.map(item=>item.day);
 currentStudent.frequency=currentStudent.schedule.length;
 currentStudent.scheduleStartDate=pkg.firstLessonDate;
}

function activatePackage(id){
 const pkg=(currentStudent.packages||[]).find(item=>item.id===id);
 if(!pkg||pkg.status!=="Ожидает активации")return;
 const pending=(currentStudent.packages||[]).filter(item=>item.status==="Ожидает активации").sort((a,b)=>(Number(a.number)||0)-(Number(b.number)||0));
 if(pending[0]?.id!==id){alert("Сначала нужно активировать предыдущий ожидающий абонемент.");return;}
 const active=getActivePackage();
 if(active&&active.id!==pkg.id&&packageCounts(active).used<Number(active.size)){alert("Сначала нужно завершить действующий абонемент, включая разрешённые занятия после срока.");return;}
 const historyModal=document.getElementById("packageHistoryModal");if(historyModal){historyModal.classList.remove("open");historyModal.setAttribute("aria-hidden","true");}
 openPackageBuilder(pkg);
}

function promptDate(message,defaultValue){
 const answer=prompt(message+" Введите дату в формате ДД.ММ.ГГГГ.",formatDateInput(defaultValue));
 if(answer===null)return null;
 const parsed=parseDateInput(answer);
 if(!parsed)alert("Введите существующую дату в формате ДД.ММ.ГГГГ.");
 return parsed||null;
}

function parsePackageDateInput(value){
 return parseDateInput(value);
}

function isHistoricalPackagePeriod(){
 const first=parsePackageDateInput(document.getElementById("histFirstDate").value);
 const last=parseDateInput(document.getElementById("histLastDate").value);
 const today=formatLocalDate(new Date());
 return isValidDateValue(first)&&isValidDateValue(last)&&compareDateValues(first,last)<=0&&compareDateValues(first,today)<0&&compareDateValues(last,today)<0;
}

function updatePackageBuilderMode(){
 const historical=isHistoricalPackagePeriod();
 const detailed=historical&&appSettings.historyPackageMode==="detailed";
 const regular=document.getElementById("regularPackageFields");
 const details=document.getElementById("historicalDetailedFields");
 const dateOnly=document.getElementById("periodOnlySaveWrap");
 const historicalEndField=document.getElementById("historicalEndDateField");
 const regularPeriodFields=document.getElementById("regularPackagePeriodFields");
 const regularTitle=document.getElementById("regularPackageTitle");
 const historicalEndInput=document.getElementById("histLastDate");
 const firstDate=parsePackageDateInput(document.getElementById("histFirstDate")?.value||"");
 const isPastStart=!!firstDate&&compareDateValues(firstDate,formatLocalDate(new Date()))<0;
 if(regular)regular.hidden=historical;
 if(regularPeriodFields)regularPeriodFields.hidden=historical;
 if(regularTitle)regularTitle.hidden=historical;
 if(details)details.hidden=!detailed;
 if(dateOnly)dateOnly.hidden=!(historical&&appSettings.historyPackageMode!=="detailed");
 if(historicalEndField)historicalEndField.hidden=!(historical||isPastStart);
 if(historicalEndInput)historicalEndInput.required=historical;
 const detailButton=document.getElementById("saveHistoricalPackage");
 if(detailButton)detailButton.hidden=!detailed;
 document.querySelectorAll("#historicalDetailedFields input,#historicalDetailedFields button").forEach(field=>{field.disabled=!detailed;});
 return historical;
}

function openPackageBuilder(activationPkg=null){
 document.getElementById("newPackageSize").disabled=false;const initialSizeTrigger=document.getElementById("newPackageSizeTrigger");if(initialSizeTrigger)initialSizeTrigger.disabled=false;
 pendingActivationId=activationPkg?.id||null;
 packageBuilderMode=activationPkg?"activation":((getActivePackage()||(currentStudent.packages||[]).some(item=>item.status==="Ожидает активации"))?"pending":"active");
 const packages=getPackages(currentStudent);
 document.getElementById("nextPackageNumber").textContent=String(Math.max(0,...packages.map(item=>Number(item.number)||0))+1);
 document.getElementById("newPackagePrice").value=activationPkg?.price??"";
 document.getElementById("packagePaymentDate").value=activationPkg?.paymentDate||"";
 document.getElementById("newPackageDuration").value=String(activationPkg?.durationDays??appSettings.packageDurationDays??40);
 document.getElementById("newPackageFirstDate").value="";
 document.getElementById("histFirstDate").value="";
 document.getElementById("histLastDate").value="";
 document.getElementById("histSize").value="8";
 document.getElementById("histPrice").value="";
 document.getElementById("histCompleted").value="0";
 document.getElementById("histBurnedCount").value="";
 document.getElementById("histTransferredCount").value="";
 document.getElementById("histBurnedDates").innerHTML="";
 document.getElementById("histTransferDates").innerHTML="";
 syncHistoricalCountFields();
 renderPackageSelect("newPackageSize",activationPkg?.size??currentStudent.packageSize??null);
 if(activationPkg)document.getElementById("newPackageSize").value=String(activationPkg.size);
 document.getElementById("newPackageSize").disabled=!!activationPkg;
 const packageSizeTrigger=document.getElementById("newPackageSizeTrigger");if(packageSizeTrigger)packageSizeTrigger.disabled=!!activationPkg;
 document.getElementById("packageLessonDuration").value=currentStudent.lessonDuration?currentStudent.lessonDuration+" минут":"";
 const visibleSchedule=[...document.querySelectorAll("#studentScheduleEditor .student-schedule-row")].map(row=>({
  day:row.querySelector(".selected-day-chip")?.dataset.selectedDay||row.querySelector("[data-schedule-day-trigger]")?.dataset.selectedDay||"",
  start:row.querySelector("[data-schedule-start]")?.value||"",
  end:row.querySelector("[data-schedule-end]")?.value||""
 })).filter(item=>item.day);
 const schedule=(visibleSchedule.length?visibleSchedule:(currentStudent.schedule||[]).map(item=>({...item})));
 const savedFrequency=Number(currentStudent.frequency);
 const frequency=schedule.length===3||(!schedule.length&&savedFrequency===3)?3:2;
 document.getElementById("newPackageFrequency").value=String(frequency);
 renderPackageBuilderSelects();
 const draft=Array.from({length:frequency},(_,i)=>schedule[i]||{day:"",start:"",end:""});
 renderPackageScheduleEditor(draft);
 calculatedPackageDates=[];
 calculatedPackageEndDate="";
 calculatedPackageBaseEndDate="";
 renderPackagePreview();
 document.getElementById("saveNewPackage").disabled=packageBuilderMode!=="pending";
 document.getElementById("saveNewPackage").textContent=packageBuilderMode==="pending"?"Сохранить ожидающий абонемент":packageBuilderMode==="activation"?"Активировать абонемент":"Сохранить абонемент";
 updatePackageBuilderMode();
 const visibility={packageFirstDateField:packageBuilderMode==="pending",packageDurationField:appSettings.durationLimitEnabled===false,packageFrequencyField:packageBuilderMode==="pending",packageLessonDurationField:packageBuilderMode==="pending",packageScheduleEditor:packageBuilderMode==="pending",packagePreview:packageBuilderMode==="pending",calculatePackageDates:packageBuilderMode==="pending"};
 Object.entries(visibility).forEach(([id,hide])=>{const el=document.getElementById(id);if(el)el.hidden=hide;});
 document.getElementById("newPackageDuration").required=appSettings.durationLimitEnabled!==false;
 if(activationPkg){document.getElementById("packageFirstDateField").hidden=false;document.getElementById("packageDurationField").hidden=appSettings.durationLimitEnabled===false;document.getElementById("packageFrequencyField").hidden=false;document.getElementById("packageLessonDurationField").hidden=false;document.getElementById("packageScheduleEditor").hidden=false;document.getElementById("packagePreview").hidden=false;document.getElementById("calculatePackageDates").hidden=false;}
 document.getElementById("packageBuilder").classList.add("open");
}

function scheduleSignature(schedule){
 return JSON.stringify((schedule||[]).map(item=>({day:item.day,start:item.start,end:item.end})).sort((a,b)=>weekdays.indexOf(a.day)-weekdays.indexOf(b.day)));
}

function calculateNewPackage(){
 try{
  const lessonDuration=Number(currentStudent?.lessonDuration);
  if(!Number.isInteger(lessonDuration)||lessonDuration<1)throw new Error("Сначала укажите продолжительность урока в карточке ученика.");
  if(currentStudent.status==="На паузе")throw new Error("Нельзя рассчитать занятия, пока ученик находится на паузе. Сначала восстановите занятия.");
  const schedule=readPackageSchedule();
  const firstDate=parsePackageDateInput(document.getElementById("histFirstDate").value);
  const count=Number(document.getElementById("newPackageSize").value);
  if(!Number.isInteger(count)||count<1)throw new Error("Выберите количество занятий в абонементе.");
  const durationField=document.getElementById("newPackageDuration");
  const duration=durationField.value.trim()===""?NaN:Number(durationField.value);
  let calculated;
  if(appSettings.durationLimitEnabled===false){
   const start=parseLocalDate(firstDate);if(!start||formatLocalDate(start)!==firstDate)throw new Error("Укажите корректную дату первого занятия.");
   const dayLabels=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
   if(!schedule.some(item=>item.day===dayLabels[start.getDay()]))throw new Error("Дата первого занятия должна совпадать с одним из выбранных дней недели.");
   const dates=[];const cursor=new Date(start);let conflictSkipped=false;
   for(let guard=0;dates.length<count&&guard<730;guard++,cursor.setDate(cursor.getDate()+1)){
    const date=formatLocalDate(cursor),slot=schedule.find(item=>item.day===dayLabels[cursor.getDay()]);
    if(!slot||isVacationDate(date)||isStudentPausedOnDate(date))continue;
    if(hasScheduleConflict({id:"package-calculation-probe",studentId:currentStudent.id,originalDate:date},date,slot.start,slot.end,{ignoreStudentScheduleId:currentStudent.id})){conflictSkipped=true;continue;}
    dates.push({date,start:slot.start,end:slot.end});
   }
   if(dates.length!==count)throw new Error("Не удалось разместить все занятия по выбранному расписанию"+(conflictSkipped?" из-за конфликтов времени. Изменения не сохранены.":"."));
   calculated={dates,baseEndDate:"",endDate:""};
  }else{
   if(!Number.isInteger(duration)||duration<1)throw new Error("Укажите срок действия абонемента в целых днях.");
   calculated=makePackageDates(firstDate,schedule,count,duration);
  }
  const dates=calculated.dates;
  if(scheduleSignature(schedule)!==scheduleSignature(currentStudent.schedule||[])){
   const proceed=confirm("Новое расписание в карточке ученика отличается от расписания абонемента. Новые дни: "+schedule.map(item=>item.day).join(", ")+". Продолжить? Новое расписание будет сохранено в карточке ученика с даты первого занятия.");
   if(!proceed){
    calculatedPackageDates=[];calculatedPackageEndDate="";calculatedPackageBaseEndDate="";renderPackagePreview();
    document.getElementById("saveNewPackage").disabled=true;
    return;
   }
  }

  calculatedPackageDates=dates;
  calculatedPackageBaseEndDate=calculated.baseEndDate;
  calculatedPackageEndDate=calculated.endDate;
  renderPackagePreview();
 }catch(error){calculatedPackageDates=[];calculatedPackageEndDate="";calculatedPackageBaseEndDate="";renderPackagePreview();document.getElementById("saveNewPackage").disabled=true;alert(error.message)}
}

function savePendingPackage(){
 const paymentDate=parseDateInput(document.getElementById("packagePaymentDate").value);
 if(!paymentDate){alert("Укажите дату оплаты абонемента.");return;}
 const size=Number(document.getElementById("newPackageSize").value);
 if(!Number.isInteger(size)||size<1){alert("Выберите количество занятий в абонементе.");return;}
 const priceField=document.getElementById("newPackagePrice");
 if(!priceField.checkValidity()){priceField.reportValidity();return;}
 const normalizedPrice=priceField.value.replace(/\s/g,"");
 const price=normalizedPrice===""?null:Number(normalizedPrice);
 if(price!==null&&(!Number.isFinite(price)||price<0)){alert("Стоимость не может быть отрицательной.");return;}
 const previousStudent=JSON.parse(JSON.stringify(currentStudent));
 const previousLessons=JSON.parse(JSON.stringify(lessonRecords));
 materializeLegacyPackage();
 const number=Math.max(0,...currentStudent.packages.map(item=>Number(item.number)||0))+1;
 const durationDays=Number(document.getElementById("newPackageDuration").value);
 if(appSettings.durationLimitEnabled!==false&&(!Number.isInteger(durationDays)||durationDays<1)){alert("Укажите срок действия абонемента в целых календарных днях.");return;}
 currentStudent.packages.push({id:"package-"+currentStudent.id+"-"+Date.now(),number,size,price,paymentDate,durationDays:durationDays||Number(appSettings.packageDurationDays)||40,status:"Ожидает активации"});
 if(!saveAppData()){
  Object.keys(currentStudent).forEach(key=>delete currentStudent[key]);Object.assign(currentStudent,previousStudent);
  lessonRecords.splice(0,lessonRecords.length,...previousLessons);
  return;
 }
 document.getElementById("packageBuilder").classList.remove("open");
 renderPackageHistory();renderStudentGroups();
 alert("Абонемент сохранён. Он ожидает ручной активации после завершения предыдущего.");
}

function saveNewPackage(){
 if(packageBuilderMode==="pending"){savePendingPackage();return;}
 if(!calculatedPackageDates.length){alert("Сначала рассчитайте даты абонемента.");return}
 const paymentDate=parseDateInput(document.getElementById("packagePaymentDate").value);
 if(!paymentDate){alert("Укажите дату оплаты абонемента.");document.getElementById("packagePaymentDate").focus();return}
 const priceField=document.getElementById("newPackagePrice");
 if(!priceField.checkValidity()){priceField.reportValidity();return}
 const normalizedPrice=priceField.value.replace(/\s/g,"");
 const price=normalizedPrice===""?null:Number(normalizedPrice);
 if(price!==null&&(!Number.isFinite(price)||price<0)){alert("Стоимость не может быть отрицательной.");return}
 const previousStudents=JSON.parse(JSON.stringify(studentRecords));
 const previousLessons=JSON.parse(JSON.stringify(lessonRecords));
 const schedule=readPackageSchedule();
 const active=getActivePackage();
 const previousSchedule=(currentStudent.schedule||[]).map(item=>({...item}));
 const previousDays=[...(currentStudent.days||[])];
 const previousFrequency=currentStudent.frequency;
 const previousScheduleVersions=JSON.parse(JSON.stringify(currentStudent.scheduleVersions||[]));
 const previousScheduleStartDate=currentStudent.scheduleStartDate||"";
 const scheduleChanged=scheduleSignature(schedule)!==scheduleSignature(previousSchedule);
 materializeLegacyPackage();
 const number=Math.max(0,...currentStudent.packages.map(item=>Number(item.number)||0))+1;
 const firstDate=parseDateInput(document.getElementById("newPackageFirstDate").value);
 const first=parseLocalDate(firstDate);
 const baseEnd=parseLocalDate(calculatedPackageBaseEndDate);
 if(appSettings.durationLimitEnabled!==false&&!baseEnd)throw new Error("Сначала рассчитайте срок действия абонемента.");
 let pkg;
 if(pendingActivationId){
  pkg=currentStudent.packages.find(item=>item.id===pendingActivationId);
  if(!pkg||pkg.status!=="Ожидает активации")throw new Error("Ожидающий абонемент не найден.");
  if(active&&active.id!==pkg.id&&packageCounts(active).used<Number(active.size))throw new Error("Сначала нужно завершить действующий абонемент.");
  if(active&&active.id!==pkg.id)active.status="Завершён";
  Object.assign(pkg,{price,paymentDate,firstLessonDate:firstDate,lessonDuration:currentStudent.lessonDuration??null,schedule:schedule.map(item=>({...item})),status:"Активный"});
 }else{
  pkg={id:"package-"+currentStudent.id+"-"+Date.now(),number,size:Number(document.getElementById("newPackageSize").value),price,paymentDate,firstLessonDate:firstDate,lessonDuration:currentStudent.lessonDuration??null,schedule:schedule.map(item=>({...item})),status:"Активный"};
  pkg.durationDays=Number(document.getElementById("newPackageDuration").value)||Number(appSettings.packageDurationDays)||40;
  currentStudent.packages.push(pkg);
 }
 if(pendingActivationId)pkg.durationDays=Number(document.getElementById("newPackageDuration").value)||Number(pkg.durationDays)||Number(appSettings.packageDurationDays)||40;
 currentStudent.packageSize=Number(pkg.size);
 if(appSettings.durationLimitEnabled===false){pkg.durationLimitEnabled=false;delete pkg.baseEndDate;delete pkg.endDate;}
 else{pkg.durationLimitEnabled=true;pkg.baseEndDate=calculatedPackageBaseEndDate;pkg.endDate=calculatedPackageEndDate;}
 currentStudent.schedule=schedule.map(item=>({...item}));
 currentStudent.days=schedule.map(item=>item.day);
 currentStudent.frequency=schedule.length;
 if(scheduleChanged){
  const versions=(currentStudent.scheduleVersions||[])
   .filter(version=>compareDateValues(version.from,firstDate)<0)
   .map(version=>({from:version.from,schedule:version.schedule.map(item=>({...item}))}));
  const baselineDate=currentStudent.scheduleStartDate||currentStudent.historyStartDate||formatLocalDate(new Date());
  if(!versions.length&&previousSchedule.length&&compareDateValues(baselineDate,firstDate)<0){
   versions.push({from:baselineDate,schedule:previousSchedule.map(item=>({...item}))});
  }
  versions.push({from:firstDate,schedule:schedule.map(item=>({...item}))});
  versions.sort((a,b)=>compareDateValues(a.from,b.from));
  currentStudent.scheduleVersions=versions;
  currentStudent.scheduleStartDate=firstDate;
 }
 applyVacationExtensions();
 calculatedPackageDates.forEach((item,index)=>{
  lessonRecords.push({
   id:"lesson-"+currentStudent.id+"-"+pkg.id+"-"+(index+1),
   studentId:currentStudent.id,packageId:pkg.id,date:item.date,start:item.start,end:item.end,
   originalDate:item.date,originalStart:item.start,originalEnd:item.end,status:"Не отмечено"
  });
 });
 if(!saveAppData()){
  studentRecords.forEach((student,index)=>{
   const saved=previousStudents[index];
   Object.keys(student).forEach(key=>delete student[key]);
   Object.assign(student,saved);
  });
  lessonRecords.splice(0,lessonRecords.length,...previousLessons);
  currentStudent.schedule=previousSchedule;
  currentStudent.days=previousDays;
  currentStudent.frequency=previousFrequency;
  currentStudent.scheduleVersions=previousScheduleVersions;
  currentStudent.scheduleStartDate=previousScheduleStartDate;
  return;
 }
 document.getElementById("packageBuilder").classList.remove("open");
 renderScheduleEditor(currentStudent.schedule||[]);
 syncDayOptions(currentStudent.schedule||[]);
 const frequencyLabel=document.getElementById("profileFrequency");
 if(frequencyLabel)frequencyLabel.textContent=String(currentStudent.frequency||0);
 renderActivePackage();
 renderStudentGroups();
 renderPackageHistory();
 refreshSchedule();
 alert("Абонемент сохранён и активирован.");
 notifyVacationConflicts();
}

function closeStudentModal(){
 document.getElementById("studentModal").classList.remove("open");
 document.getElementById("studentModal").setAttribute("aria-hidden","true");
}

const studentEmojiChoices=["🐻","🐼","🐱","🐶","🐰","🦊","🐸","🐵","🐧","🦉","🦋","🐢","🐬","🦄","🌸","🌿","🌻","🍀","⭐","🌙","☀️","🍓","🍒","🍉","🎨","📚","🎵","⚽","🚀","❤️","💜","✨"];
function renderStudentEmojiPalette(host,selected,onChoose){
 if(!host)return;
 host.innerHTML='<button type="button" class="student-emoji-clear" data-student-emoji-clear>Без эмодзи</button><div class="student-emoji-grid">'+studentEmojiChoices.map(emoji=>'<button type="button" data-student-emoji-choice="'+emoji+'" aria-label="'+emoji+'" aria-pressed="'+(emoji===selected)+'">'+emoji+'</button>').join("")+'</div>';
 host.onclick=event=>{
  const clear=event.target.closest("[data-student-emoji-clear]");
  const choice=event.target.closest("[data-student-emoji-choice]");
  if(!clear&&!choice)return;
  onChoose(clear?"":choice.dataset.studentEmojiChoice);
  host.hidden=true;
 };
}
function renderStudentName(){
 const emojiButton=document.getElementById("studentDetailEmoji");
 emojiButton.textContent=currentStudent.emoji||"☺";
 emojiButton.hidden=false;
 emojiButton.classList.toggle("is-empty",!currentStudent.emoji);
 document.getElementById("studentDetailName").textContent=currentStudent.name;
}
function saveStudentIdentity(field,value){
 const previous=currentStudent[field]||"";
 currentStudent[field]=value;
 if(!saveAppData()){currentStudent[field]=previous;renderStudentName();return false;}
 renderStudentName();renderStudentGroups();return true;
}

export function initStudents(openPage){
 navigateToPage=openPage;
 document.addEventListener("request-shared-lesson-update",event=>{
  event.detail.success=handleSharedLessonUpdate(event.detail);
 });
 document.getElementById("addStudentButton").addEventListener("click",()=>{
  document.getElementById("studentForm").reset();
  document.getElementById("studentModal").classList.add("open");
  document.getElementById("studentModal").setAttribute("aria-hidden","false");
 });
 document.getElementById("cancelAddStudent").addEventListener("click",closeStudentModal);
 document.getElementById("studentModal").addEventListener("click",event=>{if(event.target.id==="studentModal")closeStudentModal()});
 document.getElementById("studentForm").addEventListener("submit",event=>{
  event.preventDefault();
  const name=document.getElementById("newStudentName").value.trim();
  if(!name)return;
  studentRecords.push({
   id:"student-"+Date.now(),name,emoji:"",
   status:"Активный",
   lessonDuration:null,
   days:[],frequency:0,packageSize:null,packages:[],schedule:[],
   scheduleStartDate:"",historyStartDate:"",scheduleVersions:[]
  });
  if(!saveAppData())return;
  renderStudentGroups();closeStudentModal();refreshSchedule();
 });
 document.getElementById("studentDetailEmoji").addEventListener("click",()=>{
  const palette=document.getElementById("studentDetailEmojiPalette");
  renderStudentEmojiPalette(palette,currentStudent.emoji||"",emoji=>saveStudentIdentity("emoji",emoji));
  palette.hidden=!palette.hidden;
 });
 document.getElementById("studentDetailName").addEventListener("click",event=>{
  const nameField=event.currentTarget;
  if(nameField.isContentEditable)return;
  nameField.contentEditable="true";nameField.focus();
  const range=document.createRange();range.selectNodeContents(nameField);range.collapse(false);
  const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
 });
 const finishStudentNameEdit=()=>{
  const nameField=document.getElementById("studentDetailName");
  if(!nameField.isContentEditable)return;
  nameField.contentEditable="false";
  const value=nameField.textContent.trim();
  if(!value){nameField.textContent=currentStudent.name;return;}
  if(value!==currentStudent.name)saveStudentIdentity("name",value);
 };
 document.getElementById("studentDetailName").addEventListener("blur",finishStudentNameEdit);
 document.getElementById("studentDetailName").addEventListener("keydown",event=>{
  if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}
  if(event.key==="Escape"){event.preventDefault();event.currentTarget.textContent=currentStudent.name;event.currentTarget.blur();}
 });
 document.getElementById("backStudents").addEventListener("click",()=>openPage("students"));
 document.getElementById("studentStatusTrigger").addEventListener("click",()=>document.getElementById("studentStatusPicker").classList.toggle("open"));
 document.getElementById("studentStatusMenu").addEventListener("click",event=>{
  const choice=event.target.closest("[data-status-choice]");
  if(!choice)return;
  const select=document.getElementById("studentStatus");
  select.value=choice.dataset.statusChoice;
  select.dispatchEvent(new Event("change",{bubbles:true}));
  document.getElementById("studentStatusPicker").classList.remove("open");
  syncStatusPicker();
 });
 renderDaysMenu();
 renderStatusMenu();
 document.getElementById("studentDaysTrigger").addEventListener("click",()=>document.getElementById("studentDayOptions").classList.toggle("open"));
 document.getElementById("saveStudentSchedule").addEventListener("click",saveStudentSchedule);
 document.getElementById("studentDaysMenu").addEventListener("click",event=>{
  const choice=event.target.closest("[data-day-choice]");
  if(!choice)return;
  const existing=readScheduleEditor(false);
  const day=choice.dataset.dayChoice;
  const schedule=existing.some(item=>item.day===day)?existing.filter(item=>item.day!==day):[...existing,{day,start:"",end:""}];
  renderScheduleEditor(schedule);
  document.getElementById("profileFrequency").textContent=String(schedule.length);
  syncDayOptions(schedule);
 });
 document.getElementById("profilePackageTrigger").addEventListener("click",()=>document.getElementById("profilePackagePicker").classList.toggle("open"));
 document.getElementById("profilePackageMenu").addEventListener("click",event=>{
  const choice=event.target.closest("[data-package-choice]");
  if(!choice)return;
  const select=document.getElementById("profilePackageSize");
  select.value=choice.dataset.packageChoice;
  select.dispatchEvent(new Event("change",{bubbles:true}));
  document.getElementById("profilePackagePicker").classList.remove("open");
  renderPackageMenu();
 });
 document.getElementById("student-card").addEventListener("click",event=>{
  const paletteToggle=event.target.closest("[data-open-color-palette]");
  if(paletteToggle){
   const row=paletteToggle.closest(".option-menu-row");
   const wasOpen=row.classList.contains("palette-open");
   row.parentElement.querySelectorAll(".option-menu-row.palette-open").forEach(item=>{item.classList.remove("palette-open");item.querySelector("[data-open-color-palette]")?.setAttribute("aria-expanded","false");});
   if(!wasOpen){row.classList.add("palette-open");paletteToggle.setAttribute("aria-expanded","true");}
   return;
  }
  const swatch=event.target.closest("[data-option-color-choice]");
  if(!swatch)return;
  const {colorGroup,colorName,colorValue}=swatch.dataset;
  optionColors[colorGroup][colorName]=colorValue;
  if(!saveAppData()){renderStatusMenu();renderDaysMenu();renderPackageMenu();renderPackageBuilderSelects();renderPackageScheduleEditor(readPackageScheduleDraft());syncDayOptions(readScheduleEditor(false));renderScheduleEditor(readScheduleEditor(false));return;}
  renderStatusMenu();renderDaysMenu();renderPackageMenu();renderPackageBuilderSelects();renderPackageScheduleEditor(readPackageScheduleDraft());syncDayOptions(readScheduleEditor(false));renderScheduleEditor(readScheduleEditor(false));
 });
 document.addEventListener("click",event=>{
  ["studentStatusPicker","studentLessonDurationPicker","studentDayOptions","profilePackagePicker"].forEach(id=>{
   const wrap=document.getElementById(id);
   if(wrap&&!wrap.contains(event.target))wrap.classList.remove("open");
  });
 });
 document.getElementById("studentStatus").addEventListener("change",event=>{changeStudentStatus(event.target.value);syncStatusPicker();});
 document.getElementById("studentLessonDurationTrigger").addEventListener("click",()=>document.getElementById("studentLessonDurationPicker").classList.toggle("open"));
 document.getElementById("studentLessonDurationMenu").addEventListener("click",event=>{const choice=event.target.closest("[data-student-duration-choice]");if(!choice)return;const select=document.getElementById("studentLessonDuration");select.value=choice.dataset.studentDurationChoice;select.dispatchEvent(new Event("change",{bubbles:true}));document.getElementById("studentLessonDurationPicker").classList.remove("open");});
 document.getElementById("studentLessonDuration").addEventListener("change",event=>{
  const previous=currentStudent.lessonDuration??null;
  currentStudent.lessonDuration=event.target.value?Number(event.target.value):null;
  const durationDisplay=document.getElementById("packageLessonDuration");if(durationDisplay)durationDisplay.value=currentStudent.lessonDuration?currentStudent.lessonDuration+" минут":"";
  if(document.getElementById("packageBuilder").classList.contains("open")){const rows=[...document.querySelectorAll("#packageScheduleEditor .package-schedule-row")].map(row=>({day:row.querySelector("[data-package-day]").dataset.day,start:row.querySelector("[data-package-start]").value}));renderPackageScheduleEditor(rows);calculatedPackageDates=[];calculatedPackageEndDate="";calculatedPackageBaseEndDate="";renderPackagePreview();document.getElementById("saveNewPackage").disabled=true;}
  if(!saveAppData()){
   currentStudent.lessonDuration=previous;
   renderStudentLessonDurations();
  }
 });
 document.addEventListener("lesson-durations-changed",()=>{
  if(currentStudent&&document.getElementById("student-card").classList.contains("active"))renderStudentLessonDurations();
 });

 document.querySelectorAll(".student-notes").forEach(input=>{
  input.addEventListener("change",saveStudentNotes);
  input.addEventListener("input",resizeStudentNotes);
 });
 document.getElementById("student-card").addEventListener("click",event=>{
  const button=event.target.closest(".profile-panel-toggle");
  if(!button)return;
  const panel=button.closest("[data-profile-panel]");
  if(!panel||!currentStudent)return;
  const key=panel.dataset.profilePanel;
  currentStudent.profilePanels=currentStudent.profilePanels||{};
  currentStudent.profilePanels[key]=panel.classList.contains("is-collapsed");
  applyProfilePanelStates();
  if(!saveAppData())applyProfilePanelStates();
 });
 document.getElementById("profilePackageSize").addEventListener("change",event=>{
  if(!event.target.value)return;
  const active=getActivePackage();
  if(active){event.target.value=String(active.size);alert("Размер активного абонемента нельзя изменить после активации. Оплаченное количество занятий остаётся прежним.");renderPackageMenu();return;}
  const size=Number(event.target.value);currentStudent.packageSize=size;
  if(!saveAppData()){
   const active=getActivePackage();event.target.value=String(active?.size||currentStudent.packageSize||8);
  }
  renderActivePackage();renderStudentGroups();renderPackageMenu();
 });

 document.getElementById("histAddBurnDate").addEventListener("click",()=>addHistoricalDateRow("burn"));
 document.getElementById("histAddTransferDate").addEventListener("click",()=>addHistoricalDateRow("transfer"));
 document.addEventListener("history-package-mode-changed",()=>{
  if(document.getElementById("packageBuilder").classList.contains("open"))updatePackageBuilderMode();
 });
 document.getElementById("saveHistoricalPackage").addEventListener("click",saveHistoricalPackage);
 document.getElementById("savePeriodOnlyPackage").addEventListener("click",savePeriodOnlyHistoricalPackage);
 const syncPeriodDates=()=>{
  document.getElementById("newPackageFirstDate").value=parsePackageDateInput(document.getElementById("histFirstDate").value);
  updatePackageBuilderMode();
  calculatedPackageDates=[];calculatedPackageEndDate="";calculatedPackageBaseEndDate="";renderPackagePreview();document.getElementById("saveNewPackage").disabled=true;
 };
 ["histFirstDate","histLastDate"].forEach(id=>{
  document.getElementById(id).addEventListener("input",syncPeriodDates);
  document.getElementById(id).addEventListener("change",syncPeriodDates);
 });

 document.getElementById("togglePackageBuilder").addEventListener("click",()=>{
  const builder=document.getElementById("packageBuilder");
  if(builder.classList.contains("open"))builder.classList.remove("open");else openPackageBuilder();
 });
 const invalidatePackagePreview=()=>{
  calculatedPackageDates=[];calculatedPackageEndDate="";calculatedPackageBaseEndDate="";renderPackagePreview();document.getElementById("saveNewPackage").disabled=packageBuilderMode!=="pending";
 };
 document.getElementById("newPackageFrequency").addEventListener("change",()=>{
  const frequency=Number(document.getElementById("newPackageFrequency").value);
  const existing=[...document.querySelectorAll("#packageScheduleEditor .package-schedule-row")].map(row=>({day:row.querySelector("[data-package-day]").dataset.day,start:row.querySelector("[data-package-start]").value,end:row.querySelector("[data-package-end]").value}));
  const schedule=existing.slice(0,frequency);
  while(schedule.length<frequency)schedule.push({day:weekdays.find(day=>!schedule.some(item=>item.day===day))||weekdays[schedule.length],start:"",end:""});
  renderPackageScheduleEditor(schedule);
  invalidatePackagePreview();
 });
 document.addEventListener("click",event=>{
  if(!event.target.closest("#packageBuilder"))document.querySelectorAll("#packageBuilder .option-select-wrap.open,#packageBuilder .package-schedule-day-picker.open").forEach(item=>item.classList.remove("open"));
 });
 document.getElementById("packageScheduleEditor").addEventListener("input",event=>{const row=event.target.closest(".package-schedule-row");if(event.target.matches("[data-package-start]"))updatePackageEndTime(row);invalidatePackagePreview();});
 document.getElementById("packageScheduleEditor").addEventListener("change",invalidatePackagePreview);
 ["newPackageSize","newPackageFirstDate","newPackageDuration"].forEach(id=>{
  const field=document.getElementById(id);
  field.addEventListener("input",invalidatePackagePreview);
  field.addEventListener("change",invalidatePackagePreview);
 });
 ["newPackagePrice","packagePaymentDate"].forEach(id=>{
  const field=document.getElementById(id);
  field.addEventListener("input",invalidatePackagePreview);
  field.addEventListener("change",invalidatePackagePreview);
 });
 document.getElementById("packageScheduleEditor").addEventListener("click",event=>{
  const choice=event.target.closest("[data-package-day-choice]");
  if(choice){
   const row=choice.closest(".package-schedule-row"),trigger=row?.querySelector("[data-package-day]");
   if(!trigger)return;
   const selectedDay=choice.dataset.packageDayChoice;
   const otherRows=[...document.querySelectorAll("#packageScheduleEditor .package-schedule-row")].filter(item=>item!==row);
   if(otherRows.some(item=>item.querySelector("[data-package-day]")?.dataset.day===selectedDay)){alert("Каждый день недели можно выбрать только один раз.");return;}
   trigger.dataset.day=selectedDay;trigger.dataset.selectedDay=selectedDay;
   const chip=trigger.querySelector(".option-color-chip");
   chip.textContent=selectedDay;chip.style.background=optionColor("weekdays",selectedDay);
   row.querySelector(".package-schedule-day-picker").classList.remove("open");
   packageScheduleDraft=readPackageScheduleDraft();
   invalidatePackagePreview();
   return;
  }
  const trigger=event.target.closest("[data-package-day]");
  if(trigger)trigger.closest(".package-schedule-day-picker").classList.toggle("open");
 });
 document.querySelectorAll("#packageBuilder [data-builder-select-choice]").forEach(()=>{});
 document.getElementById("packageBuilder").addEventListener("click",event=>{
  const choice=event.target.closest("[data-builder-select-choice]");
  if(choice){
   const select=document.getElementById(choice.dataset.builderSelectChoice);
   const wrapper=choice.closest(".option-select-wrap");
   if(!select||!wrapper)return;
   select.value=choice.dataset.value;
   wrapper.classList.remove("open");
   select.dispatchEvent(new Event("change",{bubbles:true}));
   renderPackageBuilderSelects();
   invalidatePackagePreview();
   return;
  }
  const trigger=event.target.closest("#newPackageSizeTrigger,#newPackageFrequencyTrigger");
  if(trigger)trigger.closest(".option-select-wrap").classList.toggle("open");
 });

 document.getElementById("calculatePackageDates").addEventListener("click",calculateNewPackage);
 document.getElementById("saveNewPackage").addEventListener("click",()=>{
  if(isHistoricalPackagePeriod()){updatePackageBuilderMode();return}
  saveNewPackage();
 });
 document.getElementById("showPackageHistory").addEventListener("click",()=>{
  renderPackageHistory();document.getElementById("packageHistoryModal").classList.add("open");document.getElementById("packageHistoryModal").setAttribute("aria-hidden","false");
 });
 const closeHistory=()=>{document.getElementById("packageHistoryModal").classList.remove("open");document.getElementById("packageHistoryModal").setAttribute("aria-hidden","true")};
 document.getElementById("closePackageHistory").addEventListener("click",closeHistory);
 document.getElementById("packageHistoryModal").addEventListener("click",event=>{if(event.target.id==="packageHistoryModal")closeHistory()});
 document.addEventListener("vacations-changed",renderStudentVacations);
 document.addEventListener("schedule-rendered",()=>{
  if(!currentStudent||!document.getElementById("student-card").classList.contains("active"))return;
  renderActivePackage();
  if(document.getElementById("packageHistoryModal").classList.contains("open"))renderPackageHistory();
 });
 renderStudentGroups();
}
