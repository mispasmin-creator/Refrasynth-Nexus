// Local mobile numbers or international numbers with an explicit country prefix.
export function validPhone(value){
 return !value||/^(?:[0-9]{10}|\+[1-9][0-9]{9,14})$/.test(value)
}
export const phoneError='Enter 10 digits or include a country code, e.g. +919876543210.'
export function installValidation(doc){
 function phone(el){
  return el instanceof HTMLInputElement && (el.type==='tel'||/^(driverMobileNo|phone|mobileNo)$/i.test(el.name)||/driver mobile no/i.test(el.placeholder))
 }
 function validate(el){
  const value=el.value.replace(/[\s()-]/g,'')
  el.inputMode='tel'
  el.setCustomValidity(validPhone(value)?'':phoneError)
  el.setAttribute('aria-invalid',String(!validPhone(value)))
 }
 doc.addEventListener('beforeinput',event=>{
  const el=event.target
  if(!phone(el)||!event.data||event.isComposing)return
  const next=el.value.slice(0,el.selectionStart)+event.data+el.value.slice(el.selectionEnd)
  if(!/^(?:\+\d{0,15}|\d{0,10})$/.test(next.replace(/[\s()-]/g,'')))event.preventDefault()
 },true)
 doc.addEventListener('input',event=>{
  const el=event.target
  if(!phone(el))return
  const cleaned=el.value.replace(/[\s()-]/g,'')
  if(cleaned!==el.value)el.value=cleaned
  validate(el)
 },true)
 doc.addEventListener('submit',event=>{
  for(const el of event.target.elements){
   if(!phone(el)||el.disabled)continue
   validate(el)
   if(!el.reportValidity()){
    event.preventDefault()
    event.stopImmediatePropagation()
    return
   }
  }
 },true)
}