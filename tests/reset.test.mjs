import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accountsApi} from '../backend/auth/accounts.mjs'
test('local reset preserves user records and changes only the admin password',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rs-recovery-'))
 const file=join(dir,'accounts.json')
 const users=[{id:'1',username:'test',admin:true,digest:'previous',rights:{}},{id:'2',admin:false,rights:{'store/inventory':['read']}}]
 writeFileSync(file,JSON.stringify({version:5,users}))
 const auth=accountsApi(dir,{})
 assert.throws(()=>auth.resetAdmin('short'))
 assert.equal(auth.resetAdmin('example-only-123'),'test')
 const after=JSON.parse(readFileSync(file,'utf8'))
 assert.equal(after.version,6)
 assert.match(after.users[0].digest,/^[a-f0-9]{32}:[a-f0-9]{128}$/)
 after.users[0].digest='previous'
 assert.deepEqual(after.users,users)
})