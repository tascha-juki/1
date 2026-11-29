import {initNavigation,openPage} from "./navigation.js";
import {initStudents} from "./students/students.js";
import {initSchedule,notifyVacationConflicts} from "./schedule/schedule.js";
import {initSettings} from "./settings/settings.js";
import {initAccount} from "./account.js";
import {loadAppData,resetAppData} from "./data.js";

const dataLoad=loadAppData();
if(dataLoad.status==="recovery-required"){
 const backupMessage=dataLoad.backupSaved
  ?"Исходная запись сохранена в резервной копии браузера."
  :"Не удалось подтвердить создание резервной копии. Исходная запись не изменена.";
 const canStartClean=dataLoad.backupSaved&&confirm(
  dataLoad.message+" "+backupMessage+" Начать работу с чистыми стартовыми данными? Резервная копия останется в браузере."
 );
 if(!canStartClean){
  document.body.innerHTML='<main style="max-width:680px;margin:12vh auto;padding:32px;font:16px/1.6 Arial,sans-serif;color:#443b4d"><h1>Не удалось загрузить сохранённые данные</h1><p>'+dataLoad.message+'</p><p>'+backupMessage+'</p><p>Не очищайте данные сайта. Перезагрузите страницу после восстановления данных или обратитесь за помощью.</p></main>';
  throw new Error("Загрузка остановлена для защиты сохранённых данных.");
 }
 if(!resetAppData()){
  document.body.innerHTML='<main style="max-width:680px;margin:12vh auto;padding:32px;font:16px/1.6 Arial,sans-serif;color:#443b4d"><h1>Не удалось начать работу</h1><p>Стартовые данные не удалось сохранить. Резервная копия исходной записи сохранена, если браузер позволил её создать.</p></main>';
  throw new Error("Не удалось сохранить чистые стартовые данные.");
 }
}
initNavigation();
initStudents(openPage);
initSchedule();
initSettings();
initAccount();

notifyVacationConflicts();
