import assert from 'node:assert/strict'
import test from 'node:test'
import {buildLuaProject} from '../scripts/lua-project.mjs'
import {projectReference,projectSource,projectSourceUrl,validateLuaProject} from '../adapters/copycat/web/src/lua-project-model.js'

const files={
  'startup.lua':'shell.execute("supervisor/startup")\n',
  'supervisor/startup.lua':`local ppm = require 'scada-common.ppm'
local function main()
    ppm.mount_all()
    handlers[event]()
end
local function run(main)
    main()
end
parallel.waitForAll(main, run)
`,
  'scada-common/ppm.lua':`local ppm = {}
function ppm.mount_all()
    print("mount")
end
return ppm
`,
  'device.lua':`local device = {}
function device.new()
    local instance = {}
    function instance:read()
        return 42
    end
    return instance
end
local instance = device.new()
instance:read()
return device
`
}
const revision='46b42c04c5d894384aa07c209b53c0932e0a8dcd'
const repository='https://github.com/MikaylaFischler/cc-mek-scada'
const build=()=>buildLuaProject(files,{name:'cc-mek-scada',revision,repository,license:'MIT'})
const reference=(document,relation,name)=>document.graph.nodes.find(node=>node.relation===relation && node.name===name)
const follow=(project,document,relation,name)=>projectReference(project,reference(document,relation,name))

test('startup, required modules and calls become exact, navigable graph references',()=>{
  const project=validateLuaProject(JSON.parse(JSON.stringify(build())))
  const start=follow(project,project.documents[project.root],'entrypoint','Startprogramm')
  const supervisor=follow(project,start,'entrypoint','supervisor/startup')
  const ppm=follow(project,supervisor,'require','scada-common.ppm')
  const main=follow(project,supervisor,'definition','main')
  const mount=follow(project,main,'call','ppm.mount_all')
  assert.equal(ppm.file,'scada-common/ppm.lua')
  assert.equal(mount,follow(project,ppm,'definition','ppm.mount_all'))
  assert.equal(main,follow(project,supervisor,'argument','main'))
  assert.deepEqual(reference(main,'call','ppm.mount_all').lines,[3])
  assert.equal(projectSource(project,mount),'function ppm.mount_all()\n    print("mount")\nend')
  assert.equal(projectSource(project,supervisor),files['supervisor/startup.lua'])
  assert.equal(projectSourceUrl(project,mount),repository+'/blob/'+revision+'/scada-common/ppm.lua#L2')
})

test('constructor returns can resolve methods and dynamic or shadowed calls retain their source lines',()=>{
  const project=build()
  const device=project.documents['module:device.lua']
  const read=follow(project,device,'call','instance:read')
  assert.equal(read.name,'instance:read')
  assert.match(projectSource(project,read),/function instance:read\(\)/)
  const supervisor=project.documents['module:supervisor/startup.lua']
  const main=follow(project,supervisor,'definition','main')
  const run=follow(project,supervisor,'definition','run')
  assert.deepEqual(main.unresolved,[{label:'handlers[…]',lines:[4]}])
  assert.deepEqual(run.unresolved,[{label:'main',lines:[7]}])
  assert.equal(reference(run,'call','main'),undefined)
})

test('references reject mismatched versions and commits',()=>{
  const project=build()
  const start=reference(project.documents[project.root],'entrypoint','Startprogramm')
  for(const override of [{version:2},{revision:'f'.repeat(40)},{documentId:'__proto__'}]) {
    const changed={...start,libraryReference:{...start.libraryReference,...override}}
    assert.equal(projectReference(project,changed),null)
    assert.throws(()=>validateLuaProject({...project,documents:{...project.documents,[project.root]:{
      ...project.documents[project.root],graph:{nodes:[changed]}
    }}}),/Graphreferenz ohne passende Version/)
  }
})
