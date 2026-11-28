export function initSchedule(){
 document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x===b));
  document.getElementById("boardView").style.display=b.dataset.view==="board"?"grid":"none";
  document.getElementById("calendarView").classList.toggle("active",b.dataset.view==="calendar");
 }));
}
