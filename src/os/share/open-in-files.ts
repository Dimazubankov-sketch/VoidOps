export const opensInFiles=(name:string)=>!!navigator.share && !!navigator.canShare && !!name
export async function openInFiles(name:string,blob:Blob){
 const files=[new File([blob],name,{type:blob.type})]
 if(navigator.canShare({files}))await navigator.share({files})
 else throw Error('Unsupported file')
}
