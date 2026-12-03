import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {patchFiles} from './patch-source.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const lock=JSON.parse(readFileSync(join(root,'sources.lock.json'),'utf8'))
const cache=join(root,'.cache');mkdirSync(cache,{recursive:true})
const work=mkdtempSync(join(cache,'copycat-'))
const web=join(work,'web')
const run=(cmd,args,cwd=work,capture=false)=>{
 const r=spawnSync(cmd,args,{cwd,encoding:'utf8',stdio:capture?['ignore','pipe','inherit']:'inherit'})
 if(r.error||r.status!==0)throw new Error(cmd+' failed: '+(r.error?.message||r.status))
 return r.stdout?.trim()
}
try {
 run('git',['init','-q'])
 run('git',['fetch','--depth','1',lock.copycat.repository,lock.copycat.commit])
 run('git',['checkout','--detach','FETCH_HEAD'])
 if(run('git',['rev-parse','HEAD'],work,true)!==lock.copycat.commit)throw new Error('Unexpected upstream commit')
 // Compile exactly the public, pinned native geometry source.
 const paths=['main.jsx','storage.js','Workspace.jsx']
 const files=Object.fromEntries(paths.map(f=>[f,readFileSync(join(web,'src',f),'utf8')]))
 for(const [f,source] of Object.entries(patchFiles(files)))writeFileSync(join(web,'src',f),source)
 for(const f of ['ScriptStudio.jsx','lua-graph.mjs','script-studio.css'])cpSync(join(root,'rebuild/overlay',f),join(web,'src',f))
 run('npm',['ci','--no-audit','--no-fund'],web)
 run('./gradlew',['test','--rerun'],work)
 run('npm',['test'],web)
 run('./gradlew',['test','--tests','*GraphstudioExchangeTest.browserExports','--rerun'],work)
 const exchange=readFileSync(join(work,'build/test-results/test/TEST-de.teutonstudio.copycatarchitect.GraphstudioExchangeTest.xml'),'utf8')
 const suite=exchange.match(/<testsuite\b[^>]*>/)?.[0]||''
 if(!['failures','errors','skipped'].every(k=>new RegExp('\\b'+k+'="0"').test(suite))||!exchange.includes('browserExports()'))throw new Error('Native return validation incomplete')
 run('npm',['run','build'],web)
 const dist=join(root,'dist'),compat=JSON.parse(readFileSync(join(web,'dist','compatibility.json'),'utf8'))
 if(compat.release!==lock.copycat.version)throw new Error('Unexpected upstream release')
 rmSync(dist,{recursive:true,force:true});mkdirSync(dist,{recursive:true})
 cpSync(join(web,'dist'),join(dist,'copycat'),{recursive:true})
 writeFileSync(join(dist,'index.html'),'<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=./copycat/?editor=graph"><title>GraphStudio</title><a href="./copycat/?editor=graph">GraphStudio öffnen</a></html>')
 writeFileSync(join(dist,'studio.json'),JSON.stringify({schema:2,copycat:{commit:lock.copycat.commit,compatibility:compat,checks:'JVM-browser-JVM'},ccvisual:{status:'experimental',compiler:'declarative-lua schema 1',nativeRuntimeVerified:false,apiCoverage:'subset'}},null,2))
 console.log('Verified source build assembled: '+dist)
}finally{rmSync(work,{recursive:true,force:true})}
