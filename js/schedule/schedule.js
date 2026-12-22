import {studentRecords,lessonRecords,weekdays,selectedWorkdays,appSettings,formatLocalDate,formatDisplayDate,parseLocalDate,compareDateValues,isVacationDate,getScheduleForDate,saveAppData,expireExpiredPackageLessons} from "../data.js?v=20261218-5";
import {parseDateInput,setDateInput} from "../date-inputs.js";
import {escapeStudentText} from "../utils.js";

let activeLessonId=null;
const miniMonths={home:new Date(),student:new Date()};
let activeScheduleDate=new Date();
const statusMeta={
 "Не отмечено":{symbol:"·",className:"unmarked"},
 "Проведено":{symbol:"✓",className:"done"},
 "Сгорело":{symbol:"🔥",className:"burned"},
 "Перенесено":{symbol:"↗",className:"moved"}
};

function mondayOf(date){
 const result=new Date(date);
 result.setHours(0,0,0,0);
 result.setDate(result.getDate()-(result.getDay()+6)%7);
 return result;
}

function addDays(date,amount){
 const result=new Date(date);
 result.setDate(result.getDate()+amount);
 return result;
}

function isStudentPausedOnDate(student,date){
 if(student.status==="На паузе"&&student.pauseStartDate&&compareDateValues(date,student.pauseStartDate)>=0)return true;
 return (student.pausePeriods||[]).some(period=>compareDateValues(date,period.from)>=0&&compareDateValues(date,period.to)<=0);
}

function ensureWeekLessons(){
 let changed=false;
 const start=mondayOf(activeScheduleDate);
 if(start<mondayOf(new Date()))return;
 for(let i=0;i<7;i++){
  const date=formatLocalDate(addDays(start,i));
  studentRecords.forEach(student=>{
   if(student.status!=="Активный")return;
   if(isVacationDate(date)||isStudentPausedOnDate(student,date))return;
   const activePackage=(student.packages||[]).find(item=>item.status==="Активный");
   if(activePackage){
    if(activePackage.firstLessonDate&&compareDateValues(date,activePackage.firstLessonDate)<0)return;
    const packageEndDate=appSettings.durationLimitEnabled===false||activePackage.durationLimitEnabled===false?"":activePackage.endDate;
    if(packageEndDate&&compareDateValues(date,packageEndDate)>0)return;
    if(lessonRecords.filter(item=>item.studentId===student.id&&item.packageId===activePackage.id).length>=Number(activePackage.size))return;
   }
   let schedule=activePackage&&Array.isArray(activePackage.schedule)&&activePackage.schedule.length?activePackage.schedule:getScheduleForDate(student,date);
   if(!activePackage&&!student.scheduleStartDate&&!(student.scheduleVersions||[]).length){
    schedule=student.schedule||[];
   }
   const slot=(schedule||[]).find(item=>item.day===weekdays[i]);
   if(!slot||lessonRecords.some(item=>item.studentId===student.id&&(item.date===date||item.originalDate===date)))return;
   const probe={id:"auto-generation-probe",studentId:student.id,originalDate:date};
   if(hasScheduleConflict(probe,date,slot.start,slot.end,{ignoreStudentScheduleId:student.id}))return;
   lessonRecords.push({
    id:"lesson-"+student.id+"-"+date,
    studentId:student.id,
    ...(activePackage?{packageId:activePackage.id}:{}),
    date,start:slot.start,end:slot.end,
    originalDate:date,originalStart:slot.start,originalEnd:slot.end,
    status:"Не отмечено"
   });
   changed=true;
  });
 }
 if(changed)saveAppData();
}

function isVacationConflict(lesson){
 const student=studentRecords.find(item=>item.id===lesson.studentId);
 if(!student||!isVacationDate(lesson.date)||["Проведено","Сгорело"].includes(lesson.status))return false;
 if(lesson.packageId){
  const pkg=(student.packages||[]).find(item=>item.id===lesson.packageId);
  return !!pkg&&["Активный","Ожидает активации"].includes(pkg.status);
 }
 return !Array.isArray(student.packages)||student.packages.length===0;
}

