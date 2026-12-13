/* ZEN SPACE: calm paper / night palette shared by the list and the viewer */
body.zen{--bg:#f3eee4;--ink:#2a2824;--mut:#7a746a;--acc:#2f7d6d;--acc2:#8a7550;--gl:rgba(255,252,245,.72);--gl2:rgba(255,252,245,.96);--bd:rgba(60,50,30,.14);--sh:0 8px 30px rgba(60,45,20,.12);color-scheme:light;background-image:none}
body.zen.night{--bg:#15130e;--ink:#e8e2d4;--mut:#9a927f;--acc:#6fc2ad;--acc2:#c9b27a;--gl:rgba(255,245,220,.06);--gl2:rgba(255,245,220,.12);--bd:rgba(255,240,210,.14);--sh:0 10px 40px rgba(0,0,0,.5);color-scheme:dark}
body.zen .glass{backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.wd img{filter:sepia(.06)}body.night .wd img{filter:brightness(.8) contrast(.96)}
.vw{position:fixed;inset:0;z-index:30;background:radial-gradient(ellipse at center,transparent 60%,rgba(0,0,0,.07)),var(--bg);animation:fade .8s ease}
@keyframes fade{from{opacity:0}to{opacity:1}}
.stg{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;cursor:crosshair}
.stg.hand{cursor:grab}.stg.er{cursor:cell}.stg.lk{cursor:grab}
.wd{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.wd img{position:absolute;top:0;display:block;border-radius:4px;box-shadow:0 18px 60px rgba(0,0,0,.45);pointer-events:none;background:#fff}
.wd svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.wd svg .snap{animation:pop .35s cubic-bezier(.3,1.6,.5,1)}
@keyframes pop{from{opacity:.4;transform:scale(.96);transform-origin:center;transform-box:fill-box}to{opacity:1;transform:none}}
#cd{position:absolute;left:0;top:0}
.card2{position:absolute;width:300px;padding:.55rem .7rem .7rem;border-radius:16px;border:1px solid var(--bd);border-top:4px solid var(--c);background:var(--gl2);backdrop-filter:blur(14px) saturate(150%);box-shadow:var(--sh);cursor:default;animation:rise .3s}
.card2 .ch{display:flex;align-items:center;gap:.3rem;margin-bottom:.35rem}.card2 .sp{flex:1}
.nb{display:grid;place-items:center;min-width:1.5rem;height:1.5rem;border-radius:99px;background:var(--c);color:#fff;font-size:.8rem;text-shadow:0 1px 2px rgba(0,0,0,.4)}
.ib{font:inherit;font-size:.78rem;color:var(--mut);background:none;border:0;border-radius:8px;padding:.15rem .45rem;cursor:pointer}.ib:hover{background:var(--gl);color:var(--ink)}
.card2 textarea{width:100%;min-height:4.2rem;resize:none;border:0;background:transparent;color:var(--ink);font:15px/1.6 var(--ui),var(--ar);padding:.2rem;outline:none;overflow:hidden}
.card2 .fl{display:flex;flex-wrap:wrap;gap:.35rem}.card2 .th{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--bd);cursor:zoom-in}
.card2.mini textarea,.card2.mini .fl{display:none}.card2.mini .ch{margin:0}
.tb{position:absolute;left:50%;bottom:calc(.9rem + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:.25rem;align-items:center;padding:.35rem;max-width:calc(100% - 1rem);overflow-x:auto;border-radius:20px;z-index:5}
.tb .btn{padding:.45rem .75rem;border-radius:13px;box-shadow:none;background:transparent;border-color:transparent;white-space:nowrap}
.tb .btn.on{background:var(--gl2);border-color:var(--bd);box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}
.tb .btn:hover{background:var(--gl2)}.tb .btn.primary{background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 75%,transparent),color-mix(in srgb,var(--acc2) 75%,transparent))}
.tb i{width:1px;height:1.4rem;background:var(--bd);margin:0 .2rem}.tb .pc{min-width:3.2rem;text-align:center;font-weight:600;font-size:.85rem}
.bk{position:absolute;top:calc(.8rem + env(safe-area-inset-top,0px));left:.8rem;z-index:5}
.ttl{position:absolute;top:calc(.8rem + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);padding:.45rem .9rem;border-radius:14px;display:flex;gap:.6rem;align-items:center;z-index:5;white-space:nowrap}
.lk{position:absolute;top:4.2rem;left:50%;transform:translateX(-50%);padding:.6rem .9rem;display:flex;gap:.8rem;align-items:center;z-index:5;animation:rise .3s}
.chip2{position:absolute;z-index:6;font:inherit;font-weight:600;color:var(--ink);cursor:pointer;padding:.35rem .8rem;border-radius:99px;animation:rise .25s}
.pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:.9rem}
.pc2{padding:.5rem;cursor:pointer;transition:transform .2s,box-shadow .2s}.pc2:hover{transform:translateY(-3px)}
.pc2 img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;background:var(--gl2);display:block}
.pc2 .row{margin-top:.45rem;justify-content:space-between}
@media (max-width:640px){.ttl{display:none}}

.tb2{position:absolute;left:50%;bottom:calc(4.7rem + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:.25rem;align-items:center;padding:.35rem;border-radius:18px;z-index:5;max-width:calc(100% - 1rem);overflow-x:auto;animation:rise .25s}
.tb2[hidden]{display:none}.tb2 .btn{padding:.4rem .7rem;border-radius:12px;box-shadow:none;background:transparent;border-color:transparent;white-space:nowrap}.tb2 .btn.on{background:var(--gl2);border-color:var(--bd)}.tb2 i{width:1px;height:1.2rem;background:var(--bd);margin:0 .2rem}
.tb,.tb2,.ttl,.bk{transition:opacity .5s}
.vw.idle .tb,.vw.idle .tb2,.vw.idle .ttl,.vw.idle .bk{opacity:0;pointer-events:none}
.edge{position:absolute;left:0;right:0;bottom:0;height:64px;z-index:4;pointer-events:none}.vw.idle .edge{pointer-events:auto}
#rl{position:absolute;left:380px;top:0;pointer-events:none;display:none;--y:300px;--h:80px;background:linear-gradient(to bottom,rgba(20,14,4,.58) calc(var(--y) - var(--h)),transparent calc(var(--y) - var(--h)),transparent calc(var(--y) + var(--h)),rgba(20,14,4,.58) calc(var(--y) + var(--h)));border-radius:4px;transition:background .2s}
.vw.focus #rl{display:block}
.vw.clean .wd svg,.vw.clean #cd{display:none}
.card2.mini{opacity:.9}
.lk[hidden],.tb [hidden],.chip2[hidden]{display:none!important}

/* ---- icon toolbar (all tools visible, collapsible) ---- */
.tb{gap:.15rem;flex-wrap:wrap;justify-content:center;padding:.35rem .5rem;max-width:min(52rem,calc(100% - 1rem));overflow:visible}
.tb .grp{display:flex;align-items:center;gap:.1rem}
.ib2{display:grid;justify-items:center;gap:2px;min-width:3rem;padding:.4rem .35rem;border-radius:12px;background:transparent;border:0;color:var(--ink);font:600 10px/1.1 var(--ui);cursor:pointer;transition:background .15s,transform .12s}
.ib2 svg{width:22px;height:22px}.ib2:hover{background:var(--gl2)}.ib2:active{transform:scale(.94)}
.ib2.on{background:var(--gl2);box-shadow:inset 0 0 0 1px var(--bd)}.ib2[disabled]{opacity:.3;pointer-events:none}
.ib2.sbm{background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 70%,transparent),color-mix(in srgb,var(--acc2) 70%,transparent));border-radius:12px}
.tbt{position:absolute;right:.8rem;bottom:calc(.9rem + env(safe-area-inset-bottom,0px));z-index:5;border-radius:16px;padding:.55rem .7rem;animation:rise .25s}
.tb[hidden],.tbt[hidden],.rp[hidden],.card2 [hidden]{display:none!important}
.tb i{height:1.8rem}
@media (max-width:640px){.tb{border-radius:18px}.ib2{min-width:2.6rem}.tb i{display:none}.tb .grp{gap:0}}
/* ---- review panel ---- */
.rp{position:absolute;top:calc(.8rem + env(safe-area-inset-top,0px));right:.8rem;bottom:6.2rem;width:min(21rem,calc(100% - 1.6rem));padding:.8rem;overflow:auto;z-index:6;border-radius:18px;animation:rise .3s}
.pr{display:flex;align-items:center;gap:.4rem;padding:.3rem .2rem}.pr input{width:auto}
.nr{padding:.5rem .6rem;border-radius:12px;cursor:pointer;margin-bottom:.35rem;border:1px solid transparent;transition:background .15s}.nr:hover{background:var(--gl2)}.nr.open{background:var(--gl2);border-color:var(--bd)}
.nr .nt{margin-top:.3rem;font:14px/1.55 var(--ui),var(--ar);white-space:pre-wrap;word-break:break-word}
.nr .nb{background:var(--c)}.nr .fl{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.4rem}.nr .th{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--bd);cursor:zoom-in}
.ring{animation:pulse 1.6s ease-in-out infinite}@keyframes pulse{50%{opacity:.35}}
.rv .stg{cursor:grab}
@media (max-width:640px){.rp{top:auto;bottom:6.2rem;max-height:42vh;left:.5rem;right:.5rem;width:auto}}

