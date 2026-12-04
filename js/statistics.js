import {compareDateValues,studentRecords} from "./data.js?v=20261204-1";
import {escapeStudentText} from "./utils.js";

const monthNames=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const money=value=>Number(value||0).toLocaleString("ru-RU")+" ₽";
const dateForStatistics=pkg=>{
 if(!pkg.paymentDate)return "";
 return pkg.firstLessonDate&&compareDateValues(pkg.paymentDate,pkg.firstLessonDate)<0?pkg.firstLessonDate:pkg.paymentDate;
};

function collectPayments(){
 const records=[];
 studentRecords.forEach(student=>{
  (student.packages||[]).forEach(pkg=>{
   const date=dateForStatistics(pkg);
   if(!date||pkg.price===null||pkg.price===undefined||!Number.isFinite(Number(pkg.price)))return;
   const [day,month,year]=date.split(".").map(Number);
   records.push({year,month:month-1,student:student.name,number:pkg.number,amount:Number(pkg.price)});
  });
 });
 return records;
}

function renderStatistics(){
 const host=document.getElementById("statisticsYears");
 if(!host)return;
 const records=collectPayments();
 const currentYear=new Date().getFullYear();
 const years=[...new Set([currentYear,...records.map(item=>item.year)])].sort((a,b)=>b-a);
 host.innerHTML=years.map(year=>{
  const yearRecords=records.filter(item=>item.year===year);
  const yearTotal=yearRecords.reduce((sum,item)=>sum+item.amount,0);
  const months=monthNames.map((name,index)=>{
   const items=yearRecords.filter(item=>item.month===index).sort((a,b)=>a.student.localeCompare(b.student,"ru")||(Number(a.number)||0)-(Number(b.number)||0));
   const total=items.reduce((sum,item)=>sum+item.amount,0);
   const rows=items.length?'<div class="statistics-entries"><div class="statistics-entry statistics-entry-header"><span>Ученик</span><span>Абонемент</span><span>Сумма</span></div>'+items.map(item=>'<div class="statistics-entry"><span>'+escapeStudentText(item.student)+'</span><span>'+(item.number?'№ '+escapeStudentText(String(item.number)):'—')+'</span><strong>'+money(item.amount)+'</strong></div>').join("")+'</div>':'<div class="statistics-empty">Оплат пока нет.</div>';
   return '<details class="statistics-month"><summary><span>'+name+'</span><span class="statistics-month-total">'+money(total)+'</span></summary>'+rows+'</details>';
  }).join("");
  return '<details class="statistics-year" '+(year===currentYear?'open':'')+'><summary><span>'+year+' год</span><span class="statistics-year-total">'+money(yearTotal)+'</span></summary><div class="statistics-months">'+months+'<div class="statistics-year-footer"><span>Итого за '+year+' год</span><span>'+money(yearTotal)+'</span></div></div></details>';
 }).join("")||'<div class="statistics-years-empty">Пока нет данных для статистики.</div>';
}

export function initStatistics(){
 renderStatistics();
 document.querySelectorAll('[data-page="statistics"]').forEach(button=>button.addEventListener("click",renderStatistics));
 document.addEventListener("statistics-refresh",renderStatistics);
}