function getVacationConflicts(){
 return lessonRecords.filter(isVacationConflict).sort((a,b)=>compareDateValues(a.date,b.date)||a.start.localeCompare(b.start));
}

function statusButton(lesson){
 const meta=statusMeta[lesson.status]||statusMeta["Не отмечено"];
 return '<button class="lesson-status '+meta.className+'" type="button" data-open-lesson="'+lesson.id+'" aria-label="Статус: '+lesson.status+'">'+meta.symbol+'</button>';
}

function lessonCard(lesson){
 const student=studentRecords.find(item=>item.id===lesson.studentId);
 if(!student)return "";
 const meta=statusMeta[lesson.status]||statusMeta["Не отмечено"];
 return '<article class="lesson-card '+meta.className+(isVacationConflict(lesson)?" vacation-conflict":"")+'" data-open-lesson="'+lesson.id+'">'+statusButton(lesson)+'<strong>'+(student.emoji?escapeStudentText(student.emoji)+" ":"")+escapeStudentText(student.name)+'</strong><time>'+lesson.start+'–'+lesson.end+'</time></article>';
}

function renderBoard(){
 const host=document.getElementById("boardView");
 const start=mondayOf(activeScheduleDate);
 const visibleDays=weekdays.filter(day=>selectedWorkdays.includes(day));
 host.style.gridTemplateColumns="repeat("+visibleDays.length+",minmax(105px,1fr))";
 host.innerHTML=visibleDays.map(day=>{
  const index=weekdays.indexOf(day);
  const date=formatLocalDate(addDays(start,index));
  const dayLessons=lessonRecords.filter(item=>item.date===date&&!isStudentPausedOnDate(studentRecords.find(student=>student.id===item.studentId)||{},date)).sort((a,b)=>a.start.localeCompare(b.start));
  const today=date===formatLocalDate(new Date());
  return '<section class="day '+(today?"is-today":"")+'"><div class="day-title">'+day.toUpperCase()+' <span>'+addDays(start,index).getDate()+'</span></div>'+dayLessons.map(lessonCard).join("")+'</section>';
 }).join("");
}

