export function MailGlyph({className}:{className?:string}){
 return <img className={'rounded-[24%] object-contain '+className} src="/voidops.png" alt="VoidOps"/>
}
export function Avatar({name,size}:{name:string;size:number;userId?:string;version?:number}){
 const letters=name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()
 const tone=[258,207,167,329,25,232][name.charCodeAt(0)%6]
 return <span style={{width:size,height:size,background:'hsl('+tone+' 75% 93%)',color:'hsl('+tone+' 52% 39%)'}} className="grid shrink-0 place-items-center rounded-full text-sm font-semibold">{letters}</span>
}
