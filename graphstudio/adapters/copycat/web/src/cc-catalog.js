const identifier = /^[a-zA-Z_]\w*$/
const moduleName = /^[a-zA-Z_][\w.]*$/
const namespaced = /^[a-z0-9_][a-z0-9_.-]*$/
const types = new Set(['ANY','NIL','NUMBER','INT','COUNT','STRING','BOOLEAN'])

export function checkCallable(value) {
  if (!value || !['peripheral','nickname','global','module'].includes(value.receiver) ||
      !identifier.test(value.method || '') ||
      (value.receiver === 'global' && !identifier.test(value.api || '')) ||
      (value.receiver === 'module' && !moduleName.test(value.api || '')) ||
      !Array.isArray(value.arguments) || value.arguments.length > 32 ||
      value.arguments.some(arg => !arg || typeof arg.name !== 'string' || arg.name.length > 72 || !types.has(arg.type)) ||
      !(value.output === 'SCRIPT' || types.has(value.output)) ||
      (value.mod !== undefined && !namespaced.test(value.mod))) throw new Error('Ungültiger CC-Aufruf im Knotenkatalog.')
  return value
}

export const genericCall = {
  receiver:'peripheral', method:'getType', arguments:[], output:'SCRIPT',
}

const fromType = type => {
  const name = type.trim().replace(/\?$/, '').split('.').at(-1)
  if (['boolean','Boolean'].includes(name)) return 'BOOLEAN'
  if (['byte','short','int','long','Byte','Short','Int','Long','Integer'].includes(name)) return 'INT'
  if (['float','double','Float','Double','Number'].includes(name)) return 'NUMBER'
  if (['String','CharSequence'].includes(name)) return 'STRING'
  return 'ANY'
}

function argumentsOf(parameters) {
  const segments = parameters.match(/(?:[^,<]|<[^>]*>)+/g) || []
  return segments.flatMap((parameter, index) => {
    const kotlin = parameter.trim().match(/^(?:vararg\s+)?(\w+)\s*:\s*([^=]+?)(?:\s*=.*)?$/s)
    const java = parameter.trim().match(/^(?:@\w+\s+|final\s+)*(.+?)\s+(\w+)$/s)
    const type = kotlin?.[2] || java?.[1] || parameter
    const name = kotlin?.[1] || java?.[2] || 'Argument ' + (index + 1)
    if (/\b(?:ILuaContext|IComputerAccess|IArguments)\b/.test(type)) return []
    return [{name,type:fromType(type)}]
  })
}

/** Only declarations with literal CC receiver identities are candidates. */
export function inferCallables(source, path, mod) {
  if (source.length > 512_000) return []
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const declaration = text.match(/\b(?:class|object)\s+(\w+)[^{]*\b(IPeripheral|ILuaAPI)\b[^\n{]*\{/)
  const peripheral = declaration?.[2] === 'IPeripheral'
  if (!declaration) return []
  const global = text.match(/\bgetNames\s*\(\)[^\n{]*(?:\{|=)\s*(?:return\s+)?(?:arrayOf\s*\(|new\s+String\s*\[\s*\]\s*\{)\s*"(\w+)"/)?.[1]
  const module = text.match(/\bgetModuleName\s*\(\)\s*(?::\s*\w+\s*)?(?:=\s*|\{\s*return\s*)"([\w.]+)"/)?.[1]
  const receiverName = peripheral
    ? text.match(/\bgetType\s*\(\)\s*(?::\s*\w+\s*)?(?:=\s*|\{\s*return\s*)"([\w.:-]+)"/)?.[1]
    : module || global
  if (!receiverName) return []
  const methods = /@LuaFunction\s*(?:\(([^\n]*?)\)\s*)?(?:(?:public|final|static|override|open|synchronized|internal)\s+)*(?:(fun)\s+|(\w+(?:<[^>]*>)?(?:\[\])?)\s+)(\w+)\s*\(([^)]*)\)\s*(?::\s*(\w+[?]?)\s*)?/g
  return [...text.matchAll(methods)].flatMap(match => {
    const [,options,kotlin,javaType,name,parameters,kotlinType] = match
    const result = kotlin ? kotlinType : javaType
    const aliases = [...(options || '').matchAll(/"(\w+)"/g)].map(value=>value[1])
    return (aliases.length ? aliases : [name]).map(method => checkCallable({
      mod, receiver:peripheral?'peripheral':module?'module':'global', api:receiverName, method,
      arguments:argumentsOf(parameters),
      output:!result || result === 'void' || result === 'Unit' ? 'SCRIPT' : fromType(result),
      path, inferred:true, dynamicArguments:/\bIArguments\b/.test(parameters),
    }))
  })
}

export async function readCcCatalog(files, request, mod, commit) {
  const manifest = files.find(file => /(?:^|\/)ccvisual\.api\.json$/.test(file.path))
  if (manifest) {
    const input = JSON.parse(await request(manifest.path))
    // Aeroworks is already supplied by the pinned typed palette. Schema 1
    // remains the generic repository-call format for other integrations.
    if (input.schema === 2 && input.mod === 'cc_aeroworks') return []
    if (input.schema !== 1 || !Array.isArray(input.calls) || input.calls.length > 512) throw new Error('Ungültiger ccvisual.api.json-Katalog.')
    return input.calls.map(call=>({...checkCallable({...call,mod:call.mod || mod}),commit,path:manifest.path}))
  }
  const candidates = files.filter(({path,size})=>size <= 512_000 && /(?:^|\/)(?:src\/(?:main|commonMain)\/(?:java|kotlin)\/)/.test(path) &&
    /(?:peripheral|luaapi|computercraft|\/api\/).*\.(?:java|kt)$/i.test(path)).slice(0, 96)
  const all = []
  for (let index = 0; index < candidates.length; index += 8) {
    const batch = await Promise.all(candidates.slice(index,index+8).map(async file =>
      inferCallables(await request(file.path),file.path,mod).map(call=>({...call,commit}))))
    all.push(...batch.flat())
  }
  return [...new Map(all.map(call=>[[call.receiver,call.api,call.method].join(':'),call])).values()].slice(0,512)
}