function renderCalendar(){
 const host=document.getElementById("calendarView");
 const start=mondayOf(activeScheduleDate);
 const visibleDays=weekdays.filter(day=>selectedWorkdays.includes(day));
 const weekDates=visibleDays.map(day=>formatLocalDate(addDays(start,weekdays.indexOf(day))));
 const weekLessons=lessonRecords.filter(item=>weekDates.includes(item.date));
 const configuredStart=(appSettings.scheduleStartTime||"10:00").split(":").map(Number);
 const configuredEnd=(appSettings.scheduleEndTime||"23:00").split(":").map(Number);
 let gridStart=Math.floor((configuredStart[0]*60+configuredStart[1])/60)*60;
 let gridEnd=Math.ceil((configuredEnd[0]*60+configuredEnd[1])/60)*60;
 weekLessons.forEach(lesson=>{
  const [sh,sm]=lesson.start.split(":").map(Number),[eh,em]=lesson.end.split(":").map(Number);
  gridStart=Math.min(gridStart,Math.floor((sh*60+sm)/60)*60);
  gridEnd=Math.max(gridEnd,Math.ceil((eh*60+em)/60)*60);
 });
 if(gridEnd<=gridStart)gridEnd=gridStart+60;
 const hourCount=(gridEnd-gridStart)/60;
 const hours=Array.from({length:hourCount},(_,i)=>gridStart/60+i);
 const headers=visibleDays.map(day=>{
  const date=addDays(start,weekdays.indexOf(day));
  return '<div class="time-day-head '+(formatLocalDate(date)===formatLocalDate(new Date())?"is-today":"")+'"><strong>'+day+'</strong><span>'+date.getDate()+'</span></div>';
 }).join("");
 const labels=hours.map(hour=>'<div class="time-label">'+String(hour%24).padStart(2,"0")+':00</div>').join("");
 const columns=visibleDays.map(day=>{
  const date=formatLocalDate(addDays(start,weekdays.indexOf(day)));
  const events=lessonRecords.filter(item=>item.date===date&&!isStudentPausedOnDate(studentRecords.find(student=>student.id===item.studentId)||{},date)).map(lesson=>{
   const student=studentRecords.find(item=>item.id===lesson.studentId);
   if(!student)return "";
   const [sh,sm]=lesson.start.split(":").map(Number),[eh,em]=lesson.end.split(":").map(Number);
   const top=(sh*60+sm)-gridStart,height=Math.max(28,(eh*60+em)-(sh*60+sm));
   const meta=statusMeta[lesson.status]||statusMeta["Не отмечено"];
   return '<div class="calendar-event '+meta.className+(isVacationConflict(lesson)?" vacation-conflict":"")+'" data-open-lesson="'+lesson.id+'" style="top:'+top+'px;height:'+height+'px">'+statusButton(lesson)+'<strong>'+escapeStudentText(student.name)+'</strong><small>'+lesson.start+'–'+lesson.end+'</small></div>';
  }).join("");
  return '<div class="time-day-column" style="height:'+(hourCount*60)+'px">'+events+'</div>';
 }).join("");
 host.innerHTML='<div class="week-calendar"><div class="time-header" style="grid-template-columns:48px repeat('+visibleDays.length+',minmax(85px,1fr))"><div></div>'+headers+'</div><div class="time-body"><div class="time-labels" style="grid-template-rows:repeat('+hourCount+',60px)">'+labels+'</div><div class="time-columns" style="grid-template-columns:repeat('+visibleDays.length+',minmax(85px,1fr))">'+columns+'</div></div></div>';
}

function renderMiniCalendars(){
 const now=new Date();
 ["home","student"].forEach(prefix=>{
  const monthDate=miniMonths[prefix]||now;
  const year=monthDate.getFullYear(),month=monthDate.getMonth();
  const heading=document.getElementById(prefix+"MiniCalendarTitle");
  const host=document.getElementById(prefix+"MiniCalendar");
  if(!heading||!host)return;
  const title=monthDate.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  heading.textContent=title.charAt(0).toUpperCase()+title.slice(1);
  const offset=(new Date(year,month,1).getDay()+6)%7;
  const count=new Date(year,month+1,0).getDate();
  const labels=weekdays.map(day=>"<span>"+day+"</span>").join("");
  const blanks=Array.from({length:offset},()=>"<span></span>").join("");
  const dates=Array.from({length:count},(_,index)=>{
   const day=index+1,date=new Date(year,month,day),iso=formatLocalDate(date);
   const isToday=iso===formatLocalDate(now);
   if(prefix==="home"){
    const isSelected=iso===formatLocalDate(activeScheduleDate);
    return '<button type="button" class="mini-day '+(isToday?"today ":"")+(isSelected?"selected-date":"")+'" data-select-schedule-date="'+iso+'" aria-pressed="'+isSelected+'">'+day+'</button>';
   }
   return '<span class="'+(isToday?"today":"")+'">'+day+"</span>";
  }).join("");
  host.innerHTML=labels+blanks+dates;
 });
}