/* ===================== phone & tablet viewers ===================== */

@media (max-width:700px){
  .tb{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scrollbar-width:none;left:.5rem;right:.5rem;transform:none;max-width:none;border-radius:20px}
  .tb::-webkit-scrollbar{display:none}.tb .grp{flex:none}.tb i{display:block;flex:none}
  .tb .grp:last-child{order:-1}
  .ib2 small{display:none}.ib2,.tbt{min-width:46px;min-height:46px}.tbt small{display:none}
  .lk{top:3.8rem;width:calc(100% - 1rem);flex-wrap:wrap;justify-content:center;text-align:center}
  .rp{bottom:5.8rem}
}

/* toolbar uses its natural width (it was being squeezed to half the screen on desktop and tablet) */
.tb{width:max-content;max-width:calc(100% - 1rem)}
@media (max-width:700px){.tb{width:auto}}
.wd.anim{transition:transform .4s cubic-bezier(.2,.8,.2,1)}

/* ---- feedback: floating button on the researcher home, message list in the admin inbox ---- */
.fab{position:fixed;right:calc(1rem + env(safe-area-inset-right,0px));bottom:calc(1rem + env(safe-area-inset-bottom,0px));z-index:25;display:grid;place-items:center;width:3.5rem;height:3.5rem;padding:0;border:0;border-radius:50%;background:var(--acc);color:var(--bg);box-shadow:var(--sh);cursor:pointer;transition:transform .15s}
.fab:hover{transform:translateY(-2px)}.fab:active{transform:scale(.95)}.fab:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.fbm textarea{width:100%;resize:vertical;font:16px/1.7 var(--ui),var(--ar);color:inherit;background:var(--gl);border:1px solid var(--bd);border-radius:12px;padding:.65rem .85rem;outline:none}
.fbm textarea:focus{border-color:var(--acc)}
.fbk .quote{white-space:pre-wrap;word-break:break-word}

