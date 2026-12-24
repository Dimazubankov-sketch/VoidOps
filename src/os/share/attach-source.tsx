import {Sheet} from '@/ui/overlays'
import {Button} from '@/ui/controls'
export function AttachSourceSheet(p:{open:boolean;onClose:()=>void;onDevice:()=>void;onPick:(files:File[])=>void;max:number}){
 return <Sheet open={p.open} onClose={p.onClose} title="Прикрепить файл"><div className="p-4"><Button className="w-full" disabled={!p.max} onClick={()=>{p.onDevice();p.onClose()}}>Выбрать на устройстве</Button></div></Sheet>
}