function renderStudentHistory(){
 const host=document.getElementById("historyTab");
 const studentId=document.getElementById("student-card").dataset.studentId;
 if(!host||!studentId)return;
 const today=formatLocalDate(new Date());
 const allRecords=lessonRecords.filter(item=>item.studentId===studentId);
 const summary=document.getElementById("studentLessonSummary");
 if(summary){
  const statuses=["Проведено","Сгорело","Перенесено","Не отмечено"];
  summary.innerHTML=statuses.map(status=>{
   const meta=statusMeta[status];
   const count=allRecords.filter(item=>item.status===status).length;
   return '<div><span class="history-status '+meta.className+'">'+meta.symbol+'</span><br>'+status+'<br><b>'+count+'</b></div>';
  }).join("");
 }
 const records=allRecords.filter(item=>compareDateValues(item.originalDate,today)<=0).sort((a,b)=>compareDateValues(b.originalDate,a.originalDate)||b.originalStart.localeCompare(a.originalStart));
 host.innerHTML=records.length?'<div class="lesson-history-list">'+records.map(item=>{
  const meta=statusMeta[item.status]||statusMeta["Не отмечено"];
  const date=formatDisplayDate(item.date);
  const moved=item.status==="Перенесено"?"<small>Исходно: "+formatDisplayDate(item.originalDate)+" · "+item.originalStart+"–"+item.originalEnd+"</small>":"";
  return '<button type="button" class="lesson-history-item" data-open-lesson="'+item.id+'"><span class="history-status '+meta.className+'">'+meta.symbol+'</span><div><strong>'+date+'</strong><span>'+item.start+'–'+item.end+'</span>'+moved+'</div><em>'+item.status+'</em></button>';
 }).join("")+'</div>':'<p class="muted">История занятий пока пуста.</p>';
}

function renderSchedule(){
 expireExpiredPackageLessons();
 ensureWeekLessons();
 renderBoard();
 renderCalendar();
 renderStudentHistory();
 renderMiniCalendars();
 document.dispatchEvent(new CustomEvent("schedule-rendered"));
}

export function hasScheduleConflict(lesson,date,start,end,options={}){
 const dayDate=parseLocalDate(date);
 if(!dayDate)return true;
 const day=weekdays[(dayDate.getDay()+6)%7];
 for(const student of studentRecords){
  if(student.id===options.ignoreStudentScheduleId)continue;
  if(student.status!=="Активный"||isStudentPausedOnDate(student,date))continue;
  if(student.id===lesson.studentId&&date===lesson.originalDate)continue;
  const slot=getScheduleForDate(student,date).find(item=>item.day===day);
  if(!slot)continue;
  if(start<slot.end&&end>slot.start)return true;
 }
 const excluded=new Set(options.excludeLessonIds||[]);
 return lessonRecords.some(item=>item.id!==lesson.id&&!excluded.has(item.id)&&item.date===date&&start<item.end&&end>item.start);
}
function openLesson(id){
 const lesson=lessonRecords.find(item=>item.id===id);
 if(!lesson)return;
 activeLessonId=id;
 const student=studentRecords.find(item=>item.id===lesson.studentId);
 document.getElementById("lessonModalTitle").textContent=student?student.name:"Занятие";
 document.getElementById("lessonOriginalTime").textContent="Исходное время: "+formatDisplayDate(lesson.originalDate||lesson.date)+" · "+(lesson.originalStart||lesson.start)+"–"+(lesson.originalEnd||lesson.end);
 document.getElementById("lessonStatus").value=lesson.status;
 setDateInput(document.getElementById("lessonNewDate"),lesson.date);
 document.getElementById("lessonNewStart").value=lesson.start;
 document.getElementById("lessonNewEnd").value=lesson.end;
 document.getElementById("lessonTransferReason").value=lesson.transferReason||"";
 document.getElementById("lessonTransferFields").classList.toggle("visible",lesson.status==="Перенесено");
 const history=Array.isArray(lesson.transferHistory)?lesson.transferHistory:[];
 document.getElementById("lessonTransferHistory").textContent=history.length?"История переносов: "+history.map(item=>(item.fromDate||"—")+" → "+(item.toDate||"—")+" · "+(item.status||"Перенесено")+(item.reason?" · "+item.reason:"")).join("; "):"";
 document.getElementById("lessonModal").classList.add("open");
 document.getElementById("lessonModal").setAttribute("aria-hidden","false");
}

function closeLesson(){
 document.getElementById("lessonModal").classList.remove("open");
 document.getElementById("lessonModal").setAttribute("aria-hidden","true");
 activeLessonId=null;
}

