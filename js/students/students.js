import {studentRecords,weekdays,lessonRecords,generatePastLessons,formatLocalDate,saveAppData} from "../data.js";
import {escapeStudentText} from "../utils.js";
import {refreshSchedule} from "../schedule/schedule.js";

let currentStudent=studentRecords[0];
let navigateToPage;

function renderStudentGroups(){
 const host=document.getElementById("studentsAll");
 const ordered=[...studentRecords].sort((a,b)=>{
  const rank=s=>s.status==="На паузе"?2:s.frequency===2?0:1;
  return rank(a)-rank(b);
 });
 host.innerHTML=ordered.length?ordered.map(student=>{
  const days=(student.schedule||[]).map(item=>item.day).join(", ");
  return '<button class="student-card" type="button" data-student-id="'+student.id+'"><strong>'+(student.emoji?student.emoji+" ":"")+escapeStudentText(student.name)+'</strong><p>Статус: '+student.status+'</p><p>Дни недели: '+days+'</p><p>Уроков в неделю: '+student.frequency+'</p><p>Абонемент: '+student.packageSize+' занятий</p></button>';
 }).join(""):'<div class="student-empty">Пока нет учеников</div>';
 host.querySelectorAll("[data-student-id]").forEach(button=>button.addEventListener("click",()=>showStudent(button.dataset.studentId)));
}

function renderScheduleEditor(schedule){
 const host=document.getElementById("studentScheduleEditor");
 host.innerHTML=weekdays.map(day=>{
  const slot=schedule.find(item=>item.day===day);
  return '<div class="student-schedule-row"><label><input type="checkbox" data-schedule-day="'+day+'" '+(slot?"checked":"")+'> '+day+'</label><input type="time" data-schedule-start="'+day+'" value="'+(slot?slot.start:"")+'" '+(slot?"":"disabled")+' aria-label="Начало занятия, '+day+'"><span>—</span><input type="time" data-schedule-end="'+day+'" value="'+(slot?slot.end:"")+'" '+(slot?"":"disabled")+' aria-label="Окончание занятия, '+day+'"></div>';
 }).join("");
 host.querySelectorAll("[data-schedule-day]").forEach(input=>input.addEventListener("change",()=>{
  const values=readScheduleEditor(false);
  if(input.checked&&!values.some(item=>item.day===input.value))values.push({day:input.value,start:"",end:""});
  renderScheduleEditor(values);
 }));
}

function readScheduleEditor(validate=true){
 const result=[];
 document.querySelectorAll("[data-schedule-day]:checked").forEach(check=>{
  const day=check.dataset.scheduleDay;
  const start=document.querySelector('[data-schedule-start="'+day+'"]').value;
  const end=document.querySelector('[data-schedule-end="'+day+'"]').value;
  if(validate&&(!start||!end||start>=end))throw new Error("Укажите корректное время начала и окончания для "+day+".");
  result.push({day,start,end});
 });
 return result.sort((a,b)=>weekdays.indexOf(a.day)-weekdays.indexOf(b.day));
}

function showStudent(id){
 currentStudent=studentRecords.find(student=>student.id===id)||studentRecords[0];
 document.getElementById("studentDetailName").textContent=(currentStudent.emoji?currentStudent.emoji+" ":"")+currentStudent.name;
 document.getElementById("studentStatus").value=currentStudent.status;
 document.getElementById("lessonsPerWeek").value=String(currentStudent.frequency);
 document.getElementById("packageSize").value=String(currentStudent.packageSize);
 document.getElementById("scheduleStartDate").value=currentStudent.scheduleStartDate||(currentStudent.scheduleVersions||[]).slice(-1)[0]?.from||"";
 document.getElementById("historyStartDate").value=currentStudent.historyStartDate||"";
 renderScheduleEditor(currentStudent.schedule||[]);
 document.getElementById("student-card").dataset.studentId=currentStudent.id;
 navigateToPage("student-card");
 refreshSchedule();
}

function closeStudentModal(){
 document.getElementById("studentModal").classList.remove("open");
 document.getElementById("studentModal").setAttribute("aria-hidden","true");
}

