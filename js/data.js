export const studentRecords=[{
 id:"valeria",
 name:"Валерия",
 emoji:"",
 lessonDuration:60,
 status:"Активный",
 days:["Пн","Чт"],
 frequency:2,
 packageSize:8,
 schedule:[
  {day:"Пн",start:"11:00",end:"12:00"},
  {day:"Чт",start:"11:00",end:"12:00"}
 ],
 scheduleStartDate:"09.11.2026",
 historyStartDate:"09.11.2026",
 scheduleVersions:[{from:"09.11.2026",schedule:[{day:"Пн",start:"11:00",end:"12:00"},{day:"Чт",start:"11:00",end:"12:00"}]}],
 packages:[{
  id:"valeria-package-2026-11",
  number:1,
  size:8,
  status:"Активный",
  firstLessonDate:"09.11.2026",
  baseEndDate:"18.12.2026",
  endDate:"18.12.2026",
  schedule:[{day:"Пн",start:"11:00",end:"12:00"},{day:"Чт",start:"11:00",end:"12:00"}],
  transferEvents:[{id:"valeria-transfer-2026-11-26",lessonId:"valeria-lesson-2026-11-30",createdAt:"30.11.2026",affectedLessonIds:["valeria-lesson-2026-11-30"]}]
 }]
}];