/* ---- shortcut list: side panel in the page viewer ---- */
.ksp{z-index:8;animation:slideIn .32s cubic-bezier(.2,.8,.2,1);background:var(--gl2);overscroll-behavior:contain}
.ksh{display:flex;justify-content:space-between;align-items:center;margin-bottom:.4rem}
.ksp h3{font-size:1rem;margin:.8rem 0 .2rem}
.ksr{display:flex;align-items:center;gap:.6rem;padding:.35rem 0;border-bottom:1px solid var(--bd)}
.ksr svg{flex:none}.ksr div{flex:1;min-width:0;line-height:1.3}.ksr small{display:block;color:var(--mut);font-size:.82rem}
.ksr kbd{flex:none;font:600 .75rem/1 ui-monospace,Menlo,monospace;padding:.3rem .45rem;border:1px solid var(--bd);border-bottom-width:2px;border-radius:6px;background:var(--gl)}
.ksp>.btn{width:100%;margin-top:.4rem}

/* ----- submit panel on the home page (below the pages) ----- */
.sub-panel{margin:1.5rem 0 1.5rem;padding:1.2rem 1.3rem;display:flex;flex-direction:column;gap:.8rem;border-radius:22px}
.sub-h{display:flex;align-items:center;gap:.8rem}.sub-h h2{margin:0;font-size:1.25rem}.sub-h p{margin:.15rem 0 0}
.sub-i{flex:none;display:grid;place-items:center;width:2.8rem;height:2.8rem;border-radius:14px;color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2))}
.sub-i svg{width:24px;height:24px}
.sub-s{display:flex;flex-wrap:wrap;gap:.4rem 1.2rem;font-size:.9rem}.sub-s b{font-size:1.1rem;margin-inline-end:.25rem}.sub-s .warn{color:#b45309}body.night .sub-s .warn{color:#fbbf24}
.sub-go{width:100%;justify-content:center;gap:.5rem;padding:.95rem 1.2rem;font-size:1.05rem;font-weight:700;border-radius:16px;box-shadow:0 10px 28px -10px var(--acc);transition:transform .15s,box-shadow .2s,filter .2s}
.sub-go:not(:disabled):hover{transform:translateY(-1px);filter:brightness(1.06)}.sub-go:not(:disabled):active{transform:scale(.985)}
.sub-go:disabled{box-shadow:none;opacity:.6;cursor:default}.sub-n{margin:0}
.sub-panel.alldone .sub-i{background:#15803d}
.sub-dlg{max-width:30rem}.sub-l{display:flex;flex-direction:column;gap:.3rem;max-height:min(40vh,18rem);overflow:auto;margin:.4rem 0}
.sub-all,.sub-r{display:flex;align-items:center;gap:.6rem;padding:.55rem .7rem;border:1px solid var(--bd);border-radius:12px;cursor:pointer;min-height:44px}
.sub-r span:first-of-type{flex:1}.sub-all input,.sub-r input{width:1.15rem;height:1.15rem;flex:none}
.sub-w{color:#b45309;margin:.2rem 0}body.night .sub-w{color:#fbbf24}.chip.warn{color:#b45309}