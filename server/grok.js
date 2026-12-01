// xAI Responses API; uses the same prompt and cancellation contract as other studio providers.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';
import { imagesIn } from './gemini.js';
import { throwIfStopped } from './operation.js';
const API = process.env.STUDIO_GROK_API || 'https://api.x.ai/v1';
const KEY_FILE = process.env.STUDIO_GROK_KEY || path.join(ROOT, '.cache', 'grok-api-key');
const MODEL = process.env.STUDIO_GROK_MODEL || 'grok-4.7';
const readKey = () => { try { return fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch { return process.env.XAI_API_KEY || ''; } };
const headers = key => ({Authorization:`Bearer ${key}`, 'Content-Type':'application/json'});
export const grokStatus = () => ({ok:!!readKey(), model:MODEL, error:readKey() ? '' : 'нет ключа xAI'});
function apiError(status) {
  if (status === 401 || status === 403) return new Error('Grok: ключ xAI не подошёл или нет доступа к модели');
  if (status === 402) return new Error('Grok: недостаточно средств на балансе xAI');
  if (status === 429) return new Error('Grok: лимит запросов xAI — повторите позже');
  return new Error(`Grok: API xAI ответил ${status}`);
}
export async function setGrokKey(value) {
  const key = String(value || '').trim();
  if (!key) { fs.rmSync(KEY_FILE, {force:true}); return grokStatus(); }
  if (/\s/.test(key) || key.length < 16) throw new Error('Введите API-ключ из console.x.ai');
  const response = await fetch(`${API}/models/${encodeURIComponent(MODEL)}`, {headers:headers(key),signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw apiError(response.status);
  fs.mkdirSync(path.dirname(KEY_FILE), {recursive:true});
  fs.writeFileSync(KEY_FILE, key, {mode:0o600});
  if (process.platform !== 'win32') fs.chmodSync(KEY_FILE,0o600);
  return grokStatus();
}
export async function askGrok({system, user}, task = {}, {timeoutMs = 0} = {}) {
  throwIfStopped(task);
  const key = readKey();
  if (!key) throw new Error('Нет ключа Grok: добавьте ключ xAI в настройках ИИ-аккаунта');
  const images = imagesIn(user).filter(file => /\.(png|jpe?g)$/i.test(file));
  const content = [{type:'input_text',text:user}];
  for (const file of images) content.push({type:'input_image',image_url:`data:image/${/\.png$/i.test(file) ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`});
  const controller = new AbortController();
  const handle = {abort:() => controller.abort()};
  if (task) task.child = handle;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs || 12*60000);
  try {
    const response = await fetch(`${API}/responses`, {method:'POST',headers:headers(key),signal:controller.signal,body:JSON.stringify({
      model:MODEL,store:false,stream:false,input:[{role:'system',content:system},{role:'user',content}],
    })});
    throwIfStopped(task);
    if (!response.ok) throw apiError(response.status);
    const result = await response.json();
    if (result.status !== 'completed' || result.error) throw new Error('Grok не завершил ответ. Повторите запрос.');
    const text = (result.output || []).filter(item => item.type === 'message' && item.role === 'assistant').flatMap(item => item.content || []).filter(part => part.type === 'output_text').map(part => part.text || '').join('\n').trim();
    if (!text) throw new Error('Grok вернул пустой ответ');
    throwIfStopped(task);
    return {text, model:`Grok (${MODEL})`, turns:1, images:images.length, usage:result.usage};
  } catch (error) {
    throwIfStopped(task);
    if (timedOut) throw new Error('Grok не ответил за отведённое время');
    if (controller.signal.aborted) throw new Error('Отменено');
    throw error;
  } finally { clearTimeout(timer); if (task?.child === handle) task.child = null; }
}
