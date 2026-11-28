export function initSettings(){
 document.querySelectorAll("[data-theme]").forEach(b=>b.addEventListener("click",()=>{
  const themes={lilac:["#f7f5fa","#f0ebf6","#8b70ad","#eee7f5","#624a7d"],blue:["#f3f7fb","#e8f0f8","#6d9fcf","#e5eff8","#416f9d"],mint:["#f1f8f5","#e8f4ef","#58b69f","#e4f3ed","#27685a"]};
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
