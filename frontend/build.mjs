import {spawnSync} from 'node:child_process'
import {cpSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {featureRoot} from '../scripts/feature-paths.mjs'
import catalog from '../backend/navigation/catalog.mjs'
import {settingsAssets} from '../scripts/settings-assets.mjs'
cpSync('frontend/src/workspace','dist',{recursive:true,filter:path=>!path.endsWith('.jsx')})
const settings=await settingsAssets()
writeFileSync('dist/features/settings/Settings.js',settings.js)
writeFileSync('dist/features/settings/settings-tailwind.css',settings.css)
writeFileSync('dist/catalog.json',JSON.stringify(catalog,null,2))
for(const name of Object.keys(catalog)){
 if(process.argv[2] && process.argv[2]!==name)continue
 const result=spawnSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--config',resolve('vite.config.js'),'--base','/'+name+'/','--outDir',resolve('dist',name),'--emptyOutDir'],{cwd:featureRoot(name),stdio:'inherit'})
 if(result.status!==0)process.exit(1)
}
