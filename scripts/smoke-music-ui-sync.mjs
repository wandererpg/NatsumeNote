import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import electron from 'electron';

const baseline = process.argv.includes('--baseline');
const root = process.cwd();
const folder = fs.mkdtempSync(path.join(root, '.packaging-tools/music-ui-sync-'));
const output = path.join(root, 'docs/design/music-ui-sync');
fs.mkdirSync(output, { recursive: true });
await build({ entryPoints: ['tests/smoke/music-ui-sync.tsx'], outfile: path.join(folder, 'ui.js'), bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic' });
fs.writeFileSync(path.join(folder, 'index.html'), '<!doctype html><html><meta charset="utf-8"><link rel="stylesheet" href="ui.css"><div id="root"></div><script src="ui.js"></script></html>');
fs.writeFileSync(path.join(folder, 'main.cjs'), `
const {app, BrowserWindow} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
app.setPath('userData', path.join(__dirname, 'user-data'));
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
 const win = new BrowserWindow({width:1280,height:800,useContentSize:true,show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,offscreen:true,backgroundThrottling:false}});
 const errors = [];
 win.webContents.on('console-message', (_event, level, message) => { if (level >= 3) errors.push(message); });
 const run = code => win.webContents.executeJavaScript(code);
 const wait = async code => {for(let i=0;i<150;i++){if(await run(code))return;await new Promise(r=>setTimeout(r,30));}throw new Error('Timeout: '+code);};
 const click = async selector => {await wait('!!document.querySelector('+JSON.stringify(selector)+')');await run('document.querySelector('+JSON.stringify(selector)+').click()');};
 const screenshot = async name => {
   await new Promise(r=>setTimeout(r,650));
   assert.equal(await run('document.documentElement.scrollWidth > innerWidth'), false, 'window overflow: '+name);
   fs.writeFileSync(path.join(${JSON.stringify(output)},name+'.png'),(await win.webContents.capturePage()).toPNG());
 };
 await win.loadFile(path.join(__dirname,'index.html'));
 await wait('!!document.querySelector("[data-testid=game-item-sample-0]")');
 assert.ok((await run('document.querySelector(".brand-lockup").textContent')).includes('NatsumeNote'));
 if (!${baseline}) {
   assert.equal(await run('getComputedStyle(document.querySelector(".game-poster__open")).boxShadow'),'none');
   assert.equal(await run('getComputedStyle(document.querySelector(".game-poster__fallback")).backgroundImage'),'none');
 }
 await screenshot(${JSON.stringify(baseline ? 'before-desktop' : 'after-desktop')});
 await click('[data-testid=game-item-sample-0]');
 await wait('!!document.querySelector(".game-overview")');
 if (!${baseline}) assert.equal(await run('getComputedStyle(document.querySelector(".game-room__hero")).backgroundImage'),'none');
 if (!${baseline}) await screenshot('after-overview');
 await click('[aria-label="打开音乐空间"]');
 await wait('document.querySelector(".track-results")?.dataset.ready === "true"');
 await click('.track-kind-filter button:nth-of-type(2)');
 await wait('document.querySelectorAll("[data-testid^=track-row-]").length === 4');
 await click('.track-kind-filter button:nth-of-type(3)');
 await wait('document.querySelectorAll("[data-testid^=track-row-]").length === 2');
 win.setContentSize(960,640);
 await screenshot(${JSON.stringify(baseline ? 'before-compact' : 'after-compact')});
 await click('[aria-label="打开手账空间"]');
 await wait('!!document.querySelector("[data-journal-block]")');
 assert.ok((await run('document.querySelector(".journal-workspace").textContent')).includes('初夏的记忆'));
 if (!${baseline}) await screenshot('after-journal');
 await click('[aria-label="打开游玩记录"]');
 await wait('!!document.querySelector(".game-records")');
 await click('[aria-label="打开音乐空间"]');
 await wait('document.querySelector(".track-results")?.dataset.ready === "true"');
 if (!${baseline}) {
   for (const [id, name] of [['rain-afterglow','暖灰留白'],['neon-terminal','浅灰工作区'],['aquarium-glass','海月玻璃'],['scrapbook-diary','音乐手帐']]) {
     await click('button[aria-label="设置"]');
     await wait('!!document.querySelector("[data-testid=settings-panel]")');
     await click('input[value="'+id+'"]');
     assert.ok((await run('document.querySelector(".settings-panel").textContent')).includes(name));
     assert.equal(await run('getComputedStyle(document.querySelector(".app-shell")).colorScheme'),'light');
     await run('document.querySelector(".appearance-settings").scrollIntoView({block:"start"})');
     await screenshot('settings-'+id);
     await run('[...document.querySelectorAll(".settings-panel__footer button")].find(b=>b.textContent.includes("保存设置")).click()');
     await wait('!document.querySelector("[data-testid=settings-panel]")');
     assert.equal(await run('document.querySelector(".app-shell").dataset.theme'),id);
     await screenshot('music-'+id);
   }
 }
 assert.deepEqual(errors,[]);
 console.log('MUSIC_UI_SYNC_OK: '+${JSON.stringify(baseline ? 'baseline' : 'four light themes and save, music/voice filters, overview, journal and play history; no overflow or renderer errors')});
 win.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, [path.join(folder, 'main.cjs')], { cwd: root, env, windowsHide: true, stdio: 'inherit' });
const timer = setTimeout(() => { child.kill(); process.exitCode = 1; }, 60000);
child.on('exit', code => { clearTimeout(timer); process.exitCode = code ?? 1; });
