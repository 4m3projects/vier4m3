"use strict";

// Optional browser regression test: serve this repository and make Playwright
// available to Node. Use VIER_TEST_URL for that server and VIER_BROWSER only
// to point at a custom Chromium executable.
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const base=process.env.VIER_TEST_URL||"http://127.0.0.1:8959/";
const options=process.env.VIER_BROWSER?{executablePath:process.env.VIER_BROWSER,args:["--no-sandbox"]}:{};
const cases=[
  ["spiel.html","flat","#fourme-flat-viewport","#three-board button[data-drop]",null,"#three-board .three-p1"],
  ["spiel.html","3d","#three-cube","#three-grid button","#three-throw","#three-cube .three-ball.p1, #three-cube .three-ball.three-p1"],
  ["wuerfel.html","legacy","#cube-stage","#cube-drop-grid button","#cube-grid-confirm","#cube-view .ball.p1"],
];
async function visible(page,selector,minimum=1){
  const node=page.locator(selector).first();
  assert.ok(await node.isVisible(),selector+" is shown");
  const box=await node.boundingBox();
  assert.ok(box.height>=minimum,selector+" has an actionable size");
  assert.ok(await node.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const dock=[...document.querySelectorAll(".dock")].find(x=>x.offsetHeight);
    const bottom=dock?.getBoundingClientRect().top??innerHeight;
    return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=bottom+1;
  }),selector+" is not covered by the dock");
}
(async()=>{
  const browser=await chromium.launch(options);
  try{
    for(const [width,height] of [[320,480],[480,320],[390,844],[844,390]]){
      for(const [path,kind,board,move,confirm,stone] of cases){
        const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
        try{
          await page.goto(new URL(path,base).href);
          if(kind==="3d")await page.locator("#fourme-3d").click();
          await page.locator(kind==="legacy"?"#round-start":"#fourme-start").click();
          await page.locator(board).waitFor();
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
          await visible(page,board);
          await visible(page,move,44);
          const initial=await page.locator(stone).count();
          await page.locator(move).first().tap();
          if(confirm){
            await visible(page,confirm,44);
            await page.locator(confirm).tap();
          }
          await page.waitForFunction(({stone,initial})=>document.querySelectorAll(stone).length>initial,{stone,initial});
          await page.waitForTimeout(320);
          assert.equal(await page.evaluate(()=>scrollY),0,"the first move does not scroll the page");
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,"no page overflow");
          if(kind==="3d"&&width===320){
            await page.setViewportSize({width:480,height:320});
            assert.equal(await page.locator(stone).count(),initial+1,"orientation change keeps the move");
            await visible(page,board);
            await visible(page,move,44);
          }
          console.log(kind,width+"×"+height);
        }finally{await page.close();}
      }
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
