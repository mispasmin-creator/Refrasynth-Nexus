import test from 'node:test'
import assert from 'node:assert/strict'
import {withAccountLock} from '../backend/auth/account-lock.mjs'

test('short contention retries acquisition and executes the save exactly once',async()=>{
 let attempts=0,saves=0,releases=0
 const result=await withAccountLock({acquire:async()=>++attempts===3,release:async()=>{releases++},task:async()=>{saves++;return 'saved'},wait:async()=>{}})
 assert.equal(result,'saved');assert.equal(attempts,3);assert.equal(saves,1);assert.equal(releases,1)
})

test('an active lock is never bypassed or released by a competing save',async()=>{
 let attempts=0
 await assert.rejects(()=>withAccountLock({acquire:async()=>{attempts++;return false},release:()=>assert.fail('must not release another owner'),task:()=>assert.fail('must not save'),wait:async()=>{}}),error=>error.status===409&&/6 minutes/.test(error.message))
 assert.equal(attempts,4)
})

test('task failure releases its owner and does not repeat the account update',async()=>{
 let saves=0,releases=0
 const failed=Error('save failed')
 await assert.rejects(()=>withAccountLock({acquire:async()=>true,release:async()=>{releases++},task:async()=>{saves++;throw failed},wait:async()=>{}}),error=>error===failed)
 assert.equal(saves,1);assert.equal(releases,1)
})

test('uncertain acquisition cleans up only its owner and never runs the save',async()=>{
 let releases=0
 const failed=Error('response lost after acquisition')
 await assert.rejects(()=>withAccountLock({acquire:async()=>{throw failed},release:async()=>{releases++},task:()=>assert.fail('uncertain lock must not save'),wait:async()=>{}}),error=>error===failed)
 assert.equal(releases,1)
})

test('transient unlock failures retry cleanup without repeating a successful save',async()=>{
 let saves=0,releases=0
 assert.equal(await withAccountLock({acquire:async()=>true,release:async()=>{if(++releases<3)throw Error('temporary outage')},task:async()=>{saves++;return 'saved'},wait:async()=>{}}),'saved')
 assert.equal(saves,1);assert.equal(releases,3)
})
