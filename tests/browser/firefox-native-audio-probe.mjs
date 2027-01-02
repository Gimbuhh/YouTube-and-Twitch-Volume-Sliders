import { launchFirefox } from '../helpers/browser.js';
const browser = await launchFirefox();
try {
  for (const capture of [false, true]) {
    const page = await browser.newPage();
    page.on('console', message => console.log(message.text()));
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><video></video>' }));
    await page.goto('https://native-audio-probe.test/');
    const watchdog = setTimeout(() => { console.error('Native Firefox probe stalled; capture=' + capture); process.exit(1); }, 20000);
    try {
      const result = await page.evaluate(async capture => {
        const video = document.querySelector('video');
        const rate = 48000, frames = rate * 12;
        const wav = new ArrayBuffer(44 + frames * 2), view = new DataView(wav);
        function text(at, value) { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)); }
        text(0, 'RIFF'); view.setUint32(4, wav.byteLength - 8, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
        view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, frames * 2, true);
        for (let i = 0; i < frames; i++) view.setInt16(44 + i * 2, Math.round(.08 * 32767 * Math.sin(2 * Math.PI * 997 * i / rate)), true);
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
        video.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })); video.volume = 0;
        await video.play();
        const context = new AudioContext();
        await context.audioWorklet.addModule(URL.createObjectURL(new Blob([
          "registerProcessor('probe', class extends AudioWorkletProcessor { process(inputs) { this.count=(this.count||0)+1; if(this.count%32===0)this.port.postMessage(this.count); return true; } })"
        ], {type:'application/javascript'})));
        const source = context.createMediaElementSource(video), gain = context.createGain(), monitor = new AudioWorkletNode(context, 'probe', {numberOfOutputs:0});
        gain.gain.value=.3; source.connect(gain); gain.connect(context.destination); source.connect(monitor);
        let count = 0; monitor.port.onmessage = ({data}) => { count = data; };
        await context.resume(); video.volume=1;
        const stream = capture ? (video.captureStream || video.mozCaptureStream).call(video) : null;
        await sleep(900);
        const results=[];
        for (let cycle=0;cycle<3;cycle++) {
          video.pause(); await context.suspend(); await sleep(300);
          const before={context:context.currentTime,video:video.currentTime,count,state:context.state};
          console.log(JSON.stringify({capture,cycle,stage:'before',...before}));
          await video.play(); await context.resume(); await sleep(650);
          const after={context:context.currentTime,video:video.currentTime,count,state:context.state};
          console.log(JSON.stringify({capture,cycle,stage:'after',...after}));
          results.push({before,after});
        }
        video.pause(); for(const track of stream?.getTracks()||[])track.stop();
        await context.close();
        return results;
      }, capture);
      console.log(JSON.stringify({capture,result}));
      if (result.some(({before,after})=>after.context-before.context<.4 || after.video-before.video<.4 || after.count<=before.count)) throw new Error('Native audio clock or renderer stopped without userscript code (capture='+capture+')');
    } finally {clearTimeout(watchdog);await page.close();}
  }
} finally { await browser.close(); }
