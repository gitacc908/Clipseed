import { useId } from "react";

// Coordinates in the 319 × 1026 side-profile cel. The extended pose supplies
// the upper arm. The raised pose exposes the shorts and shirt behind the hand.
const bodyEdge = "M0 417 H175 Q193 416 204 403 Q220 416 238 413 Q257 412 264 392 L271 378 H319";
const forearm = "M0 305 H118 V363 Q146 363 173 355 Q191 350 202 350 Q236 349 249 372 Q260 394 243 413 Q228 420 210 418 Q166 421 137 415 Q119 411 103 406 L69 402 V451 H0 Z";

export function JointedCurl({file,depth}:{file:string;depth:number}) {
  const id=useId().replace(/:/g,"");
  const pose=(index:number)=><use href={"#"+id+"-sheet"} x={-319*index}/>;
  // The hand and weight rotate as a single piece around the elbow. The source
  // forearm slopes slightly up, so a small rotation levels it at the midpoint.
  const angle=depth<=.5 ? -87+depth*2*84.5 : -2.5+(depth-.5)*2*65;
  return <g data-curl-rig="side" data-curl-angle={angle}>
    <defs>
      <image id={id+"-sheet"} href={file} width="957" height="1026"/>
      <clipPath id={id+"-upper"}><path d={bodyEdge+" V0 H0 Z"}/></clipPath>
      <clipPath id={id+"-lower"}><path transform="translate(0 -2)" d={bodyEdge+" V1029 H0 Z"}/></clipPath>
      <filter id={id+"-soft"}><feGaussianBlur stdDeviation="1.15"/></filter>
      <mask id={id+"-arm"} maskUnits="userSpaceOnUse" x="0" y="300" width="270" height="158">
        <path d={forearm} fill="white" filter={`url(#${id}-soft)`}/>
      </mask>
    </defs>
    <g clipPath={`url(#${id}-lower)`}>{pose(2)}</g>
    <g clipPath={`url(#${id}-upper)`}>{pose(0)}</g>
    <g transform={`rotate(${angle} 231 384)`}>
      <g mask={`url(#${id}-arm)`}>{pose(1)}</g>
    </g>
  </g>;
}
