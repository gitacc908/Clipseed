import {sequenceBounds} from "../../shared/anime-directions.ts";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import support from "../../shared/motion-support.json" with {type:"json"};
import { JOBS, RENDERS } from "../config.js";
import { RENDER_META } from "../renders.js";
import { jobDir } from "../workspace.js";
import { labRoot } from "./rules.js";
import { isGainScan } from "../gainscan-looks.js";

const componentName = style => isGainScan(style) ? "GainScanReel" : ({chalkgym:"ChalkGym", anime:"AnimeExplainer", secondlook:"SecondLook", gymmotion:"GymMotion", gymcomic:"GymComic", stickstory:"StickStory", whatif:"WhatIf", ifyou:"IfYou", chronicle:"Chronicle", gainscan:"GainScanReel"})[style];
export const hasPoseEditor = style => style === "chalkgym" || style === "anime";
// Gym Motion and Gym Comic reels open in a read-only passage viewer.
export const isBoardReel = style => style === "gymmotion" || style === "gymcomic" || style === "stickstory" || style === "whatif" || style === "ifyou" || style === "chronicle" || isGainScan(style);
export const isStyle = style => hasPoseEditor(style) || style === "secondlook" || isBoardReel(style);
const shotKey = style => isGainScan(style) ? "kind" : ({anime:"pose", gymmotion:"kind", gymcomic:"layout", stickstory:"tone", whatif:"place", ifyou:"place", chronicle:"mood", gainscan:"kind"})[style] ?? "view";
const jobId = /^[a-z0-9_-]{1,80}$/i;
const outputName = /^[a-z0-9_-]+\.mp4$/i;
const read = file => JSON.parse(fs.readFileSync(file,"utf8"));
function children(dir) {
  try { return fs.readdirSync(dir); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}

// Older render metadata predates jobId. Its completed metrics record explicitly
// identifies both the job and the published output, including after a restart.
export function renderIndex() {
  const records = new Map();
  for (const file of children(RENDER_META).filter(n => n.endsWith(".json"))) {
    try {
      const meta = read(path.join(RENDER_META,file)), name = file.slice(0,-5)+".mp4";
      if (isStyle(meta.theme) && outputName.test(name) && fs.existsSync(path.join(RENDERS,name)))
        records.set(name,{name,style:meta.theme,jobId:meta.jobId,artMode:meta.artMode,
          // A reel the frame review flagged, or could not check, says so on its export card.
          ...(["flagged","unreviewed"].includes(meta.review?.status) ? {review:{status:meta.review.status,reason:meta.review.reason}} : {})});
    } catch { /* A partial legacy record cannot identify a source. */ }
  }
  if ([...records.values()].some(r => !r.jobId)) {
    const dir = process.env.STUDIO_METRICS || path.join(RENDERS,".metrics");
    for (const file of children(dir).filter(n => n.endsWith(".json"))) {
      try {
        const m = read(path.join(dir,file)), r = records.get(m.context?.output+".mp4");
        if (r && !r.jobId && m.kind==="render" && m.status==="done" && m.context.theme===r.style) r.jobId=m.taskId;
      } catch { /* Unrelated or interrupted render. */ }
    }
  }
  return new Map([...records].filter(([,r]) => jobId.test(r.jobId||"") && fs.existsSync(path.join(jobDir(r.jobId),"props.json"))));
}

// Accept data literals only. Never import or evaluate the job's TSX in the Studio page.
function literal(node) {
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.map(p => {
    if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) throw Error();
    return [p.name.text,literal(p.initializer)];
  }));
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isPrefixUnaryExpression(node) && node.operator===ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) return -Number(node.operand.text);
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return node.kind === ts.SyntaxKind.TrueKeyword;
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return literal(node.expression);
  throw Error();
}

