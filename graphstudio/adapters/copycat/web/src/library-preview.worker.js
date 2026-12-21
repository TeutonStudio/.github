import {previewReferenceEntry} from './reference-groups.js'

self.onmessage=({data:{id,entry,library}})=>{
 try {
  self.postMessage({id,plan:previewReferenceEntry(entry,library)})
 } catch (error) {
  self.postMessage({id,error:error.message || String(error)})
 }
}
self.postMessage({ready:true})
