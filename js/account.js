export function initAccount(){
 document.querySelectorAll(".emoji-choice").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll(".emoji-choice").forEach(x=>x.classList.toggle("active",x===b));
  document.getElementById("accountAvatar").textContent=b.textContent;
  document.getElementById("sideAvatar").textContent=b.textContent;
 }));
 document.getElementById("photoInput").addEventListener("change",e=>{
  const file=e.target.files[0];if(!file)return;
  const url=URL.createObjectURL(file);
  ["accountAvatar","sideAvatar"].forEach(id=>{
   const el=document.getElementById(id);
   el.innerHTML='<img src="'+url+'" alt="Фото профиля">';
  });
 });
 document.getElementById("saveAccount").addEventListener("click",()=>{
  const name=(document.getElementById("firstName").value+" "+document.getElementById("lastName").value).trim();
  document.getElementById("sideName").textContent=name||"Имя Фамилия";
 });
}
