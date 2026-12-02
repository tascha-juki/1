const pages={home:"Главная страница",students:"Ученики",statistics:"Статистика",settings:"Настройки",account:"Настройки аккаунта","student-card":"Карточка ученика"};
function openPage(id){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===id));document.querySelectorAll(".nav [data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===id));document.getElementById("pageTitle").textContent=pages[id]||"Карточка ученика";}
export function initNavigation(){
 document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>openPage(b.dataset.page)));
 document.getElementById("sidebarToggle").addEventListener("click",()=>document.getElementById("sidebar").classList.toggle("collapsed"));
}
export {openPage};