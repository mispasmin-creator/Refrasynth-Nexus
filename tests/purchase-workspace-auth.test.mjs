import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const source=readFileSync(new URL('../frontend/src/features/purchase/src/services/auth.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ESNext}});
const sharedAuthUrl=new URL('../frontend/src/workspace/shared/workspace-auth.js',import.meta.url).href;
const compiled=outputText.replace('../../../../workspace/shared/workspace-auth.js',sharedAuthUrl);
const auth=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));

test('Purchase uses workspace sign-in, logout and authenticated transport',async t=>{
 const previousWindow=globalThis.window;
 t.after(()=>{globalThis.window=previousWindow;});
 const events=[], redirects=[], requests=[];
 let logouts=0;
 const logout={hidden:false,click:()=>logouts++};
 const user={id:'workspace-user'};
 const host={dispatchEvent:event=>events.push(event.type),document:{getElementById:()=>logout}};
 globalThis.window={parent:host,frameElement:{workspaceContext:{}},workspaceUser:user,
  location:{replace:path=>redirects.push(path)},
  dispatchEvent:event=>events.push(event.type),
  fetch:async (...args)=>{requests.push(args);return new Response(null,{status:401});}};
 assert.equal(auth.getStoredUser(),user);
 auth.requestWorkspaceSignIn();
 assert.deepEqual(events,['workspace:session-expired']);
 auth.logoutWorkspace();
 assert.equal(logouts,1);
 logout.hidden=true;
 auth.logoutWorkspace();
 assert.equal(logouts,1);
 assert.equal(events.at(-1),'workspace:session-expired');
 auth.installAuthFetch();
 const options={method:'POST',headers:{'Content-Type':'application/json'},body:'{}'};
 await window.fetch('/api/indents',options);
 assert.deepEqual(requests,[['/api/indents',options]]);
 assert.equal(events.at(-1),auth.AUTH_EXPIRED_EVENT);
 window.parent=window;
 window.frameElement=null;
 delete window.workspaceUser;
 assert.equal(auth.getStoredUser(),null);
 auth.requestWorkspaceSignIn();
 assert.deepEqual(redirects,['/']);
});
