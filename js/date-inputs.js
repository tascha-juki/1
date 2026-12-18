export function formatDateInput(value){
 if(!value)return "";
 const match=String(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
 if(match)return match[1]+"."+match[2]+"."+match[3];
 const digits=String(value).replace(/\D/g,"").slice(0,8);
 if(digits.length<2)return digits;
 if(digits.length===2)return digits+".";
 if(digits.length<4)return digits.slice(0,2)+"."+digits.slice(2);
 if(digits.length===4)return digits.slice(0,2)+"."+digits.slice(2,4)+".";
 return digits.slice(0,2)+"."+digits.slice(2,4)+"."+digits.slice(4);
}
export function parseDateInput(value){
 const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(value||"").trim());
 if(!match)return "";
 const day=Number(match[1]),month=Number(match[2]),year=Number(match[3]);
 const date=new Date(year,month-1,day);
 if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)return "";
 return match[1]+"."+match[2]+"."+match[3];
}
export function setDateInput(input,value){
 if(input)input.value=formatDateInput(value);
}
export function getDateInput(input){
 return input?parseDateInput(input.value):"";
}
function caretForDigitCount(value,count){
 if(count<=0)return 0;
 let digits=0;
 for(let i=0;i<value.length;i++){
  if(/\d/.test(value[i]))digits++;
  if(digits===count)return i+1;
 }
 return value.length;
}
export function formatTimeInput(value){
 const digits=String(value||"").replace(/\D/g,"").slice(0,4);
 if(digits.length<2)return digits;
 if(digits.length===2)return digits+":";
 return digits.slice(0,2)+":"+digits.slice(2);
}
export function initDateInputs(){
 document.addEventListener("keydown",event=>{
  if((event.key!=="Backspace"&&event.key!=="Delete")||event.defaultPrevented)return;
  const input=event.target.closest("[data-date-input], [data-time-input]");
  if(!input||input.selectionStart!==input.selectionEnd)return;
  const caret=input.selectionStart??0;
  const separator=input.hasAttribute("data-time-input")?":":".";
  const isBackspace=event.key==="Backspace";
  const separatorIndex=isBackspace?caret-1:caret;
  const digitIndex=isBackspace?caret-2:caret+1;
  if(input.value[separatorIndex]!==separator||!/[0-9]/.test(input.value[digitIndex]||""))return;
  event.preventDefault();
  input.value=input.value.slice(0,digitIndex)+input.value.slice(digitIndex+1);
  const nextCaret=isBackspace?caret-2:caret;
  input.setSelectionRange(nextCaret,nextCaret);
 });
 document.addEventListener("input",event=>{
  const timeInput=event.target.closest("[data-time-input]");
  if(timeInput){const start=timeInput.selectionStart??timeInput.value.length;const count=timeInput.value.slice(0,start).replace(/\D/g,"").length;const formatted=formatTimeInput(timeInput.value);timeInput.value=formatted;const caret=count===2?3:count<=2?count:count+1;timeInput.setSelectionRange(Math.min(caret,formatted.length),Math.min(caret,formatted.length));return;}
  const input=event.target.closest("[data-date-input]");
  if(!input||!input.value)return;
  if(/^\d{2}\.\d{2}\.\d{4}$/.test(input.value))return;
  const start=input.selectionStart??input.value.length;
  const count=input.value.slice(0,start).replace(/\D/g,"").length;
  const formatted=formatDateInput(input.value);
  input.value=formatted;
  const caret=caretForDigitCount(formatted,count)+((count===2||count===4)?1:0);
  input.setSelectionRange(caret,caret);
 });
 document.addEventListener("blur",event=>{
  const input=event.target.closest("[data-date-input]");
  if(!input)return;
  if(!input.value.trim())return;
  const parsed=parseDateInput(input.value);
  if(!parsed)input.setCustomValidity("Введите существующую дату в формате ДД.ММ.ГГГГ.");
  else input.setCustomValidity("");
 },true);
 document.addEventListener("input",event=>{
  const input=event.target.closest("[data-date-input]");
  if(input)input.setCustomValidity("");
 });
 document.querySelectorAll("[data-date-input]").forEach(input=>{
  if(input.value)input.value=formatDateInput(input.value);
 });
}
