import {themes,studentRecords,vacationPeriods,weekdays,selectedWorkdays,packageOptions,appSettings,saveAppData,formatDisplayDate,applyVacationExtensions} from "../data.js";
import {parseDateInput} from "../date-inputs.js";
import {refreshSchedule,notifyVacationConflicts} from "../schedule/schedule.js";

function formatDate(value){return formatDisplayDate(value);}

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

function renderVacations(){
 const html=vacationPeriods
  .slice()
  .sort((a,b)=>a.from.localeCompare(b.from))
  .map(item=>"<p>• "+formatDate(item.from)+(item.from===item.to?"":" — "+formatDate(item.to))+"</p>")
  .join("")||'<p class="muted">Даты отпуска не добавлены.</p>';
 const settingsList=document.getElementById("vacationList");
 const summary=document.getElementById("vacationSummary");
 if(settingsList)settingsList.innerHTML=html;
 if(summary)summary.innerHTML=html;
}

export function initSettings(){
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
 document.getElementById("addVacation").addEventListener("click",()=>{
  const from=parseDateInput(document.getElementById("vacFrom").value),to=parseDateInput(document.getElementById("vacTo").value);
  if(!from||!to){alert("Укажите обе корректные даты отпуска в формате ДД.ММ.ГГГГ.");return}
  if(from>to){alert("Дата окончания отпуска не может быть раньше даты начала.");return}
  if(vacationPeriods.some(v=>from<=v.to&&to>=v.from)){
   alert("Этот период пересекается с уже добавленным отпуском.");
   return;
  }
  const previousVacations=vacationPeriods.map(item=>({...item}));
  const previousPackageDates=studentRecords.flatMap(student=>(student.packages||[]).map(pkg=>({pkg,baseEndDate:pkg.baseEndDate,endDate:pkg.endDate})));
  vacationPeriods.push({from,to});
  applyVacationExtensions();
  if(!saveAppData()){
   vacationPeriods.splice(0,vacationPeriods.length,...previousVacations);
   previousPackageDates.forEach(({pkg,baseEndDate,endDate})=>{
    if(baseEndDate===undefined)delete pkg.baseEndDate;else pkg.baseEndDate=baseEndDate;
    if(endDate===undefined)delete pkg.endDate;else pkg.endDate=endDate;
   });
   return;
  }
  renderVacations();
  document.dispatchEvent(new Event("vacations-changed"));
  refreshSchedule();
  notifyVacationConflicts();
  document.getElementById("vacFrom").value="";
  document.getElementById("vacTo").value="";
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
}