export function notifyVacationConflicts(){
 const conflicts=getVacationConflicts();
 if(!conflicts.length)return 0;
 const lines=conflicts.slice(0,12).map(lesson=>{
  const student=studentRecords.find(item=>item.id===lesson.studentId);
  return (student?.name||"Ученик")+" — "+formatDisplayDate(lesson.date)+", "+lesson.start+"–"+lesson.end;
 });
 const extra=conflicts.length>lines.length?"\nИ ещё занятий: "+(conflicts.length-lines.length):"";
 const open=confirm("Обнаружены занятия, которые попадают на отпуск преподавателя:\n\n"+lines.join("\n")+extra+"\n\nОни выделены нежным малиновым цветом. Перенести сейчас? Нажмите «ОК», чтобы открыть первое занятие, или «Отмена», чтобы сделать это позже.");
 if(open)openLesson(conflicts[0].id);
 return conflicts.length;
}

export function refreshSchedule(){
 renderSchedule();
}

export function initSchedule(){
 document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>{
  document.querySelectorAll("[data-view]").forEach(item=>item.classList.toggle("active",item===button));
  document.getElementById("boardView").style.display=button.dataset.view==="board"?"grid":"none";
  document.getElementById("calendarView").classList.toggle("active",button.dataset.view==="calendar");
 }));
 document.querySelectorAll("[data-mini-month]").forEach(button=>button.addEventListener("click",()=>{
  const prefix=button.dataset.miniCalendar;
  const current=miniMonths[prefix]||new Date();
  const direction=button.dataset.miniMonth==="next"?1:-1;
  miniMonths[prefix]=new Date(current.getFullYear(),current.getMonth()+direction,1);
  renderMiniCalendars();
 }));
 document.getElementById("homeMiniCalendar").addEventListener("click",event=>{
  const button=event.target.closest("[data-select-schedule-date]");
  if(!button)return;
  const date=parseLocalDate(button.dataset.selectScheduleDate);
  if(!date)return;
  activeScheduleDate=date;
  miniMonths.home=new Date(date.getFullYear(),date.getMonth(),1);
  renderSchedule();
 });
 document.addEventListener("open-student-lesson",event=>openLesson(event.detail.id));
 document.getElementById("closeLessonModal").addEventListener("click",closeLesson);
 document.getElementById("lessonModal").addEventListener("click",event=>{if(event.target.id==="lessonModal")closeLesson()});
 document.getElementById("lessonStatus").addEventListener("change",event=>{
  document.getElementById("lessonTransferFields").classList.toggle("visible",event.target.value==="Перенесено");
 });
 document.getElementById("lessonForm").addEventListener("submit",event=>{
  event.preventDefault();
  const lesson=lessonRecords.find(item=>item.id===activeLessonId);
  if(!lesson)return;
  const status=document.getElementById("lessonStatus").value;
  const payload={lessonId:lesson.id,status};
  if(status==="Перенесено"){
   payload.date=parseDateInput(document.getElementById("lessonNewDate").value);
   payload.start=document.getElementById("lessonNewStart").value;
   payload.end=document.getElementById("lessonNewEnd").value;
   payload.reason=document.getElementById("lessonTransferReason").value;
   if(!payload.date||!payload.start||!payload.end||payload.start>=payload.end){alert("Укажите корректные дату и время переноса. Дата — ДД.ММ.ГГГГ.");return;}
   if(!["Перенос","Форс-мажор"].includes(payload.reason)){alert("Выберите причину переноса.");return;}
  }
  document.dispatchEvent(new CustomEvent("request-shared-lesson-update",{detail:payload}));
  if(!payload.success){
   alert(status==="Перенесено"?"Не удалось выполнить перенос. Проверьте дату, время, расписание и отсутствие конфликтов.":"Не удалось сохранить статус занятия.");
   return;
  }
  closeLesson();
  renderSchedule();
 });
 document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-open-lesson]");
  if(trigger)openLesson(trigger.dataset.openLesson);
 });
 renderSchedule();
}
