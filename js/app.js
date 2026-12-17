import {initNavigation,openPage} from "./navigation.js";
import {initStudents} from "./students/students.js?v=20261217-3";
import {initSchedule,notifyVacationConflicts} from "./schedule/schedule.js?v=20261217-1";
import {initSettings} from "./settings/settings.js?v=20261217-1";
import {initAccount} from "./account.js?v=20261204-1";
import {initStatistics} from "./statistics.js?v=20261204-1";
import {loadAppData,resetAppData} from "./data.js?v=20261204-1";
import {initDateInputs} from "./date-inputs.js?v=20261217-3";

const dataLoad=loadAppData();
let canInitialize=true;
if(dataLoad.status==="error"){
 document.body.innerHTML='<main style="max-width:680px;margin:12vh auto;padding:32px;font:16px/1.6 Arial,sans-serif;color:#443b4d"><h1>Не удалось получить доступ к сохранённым данным</h1><p>Браузер не разрешил прочитать локальное хранилище приложения. Мы не запускали приложение и не изменяли сохранённые записи.</p><p>Проверьте настройки хранения данных сайта и разрешите браузеру использовать локальное хранилище. Не очищайте данные сайта. После этого обновите страницу.</p></main>';
 canInitialize=false;
}
if(dataLoad.status==="recovery-required"){
 const backupMessage=dataLoad.backupSaved
  ?"Исходная запись сохранена в резервной копии браузера."
  :"Не удалось подтвердить создание резервной копии. Исходная запись не изменена.";
 const canStartClean=dataLoad.backupSaved&&confirm(
  dataLoad.message+" "+backupMessage+" Начать работу с чистыми стартовыми данными? Резервная копия останется в браузере."
 );
 if(!canStartClean){
  document.body.innerHTML='<main style="max-width:680px;margin:12vh auto;padding:32px;font:16px/1.6 Arial,sans-serif;color:#443b4d"><h1>Не удалось загрузить сохранённые данные</h1><p>'+dataLoad.message+'</p><p>'+backupMessage+'</p><p>Не очищайте данные сайта. Сохраните резервную копию и обратитесь за помощью для восстановления.</p>'+(dataLoad.backupSaved?'<button id="downloadDataBackup" type="button" style="padding:10px 16px;border:1px solid #b9a9c8;border-radius:8px;background:#f7f5fa;cursor:pointer">Скачать резервную копию</button>':'')+'</main>';
  if(dataLoad.backupSaved){
   document.getElementById("downloadDataBackup").addEventListener("click",()=>{
    const raw=localStorage.getItem(dataLoad.backupKey);
    if(raw===null)return;
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;link.download="teacher-cabinet-backup.json";link.click();
    URL.revokeObjectURL(url);
   });
  }
  canInitialize=false;
 }
 if(canStartClean&&!resetAppData()){
  document.body.innerHTML='<main style="max-width:680px;margin:12vh auto;padding:32px;font:16px/1.6 Arial,sans-serif;color:#443b4d"><h1>Не удалось начать работу</h1><p>Стартовые данные не удалось сохранить. Резервная копия исходной записи сохранена, если браузер позволил её создать.</p></main>';
  canInitialize=false;
 }
}
if(canInitialize){
initDateInputs();
initNavigation();
initStudents(openPage);
initSchedule();
initSettings();
initAccount();
initStatistics();

notifyVacationConflicts();
}