function renderNewStudentTimes(){
 const selected=[...document.querySelectorAll("#newStudentDays input:checked")].map(input=>input.value);
 const host=document.getElementById("newStudentScheduleTimes");
 const previous=new Map([...host.querySelectorAll("[data-new-start]")].map(input=>[input.dataset.newStart,{
  start:input.value,
  end:host.querySelector('[data-new-end="'+input.dataset.newStart+'"]').value
 }]));
 host.innerHTML=selected.map(day=>{
  const time=previous.get(day)||{start:"",end:""};
  return '<div class="new-student-time-row"><strong>'+day+'</strong><label>С<input type="time" data-new-start="'+day+'" value="'+time.start+'" required></label><label>До<input type="time" data-new-end="'+day+'" value="'+time.end+'" required></label></div>';
 }).join("");
}

function saveStudentSchedule(){
 let schedule;
 try{schedule=readScheduleEditor(true)}catch(error){alert(error.message);return}
 if(schedule.length!==2&&schedule.length!==3){alert("В расписании должно быть 2 или 3 дня в неделю.");return}
 const previousSchedule=currentStudent.schedule||[];
 const changed=JSON.stringify(schedule)!==JSON.stringify(previousSchedule);
 const today=formatLocalDate(new Date());
 const enteredDate=document.getElementById("scheduleStartDate").value;
 let effectiveDate=enteredDate||today;
 if(changed&&effectiveDate<today)effectiveDate=today;
 const futureLessons=lessonRecords.some(item=>item.studentId===currentStudent.id&&item.date>=today&&item.status==="Не отмечено");
 if(changed&&futureLessons){
  const answer=prompt("С какой даты применить новое расписание? Введите дату в формате ГГГГ-ММ-ДД.",effectiveDate);
  if(answer===null)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(answer)){alert("Введите дату в формате ГГГГ-ММ-ДД.");return}
  const parsed=new Date(answer+"T00:00:00");
  if(Number.isNaN(parsed.getTime())||formatLocalDate(parsed)!==answer){alert("Укажите существующую календарную дату.");return}
  if(answer<today){alert("Новое расписание можно применять только с сегодняшнего или будущего дня.");return}
  effectiveDate=answer;
 }
 if(changed&&effectiveDate<today){alert("Новое расписание можно применять только с сегодняшнего или будущего дня.");return}
 const versions=(currentStudent.scheduleVersions||[]).map(version=>({from:version.from,schedule:version.schedule}));
 if(!versions.length){
  let firstDate=document.getElementById("historyStartDate").value||currentStudent.historyStartDate||currentStudent.scheduleStartDate||effectiveDate;
  if(changed&&firstDate>=effectiveDate){
   const answer=prompt("С какой даты действовало прежнее расписание?",currentStudent.scheduleStartDate||today);
   if(answer===null)return;
   const parsed=new Date(answer+"T00:00:00");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(answer)||Number.isNaN(parsed.getTime())||formatLocalDate(parsed)!==answer||answer>=effectiveDate){alert("Укажите корректную дату начала прежнего расписания, которая раньше даты нового расписания.");return}
   firstDate=answer;
  }
  versions.push({from:firstDate,schedule:previousSchedule});
  currentStudent.historyStartDate=firstDate;
 }
 if(changed){
  versions.sort((a,b)=>a.from.localeCompare(b.from));
  const latest=versions[versions.length-1];
  if(effectiveDate<latest.from){alert("Дата нового расписания не может быть раньше начала последней версии.");return}
  if(effectiveDate===latest.from)latest.schedule=schedule;
  else versions.push({from:effectiveDate,schedule});
 }
 if(changed){
  for(let i=lessonRecords.length-1;i>=0;i--){
   const lesson=lessonRecords[i];
   if(lesson.studentId===currentStudent.id&&lesson.date>=effectiveDate&&lesson.status==="Не отмечено")lessonRecords.splice(i,1);
  }
 }
 versions.sort((a,b)=>a.from.localeCompare(b.from));
 currentStudent.scheduleVersions=versions;
 currentStudent.schedule=schedule;
 currentStudent.days=schedule.map(item=>item.day);
 currentStudent.frequency=schedule.length;
 currentStudent.scheduleStartDate=versions[versions.length-1].from;
 currentStudent.historyStartDate=document.getElementById("historyStartDate").value||currentStudent.historyStartDate||versions[0].from;
 saveAppData();
 document.getElementById("lessonsPerWeek").value=String(schedule.length);
 document.getElementById("scheduleStartDate").value=currentStudent.scheduleStartDate;
 document.getElementById("historyStartDate").value=currentStudent.historyStartDate;
 renderScheduleEditor(schedule);
 renderStudentGroups();
 refreshSchedule();
 alert("Расписание сохранено.");
}
function fillStudentHistory(){
 const fromDate=document.getElementById("historyStartDate").value||currentStudent.historyStartDate;
 if(!(currentStudent.scheduleVersions||[]).length){alert("Сначала сохраните дату начала действия расписания.");return}
 if(!fromDate){alert("Укажите дату, с которой заполнить историю занятий.");return}
 if(fromDate>formatLocalDate(new Date())){alert("Дата начала истории не может быть в будущем.");return}
 const firstVersion=currentStudent.scheduleVersions.slice().sort((a,b)=>a.from.localeCompare(b.from))[0];
 if(fromDate<firstVersion.from){alert("Нельзя заполнить историю раньше начала сохранённой версии расписания.");return}
 const confirmed=confirm("Приложение рассчитает занятия по расписанию с "+fromDate+" по сегодня, пропустит даты отпуска и предложит отметить все найденные занятия как «Проведено». Продолжить?");
 if(!confirmed)return;
 const created=generatePastLessons(currentStudent,fromDate);
 saveAppData();
 refreshSchedule();
 alert(created.length?"Добавлено занятий в историю: "+created.length+". Все они отмечены как «Проведено». Вы можете изменить статус каждого занятия в расписании.":"Новых занятий для истории не найдено.");
}

