export const CHAPTERS=[
{id:'visit',title:'01 · 初次探访',activities:[{id:'cabinet',title:'工具柜认器械（可选）',optional:true},{id:'tray',title:'自由器械实验室（可选）',optional:true},{id:'visit',title:'陪小禾破解诊室与器械'}]},
{id:'protect',title:'02 · 保护牙齿',activities:[{id:'brush',title:'盲区刷牙与 C 形牙线'},{id:'sealant',title:'窝沟的小雨衣'}]},
{id:'grow',title:'03 · 换牙的秘密',activities:[{id:'atlas',title:'拆解牙冠三层结构'},{id:'space',title:'给新牙留位置'}]},
{id:'care',title:'04 · 安心照护',activities:[{id:'care',title:'换牙应对与安心护理'},{id:'trauma',title:'碰伤黄金急救演练'}]}];
export function readJourney(storage){try{if(storage===undefined)storage=globalThis.localStorage;const value=JSON.parse(storage?.getItem('dental-journey-v2')||'{}');return {chapter:CHAPTERS.some(c=>c.id===value.chapter)?value.chapter:'visit',done:Array.isArray(value.done)?[...new Set(value.done.filter(id=>CHAPTERS.some(c=>c.activities.some(a=>a.id===id))))]:[]};}catch{return {chapter:'visit',done:[]};}}
export function completeActivity(state,id){if(!CHAPTERS.some(c=>c.activities.some(a=>a.id===id))||state.done.includes(id))return state;return {...state,done:[...state.done,id]};}
export function nextActivity(state,chapter,id){const c=CHAPTERS.find(c=>c.id===chapter);if(!c)return null;const i=c.activities.findIndex(a=>a.id===id);return c.activities[i+1]||CHAPTERS[CHAPTERS.indexOf(c)+1]?.activities[0]||null;}
