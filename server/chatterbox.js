import {dialogue,readingFor} from "./whatif-voice.js";
import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { PUBLIC, VOICE_UPLOADS, ROOT } from "./config.js";
import { run } from "./proc.js";
import { checkVoice, sharedVoice } from "./voice-request.js";

const home = path.join(homedir(), ".local", "share", "chatterbox-v3");
export const chatterboxPython = path.join(home, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const weights = path.join(home, "weights");
// English female prompt from Resemble AI’s multilingual Chatterbox demo (mtl_prompts/en_f1.flac).
const miraReference = path.join(PUBLIC, "anime", "mira", "voice-en-f1.flac");
// Each coach has a tuned delivery. Dex (Gym Motion) uses Chatterbox's built-in male voice, bright and brisk.
// Lower cfg slows the pace; higher exaggeration adds intensity.
// Chatterbox has no speed or EQ control, so `master` finishes each coach's delivery with ffmpeg:
// Dex a touch faster, bright and crisp; Goro with a firm low end. Word timings are aligned afterwards, on the mastered file.
// Goro (Gym Comic) is a Japanese-accented gym owner cloned from MiniMax's Japanese_GenerousIzakayaOwner voice.
// Chatterbox copies the tone of its reference, so Goro keeps one 10-second reference per tone, and each narration
// paragraph is read in the tone its storyboard page asks for (`tone` in server/board/coach.js).
const goroTone = (tone, exaggeration, cfg, temperature) =>
  ({ reference: path.join(ROOT, "assets", "gymcomic", `goro-voice-${tone}.flac`), exaggeration, cfg, temperature });
export const SPEAKERS = {
  secondlook: { reference: path.join(ROOT, "assets", "secondlook", "narrator.flac") },
  mira: { reference: miraReference },
  // Chronicle's storyteller: Chatterbox's built-in male voice, calm, slowed 10% for a picture-book pace.
  chronicle: { reference: null, exaggeration: 0.45, cfg: 0.42, temperature: 0.7, master: "atempo=0.9,loudnorm=I=-16:TP=-1.5" },
  dex: { reference: null, exaggeration: 0.6, cfg: 0.48, temperature: 0.8,
    master: "atempo=1.06,highpass=f=90,equalizer=f=3500:t=q:w=1.2:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,loudnorm=I=-16:TP=-1.5" },
  goro: { tone: "steady",
    tones: {
      fired: goroTone("fired", 0.9, 0.4, 0.8),    // commands, challenges and shocks
      steady: goroTone("steady", 0.6, 0.5, 0.7),  // explaining and demonstrating
      proud: goroTone("proud", 0.8, 0.45, 0.8),   // encouragement and the payoff
    },
    master: "highpass=f=50,equalizer=f=120:t=q:w=1:g=3,acompressor=threshold=-22dB:ratio=4:attack=3:release=90,loudnorm=I=-16:TP=-1.5" },
};

/** One tone per paragraph for a speaker with several tones: the requested tone, or the speaker's default. */
export function paragraphTones(voice, script, tones = []) {
  if (!voice.tones) return null;
  return script.split(/\n\s*\n/).map((_, i) => (Object.hasOwn(voice.tones, tones[i] ?? "") ? tones[i] : voice.tone));
}
const pending = new Map();
let gpuQueue = Promise.resolve();
const langs = new Set("ar da de el en es fi fr he hi it ja ko ms nl no pl pt ru sv sw tr zh".split(" "));

export function chatterboxLanguage(value) {
  const lang = value || "en";
  if (!langs.has(lang)) throw new Error("Chatterbox: unsupported narration language.");
  return lang;
}

export function chatterboxVoiceFile(text, language, log = () => {}, isCancelled = () => false, { signal, speaker, tones, ensemble, retakes=[], audition=false } = {}) {
  const lang = chatterboxLanguage(language);
  const script = String(text).replace(/{{pause=[\d.]+}}/g, "").trim();
  if (!script) throw new Error("Chatterbox: enter narration text.");
  const voice = SPEAKERS[speaker] ?? {};
  const tuning = ["exaggeration", "cfg", "temperature", "master"].filter((k) => voice[k] != null).map((k) => [k, voice[k]]);
  // A multi-tone speaker reads each paragraph with the reference and tuning of that paragraph's tone.
  const spoken = paragraphTones(voice, script, tones);
  const voices = spoken && { paragraphs: spoken, tones: Object.fromEntries([...new Set(spoken)].map((t) => [t, voice.tones[t]])) };
  // Untuned voices keep their old cache key, so existing narration is reused.
  if(ensemble){
    const lines=script.split(/\n\s*\n/).map(line=>line.trim().replace(/[ \t]+/g," "));
    if(lines.length!==ensemble.length)throw Error("What If needs one paragraph per passage.");
    const turns=dialogue(ensemble,lines);
    return recordEnsemble(turns,lang,retakes,log,isCancelled,signal,audition);
  }
  const hash = createHash("sha256").update(JSON.stringify(voices ? ["v3", lang, script, tuning, voices]
    : tuning.length ? ["v3", lang, script, tuning] : ["v3", lang, script]));
  const reference = voice.reference ?? null;
  if (reference) hash.update(fs.readFileSync(reference));
  if (voices) for (const t of Object.values(voices.tones)) hash.update(fs.readFileSync(t.reference));
  const key = hash.digest("hex");
  const audio = `chatterbox_${key}.wav`;
  const out = path.join(VOICE_UPLOADS, audio);

  return sharedVoice(pending, key, (task) => {
    const work = gpuQueue.then(async () => {
      checkVoice(task);
      if (fs.existsSync(out)) return { audio };
      if (!fs.existsSync(chatterboxPython) || !fs.existsSync(weights))
        throw new Error("Chatterbox needs its local Python environment and V3 weights.");

      const input = out + ".txt";
      const partial = out + ".part.wav";
      const voicesFile = out + ".voices.json";
      try {
        fs.writeFileSync(input, script, "utf8");
        const args = ["scripts/chatterbox_voice.py", weights, lang, input, partial];
        if (reference) args.push("--reference", reference);
        for (const [k, v] of tuning) if (k !== "master") args.push("--" + k, String(v));
        if (voices) {
          fs.writeFileSync(voicesFile, JSON.stringify(voices), "utf8");
          args.push("--voices", voicesFile);
        }
        await run(task.job, chatterboxPython, args, line => {
          if (line.startsWith("[COMPUTE] ")) task.log(line.slice(10));
        }, 0, { HF_HUB_OFFLINE: "1" });
        checkVoice(task);
        if (voice.master) {
          const mastered = out + ".master.wav";
          try {
            await run(task.job, "ffmpeg", ["-y", "-v", "error", "-i", partial, "-af", voice.master, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", mastered]);
            fs.renameSync(mastered, partial);
          } finally { fs.rmSync(mastered, { force: true }); }
        }
        fs.renameSync(partial, out);
        return { audio };
      } catch (error) {
        checkVoice(task);
        throw new Error("Chatterbox: " + ((error.tail ?? []).at(-1) || error.message));
      } finally {
        fs.rmSync(input, { force: true });
        fs.rmSync(voicesFile, { force: true });
        fs.rmSync(partial, { force: true });
      }
    });
    gpuQueue = work.catch(() => {});
    return work;
  }, log, isCancelled, signal);
}

// Use the same queue, cancellation and public voice cache as ordinary Studio
// narration. Individual takes survive a wording change elsewhere in the film.
function recordEnsemble(turns,lang,retakes,log,isCancelled,signal,audition){
 const digest=(data)=>createHash("sha256").update(JSON.stringify(data)).digest("hex");
 const referenceId=createHash("sha256").update(fs.readFileSync(miraReference)).digest("hex");
 const alternate=new Map(retakes.map(v=>typeof v==="number"?[v,1]:[v.index,v.variant]));
 const order=audition?retakes:turns.map((_,index)=>({index,variant:alternate.get(index)??0}));
 const plan=order.map(({index,variant})=>{
   const turn=turns[index];
   const female=["mom","gran","sister"].includes(turn.role);
   const countIn=(variant===3||variant===6)&&lang==="en";
   const line=readingFor(turn.text,lang,turn.role,variant===1,turn.takingABow,variant===7||variant===5);
   const reading=countIn?"One. "+line.replace(/^, /,""):line;
   // Preserve previous first takes and first retries. More candidates vary
   // the random seed without changing text or pitch for an individual line.
   const key=digest([countIn?"lead-1":"acting-v2",lang,female?referenceId:"default",turn.role,reading,turn.mood,variant>1?variant:!!variant]);
   const gap=audition?{pause:.67,minimum:0,audition:true}:{};
   return {...turn,...gap,...(countIn?{countIn:true}:{}),...(variant>=5?{clarify:variant}:{}),key,reading,reference:female?miraReference:null};
 });
 const key=digest(["ensemble-v2",plan]);
 const audio="ensemble_"+key+".wav", out=path.join(VOICE_UPLOADS,audio);
 return sharedVoice(pending,key,(task)=>{
   const work=gpuQueue.then(async()=>{
     checkVoice(task);
     if(!fs.existsSync(out)||!fs.existsSync(out+".json")){
       const input=out+".txt", partial=out+".part.wav";
       try{
         fs.writeFileSync(input,JSON.stringify({turns:plan}));
         await run(task.job,chatterboxPython,["scripts/chatterbox_voice.py",weights,lang,input,partial,"--voices",input],line=>{
           if(line.startsWith("[COMPUTE] ")||line.startsWith("[VOICE] "))task.log(line);
         },0,{HF_HUB_OFFLINE:"1"});
         checkVoice(task);
         fs.renameSync(partial+".json",out+".json");
         fs.renameSync(partial,out);
       }finally{
         for(const name of [input,partial,partial+".json"])fs.rmSync(name,{force:true});
       }
     }
     return {audio,turns:JSON.parse(fs.readFileSync(out+".json","utf8"))};
   });
   gpuQueue=work.catch(()=>{});
   return work;
 },log,isCancelled,signal);
}
