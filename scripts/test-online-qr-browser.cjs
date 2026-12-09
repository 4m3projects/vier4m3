"use strict";

// Serve the checkout and install Playwright. Optionally point VIER_QR_ZXING
// at a Python import path containing zxingcpp for independent image decoding.
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {chromium}=require("playwright");
const base=process.env.VIER_TEST_URL||"http://127.0.0.1:8959/";
const options=process.env.VIER_BROWSER?{executablePath:process.env.VIER_BROWSER,args:["--no-sandbox"]}:{};
const gameId="1234567890",joinKey="c".repeat(64),watchKey="d".repeat(64);
const expiry=2000000000;
async function fresh(browser,width,height,actions){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,isMobile:width<600});
  await context.route("https://4m3projects.github.io/spiele-assets/figuren/**",route=>route.fulfill({json:{}}));
  await context.route("https://api.game4m3.net/",async route=>{
    const request=route.request(), action=request.postDataJSON();
    actions.push(action.action);
    const playerId=action.action==="create"||request.headers()["x-game4m3-token"]==="a".repeat(64)?1:2;
    const r={gameId,playerId,players:3,ready:false,joined:playerId,expiresAt:expiry,messages:[],nextClientSeq:1};
    if(action.action==="create")Object.assign(r,{token:"a".repeat(64),joinKey,watchKey});
    else if(action.action==="join"){
      assert.equal(action.gameId,gameId);assert.equal(action.joinKey,joinKey);
      r.token="b".repeat(64);
    }else assert.equal(action.action,"poll");
    await route.fulfill({json:r,headers:{"access-control-allow-origin":"*"}});
  });
  return context;
}
function decode(png){
  if(!process.env.VIER_QR_ZXING)return null;
  const r=spawnSync("python",["-c","import io,sys,zxingcpp; from PIL import Image; r=zxingcpp.read_barcode(Image.open(io.BytesIO(sys.stdin.buffer.read()))); print(r.text if r else '')"],
    {input:png,encoding:"utf8",env:{...process.env,PYTHONPATH:process.env.VIER_QR_ZXING}});
  assert.equal(r.status,0,r.stderr);
  return r.stdout.trim();
}
(async()=>{
  const browser=await chromium.launch(options);
  try{
    for(const [width,height,view,lang] of [[1366,768,"flat","de"],[320,480,"flat","de"],[480,320,"3d","en"]]){
      const actions=[],host=await fresh(browser,width,height,actions),page=await host.newPage();
      const pErrors=[];page.on("pageerror",e=>pErrors.push(e.message));
      await page.goto(new URL("spiel.html?lang="+lang,base).href);
      if(view==="3d")await page.locator("#fourme-3d").click();
      await page.locator("#fourme-count").selectOption("3");
      await page.locator("#fourme-mode").selectOption("online");
      await page.locator("#fourme-start").click();
      const d=page.locator("#fourme-online-dialog");
      assert.deepEqual(actions,[],"no relay before host confirmation");
      await d.getByRole("button",{name:lang==="de"?"Online starten":"Start online",exact:true}).click();
      const field=d.locator("#vier-online-invite"),link=await field.inputValue();
      assert.equal(new URL(link).hash.startsWith("#vier-online="),true);
      assert.equal(new URL(link).searchParams.has("ansicht"),view==="3d");
      const button=d.locator("button[aria-controls=vier-online-invite-qr]");
      assert.equal(await button.innerText(),lang==="de"?"Einladung als QR-Code zeigen":"Show invitation QR code");
      const qr=d.locator("#vier-online-invite-qr svg");
      assert.equal(await qr.count(),0);
      assert.equal(await button.getAttribute("aria-expanded"),"false");
      await button.click();
      assert.equal(await button.getAttribute("aria-expanded"),"true");
      assert.ok(await qr.isVisible());
      assert.ok(await qr.evaluate(el=>{
        const r=el.getBoundingClientRect(),scroll=el.closest(".dialog-body").getBoundingClientRect();
        return r.width>=140&&r.x>=0&&r.right<=innerWidth+.5&&r.y>=scroll.top-.5&&r.bottom<=Math.min(innerHeight,scroll.bottom)+.5;
      }),"the entire QR image fits without scrolling");
      const scanned=decode(await qr.screenshot());
      if(scanned!==null)assert.equal(scanned,link,"an independent decoder reads exactly the player invitation");
      await button.click();
      assert.equal(await button.getAttribute("aria-expanded"),"false");
      assert.equal(await qr.isVisible(),false);
      await d.locator("#vier-online-allow-watch").click();
      await d.getByRole("button",{name:lang==="de"?"Zuschauerlink erzeugen":"Create spectator link",exact:true}).click();
      const watch=await d.locator("#vier-online-watch").inputValue();
      assert.equal(new URL(watch).pathname.endsWith("/zuschauen.html"),true);
      assert.notEqual(watch,link);
      const watchQr=d.getByRole("img",{name:lang==="de"?"Zuschauer-QR-Code":"Spectator QR code"});
      assert.ok(await watchQr.isVisible());
      const specScanned=decode(await watchQr.screenshot());
      if(specScanned!==null)assert.equal(specScanned,watch,"the different QR is only a watch link");
      const guest=await fresh(browser,390,844,actions),viewer=await guest.newPage();
      const gErrors=[];viewer.on("pageerror",e=>gErrors.push(e.message));
      await viewer.goto(scanned??link);
      const join=viewer.locator("#fourme-online-dialog").getByRole("button",{name:lang==="de"?"Online beitreten":"Join online",exact:true});
      await join.waitFor();
      assert.equal(actions.includes("join"),false);
      await join.click();
      await viewer.locator("#fourme-online-status").waitFor();
      assert.equal(actions.filter(a=>a==="join").length,1);
      assert.deepEqual(pErrors,[]);assert.deepEqual(gErrors,[]);
      console.log(view,lang,width+"×"+height,"player and spectator QR; confirmed guest entry");
      await guest.close();await host.close();
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
