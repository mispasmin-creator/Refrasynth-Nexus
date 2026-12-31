import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreloadableLazy,installRoutePreloading} from '../frontend/src/workspace/shared/route-preload.js';

test('navigation intent and lazy rendering share one import without mounting the page',async()=>{
 let calls=0,mounts=0,complete;
 const lazy=createPreloadableLazy(load=>({renderImport:load}));
 const page=lazy(()=>{calls++;return new Promise(resolve=>{complete=resolve})});
 assert.equal(calls,0);
 const first=page.preload(),second=page.renderImport();
 assert.equal(first,second);
 await Promise.resolve();
 assert.equal(calls,1);
 complete({default:()=>{mounts++}});
 await first;
 assert.equal(await page.preload(),await second);
 assert.equal(calls,1);
 assert.equal(mounts,0);
});

test('preloading checks live page access, supports route elements, and respects data saving',async()=>{
 let calls=0,permitted=true;
 const page={preload:async()=>{calls++}};
 const target={canVisit:path=>permitted&&path==='/allowed',navigator:{}};
 installRoutePreloading([['/allowed',{type:page}],['/denied',page]],target);
 assert.equal(await target.preloadWorkspaceRoute('/denied'),false);
 assert.equal(await target.preloadWorkspaceRoute('/unknown'),false);
 assert.equal(await target.preloadWorkspaceRoute('/allowed'),true);
 assert.equal(calls,1);
 permitted=false;
 assert.equal(await target.preloadWorkspaceRoute('/allowed'),false);
 permitted=true;
 target.navigator.connection={saveData:true};
 assert.equal(await target.preloadWorkspaceRoute('/allowed'),false);
 target.navigator.connection={effectiveType:'2g'};
 assert.equal(await target.preloadWorkspaceRoute('/allowed'),false);
 assert.equal(calls,1);
});

test('speculative failures are contained and a later navigation may retry',async()=>{
 let calls=0;
 const lazy=createPreloadableLazy(load=>({renderImport:load}));
 const page=lazy(async()=>{if(++calls===1)throw Error('offline');return {default:()=>null}});
 const target={canVisit:()=>true};
 installRoutePreloading([['/page',page]],target);
 assert.equal(await target.preloadWorkspaceRoute('/page'),false);
 assert.equal(calls,1);
 assert.ok(await page.renderImport());
 assert.equal(calls,2);
});
