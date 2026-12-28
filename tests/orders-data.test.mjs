import test from 'node:test'
import assert from 'node:assert/strict'
import {canReadOrdersDataset} from '../backend/database/orders-master.mjs'

test('Orders data readers are limited to the datasets used by the permitted page',()=>{
 assert.equal(canReadOrdersDataset(undefined,'orders'),false)
 assert.equal(canReadOrdersDataset({path:'/orders'},'orders'),true)
 assert.equal(canReadOrdersDataset({path:'/orders'},'material_returns'),false)
 assert.equal(canReadOrdersDataset({path:'/orders'},'users'),false)
 assert.equal(canReadOrdersDataset({path:'/mis-reporting',tabs:[{id:'mis'}]},'owners'),true)
 assert.equal(canReadOrdersDataset({path:'/mis-reporting',tabs:[{id:'mis'}]},'tat_config'),false)
 assert.equal(canReadOrdersDataset({path:'/mis-reporting',tabs:[{id:'tat'}]},'owners'),false)
})
