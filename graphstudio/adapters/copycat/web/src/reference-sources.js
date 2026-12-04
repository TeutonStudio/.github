export const referenceKey = reference => `${reference.documentId}@${reference.version || 1}`
const canonical = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(canonical) : Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])) : value
export const sameSource = (a,b) => JSON.stringify(canonical({document:a.document,library:a.library || {},materials:a.materials || {}})) === JSON.stringify(canonical({document:b.document,library:b.library || {},materials:b.materials || {}}))

// Capture the original definition before IDs, materials or arguments are scoped
// to an instance. Keeping its nested closure makes JSON exports self-contained.
export function withReferenceSource(document, entry, fallbackLibrary) {
  const documentId=entry.documentId || entry.id, version=entry.version || 1, key=referenceKey({documentId,version})
  const source=structuredClone({...entry,documentId,version,library:entry.library || fallbackLibrary,materials:entry.materials || {}})
  const previous=document.studio?.referenceSources?.[key]
  if(previous && !sameSource(previous,source)) throw new Error('Unveränderliche Graphreferenz kollidiert: '+key)
  return {...document,format:'graphstudio.graph',studio:{schema:1,...document.studio,referenceSources:{...document.studio?.referenceSources,[key]:previous || source}}}
}
