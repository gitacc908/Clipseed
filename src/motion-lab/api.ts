export async function request<T>(path:string,body?:unknown):Promise<T> {
  const response=await fetch(path.startsWith("/")?path:"/api/motion-lab/"+path,body===undefined?undefined:{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
  });
  if (!response.ok) {
    const error=await response.json().catch(()=>({}));
    throw Error(error.message??("Request failed ("+response.status+")"));
  }
  return response.json();
}
export function download(filename:string,text:string) {
  const url=URL.createObjectURL(new Blob([text],{type:"text/plain"}));
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