export const weekdays=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
export const selectedWorkdays=["Пн","Вт","Ср","Чт","Пт"];
export const lessonRecords=[
 {id:"valeria-lesson-2026-11-09",studentId:"valeria",packageId:"valeria-package-2026-11",date:"09.11.2026",start:"11:00",end:"12:00",originalDate:"09.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-11-12",studentId:"valeria",packageId:"valeria-package-2026-11",date:"12.11.2026",start:"11:00",end:"12:00",originalDate:"12.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-11-16",studentId:"valeria",packageId:"valeria-package-2026-11",date:"16.11.2026",start:"11:00",end:"12:00",originalDate:"16.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-11-19",studentId:"valeria",packageId:"valeria-package-2026-11",date:"19.11.2026",start:"11:00",end:"12:00",originalDate:"19.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-11-23",studentId:"valeria",packageId:"valeria-package-2026-11",date:"23.11.2026",start:"11:00",end:"12:00",originalDate:"23.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-11-30",studentId:"valeria",packageId:"valeria-package-2026-11",date:"30.11.2026",start:"11:00",end:"12:00",originalDate:"26.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено",transferEventId:"valeria-transfer-2026-11-26"},
 {id:"valeria-lesson-2026-12-03",studentId:"valeria",packageId:"valeria-package-2026-11",date:"03.12.2026",start:"11:00",end:"12:00",originalDate:"03.12.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
 {id:"valeria-lesson-2026-12-07",studentId:"valeria",packageId:"valeria-package-2026-11",date:"07.12.2026",start:"11:00",end:"12:00",originalDate:"07.12.2026",originalStart:"11:00",originalEnd:"12:00",status:"Не отмечено"}
];
export const vacationPeriods=[];
export const packageOptions=[8,12];
export const optionColorPalette=[
 "#ECEDEE","#E9E6D8","#F8DEC6","#FFF1C2","#D2EBD5",
 "#D4E2F8","#DEDCF7","#F7DCE7","#FFD8D8"
];
export const optionColors={
 status:{"Активный":"#D2EBD5","На паузе":"#FFF1C2","Неактивный":"#FFD8D8"},
 weekdays:{"Пн":"#FFF1C2","Вт":"#F7DCE7","Ср":"#D2EBD5","Чт":"#D2EBD5","Пт":"#F7DCE7","Сб":"#D4E2F8","Вс":"#DEDCF7"},
 packages:{"8":"#DEDCF7","12":"#DEDCF7"},
 frequency:{"2":"#D2EBD5","3":"#D2EBD5"}
};

function closestOptionColor(color){
 if(optionColorPalette.includes(color))return color;
 const rgb=value=>[1,3,5].map(index=>parseInt(value.slice(index,index+2),16));
 const target=rgb(color);
 return optionColorPalette.reduce((closest,candidate)=>{
  const distance=rgb(candidate).reduce((sum,value,index)=>sum+(value-target[index])**2,0);
  return distance<closest.distance?{color:candidate,distance}:closest;
 },{color:optionColorPalette[0],distance:Infinity}).color;
}
export const accountData={firstName:"Имя",lastName:"Фамилия",avatarEmoji:"Ф",photoDataUrl:""};
export const appSettings={historyPackageMode:"dates",durationLimitEnabled:true,packageDurationDays:40,lessonDurationOptions:[45,60,90],enabledLessonDurations:[45,60,90],scheduleStartTime:"10:00",scheduleEndTime:"23:00",valeriaPackageResetV1:true,valeriaPackagesClearedV2:true};

const STORAGE_KEY="teacherCabinetDataV1";
const BACKUP_KEY="teacherCabinetDataV1.backup";
let lastSavedSnapshot=null;

function cloneData(value){return JSON.parse(JSON.stringify(value));}

function restoreObjectCollection(target,saved){
 const restored=saved.map((item,index)=>{
  const existing=target.find(value=>value?.id&&value.id===item?.id)||target[index];
  if(!existing||typeof existing!=="object")return cloneData(item);
  Object.keys(existing).forEach(key=>delete existing[key]);
  Object.assign(existing,cloneData(item));
  return existing;
 });
 target.splice(0,target.length,...restored);
}

function restoreLastSavedSnapshot(){
 if(!lastSavedSnapshot)return;
 restoreObjectCollection(studentRecords,lastSavedSnapshot.students);
 restoreObjectCollection(lessonRecords,lastSavedSnapshot.lessons);
 vacationPeriods.splice(0,vacationPeriods.length,...cloneData(lastSavedSnapshot.vacations));
 selectedWorkdays.splice(0,selectedWorkdays.length,...lastSavedSnapshot.workdays);
 packageOptions.splice(0,packageOptions.length,...lastSavedSnapshot.packageOptions);
 Object.keys(optionColors).forEach(key=>{Object.keys(optionColors[key]).forEach(name=>delete optionColors[key][name]);Object.assign(optionColors[key],cloneData(lastSavedSnapshot.optionColors?.[key]||{}));});
 Object.assign(optionColors.frequency,{"2":"#D2EBD5","3":"#D2EBD5"},cloneData(lastSavedSnapshot.optionColors?.frequency||{}));
 Object.assign(accountData,cloneData(lastSavedSnapshot.account));
 Object.assign(appSettings,cloneData(lastSavedSnapshot.appSettings||{historyPackageMode:"dates"}));
}

function normalizeStoredDateValues(value){
 if(Array.isArray(value)){value.forEach((item,index)=>{value[index]=normalizeStoredDateValues(item);});return value;}
 if(!value||typeof value!=="object"){
  if(typeof value==="string"){
   const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
   if(match){
    const [,year,month,day]=match;
    const date=new Date(Number(year),Number(month)-1,Number(day));
    if(date.getFullYear()===Number(year)&&date.getMonth()===Number(month)-1&&date.getDate()===Number(day))return day+"."+month+"."+year;
   }
  }
  return value;
 }
 Object.keys(value).forEach(key=>{value[key]=normalizeStoredDateValues(value[key]);});
 return value;
}

function currentDataSnapshot(){
 return cloneData({students:studentRecords,lessons:lessonRecords,vacations:vacationPeriods,workdays:selectedWorkdays,packageOptions,optionColors,account:accountData,appSettings});
}

export function isValidDateValue(value){
 if(typeof value!=="string"||!/^\d{2}\.\d{2}\.\d{4}$/.test(value))return false;
 const [day,month,year]=value.split(".").map(Number);
 const date=new Date(year,month-1,day);
 return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day;
}

function isValidTime(value){
 return typeof value==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isValidSchedule(schedule){
 if(!Array.isArray(schedule))return false;
 const days=new Set();
 return schedule.every(slot=>{
  if(!slot||typeof slot!=="object"||Array.isArray(slot)||!weekdays.includes(slot.day)||days.has(slot.day)||!isValidTime(slot.start)||!isValidTime(slot.end)||slot.start>=slot.end)return false;
  days.add(slot.day);
  return true;
 });
}

function isValidOptionalCount(value){
 return value===undefined||value===null||(Number.isInteger(Number(value))&&Number(value)>=0);
}

function isValidOptionalPrice(value){
 return value===undefined||value===null||(Number.isFinite(Number(value))&&Number(value)>=0);
}

function validateSavedData(saved){
 if(!saved||typeof saved!=="object"||Array.isArray(saved))return "Сохранённая запись имеет неверный формат.";
 if(saved.version!==1)return "Версия сохранённых данных не поддерживается этой версией приложения.";
 const arrayFields=["students","lessons","vacations","workdays","packageOptions"];
 for(const field of arrayFields){
  if(saved[field]!==undefined&&!Array.isArray(saved[field]))return "Поле «"+field+"» имеет неверный формат.";
 }
 if(saved.students&&new Set(saved.students.filter(student=>student&&typeof student.id==="string").map(student=>student.id)).size!==saved.students.filter(student=>student&&typeof student.id==="string").length)return "В списке учеников обнаружены повторяющиеся идентификаторы.";
 if(saved.students?.some(student=>{
  if(!student||typeof student!=="object"||Array.isArray(student)||typeof student.id!=="string"||!student.id.trim()||typeof student.name!=="string"||!student.name.trim())return true;
  if(student.status!==undefined&&!["Активный","На паузе","Неактивный"].includes(student.status))return true;
  if(student.days!==undefined&&(!Array.isArray(student.days)||student.days.some(day=>!weekdays.includes(day))||new Set(student.days).size!==student.days.length))return true;
  const hasEmptySchedule=Array.isArray(student.days)&&student.days.length===0&&Array.isArray(student.schedule)&&student.schedule.length===0&&(student.status==="Активный"||student.status==="Неактивный");
  if(student.frequency!==undefined&&(!Number.isInteger(Number(student.frequency))||Number(student.frequency)<((student.status==="На паузе"||student.scheduleRestorePending||hasEmptySchedule)?0:1)||Number(student.frequency)>7))return true;
  if(student.days!==undefined&&student.frequency!==undefined&&student.days.length!==Number(student.frequency))return true;
  if(student.packageSize!==undefined&&student.packageSize!==null&&student.packageSize!==""&&(!Number.isInteger(Number(student.packageSize))||Number(student.packageSize)<1))return true;
  if(student.lessonDuration!==undefined&&student.lessonDuration!==null&&student.lessonDuration!==""&&(!Number.isInteger(Number(student.lessonDuration))||Number(student.lessonDuration)<1))return true;
  if(student.packagePrice!==undefined&&!isValidOptionalPrice(student.packagePrice))return true;
  if(student.schedule!==undefined&&!isValidSchedule(student.schedule))return true;
  if(["scheduleStartDate","historyStartDate","pauseStartDate"].some(key=>student[key]!==undefined&&student[key]!==null&&student[key]!==""&&!isValidDateValue(student[key])))return true;
  if(student.scheduleVersions!==undefined&&(!Array.isArray(student.scheduleVersions)||student.scheduleVersions.some((version,index,versions)=>
   !version||typeof version!=="object"||Array.isArray(version)||!isValidDateValue(version.from)||!isValidSchedule(version.schedule)||
   (index>0&&compareDateValues(versions[index-1].from,version.from)>=0)
  )))return true;
  if(student.packages!==undefined&&(!Array.isArray(student.packages)||student.packages.some(pkg=>{
   if(!pkg||typeof pkg!=="object"||Array.isArray(pkg)||typeof pkg.id!=="string"||![ "Активный","Ожидает активации","Завершён","Исторический" ].includes(pkg.status)||(!pkg.periodOnly&&(!Number.isInteger(Number(pkg.size))||Number(pkg.size)<1)))return true;
   if(["completedCount","burnedCount","transferredCount","pauseExtensionDays","number"].some(key=>!isValidOptionalCount(pkg[key])))return true;
   if(!isValidOptionalPrice(pkg.price))return true;
   if(["firstLessonDate","baseEndDate","endDate","paymentDate"].some(key=>pkg[key]!==undefined&&pkg[key]!==null&&!isValidDateValue(pkg[key])))return true;
   if(pkg.schedule!==undefined&&!isValidSchedule(pkg.schedule))return true;
   if(pkg.id&&student.packages.filter(item=>item&&item.id===pkg.id).length>1)return true;
   if(pkg.periodOnly&&!isValidDateValue(pkg.firstLessonDate))return true;
   if(pkg.burnedDates!==undefined&&(!Array.isArray(pkg.burnedDates)||pkg.burnedDates.some(date=>!isValidDateValue(date))||new Set(pkg.burnedDates).size!==pkg.burnedDates.length))return true;
   if(pkg.transferRecords!==undefined&&(!Array.isArray(pkg.transferRecords)||pkg.transferRecords.some(item=>!item||typeof item!=="object"||Array.isArray(item)||!isValidDateValue(item.originalDate)||!isValidDateValue(item.actualDate))||new Set(pkg.transferRecords.map(item=>item.originalDate)).size!==pkg.transferRecords.length))return true;
   if(pkg.transferEvents!==undefined&&(!Array.isArray(pkg.transferEvents)||pkg.transferEvents.some(item=>!item||typeof item!=="object"||Array.isArray(item)||typeof item.id!=="string"||!item.id.trim()||typeof item.lessonId!=="string"||!item.lessonId.trim()||(item.createdAt!==undefined&&!isValidDateValue(item.createdAt))||(item.affectedLessonIds!==undefined&&(!Array.isArray(item.affectedLessonIds)||item.affectedLessonIds.some(id=>typeof id!=="string"||!id.trim()))))))return true;
   if(pkg.remainingLessons&&new Set(pkg.remainingLessons.filter(item=>item&&typeof item.id==="string").map(item=>item.id)).size!==pkg.remainingLessons.filter(item=>item&&typeof item.id==="string").length)return true;
   if(pkg.remainingLessons!==undefined&&(!Array.isArray(pkg.remainingLessons)||pkg.remainingLessons.some(item=>{
    if(!item||typeof item!=="object"||Array.isArray(item)||typeof item.id!=="string"||!["Осталось","Проведено","Сгорело","Перенести на"].includes(item.status))return true;
    if(item.status==="Перенести на"&&(!isValidDateValue(item.date)||!isValidTime(item.start)||!isValidTime(item.end)||item.start>=item.end))return true;
    if(item.date!==undefined&&!isValidDateValue(item.date))return true;
    if(item.start!==undefined&&!isValidTime(item.start))return true;
    if(item.end!==undefined&&!isValidTime(item.end))return true;
    return false;
   })))return true;
   if(pkg.historical&&!pkg.periodOnly&&Array.isArray(pkg.remainingLessons)){
    const completed=Number(pkg.completedCount)||0;
    const burned=pkg.burnedDates?.length?pkg.burnedDates.length:Number(pkg.burnedCount)||0;
    if(completed+burned+pkg.remainingLessons.length!==Number(pkg.size))return true;
   }
   return false;
  })))return true;
  if(student.pausePeriods!==undefined&&(!Array.isArray(student.pausePeriods)||student.pausePeriods.some((period,index,periods)=>!period||!isValidDateValue(period.from)||!isValidDateValue(period.to)||compareDateValues(period.from,period.to)>0||(index>0&&compareDateValues(periods[index-1].from,period.from)>=0))))return true;
  if(student.pauseScheduleSnapshot!==undefined&&!isValidSchedule(student.pauseScheduleSnapshot))return true;
  return false;
 }))return "В данных ученика, расписании или абонементе обнаружена некорректная запись.";
 if(saved.lessons&&new Set(saved.lessons.filter(item=>item&&typeof item.id==="string").map(item=>item.id)).size!==saved.lessons.filter(item=>item&&typeof item.id==="string").length)return "В истории занятий обнаружены повторяющиеся идентификаторы.";
 if(saved.students&&saved.lessons?.some(lesson=>{
  const student=saved.students.find(item=>item.id===lesson?.studentId);
  if(!student)return true;
  if(lesson.packageId){
   const pkg=(student.packages||[]).find(item=>item.id===lesson.packageId);
   if(!pkg)return true;
  }
  return false;
 }))return "В занятиях обнаружена ссылка на отсутствующего ученика или абонемент.";
 if(saved.students){
  const packageIds=saved.students.flatMap(student=>(student.packages||[]).map(pkg=>pkg.id));
  if(new Set(packageIds).size!==packageIds.length)return "В списке абонементов обнаружены повторяющиеся идентификаторы.";
 }
 if(saved.lessons?.some(item=>
  !item||typeof item!=="object"||Array.isArray(item)||typeof item.id!=="string"||
  typeof item.studentId!=="string"||!isValidDateValue(item.date)||
  !isValidTime(item.start)||!isValidTime(item.end)||item.start>=item.end||
  (item.originalDate!==undefined&&!isValidDateValue(item.originalDate))||
  (item.originalStart!==undefined&&!isValidTime(item.originalStart))||(item.originalEnd!==undefined&&!isValidTime(item.originalEnd))||((item.originalStart!==undefined||item.originalEnd!==undefined)&&(!isValidTime(item.originalStart)||!isValidTime(item.originalEnd)||item.originalStart>=item.originalEnd))||
  (item.status!==undefined&&![ "Не отмечено","Проведено","Сгорело","Перенесено" ].includes(item.status))||
  (item.transferEventId!==undefined&&(typeof item.transferEventId!=="string"||!item.transferEventId.trim()))
 ))return "В истории занятий обнаружена некорректная запись.";
 if(saved.vacations?.some(item=>!item||typeof item!=="object"||!isValidDateValue(item.from)||!isValidDateValue(item.to)||compareDateValues(item.from,item.to)>0))return "В списке отпусков обнаружена некорректная запись.";
 if(saved.workdays?.some(day=>!weekdays.includes(day))||new Set(saved.workdays||[]).size!==(saved.workdays||[]).length)return "В списке рабочих дней обнаружено неизвестное или повторяющееся значение.";
 if(saved.packageOptions?.some(value=>!Number.isInteger(Number(value))||Number(value)<=0)||new Set((saved.packageOptions||[]).map(Number)).size!==(saved.packageOptions||[]).length)return "В вариантах абонементов обнаружено некорректное или повторяющееся значение.";
 if(saved.optionColors!==undefined&&(!saved.optionColors||typeof saved.optionColors!=="object"||Array.isArray(saved.optionColors)||["status","weekdays","packages","frequency"].some(group=>saved.optionColors[group]!==undefined&&(!saved.optionColors[group]||typeof saved.optionColors[group]!=="object"||Array.isArray(saved.optionColors[group])||Object.values(saved.optionColors[group]).some(color=>typeof color!=="string"||!/^#[0-9a-fA-F]{6}$/.test(color))))))return "Цвета вариантов имеют неверный формат.";
 if(saved.account!==undefined&&(!saved.account||typeof saved.account!=="object"||Array.isArray(saved.account)||["firstName","lastName","avatarEmoji","photoDataUrl"].some(key=>saved.account[key]!==undefined&&typeof saved.account[key]!=="string")))return "Настройки аккаунта имеют неверный формат.";
 if(saved.appSettings!==undefined&&(!saved.appSettings||typeof saved.appSettings!=="object"||Array.isArray(saved.appSettings)||!["dates","detailed"].includes(saved.appSettings.historyPackageMode)||(saved.appSettings.durationLimitEnabled!==undefined&&typeof saved.appSettings.durationLimitEnabled!=="boolean")||(saved.appSettings.packageDurationDays!==undefined&&(!Number.isInteger(Number(saved.appSettings.packageDurationDays))||Number(saved.appSettings.packageDurationDays)<1))||
  (saved.appSettings.lessonDurationOptions!==undefined&&(!Array.isArray(saved.appSettings.lessonDurationOptions)||saved.appSettings.lessonDurationOptions.some(value=>!Number.isInteger(Number(value))||Number(value)<1)||new Set(saved.appSettings.lessonDurationOptions.map(Number)).size!==saved.appSettings.lessonDurationOptions.length))||
  (saved.appSettings.enabledLessonDurations!==undefined&&(!Array.isArray(saved.appSettings.enabledLessonDurations)||saved.appSettings.enabledLessonDurations.some(value=>!Number.isInteger(Number(value))||Number(value)<1)||new Set(saved.appSettings.enabledLessonDurations.map(Number)).size!==saved.appSettings.enabledLessonDurations.length||saved.appSettings.enabledLessonDurations.some(value=>!(saved.appSettings.lessonDurationOptions||[45,60,90]).map(Number).includes(Number(value)))))))return "Общие настройки приложения имеют неверный формат.";
 if(saved.appSettings?.scheduleStartTime!==undefined&&!isValidTime(saved.appSettings.scheduleStartTime))return "Время начала сетки имеет неверный формат.";
 if(saved.appSettings?.scheduleEndTime!==undefined&&!isValidTime(saved.appSettings.scheduleEndTime))return "Время окончания сетки имеет неверный формат.";
 if(saved.appSettings?.scheduleStartTime!==undefined&&saved.appSettings?.scheduleEndTime!==undefined&&saved.appSettings.scheduleStartTime>=saved.appSettings.scheduleEndTime)return "Время окончания сетки должно быть позже времени начала.";
 return "";
}

export function loadAppData(){
 let raw;
 try{
  raw=localStorage.getItem(STORAGE_KEY);
  if(!raw){lastSavedSnapshot=currentDataSnapshot();return {status:"empty"};}
  let saved;
  try{saved=normalizeStoredDateValues(JSON.parse(raw));}
  catch(error){return preserveInvalidData(raw,"Сохранённые данные не удалось прочитать: файл повреждён.",error);}
  if(Array.isArray(saved?.students)){
   saved.students.forEach(student=>{
    if(!Array.isArray(student?.packages))return;
    student.packages.forEach(pkg=>{
     if(pkg?.periodOnly!==true)return;
     pkg.status="Завершён";
    });
   });
  }
  const validationError=validateSavedData(saved);
  if(validationError)return preserveInvalidData(raw,validationError);
  if(Array.isArray(saved.students)){
   saved.students.forEach(student=>{if(student.lessonDuration===undefined)student.lessonDuration=60;});
   studentRecords.splice(0,studentRecords.length,...saved.students);
  }
  if(Array.isArray(saved.lessons))lessonRecords.splice(0,lessonRecords.length,...saved.lessons);
  if(Array.isArray(saved.vacations))vacationPeriods.splice(0,vacationPeriods.length,...saved.vacations);
  if(Array.isArray(saved.workdays))selectedWorkdays.splice(0,selectedWorkdays.length,...saved.workdays);
  if(Array.isArray(saved.packageOptions))packageOptions.splice(0,packageOptions.length,...saved.packageOptions.map(Number));
  if(saved.optionColors&&typeof saved.optionColors==="object"){
   Object.keys(optionColors).forEach(group=>{
    Object.keys(optionColors[group]).forEach(name=>delete optionColors[group][name]);
    Object.entries(saved.optionColors[group]||{}).forEach(([name,color])=>{optionColors[group][name]=closestOptionColor(color);});
   });
  }
  if(saved.appSettings&&typeof saved.appSettings==="object"){
   appSettings.historyPackageMode=saved.appSettings.historyPackageMode==="detailed"?"detailed":"dates";
   appSettings.durationLimitEnabled=saved.appSettings.durationLimitEnabled!==false;
   appSettings.packageDurationDays=Number.isInteger(Number(saved.appSettings.packageDurationDays))&&Number(saved.appSettings.packageDurationDays)>0?Number(saved.appSettings.packageDurationDays):40;
   appSettings.lessonDurationOptions=(saved.appSettings.lessonDurationOptions||[45,60,90]).map(Number);
   appSettings.enabledLessonDurations=(saved.appSettings.enabledLessonDurations||[45,60,90]).map(Number);
   appSettings.scheduleStartTime=saved.appSettings.scheduleStartTime||"10:00";
   appSettings.scheduleEndTime=saved.appSettings.scheduleEndTime||"23:00";
   appSettings.valeriaPackageResetV1=saved.appSettings.valeriaPackageResetV1===true;
   appSettings.valeriaPackagesClearedV2=saved.appSettings.valeriaPackagesClearedV2===true;
  }
  if(saved.account&&typeof saved.account==="object"){
   accountData.firstName=typeof saved.account.firstName==="string"?saved.account.firstName:"Имя";
   accountData.lastName=typeof saved.account.lastName==="string"?saved.account.lastName:"Фамилия";
   accountData.avatarEmoji=typeof saved.account.avatarEmoji==="string"?saved.account.avatarEmoji:"Ф";
   accountData.photoDataUrl=typeof saved.account.photoDataUrl==="string"?saved.account.photoDataUrl:"";
  }
  if(!appSettings.valeriaPackageResetV1){
   const valeria=studentRecords.find(student=>student.id==="valeria");
   if(valeria){
    valeria.packages=[];
    valeria.packageSize=8;
    delete valeria.packagePrice;
    valeria.days=["Пн","Чт"];
    valeria.frequency=2;
    valeria.schedule=[
     {day:"Пн",start:"11:00",end:"12:00"},
     {day:"Чт",start:"11:00",end:"12:00"}
    ];
    valeria.scheduleStartDate="";
    valeria.historyStartDate="";
    valeria.scheduleVersions=[];
    lessonRecords.splice(0,lessonRecords.length,...lessonRecords.filter(item=>item.studentId!==valeria.id));
   }
   appSettings.valeriaPackageResetV1=true;
  }
  if(!appSettings.valeriaPackagesClearedV2){
   const valeria=studentRecords.find(student=>student.id==="valeria");
   if(valeria){
    valeria.packages=[];
    valeria.packageSize=8;
    delete valeria.packagePrice;
    lessonRecords.splice(0,lessonRecords.length,...lessonRecords.filter(item=>item.studentId!==valeria.id));
   }
   appSettings.valeriaPackagesClearedV2=true;
  }
  lastSavedSnapshot=currentDataSnapshot();
  applyVacationExtensions();
  if(!saveAppData())return {status:"error"};
  return {status:"loaded"};
 }catch(error){
  console.warn("Не удалось загрузить сохранённые данные приложения.",error);
  return raw===undefined?{status:"error"}:preserveInvalidData(raw,"Не удалось получить доступ к сохранённым данным.",error);
 }
}

function preserveInvalidData(raw,message,error){
 try{
  let backupKey=null;
  for(let index=0;index<1000;index++){
   const candidate=index===0?BACKUP_KEY:BACKUP_KEY+"."+index;
   const existing=localStorage.getItem(candidate);
   if(existing===raw){backupKey=candidate;break;}
   if(existing===null){
    localStorage.setItem(candidate,raw);
    if(localStorage.getItem(candidate)===raw){backupKey=candidate;break;}
   }
  }
  return {status:"recovery-required",message,backupSaved:backupKey!==null,backupKey};
 }catch(backupError){
  console.warn("Не удалось создать резервную копию сохранённых данных.",backupError);
  return {status:"recovery-required",message:message+" Резервную копию автоматически создать не удалось.",backupSaved:false,backupKey:null};
 }
}

export function resetAppData(){
 studentRecords.splice(0,studentRecords.length,{
  id:"valeria",name:"Валерия",emoji:"",lessonDuration:60,status:"Активный",days:["Пн","Чт"],frequency:2,
  schedule:[{day:"Пн",start:"11:00",end:"12:00"},{day:"Чт",start:"11:00",end:"12:00"}],
  scheduleStartDate:"09.11.2026",historyStartDate:"09.11.2026",scheduleVersions:[{from:"09.11.2026",schedule:[{day:"Пн",start:"11:00",end:"12:00"},{day:"Чт",start:"11:00",end:"12:00"}]}],
  packages:[{
   id:"valeria-package-2026-11",number:1,size:8,status:"Активный",firstLessonDate:"09.11.2026",
   baseEndDate:"18.12.2026",endDate:"18.12.2026",
   schedule:[{day:"Пн",start:"11:00",end:"12:00"},{day:"Чт",start:"11:00",end:"12:00"}],
   transferEvents:[{id:"valeria-transfer-2026-11-26",lessonId:"valeria-lesson-2026-11-30",createdAt:"30.11.2026",affectedLessonIds:["valeria-lesson-2026-11-30"]}]
  }]
 });
 lessonRecords.splice(0,lessonRecords.length,
  {id:"valeria-lesson-2026-11-09",studentId:"valeria",packageId:"valeria-package-2026-11",date:"09.11.2026",start:"11:00",end:"12:00",originalDate:"09.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-11-12",studentId:"valeria",packageId:"valeria-package-2026-11",date:"12.11.2026",start:"11:00",end:"12:00",originalDate:"12.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-11-16",studentId:"valeria",packageId:"valeria-package-2026-11",date:"16.11.2026",start:"11:00",end:"12:00",originalDate:"16.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-11-19",studentId:"valeria",packageId:"valeria-package-2026-11",date:"19.11.2026",start:"11:00",end:"12:00",originalDate:"19.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-11-23",studentId:"valeria",packageId:"valeria-package-2026-11",date:"23.11.2026",start:"11:00",end:"12:00",originalDate:"23.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-11-30",studentId:"valeria",packageId:"valeria-package-2026-11",date:"30.11.2026",start:"11:00",end:"12:00",originalDate:"26.11.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено",transferEventId:"valeria-transfer-2026-11-26"},
  {id:"valeria-lesson-2026-12-03",studentId:"valeria",packageId:"valeria-package-2026-11",date:"03.12.2026",start:"11:00",end:"12:00",originalDate:"03.12.2026",originalStart:"11:00",originalEnd:"12:00",status:"Проведено"},
  {id:"valeria-lesson-2026-12-07",studentId:"valeria",packageId:"valeria-package-2026-11",date:"07.12.2026",start:"11:00",end:"12:00",originalDate:"07.12.2026",originalStart:"11:00",originalEnd:"12:00",status:"Не отмечено"}
 );
 vacationPeriods.splice(0);
 selectedWorkdays.splice(0,...weekdays.slice(0,5));
 packageOptions.splice(0,packageOptions.length,8,12);
 Object.assign(optionColors,{
  status:{"Активный":"#d4ecd8","На паузе":"#fff0c8","Неактивный":"#f8d8dc"},
  weekdays:{"Пн":"#fff0c8","Вт":"#f8d8e8","Ср":"#d4ecd8","Чт":"#d4ecd8","Пт":"#f8d8e8","Сб":"#dce8fb","Вс":"#e6def8"},
  packages:{"8":"#eee7f5","12":"#eee7f5"}
 });
 Object.assign(accountData,{firstName:"Имя",lastName:"Фамилия",avatarEmoji:"Ф",photoDataUrl:""});
 Object.assign(appSettings,{historyPackageMode:"dates",durationLimitEnabled:true,lessonDurationOptions:[45,60,90],enabledLessonDurations:[45,60,90],scheduleStartTime:"10:00",scheduleEndTime:"23:00",valeriaPackageResetV1:true,valeriaPackagesClearedV2:true});
 return saveAppData();
}

export function expireExpiredPackageLessons(){
 if(appSettings.durationLimitEnabled===false)return false;
 const today=formatLocalDate(new Date());
 let changed=false;
 studentRecords.forEach(student=>{
  (student.packages||[]).forEach(pkg=>{
   if(pkg.status!=="Активный"||pkg.durationLimitEnabled===false||!pkg.endDate||compareDateValues(today,pkg.endDate)<=0)return;
   lessonRecords.filter(lesson=>lesson.studentId===student.id&&lesson.packageId===pkg.id&&!["Проведено","Сгорело"].includes(lesson.status)&&lesson.authorizedAfterExpiry!==true).forEach(lesson=>{
    lesson.status="Сгорело";changed=true;
   });
  });
 });
 return changed?saveAppData():false;
}

export function saveAppData(){
 try{
  const snapshot=currentDataSnapshot();
  localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,...snapshot}));
  lastSavedSnapshot=snapshot;
  return true;
 }catch(error){
  restoreLastSavedSnapshot();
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
 const day=String(date.getDate()).padStart(2,"0"),month=String(date.getMonth()+1).padStart(2,"0"),year=date.getFullYear();
 return day+"."+month+"."+year;
}

export function formatDisplayDate(value){return value||"";}

export function parseLocalDate(value){
 if(!isValidDateValue(value))return null;
 const [day,month,year]=value.split(".").map(Number);
 return new Date(year,month-1,day);
}

export function compareDateValues(a,b){
 const left=parseLocalDate(a),right=parseLocalDate(b);
 if(!left||!right)throw new Error("Для сравнения переданы некорректные даты.");
 return left.getTime()-right.getTime();
}

export function isVacationDate(value){
 return vacationPeriods.some(v=>compareDateValues(value,v.from)>=0&&compareDateValues(value,v.to)<=0);
}

export function applyVacationExtensions(){
 if(appSettings.durationLimitEnabled===false)return;
 studentRecords.forEach(student=>{
  (student.packages||[]).forEach(pkg=>{
   if(pkg.durationLimitEnabled===false||!["Активный","Ожидает активации"].includes(pkg.status)||!pkg.firstLessonDate)return;
   if(!pkg.baseEndDate){
    const base=parseLocalDate(pkg.firstLessonDate);
    if(!base)return;
    base.setDate(base.getDate()+(Number.isInteger(Number(pkg.durationDays))&&Number(pkg.durationDays)>0?Number(pkg.durationDays):40)-1);
    pkg.baseEndDate=formatLocalDate(base);
   }
   const first=parseLocalDate(pkg.firstLessonDate);
   const baseEnd=parseLocalDate(pkg.baseEndDate);
   if(!first||!baseEnd||first>baseEnd)return;

   let vacationDays=0;
   for(let cursor=new Date(first);cursor<=baseEnd;cursor.setDate(cursor.getDate()+1)){
    if(isVacationDate(formatLocalDate(cursor)))vacationDays++;
   }

   const pauseVacationDays=new Set();
   (student.pausePeriods||[]).forEach(period=>{
    const pauseStart=parseLocalDate(period.from);
    const pauseEnd=parseLocalDate(period.to);
    if(!pauseStart||!pauseEnd||pauseStart>pauseEnd)return;
    const countedPauseStart=new Date(pauseStart);
    countedPauseStart.setDate(countedPauseStart.getDate()+1);
    const overlapStart=new Date(Math.max(first.getTime(),countedPauseStart.getTime()));
    const overlapEnd=new Date(Math.min(baseEnd.getTime(),pauseEnd.getTime()));
    for(let cursor=overlapStart;cursor<=overlapEnd;cursor.setDate(cursor.getDate()+1)){
     const date=formatLocalDate(cursor);
     if(isVacationDate(date))pauseVacationDays.add(date);
    }
   });

   const pauseDays=Math.max(0,Number(pkg.pauseExtensionDays)||0);
   const uniqueExtensionDays=vacationDays+pauseDays-pauseVacationDays.size;
   const end=new Date(baseEnd);
   end.setDate(end.getDate()+uniqueExtensionDays);
   pkg.endDate=formatLocalDate(end);
  });
 });
}

export function getScheduleForDate(student,date){
 const versions=(student.scheduleVersions||[]).filter(version=>compareDateValues(version.from,date)<=0).sort((a,b)=>compareDateValues(a.from,b.from));
 if(versions.length)return versions[versions.length-1].schedule;
 const startDate=student.scheduleStartDate||formatLocalDate(new Date());
 return compareDateValues(startDate,date)<=0?student.schedule:[];
}
export function generatePastLessons(student,fromDate,toDate=formatLocalDate(new Date())){
 const from=parseLocalDate(fromDate),to=parseLocalDate(toDate);
 if(!from||!to||from>to)return [];
 const created=[];
 for(let cursor=new Date(from);cursor<=to;cursor.setDate(cursor.getDate()+1)){
  const date=formatLocalDate(cursor);
  if(isVacationDate(date)||(student.pausePeriods||[]).some(period=>compareDateValues(date,period.from)>=0&&compareDateValues(date,period.to)<=0)||(student.status==="На паузе"&&student.pauseStartDate&&compareDateValues(date,student.pauseStartDate)>=0))continue;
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
