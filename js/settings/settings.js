import {themes,studentRecords,vacationPeriods,weekdays,selectedWorkdays,packageOptions,appSettings,saveAppData,formatDisplayDate,compareDateValues,applyVacationExtensions} from "../data.js?v=20261218-5";
import {parseDateInput} from "../date-inputs.js";
import {refreshSchedule,notifyVacationConflicts} from "../schedule/schedule.js?v=20261218-5";

function formatDate(value){return formatDisplayDate(value);}

function renderLessonDurationOptions(){
 const host=document.getElementById("lessonDurationOptionsList");
 if(!host)return;
 const options=(appSettings.lessonDurationOptions||[45,60,90]).slice().sort((a,b)=>a-b);
 const enabled=(appSettings.enabledLessonDurations||[]).map(Number);
 host.innerHTML=options.map(value=>'<label class="lesson-duration-option"><input type="checkbox" data-lesson-duration="'+value+'"'+(enabled.includes(Number(value))?' checked':'')+'><span>'+value+' минут</span></label>').join("");
 host.querySelectorAll("[data-lesson-duration]").forEach(input=>input.addEventListener("change",()=>{
  const value=Number(input.dataset.lessonDuration);
  const previous=appSettings.enabledLessonDurations.slice();
  if(input.checked){
   if(!appSettings.enabledLessonDurations.includes(value))appSettings.enabledLessonDurations.push(value);
  }else{
   appSettings.enabledLessonDurations=appSettings.enabledLessonDurations.filter(item=>Number(item)!==value);
  }
  if(!saveAppData()){
   appSettings.enabledLessonDurations=previous;
   renderLessonDurationOptions();
   return;
  }
  renderLessonDurationOptions();
  document.dispatchEvent(new Event("lesson-durations-changed"));
 }));
}

function renderPackageOptions(){
 const host=document.getElementById("packageOptionsList");
 if(!host)return;
 host.innerHTML=packageOptions.slice().sort((a,b)=>a-b).map(value=>'<span class="package-option-chip">'+value+' занятий'+(value===8||value===12?'<small>стандартный</small>':'<button type="button" data-remove-package-option="'+value+'" aria-label="Удалить вариант">×</button>')+'</span>').join("");
 host.querySelectorAll("[data-remove-package-option]").forEach(button=>button.addEventListener("click",()=>{
  const value=Number(button.dataset.removePackageOption);
  const previous=packageOptions.slice();
  const index=packageOptions.indexOf(value);
  if(index>=0)packageOptions.splice(index,1);
  if(!saveAppData()){
   packageOptions.splice(0,packageOptions.length,...previous);
   return;
  }
  renderPackageOptions();
 }));
}

let editingVacationIndex=null;

function renderVacations(){
 const html=vacationPeriods
  .map((item,index)=>({...item,index}))
  .sort((a,b)=>compareDateValues(a.from,b.from))
  .map(item=>'<div class="vacation-item"><span>• '+formatDate(item.from)+(item.from===item.to?"":" — "+formatDate(item.to))+'</span><div class="vacation-actions"><button type="button" class="btn" data-edit-vacation="'+item.index+'">Изменить</button><button type="button" class="btn" data-delete-vacation="'+item.index+'">Удалить</button></div></div>')
  .join("")||'<p class="muted">Даты отпуска не добавлены.</p>';
 const settingsList=document.getElementById("vacationList");
 const summary=document.getElementById("vacationSummary");
 if(settingsList)settingsList.innerHTML=html;
 if(summary)summary.innerHTML=vacationPeriods
  .slice().sort((a,b)=>compareDateValues(a.from,b.from))
  .map(item=>"<p>• "+formatDate(item.from)+(item.from===item.to?"":" — "+formatDate(item.to))+"</p>").join("")||'<p class="muted">Даты отпуска не добавлены.</p>';
 if(settingsList){
  settingsList.querySelectorAll("[data-edit-vacation]").forEach(button=>button.addEventListener("click",()=>{
   const index=Number(button.dataset.editVacation);
   const item=vacationPeriods[index];
   if(!item)return;
   editingVacationIndex=index;
   document.getElementById("vacFrom").value=item.from;
   document.getElementById("vacTo").value=item.to;
   document.getElementById("addVacation").textContent="Сохранить изменения";
   document.getElementById("cancelVacationEdit").hidden=false;
   document.getElementById("vacFrom").focus();
  }));
  settingsList.querySelectorAll("[data-delete-vacation]").forEach(button=>button.addEventListener("click",()=>{
   const index=Number(button.dataset.deleteVacation);
   const item=vacationPeriods[index];
   if(!item)return;
   const label=formatDate(item.from)+(item.from===item.to?"":" — "+formatDate(item.to));
   if(!confirm("Удалить период отпуска "+label+"?"))return;
   const previousVacations=vacationPeriods.map(value=>({...value}));
   const previousPackageDates=studentRecords.flatMap(student=>(student.packages||[]).map(pkg=>({pkg,baseEndDate:pkg.baseEndDate,endDate:pkg.endDate})));
   vacationPeriods.splice(index,1);
   applyVacationExtensions();
   if(!saveAppData()){
    vacationPeriods.splice(0,vacationPeriods.length,...previousVacations);
    previousPackageDates.forEach(({pkg,baseEndDate,endDate})=>{
     if(baseEndDate===undefined)delete pkg.baseEndDate;else pkg.baseEndDate=baseEndDate;
     if(endDate===undefined)delete pkg.endDate;else pkg.endDate=endDate;
    });
    renderVacations();
    return;
   }
   if(editingVacationIndex===index)cancelVacationEdit();
   else if(editingVacationIndex!==null&&index<editingVacationIndex)editingVacationIndex--;
   renderVacations();
   document.dispatchEvent(new Event("vacations-changed"));
   refreshSchedule();
   notifyVacationConflicts();
  }));
 }
}

