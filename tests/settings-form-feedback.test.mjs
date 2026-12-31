import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const source=readFileSync(new URL('../frontend/src/workspace/features/settings/Settings.jsx',import.meta.url),'utf8')
const helpers=source.slice(source.indexOf('const username ='),source.indexOf('function credentialNotice('))
const {profileDraftError,credentialDraftError,duplicateIdentityError,profileChangeSignature}=new Function(helpers+'return {profileDraftError,credentialDraftError,duplicateIdentityError,profileChangeSignature};')()
const accounts=[
 {id:'one',name:'Same Name',username:'FIRST',email:'first@gmail.com',employee:'001',phone:'+919876543210'},
 {id:'two',name:'Same Name',username:'SECOND',email:'second@gmail.com',employee:'002',phone:'9123456780'},
]

test('profile validation allows own identifiers and duplicate full names but rejects other account identifiers',()=>{
 const draft={...accounts[1]}
 assert.equal(profileDraftError(draft,accounts,'two',true),null)
 for(const [key,value] of [['employee',' 001 '],['email','FIRST@Gmail.COM'],['phone','9876543210']]){
  assert.equal(profileDraftError({...draft,[key]:value},accounts,'two',true)[0],key)
 }
 for(const key of ['name','employee','phone','email']){
  assert.equal(profileDraftError({...draft,[key]:'   '},accounts,'two',true)[0],key)
 }
 assert.equal(duplicateIdentityError(accounts,'one','phone','9876543210'),'')
})

test('credential validation confirms passwords with exact case and treats User IDs without case sensitivity',()=>{
 const draft={username:'second',password:'ExamplePassword123'}
 assert.equal(credentialDraftError(draft,'ExamplePassword123',accounts,'two',false),null)
 assert.equal(credentialDraftError(draft,'examplepassword123',accounts,'two',false)[0],'confirmPassword')
 assert.equal(credentialDraftError(draft,'',accounts,'two',false)[0],'confirmPassword')
 assert.equal(credentialDraftError({...draft,username:'first'},draft.password,accounts,'two',false)[0],'username')
 assert.equal(credentialDraftError({username:'second',password:''},'',accounts,'two',false),null)
 assert.equal(credentialDraftError({username:'newuser',password:''},'',accounts,undefined,true)[0],'password')
})

test('untouched profile ignores empty fields, account metadata and current-password autofill',()=>{
 const account={...accounts[1],rights:{page:['read']},updatedAt:'before'}
 const baseline=profileChangeSignature(account)
 assert.equal(profileChangeSignature({...account,department:'',designation:'',photo:''},{current:'autofilled-password',password:'',confirmPassword:''}),baseline)
 assert.equal(profileChangeSignature({...account,rights:{page:['read','write']},updatedAt:'after'}),baseline)
 assert.equal(profileChangeSignature({...account,phone:'+919123456780'}),baseline)
 for(const key of ['name','email','employee','phone','department','designation','photo']){
  assert.notEqual(profileChangeSignature({...account,[key]:'changed'}),baseline)
 }
 assert.notEqual(profileChangeSignature(account,{password:'new-password'}),baseline)
 assert.notEqual(profileChangeSignature(account,{confirmPassword:'new-password'}),baseline)
 assert.equal(profileChangeSignature({...account,name:'changed',phone:'8123456780',email:'changed@gmail.com'}),profileChangeSignature({...account,email:'changed@gmail.com',phone:'8123456780',name:'changed'}))
})

test('save reports backend validation errors to the form and retains existing toast and request behavior',async()=>{
 const accountSource=readFileSync(new URL('../frontend/src/workspace/shared/account.js',import.meta.url),'utf8')
 const saveSource=accountSource.slice(accountSource.indexOf('export async function save('))
  .replace('export async function save','async function save')
  .replace("const {notify} = await import('./notifications.js');",'const {notify} = notifications;')
 const calls=[],errors=[],toasts=[],state={version:'before'}
 let fail=true
 const save=new Function('request','state','notifications',saveSource+'return save;')(
  async(action,data)=>{calls.push({action,data});if(fail)throw Error('Mobile number already belongs to another user.');return {version:'after',user:{id:'two'}}},
  state,{notify:(...args)=>toasts.push(args)},
 )
 assert.equal(await save('user',{user:{id:'two'}},message=>errors.push(message)),null)
 assert.deepEqual(errors,['Mobile number already belongs to another user.'])
 assert.equal(toasts.length,1)
 assert.equal(state.version,'before')
 fail=false
 assert.equal((await save('user',{user:{id:'two'}})).version,'after')
 assert.equal(state.version,'after')
 assert.equal(calls.length,2)
 assert.deepEqual(calls[0].data,{user:{id:'two'},version:'before'})
})

test('unsaved guard blocks cancelled navigation, protects refresh and clears after save',()=>{
 const hook=source.slice(source.indexOf('function useUnsavedChanges('),source.indexOf('function credentialNotice('))
 const windowEvents=new Map(),documentEvents=new Map(),cleanups=[]
 let allow=false,prompts=0,saved
 const events=map=>({addEventListener:(name,handler)=>map.set(name,handler),removeEventListener:name=>map.delete(name)})
 const windowMock={...events(windowEvents),confirm:()=>{prompts++;return allow}}
 const documentMock=events(documentEvents)
 const make=new Function('useState','useRef','useLayoutEffect','useEffect','window','document',hook+'return useUnsavedChanges;')
 const useGuard=make(()=>['saved',value=>{saved=value}],value=>({current:value}),effect=>effect(),effect=>{cleanups.push(effect())},windowMock,documentMock)
 const guard=useGuard('changed')
 const event=()=>({target:{closest:()=>({matches:()=>false})},preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}})
 const cancelled=event()
 documentEvents.get('click')(cancelled)
 assert.equal(cancelled.prevented,true)
 assert.equal(cancelled.stopped,true)
 const refresh=event()
 windowEvents.get('beforeunload')(refresh)
 assert.equal(refresh.prevented,true)
 assert.equal(refresh.returnValue,'')
 allow=true
 assert.equal(guard.confirmDiscard(),true)
 guard.markClean()
 assert.equal(saved,'changed')
 const afterSave=event()
 windowEvents.get('beforeunload')(afterSave)
 assert.equal(afterSave.prevented,undefined)
 const before=prompts
 assert.equal(guard.confirmDiscard(),true)
 assert.equal(prompts,before)
 cleanups.forEach(cleanup=>cleanup?.())
 assert.equal(windowEvents.size,0)
 assert.equal(documentEvents.size,0)
})
