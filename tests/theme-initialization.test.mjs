import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../frontend/src/workspace/layout/bridge.js',import.meta.url),'utf8');
const initialization=source.slice(0,source.indexOf("addEventListener('pagehide'"));
function element(){
 const classes=new Set(),attributes=new Set();
 return {dataset:{},classList:{contains:value=>classes.has(value),toggle(value,on){if(on)classes.add(value);else classes.delete(value)},remove:value=>classes.delete(value)},hasAttribute:value=>attributes.has(value),toggleAttribute(value,on){if(on)attributes.add(value);else attributes.delete(value)}};
}
for(const enabled of [false,true])test(`embedded theme initializes before body exists (enabled=${enabled})`,()=>{
 const listeners=new Map(),observed=[];
 const parent={document:{documentElement:element(),body:element()}};
 parent.document.documentElement.dataset.themeMode=String(enabled);
 parent.document.body.classList.toggle('dark',true);
 const document={documentElement:element(),body:null,createElement:()=>({}),addEventListener(name,callback){listeners.set(name,callback)}};
 const window={frameElement:{workspaceContext:{module:'purchase'}}};
 class Observer{constructor(callback){this.callback=callback}observe(node){assert.ok(node,'observer target must exist');observed.push(node)}}
 assert.doesNotThrow(()=>runInNewContext(initialization,{window,parent,document,MutationObserver:Observer}));
 assert.equal(document.documentElement.classList.contains('dark'),enabled);
 if(!enabled){
  document.body=element();document.body.classList.toggle('dark',true);
  listeners.get('DOMContentLoaded')();
  assert.equal(document.body.classList.contains('dark'),false);
  assert.ok(observed.includes(document.body));
 }
});
