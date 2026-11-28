const studentRecords=[{id:"valeria",name:"Валерия",emoji:"",status:"Активный",days:["Пн","Чт"],frequency:2,packageSize:8}];
let currentStudent=studentRecords[0];
let navigateToPage;
const weekdays=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"],selectedDays=new Set(["Пн","Чт"]);
const daysMenu=document.getElementById("daysMenu"),dayChips=document.getElementById("dayChips");
function renderStudentGroups(){
 const host=document.getElementById("studentsAll");
 const ordered=[...studentRecords].sort((a,b)=>{const rank=s=>s.status==="На паузе"?2:s.frequency===2?0:1;return rank(a)-rank(b);});
 host.innerHTML=ordered.length?ordered.map(s=>'<button class="student-card" type="button" data-student-id="'+s.id+'"><strong>'+(s.emoji?s.emoji+" ":"")+escapeStudentText(s.name)+'</strong><p>Статус: '+s.status+'</p><p>Дни недели: '+s.days.join(", ")+'</p><p>Уроков в неделю: '+s.frequency+'</p><p>Абонемент: '+s.packageSize+' занятий</p></button>').join(""):'<div class="student-empty">Пока нет учеников</div>';
 document.querySelectorAll("[data-student-id]").forEach(b=>b.addEventListener("click",()=>showStudent(b.dataset.studentId)));
}
function escapeStudentText(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function showStudent(id){currentStudent=studentRecords.find(s=>s.id===id)||studentRecords[0];document.getElementById("studentDetailName").textContent=(currentStudent.emoji?currentStudent.emoji+" ":"")+currentStudent.name;document.getElementById("studentStatus").value=currentStudent.status;document.getElementById("lessonsPerWeek").value=String(currentStudent.frequency);document.getElementById("packageSize").value=String(currentStudent.packageSize);selectedDays.clear();currentStudent.days.forEach(d=>selectedDays.add(d));renderDays();navigateToPage("student-card")}
function closeStudentModal(){document.getElementById("studentModal").classList.remove("open");document.getElementById("studentModal").setAttribute("aria-hidden","true")}
function renderDays(){dayChips.innerHTML=[...selectedDays].map(d=>'<span class="chip">'+d+'</span>').join("")||'<span class="muted">Выбрать дни</span>';daysMenu.innerHTML=weekdays.map(d=>'<label><input type="checkbox" value="'+d+'" '+(selectedDays.has(d)?"checked":"")+'> '+d+'</label>').join("");daysMenu.querySelectorAll("input").forEach(input=>input.addEventListener("change",()=>{input.checked?selectedDays.add(input.value):selectedDays.delete(input.value);renderDays()}));}
export function initStudents(openPage){
 navigateToPage=openPage;
 document.getElementById("addStudentButton").addEventListener("click",()=>{document.getElementById("studentForm").reset();document.getElementById("studentModal").classList.add("open");document.getElementById("studentModal").setAttribute("aria-hidden","false")});
 document.getElementById("cancelAddStudent").addEventListener("click",closeStudentModal);
 document.getElementById("studentModal").addEventListener("click",e=>{if(e.target.id==="studentModal")closeStudentModal()});
 document.getElementById("studentForm").addEventListener("submit",e=>{e.preventDefault();const name=document.getElementById("newStudentName").value.trim();const days=[...document.querySelectorAll("#newStudentDays input:checked")].map(x=>x.value);const frequency=Number(document.getElementById("newStudentFrequency").value);if(!name)return;if(days.length!==frequency){alert("Выберите ровно "+frequency+" дня недели.");return}studentRecords.push({id:"student-"+Date.now(),name,emoji:document.getElementById("newStudentEmoji").value.trim(),status:document.getElementById("newStudentStatus").value,days,frequency,packageSize:Number(document.getElementById("newStudentPackage").value)});renderStudentGroups();closeStudentModal()});
 document.getElementById("backStudents").addEventListener("click",()=>openPage("students"));
 renderDays();renderStudentGroups();
 document.querySelector("#daysMulti .multi-trigger").addEventListener("click",()=>document.getElementById("daysMulti").classList.toggle("open"));
 document.addEventListener("click",e=>{const m=document.getElementById("daysMulti");if(!m.contains(e.target))m.classList.remove("open")});
 document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".tab-content").forEach(x=>x.classList.toggle("active",x.id===b.dataset.tab))}));
}