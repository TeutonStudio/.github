import {useMemo} from 'react'
import {compileStudio} from './studio-graph.js'
export function downloadLua(document,library,resolve) {
 const code=compileStudio(document,library,'',resolve),url=URL.createObjectURL(new Blob([code],{type:'text/plain;charset=utf-8'}))
 const a=window.document.createElement('a');a.href=url;a.download=document.studio?.luaSource?.kind==='module'
   ? document.studio.luaSource.file.split('/').at(-1)
   : document.studio?.luaSource
     ? document.name.replace(/[^\w.-]+/g,'-')+'.lua' : 'main.lua';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function LuaPreview({document,library,selected='',collapsed,onToggle,resolve}) {
 const preview=useMemo(()=>{try{return {code:compileStudio(document,library,selected,resolve)}}catch(error){return {error:error.message}}},[document,library,selected,resolve])
 return <section className={'preview-panel lua-panel'+(collapsed?' collapsed':'')}><div className="panel-heading">Lua-Vorschau · CC:Tweaked<button onClick={onToggle}>{collapsed?'Aufklappen':'Einklappen'}</button></div>{!collapsed&&<><pre className="lua-preview" role={preview.error?'alert':undefined}>{preview.code||preview.error}</pre><p className="hint">{document.studio?.luaSource ? 'Der Export prüft die Lua-Syntax. Die ComputerCraft-Laufzeit bleibt außerhalb der Vorschau.' : 'Quelltext wird erzeugt, nicht im Browser ausgeführt. Positionen verwenden hB.'}</p></>}</section>
}
