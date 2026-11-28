import {themes,vacationPeriods,weekdays,selectedWorkdays,saveAppData} from "../data.js";
import {refreshSchedule} from "../schedule/schedule.js";

function formatDate(value){
 const [year,month,day]=value.split("-");
 return day+"."+month+"."+year.slice(-2);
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
 document.querySelectorAll("[data-workday]").forEach(input=>{
  input.checked=selectedWorkdays.includes(input.dataset.workday);
  input.addEventListener("change",()=>{
   const day=input.dataset.workday;
   if(!input.checked&&!selectedWorkdays.includes(day))return;
   if(!input.checked&&selectedWorkdays.length===1){input.checked=true;alert("Нужно оставить хотя бы один рабочий день.");return;}
   if(input.checked&&!selectedWorkdays.includes(day))selectedWorkdays.push(day);
   if(!input.checked){const index=selectedWorkdays.indexOf(day);if(index>=0)selectedWorkdays.splice(index,1);}
   selectedWorkdays.sort((a,b)=>weekdays.indexOf(a)-weekdays.indexOf(b));
   saveAppData();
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
  const from=document.getElementById("vacFrom").value,to=document.getElementById("vacTo").value;
  if(!from||!to){alert("Укажите обе даты отпуска.");return}
  if(from>to){alert("Дата окончания отпуска не может быть раньше даты начала.");return}
  if(vacationPeriods.some(v=>from<=v.to&&to>=v.from)){
   alert("Этот период пересекается с уже добавленным отпуском.");
   return;
  }
  vacationPeriods.push({from,to});
  saveAppData();
  renderVacations();
  document.getElementById("vacFrom").value="";
  document.getElementById("vacTo").value="";
 });
 renderVacations();
}
