import type {ReactNode} from 'react'
export const useWindow=()=>({params:{threadId:new URLSearchParams(location.search).get('threadId')},paramsVersion:0})
export function WindowHeader({children}:{children:ReactNode;menu?:boolean}){
 return <header className="flex min-h-16 shrink-0 items-center gap-2 px-3 py-2">{children}</header>
}
