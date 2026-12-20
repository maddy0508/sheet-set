export type QuoteRepair={message:string;label:string;target:string}
export function focusJobInput(id:string){
 const element=document.getElementById(id)
 if(!element)return
 for(let parent:HTMLElement|null=element;parent;parent=parent.parentElement){
  if(parent instanceof HTMLDetailsElement)parent.open=true
 }
 const focus=element instanceof HTMLDetailsElement?element.querySelector('summary'):element
 focus?.focus({preventScroll:true})
 focus?.scrollIntoView({block:'center'})
}