export function initStudents(openPage){
 navigateToPage=openPage;
 document.getElementById("addStudentButton").addEventListener("click",()=>{
  document.getElementById("studentForm").reset();
  document.getElementById("newStudentScheduleStartDate").value=formatLocalDate(new Date());
  renderNewStudentTimes();
  document.getElementById("studentModal").classList.add("open");
  document.getElementById("studentModal").setAttribute("aria-hidden","false");
 });
 document.getElementById("cancelAddStudent").addEventListener("click",closeStudentModal);
 document.getElementById("studentModal").addEventListener("click",event=>{if(event.target.id==="studentModal")closeStudentModal()});
 document.getElementById("newStudentDays").addEventListener("change",renderNewStudentTimes);
 document.getElementById("studentForm").addEventListener("submit",event=>{
  event.preventDefault();
  const name=document.getElementById("newStudentName").value.trim();
  const days=[...document.querySelectorAll("#newStudentDays input:checked")].map(input=>input.value);
  const frequency=Number(document.getElementById("newStudentFrequency").value);
  if(!name)return;
  if(days.length!==frequency){alert("Выберите ровно "+frequency+" дня недели.");return}
  const schedule=days.map(day=>({
   day,
   start:document.querySelector('[data-new-start="'+day+'"]').value,
   end:document.querySelector('[data-new-end="'+day+'"]').value
  }));
  if(schedule.some(item=>!item.start||!item.end||item.start>=item.end)){alert("Укажите корректное время начала и окончания для каждого дня.");return}
  studentRecords.push({
   id:"student-"+Date.now(),name,
   emoji:document.getElementById("newStudentEmoji").value.trim(),
   status:document.getElementById("newStudentStatus").value,
   days,frequency,
   packageSize:Number(document.getElementById("newStudentPackage").value),
   schedule,
   scheduleStartDate:document.getElementById("newStudentScheduleStartDate").value,
   historyStartDate:document.getElementById("newStudentScheduleStartDate").value,
   scheduleVersions:[{from:document.getElementById("newStudentScheduleStartDate").value,schedule}]
  });
  saveAppData();
  renderStudentGroups();
  closeStudentModal();
  refreshSchedule();
 });
 document.getElementById("backStudents").addEventListener("click",()=>openPage("students"));
 document.getElementById("saveStudentSchedule").addEventListener("click",saveStudentSchedule);
 document.getElementById("generateStudentHistory").addEventListener("click",fillStudentHistory);
 document.getElementById("studentStatus").addEventListener("change",event=>{currentStudent.status=event.target.value;saveAppData();renderStudentGroups()});
 document.getElementById("packageSize").addEventListener("change",event=>{currentStudent.packageSize=Number(event.target.value);saveAppData();renderStudentGroups()});
 document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{
  document.querySelectorAll("[data-tab]").forEach(item=>item.classList.toggle("active",item===button));
  document.querySelectorAll(".tab-content").forEach(item=>item.classList.toggle("active",item.id===button.dataset.tab));
 }));
 renderStudentGroups();
}
