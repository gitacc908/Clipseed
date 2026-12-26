export async function request<T>(path: string): Promise<T> {
  const response = await fetch("/api/motion-lab/" + path);
  if (!response.ok) {
    const error=await response.json().catch(()=>({}));
    throw Error(error.message??("Request failed ("+response.status+")"));
  }
  return response.json();
}
