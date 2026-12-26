import {createRoot} from "react-dom/client";
import {request} from "./api";
import {BoardReel, type BoardSource} from "./BoardReel";
import { LabHeader, t } from "./chrome";

type Reel = Pick<BoardSource, "jobId" | "name">;
async function start() {
  const params=new URLSearchParams(location.search);
  const reviewId=params.get("review");
  if(reviewId){
    const report=await request<{status:string;reason?:string;passages:{text:string;need:string;frames?:number[];review?:{reason:string}}[]}>("jobs/"+encodeURIComponent(reviewId)+"/artwork");
    createRoot(document.getElementById("lab")!).render(<><LabHeader/><main className="artwork-report"><h1>{t("Artwork check")}</h1>
      <p>{report.reason||report.status}</p>{report.passages.map((p,i)=><section key={i}><h2>{t("Passage")} {i+1}</h2>
        <p>{p.text}</p><p>{p.need}</p>{p.frames&&<img style={{maxWidth:"100%"}} alt={"Evidence for passage "+(i+1)} src={"/motion-lab/jobs/"+encodeURIComponent(reviewId)+"/artwork-frames/"+(i+1)+".jpg"}/>}
        {p.review&&<p>{p.review.reason}</p>}</section>)}</main></>);
    return;
  }
  const job = params.get("job");
  const reels = await request<Reel[]>("jobs");
  const root = createRoot(document.getElementById("lab")!);
  if (!job) {
    root.render(<><LabHeader/><main>
      <div className="topline"><h1>Motion Lab</h1></div>
      {reels.length ? <label className="open-controls">{t("Open saved reel")}
        <select defaultValue="" onChange={e => location.assign("/motion-lab/?job=" + encodeURIComponent(e.target.value))}>
          <option value="" disabled>{t("Choose a reel")}</option>
          {reels.map(r => <option key={r.jobId} value={r.jobId}>{r.name}</option>)}
        </select>
      </label> : <p>{t("No saved reels yet.")}</p>}
    </main></>);
    return;
  }
  const source = await request<BoardSource>("jobs/" + encodeURIComponent(job));
  const time = Number(params.get("t"));
  const initialTime = Number.isFinite(time) ? Math.max(0, Math.min(source.props.durationInSeconds, time)) : 0;
  root.render(<BoardReel source={source} initialTime={initialTime} reels={reels}/>);
}
start().catch(error=>{const el=document.getElementById("loading")!;el.textContent=error.message+" ";const a=document.createElement("a");a.href="/motion-lab/";a.textContent=t("Open saved reel");el.append(a);});
