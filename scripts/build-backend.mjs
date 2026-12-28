import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'

mkdirSync('backend/generated',{recursive:true})
const entries={purchase:'backend/modules/purchase/server/supabaseRoutes.ts',orders:'frontend/src/features/order-to-collection/src/services/supabaseSheets.js','store-audit':'frontend/src/features/store-and-inventory/src/lib/auditWorkflow.ts'}
for(const [name,file] of Object.entries(entries)){
 const result=await build({entryPoints:[file],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,logLevel:'silent'})
 writeFileSync('backend/generated/'+name+'.cjs',result.outputFiles[0].text)
}
console.log('Production backend modules compiled.')
