import {themes} from "../data.js";
export function initSettings(){
 document.querySelectorAll("[data-theme]").forEach(b=>b.addEventListener("click",()=>{
  const v=themes[b.dataset.theme];
  if(!v)return;
  ["--bg","--sidebar","--accent","--soft","--accent-dark"].forEach((name,i)=>document.documentElement.style.setProperty(name,v[i]));
  document.querySelectorAll("[data-theme]").forEach(x=>x.style.outline=x===b?"2px solid var(--accent)":"none");
 }));
 document.getElementById("addVacation").addEventListener("click",()=>{
  const from=document.getElementById("vacFrom").value,to=document.getElementById("vacTo").value;
  if(!from||!to){alert("Укажите обе даты отпуска.");return}
  const item=document.createElement("p");
  item.textContent="• "+from+" — "+to;
  document.getElementById("vacationList").appendChild(item);
 });
}
