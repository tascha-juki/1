import {accountData,saveAppData} from "./data.js?v=20261202-8";

function renderAvatar(element,account){
 element.replaceChildren();
 if(account.photoDataUrl){
  const image=document.createElement("img");
  image.src=account.photoDataUrl;
  image.alt="Фото профиля";
  element.append(image);
 }else{
  element.textContent=account.avatarEmoji||"Ф";
 }
}

export function initAccount(){
 const firstName=document.getElementById("firstName");
 const lastName=document.getElementById("lastName");
 const accountAvatar=document.getElementById("accountAvatar");
 const sideAvatar=document.getElementById("sideAvatar");
 const sideName=document.getElementById("sideName");
 const photoInput=document.getElementById("photoInput");
 let pendingPhoto=accountData.photoDataUrl||"";
 let pendingEmoji=accountData.avatarEmoji||"Ф";

 firstName.value=accountData.firstName??"Имя";
 lastName.value=accountData.lastName??"Фамилия";
 renderAvatar(accountAvatar,accountData);
 renderAvatar(sideAvatar,accountData);
 sideName.textContent=[accountData.firstName,accountData.lastName].filter(Boolean).join(" ")||"Имя Фамилия";
 document.querySelectorAll(".emoji-choice").forEach(button=>{
  button.classList.toggle("active",button.textContent===pendingEmoji&&!pendingPhoto);
  button.addEventListener("click",()=>{
   pendingEmoji=button.textContent;
   pendingPhoto="";
   photoInput.value="";
   document.querySelectorAll(".emoji-choice").forEach(item=>item.classList.toggle("active",item===button));
   renderAvatar(accountAvatar,{avatarEmoji:pendingEmoji});
   renderAvatar(sideAvatar,{avatarEmoji:pendingEmoji});
  });
 });

 photoInput.addEventListener("change",event=>{
  const file=event.target.files?.[0];
  if(!file)return;
  const reader=new FileReader();
  reader.addEventListener("load",()=>{
   if(typeof reader.result!=="string")return;
   pendingPhoto=reader.result;
   document.querySelectorAll(".emoji-choice").forEach(item=>item.classList.remove("active"));
   renderAvatar(accountAvatar,{photoDataUrl:pendingPhoto});
   renderAvatar(sideAvatar,{photoDataUrl:pendingPhoto});
  });
  reader.readAsDataURL(file);
 });

 document.getElementById("saveAccount").addEventListener("click",()=>{
  const previous={...accountData};
  accountData.firstName=firstName.value.trim();
  accountData.lastName=lastName.value.trim();
  accountData.avatarEmoji=pendingEmoji;
  accountData.photoDataUrl=pendingPhoto;
  if(!saveAppData()){
   Object.assign(accountData,previous);
   firstName.value=accountData.firstName??"Имя";
   lastName.value=accountData.lastName??"Фамилия";
   pendingEmoji=accountData.avatarEmoji||"Ф";
   pendingPhoto=accountData.photoDataUrl||"";
   photoInput.value="";
  }
  sideName.textContent=[accountData.firstName,accountData.lastName].filter(Boolean).join(" ")||"Имя Фамилия";
  renderAvatar(accountAvatar,accountData);
  renderAvatar(sideAvatar,accountData);
 });
}