function cancelVacationEdit(){
 editingVacationIndex=null;
 document.getElementById("vacFrom").value="";
 document.getElementById("vacTo").value="";
 document.getElementById("addVacation").textContent="Добавить отпуск";
 document.getElementById("cancelVacationEdit").hidden=true;
}

export function initSettings(){
 const scheduleStart=document.getElementById("scheduleStartTime");
 const scheduleEnd=document.getElementById("scheduleEndTime");
 const saveScheduleRange=document.getElementById("saveScheduleTimeRange");
 if(scheduleStart&&scheduleEnd&&saveScheduleRange){
  scheduleStart.value=appSettings.scheduleStartTime||"10:00";
  scheduleEnd.value=appSettings.scheduleEndTime||"23:00";
  saveScheduleRange.addEventListener("click",()=>{
   const start=scheduleStart.value,end=scheduleEnd.value;
   if(!start||!end||start>=end){alert("Время окончания должно быть позже времени начала.");return;}
   const previousStart=appSettings.scheduleStartTime,previousEnd=appSettings.scheduleEndTime;
   appSettings.scheduleStartTime=start;
   appSettings.scheduleEndTime=end;
   if(!saveAppData()){
    appSettings.scheduleStartTime=previousStart;
    appSettings.scheduleEndTime=previousEnd;
    scheduleStart.value=previousStart||"10:00";
    scheduleEnd.value=previousEnd||"23:00";
    return;
   }
   refreshSchedule();
  });
 }

 const packageDuration=document.getElementById("packageDurationDays");
 const savePackageDuration=document.getElementById("savePackageDuration");
 if(packageDuration&&savePackageDuration){
  packageDuration.value=String(appSettings.packageDurationDays||40);
  savePackageDuration.addEventListener("click",()=>{
   const value=Number(packageDuration.value);
   if(!Number.isInteger(value)||value<1){alert("Укажите целое количество календарных дней больше нуля.");packageDuration.focus();return;}
   const previous=appSettings.packageDurationDays;
   appSettings.packageDurationDays=value;
   if(!saveAppData()){
    appSettings.packageDurationDays=previous;
    packageDuration.value=String(previous||40);
    return;
   }
   document.dispatchEvent(new Event("package-duration-setting-changed"));
  });
 }
 const durationLimit=document.getElementById("durationLimitEnabled");
 if(durationLimit){
  durationLimit.checked=appSettings.durationLimitEnabled!==false;
  durationLimit.addEventListener("change",()=>{
   const previous=appSettings.durationLimitEnabled;
   appSettings.durationLimitEnabled=durationLimit.checked;
   if(!saveAppData()){
    appSettings.durationLimitEnabled=previous;
    durationLimit.checked=previous!==false;
    return;
   }
   refreshSchedule();
  });
 }
 const historyMode=document.getElementById("historyPackageMode");
 if(historyMode){
  historyMode.value=appSettings.historyPackageMode||"dates";
  historyMode.addEventListener("change",()=>{
   const previous=appSettings.historyPackageMode;
   appSettings.historyPackageMode=historyMode.value;
   if(!saveAppData()){appSettings.historyPackageMode=previous;historyMode.value=previous;}
   else document.dispatchEvent(new Event("history-package-mode-changed"));
  });
 }
 document.querySelectorAll("[data-workday]").forEach(input=>{
  input.checked=selectedWorkdays.includes(input.dataset.workday);
  input.addEventListener("change",()=>{
   const day=input.dataset.workday;
   const previous=selectedWorkdays.slice();
   if(!input.checked&&!selectedWorkdays.includes(day))return;
   if(!input.checked&&selectedWorkdays.length===1){input.checked=true;alert("Нужно оставить хотя бы один рабочий день.");return;}
   if(input.checked&&!selectedWorkdays.includes(day))selectedWorkdays.push(day);
   if(!input.checked){const index=selectedWorkdays.indexOf(day);if(index>=0)selectedWorkdays.splice(index,1);}
   selectedWorkdays.sort((a,b)=>weekdays.indexOf(a)-weekdays.indexOf(b));
   if(!saveAppData()){
    selectedWorkdays.splice(0,selectedWorkdays.length,...previous);
    input.checked=selectedWorkdays.includes(day);
    return;
   }
   refreshSchedule();
  });
 });
 document.querySelectorAll("[data-theme]").forEach(b=>b.addEventListener("click",()=>{
  const v=themes[b.dataset.theme];
  if(!v)return;
  ["--bg","--sidebar","--accent","--soft","--accent-dark"].forEach((name,i)=>document.documentElement.style.setProperty(name,v[i]));
  document.querySelectorAll("[data-theme]").forEach(x=>x.style.outline=x===b?"2px solid var(--accent)":"none");
 }));
 document.getElementById("cancelVacationEdit").addEventListener("click",cancelVacationEdit);
 document.getElementById("addVacation").addEventListener("click",()=>{
  const from=parseDateInput(document.getElementById("vacFrom").value),to=parseDateInput(document.getElementById("vacTo").value);
  if(!from||!to){alert("Укажите обе корректные даты отпуска в формате ДД.ММ.ГГГГ.");return}
  if(compareDateValues(from,to)>0){alert("Дата окончания отпуска не может быть раньше даты начала.");return}
  if(vacationPeriods.some((v,index)=>index!==editingVacationIndex&&compareDateValues(from,v.to)<=0&&compareDateValues(to,v.from)>=0)){
   alert("Этот период пересекается с уже добавленным отпуском.");
   return;
  }
  const previousVacations=vacationPeriods.map(item=>({...item}));
  const previousPackageDates=studentRecords.flatMap(student=>(student.packages||[]).map(pkg=>({pkg,baseEndDate:pkg.baseEndDate,endDate:pkg.endDate})));
  if(editingVacationIndex===null)vacationPeriods.push({from,to});
  else vacationPeriods[editingVacationIndex]={from,to};
  applyVacationExtensions();
  if(!saveAppData()){
   vacationPeriods.splice(0,vacationPeriods.length,...previousVacations);
   previousPackageDates.forEach(({pkg,baseEndDate,endDate})=>{
    if(baseEndDate===undefined)delete pkg.baseEndDate;else pkg.baseEndDate=baseEndDate;
    if(endDate===undefined)delete pkg.endDate;else pkg.endDate=endDate;
   });
   renderVacations();
   return;
  }
  cancelVacationEdit();
  renderVacations();
  document.dispatchEvent(new Event("vacations-changed"));
  refreshSchedule();
  notifyVacationConflicts();
 });
 document.getElementById("addLessonDuration").addEventListener("click",()=>{
  const input=document.getElementById("newLessonDuration");
  const value=Number(input.value);
  if(!Number.isInteger(value)||value<1){alert("Введите целое количество минут больше нуля.");return;}
  if((appSettings.lessonDurationOptions||[]).includes(value)){alert("Такой вариант продолжительности уже существует.");return;}
  const previousOptions=appSettings.lessonDurationOptions.slice();
  const previousEnabled=appSettings.enabledLessonDurations.slice();
  appSettings.lessonDurationOptions.push(value);
  appSettings.lessonDurationOptions.sort((a,b)=>a-b);
  appSettings.enabledLessonDurations.push(value);
  appSettings.enabledLessonDurations.sort((a,b)=>a-b);
  if(!saveAppData()){
   appSettings.lessonDurationOptions=previousOptions;
   appSettings.enabledLessonDurations=previousEnabled;
   return;
  }
  input.value="";
  renderLessonDurationOptions();
  document.dispatchEvent(new Event("lesson-durations-changed"));
 });
 document.getElementById("addPackageOption").addEventListener("click",()=>{
  const input=document.getElementById("newPackageOption");
  const value=Number(input.value);
  if(!Number.isInteger(value)||value<1){alert("Введите целое число занятий больше нуля.");return;}
  if(packageOptions.includes(value)){alert("Такой вариант уже существует.");return;}
  const previous=packageOptions.slice();
  packageOptions.push(value);packageOptions.sort((a,b)=>a-b);
  if(!saveAppData()){
   packageOptions.splice(0,packageOptions.length,...previous);
   return;
  }
  input.value="";renderPackageOptions();
 });
 renderVacations();
 renderPackageOptions();
 renderLessonDurationOptions();
}
