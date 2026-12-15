import Portal from "../Portal"
import {notFound} from "next/navigation"
export default async function Page({params}:{params:Promise<{view:string}>}){
 const {view}=await params
 if(!["setup","room","history","motions","tournaments","profile","sessions"].includes(view))notFound()
 return <Portal view={view}/>
}