export function inspectScene(code, style) {
  const component = componentName(style);
  const source = ts.createSourceFile("Scene.tsx",code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const bindings = new Map(), aliases = new Set(), extras = new Set(), calls = [];
  let entry;
  for (const stmt of source.statements) {
    // Every GainScan variation imports the shared src/gainscan module, not one named after its style ID.
    if (ts.isImportDeclaration(stmt) && stmt.moduleSpecifier.text?.endsWith("/src/"+(isGainScan(style) ? "gainscan" : style))) {
      for (const el of stmt.importClause?.namedBindings?.elements ?? [])
        if ((el.propertyName??el.name).text === component) aliases.add(el.name.text);
    }
    if (ts.isVariableStatement(stmt)) for (const d of stmt.declarationList.declarations) {
      if (d.initializer && ts.isIdentifier(d.name)) bindings.set(d.name.text,d.initializer);
      if (d.name.getText() === "Scene") entry=d.initializer;
    }
  }
  function visit(n) {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText();
      if (aliases.has(tag)) calls.push(n);
      else if (/^[A-Z]/.test(tag)) extras.add(tag);
    }
    ts.forEachChild(n,visit);
  }
  visit(source);
  const result = {kind:"custom",component,overlays:[...extras],shots:[]};
  if (calls.length!==1) return result;
  const node = calls[0], prop = node.attributes.properties.find(p=>p.name?.getText()==="shots");
  let expr = prop?.initializer?.expression;
  if (expr && ts.isIdentifier(expr)) expr=bindings.get(expr.text);
  try {
    const shots=literal(expr);
    if (!Array.isArray(shots) || !shots.length || !shots.every(s=>s && typeof s[shotKey(style)]==="string")) return result;
    result.shots=shots;
  } catch { return result; }
  let body = entry?.body;
  while (body && ts.isParenthesizedExpression(body)) body=body.expression;
  const originalProps=entry?.parameters?.[0]?.name?.getText();
  const declarative=source.statements.every(stmt=>ts.isImportDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) ||
    ts.isInterfaceDeclaration(stmt) || (ts.isVariableStatement(stmt) && !!(stmt.declarationList.flags&ts.NodeFlags.Const) &&
      stmt.declarationList.declarations.every(d=>d.initializer===entry || d.initializer===expr)));
  if (declarative && body===node && node.attributes.properties.length===2 && node.attributes.properties.some(p=>
    ts.isJsxSpreadAttribute(p) && p.expression.getText()===originalProps)) result.kind="storyboard";
  return result;
}

