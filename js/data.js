export const studentRecords=[{
 id:"valeria",
 name:"Валерия",
 emoji:"",
 status:"Активный",
 days:["Пн","Чт"],
 frequency:2,
 packageSize:8,
 schedule:[
  {day:"Пн",start:"11:00",end:"12:00"},
  {day:"Чт",start:"11:00",end:"12:00"}
 ],
 scheduleStartDate:"",
 historyStartDate:"",
 scheduleVersions:[]
}];

export const weekdays=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
export const selectedWorkdays=["Пн","Вт","Ср","Чт","Пт"];
export const lessonRecords=[];
export const vacationPeriods=[];
export const packageOptions=[8,12];
export const accountData={firstName:"Имя",lastName:"Фамилия",avatarEmoji:"Ф",photoDataUrl:""};

const STORAGE_KEY="teacherCabinetDataV1";

export function loadAppData(){
 try{
  const raw=localStorage.getItem(STORAGE_KEY);
  if(!raw)return false;
  const saved=JSON.parse(raw);
  if(!saved||saved.version!==1)return false;
  if(Array.isArray(saved.students)){studentRecords.splice(0,studentRecords.length,...saved.students);}
  if(Array.isArray(saved.lessons)){lessonRecords.splice(0,lessonRecords.length,...saved.lessons);}
  if(Array.isArray(saved.vacations)){vacationPeriods.splice(0,vacationPeriods.length,...saved.vacations);}
  if(Array.isArray(saved.workdays)){selectedWorkdays.splice(0,selectedWorkdays.length,...saved.workdays);}
  if(Array.isArray(saved.packageOptions)){packageOptions.splice(0,packageOptions.length,...saved.packageOptions.map(Number).filter(value=>Number.isInteger(value)&&value>0));}
  if(saved.account&&typeof saved.account==="object"){
   accountData.firstName=typeof saved.account.firstName==="string"?saved.account.firstName:"Имя";
   accountData.lastName=typeof saved.account.lastName==="string"?saved.account.lastName:"Фамилия";
   accountData.avatarEmoji=typeof saved.account.avatarEmoji==="string"?saved.account.avatarEmoji:"Ф";
   accountData.photoDataUrl=typeof saved.account.photoDataUrl==="string"?saved.account.photoDataUrl:"";
  }
  applyVacationExtensions();
  saveAppData();
  return true;
 }catch(error){
  console.warn("Не удалось загрузить сохранённые данные приложения.",error);
  return false;
 }
}

export function saveAppData(){
 try{
  localStorage.setItem(STORAGE_KEY,JSON.stringify({
   version:1,
   students:studentRecords,
   lessons:lessonRecords,
   vacations:vacationPeriods,
   workdays:selectedWorkdays,
   packageOptions,
   account:accountData
  }));
  return true;
 }catch(error){
  console.warn("Не удалось сохранить данные приложения.",error);
  alert("Не удалось сохранить изменения. Проверьте свободное место в браузере и настройки хранения сайта. До успешного сохранения изменения могут быть потеряны при перезагрузке страницы.");
  return false;
 }
}

export const themes={
 lilac:["#f7f5fa","#f0ebf6","#8b70ad","#eee7f5","#624a7d"],
 blue:["#f3f7fb","#e8f0f8","#6d9fcf","#e5eff8","#416f9d"],
 mint:["#f1f8f5","#e8f4ef","#58b69f","#e4f3ed","#27685a"]
};

export function formatLocalDate(date){
 const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");
 return y+"-"+m+"-"+d;
}

export function formatDisplayDate(value){
 if(!value)return "";
 const [year,month,day]=value.split("-");
 return day+"."+month+"."+year;
}

export function parseLocalDate(value){
 if(!value)return null;
 const [y,m,d]=value.split("-").map(Number);
 return new Date(y,m-1,d);
}

export function isVacationDate(value){
 return vacationPeriods.some(v=>value>=v.from&&value<=v.to);
}

export function applyVacationExtensions(){
 studentRecords.forEach(student=>{
  (student.packages||[]).forEach(pkg=>{
   if(!["Активный","Ожидает активации"].includes(pkg.status)||!pkg.firstLessonDate)return;
   if(!pkg.baseEndDate){
    const base=parseLocalDate(pkg.firstLessonDate);
    if(!base)return;
    base.setDate(base.getDate()+39);
    pkg.baseEndDate=formatLocalDate(base);
   }
   const first=parseLocalDate(pkg.firstLessonDate);
   const baseEnd=parseLocalDate(pkg.baseEndDate);
   if(!first||!baseEnd||first>baseEnd)return;

   let vacationDays=0;
   for(let cursor=new Date(first);cursor<=baseEnd;cursor.setDate(cursor.getDate()+1)){
    if(isVacationDate(formatLocalDate(cursor)))vacationDays++;
   }

   const end=new Date(baseEnd);
   end.setDate(end.getDate()+vacationDays+Math.max(0,Number(pkg.pauseExtensionDays)||0));
   pkg.endDate=formatLocalDate(end);
  });
 });
}

export function getScheduleForDate(student,date){
 const versions=(student.scheduleVersions||[]).filter(version=>version.from<=date).sort((a,b)=>a.from.localeCompare(b.from));
 if(versions.length)return versions[versions.length-1].schedule;
 const startDate=student.scheduleStartDate||formatLocalDate(new Date());
 return startDate<=date?student.schedule:[];
}
export function generatePastLessons(student,fromDate,toDate=formatLocalDate(new Date())){
 const from=parseLocalDate(fromDate),to=parseLocalDate(toDate);
 if(!from||!to||from>to)return [];
 const created=[];
 for(let cursor=new Date(from);cursor<=to;cursor.setDate(cursor.getDate()+1)){
  const date=formatLocalDate(cursor);
  if(isVacationDate(date))continue;
  const day=weekdays[(cursor.getDay()+6)%7];
  const slot=getScheduleForDate(student,date).find(item=>item.day===day);
  if(!slot)continue;
  if(lessonRecords.some(item=>item.studentId===student.id&&(item.date===date||item.originalDate===date)))continue;
  const lesson={
   id:"lesson-"+student.id+"-"+date,
   studentId:student.id,
   date,
   start:slot.start,
   end:slot.end,
   originalDate:date,
   originalStart:slot.start,
   originalEnd:slot.end,
   status:"Проведено"
  };
  lessonRecords.push(lesson);
  created.push(lesson);
 }
 return created;
}

export function getStudentById(id){
 return studentRecords.find(student=>student.id===id);
}

export function getLessonById(id){
 return lessonRecords.find(lesson=>lesson.id===id);
}