export function checkedFile(root, relative) {
  if (!relative || relative.split(/[\\/]/).some(s=>!s || s==="." || s==="..")) throw Error("Invalid file path.");
  const file=path.join(root,relative);
  if (fs.realpathSync(file)!==path.join(fs.realpathSync(root),relative) || !fs.statSync(file).isFile()) throw Error("Missing local file.");
  return file;
}
export function workspaceRoot(id) {
  if (typeof id!=="string" || !jobId.test(id)) throw Error("Invalid job ID.");
  const dir=jobDir(id);
  if (fs.realpathSync(dir)!==path.join(fs.realpathSync(JOBS),id)) throw Error("Missing job workspace.");
  return dir;
}
export function moment(id) {
  const dir=workspaceRoot(id);
  const stored=path.join(labRoot(),"moments",id);
  if (!fs.existsSync(path.join(stored,"moment.json"))) {
    const render=[...renderIndex().values()].find(r=>r.jobId===id);
    if (!render) throw Error("This job has no saved Studio render.");
    const props=read(checkedFile(dir,"props.json"));
    if (props.theme!==render.style || props.jobId!==id) throw Error("The workspace does not match this render.");
    let scene;
    try { scene=inspectScene(fs.readFileSync(checkedFile(dir,"Scene.tsx"),"utf8"),render.style); }
    catch { scene={kind:"custom",shots:[],overlays:[],component:componentName(render.style)}; }
    const parent=path.dirname(stored);
    fs.mkdirSync(parent,{recursive:true});
    const temp=fs.mkdtempSync(path.join(parent,".capture-"));
    try {
      fs.copyFileSync(checkedFile(RENDERS,render.name),path.join(temp,"original.mp4"),fs.constants.COPYFILE_FICLONE);
      const unsupported={};
      scene.shots.forEach((s,i)=>{
        const valid=isBoardReel(render.style) ? true : render.style==="secondlook" ? !!props.secondLook?.art?.[s.art] : render.style==="chalkgym"
          ? support.gym.views.includes(s.view) && (!s.exercise || support.gym.exercises.includes(s.exercise) || props.chalkGym?.moves?.[s.exercise])
          : support.anime.poses.includes(s.pose) || (s.pose==="movement" && props.anime?.character.moves?.[s.asset]);
        if (!valid) unsupported[i]="This shot uses a custom pose, asset or scene type outside the saved production pack.";
      });
      const data={...render,...scene,unsupported,props,originalUrl:"/motion-lab/jobs/"+id+"/original.mp4"};
      const report=path.join(dir,"artwork-review.json");
      if (fs.existsSync(report)) data.artworkReview=read(report);
      fs.writeFileSync(path.join(temp,"moment.json"),JSON.stringify(data));
      try { fs.renameSync(temp,stored); } catch (e) { if (!fs.existsSync(path.join(stored,"moment.json"))) throw e; }
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  }
  return read(path.join(stored,"moment.json"));
}

// Keep handwritten overlays and component logic for every other passage in an
// exported editable reel. The selected passage explicitly uses the native draft.
export function exportPassage(id, shots, index) {
  const m=moment(id), gym=m.style==="chalkgym";
  if (m.style==="secondlook") throw Error("Use the Second Look storyboard in Studio to revise this reel.");
  if (isBoardReel(m.style)) throw Error("Revise this reel from its storyboard in Studio.");
  if (!Number.isInteger(index) || index<0 || index>=Math.max(1,m.props.segments.length) || !Array.isArray(shots) || !shots[index])
    throw Error("Choose an editable shot.");
  const code=fs.readFileSync(checkedFile(workspaceRoot(id),"Scene.tsx"),"utf8");
  const ast=ts.createSourceFile("Scene.tsx",code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let symbol;
  for (const stmt of ast.statements) {
    if (!stmt.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isVariableStatement(stmt)) symbol=stmt.declarationList.declarations.find(d=>d.name.getText()==="Scene")?.name??symbol;
    if (ts.isFunctionDeclaration(stmt) && stmt.name?.text==="Scene") symbol=stmt.name;
  }
  if (!symbol) throw Error("This custom scene can be exported as a rendered passage only.");
  let prefix="ClipseedEdit";
  while(code.includes(prefix))prefix+="_";
  const component=gym?"ChalkGym":"AnimeExplainer", type=gym?"GymShot":"AnimeShot";
  const original=code.slice(0,symbol.getStart(ast))+prefix+"Original"+code.slice(symbol.end);
  const [oldFirst,oldLast]=sequenceBounds(m.shots,index), [newFirst,newLast]=sequenceBounds(shots,index);
  const first=Math.min(oldFirst,newFirst), last=Math.max(oldLast,newLast);
  const frameIndex="use"+prefix+"Beat(props.segments).index";
  const condition=first===last ? frameIndex+" === "+index : "((i:number) => i >= "+first+" && i <= "+last+")("+frameIndex+")";
  return original+'\n\nimport type { BaseProps as '+prefix+'Props } from "../src/types";\n'+
    'import { useActive as use'+prefix+'Beat } from "../src/kit/core/hooks";\n'+
    'import { '+component+' as '+prefix+'Renderer, type '+type+' as '+prefix+'Shot } from "../src/'+m.style+'";\n'+
    'const '+prefix+'Shots: '+prefix+'Shot[] = '+JSON.stringify(shots,null,2)+';\n'+
    'export const Scene = (props: '+prefix+'Props) => '+condition+
    ' ? <'+prefix+'Renderer {...props} shots={'+prefix+'Shots} /> : <'+prefix+'Original {...props} />;\n';
}
