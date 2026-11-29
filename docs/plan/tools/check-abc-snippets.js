// Planning aid: parse ```abc blocks of a Markdown file with abcjs and report warnings + bar-duration mismatches.
// Usage: node check-abc-snippets.js <path/to/abcjs-basic.js> <file.md>
const fs=require('fs');
global.window=global; global.document={createElement:()=>({style:{},appendChild(){},setAttribute(){}}),createElementNS:()=>({style:{},appendChild(){},setAttribute(){}}),getElementById:()=>null,querySelector:()=>null};
global.navigator={userAgent:'node'};
const src=fs.readFileSync(process.argv[2],'utf8');
global.window=global;const mod={exports:{}};new Function('module','exports','window','self',src)(mod,mod.exports,global,global);
const A=mod.exports.parseOnly?mod.exports:(mod.exports.default||global.ABCJS);
const md=fs.readFileSync(process.argv[3],'utf8');
const blocks=[...md.replace(/\r/g,'').matchAll(/```abc\n([\s\S]*?)```/g)].map(m=>m[1]);
blocks.forEach((b,i)=>{
  const tunes=A.parseOnly(b);
  tunes.forEach((t,j)=>{
    const w=(t.warnings||[]).map(x=>x.replace(/<[^>]*>/g,''));
    // bar durations
    const bad=[];
    const meter=t.getMeterFraction?t.getMeterFraction():null;
    const full=meter?meter.num/meter.den:null;
    (t.lines||[]).forEach(l=>(l.staff||[]).forEach((st,si)=>{
      let dur=0,bar=1;
      (st.voices||[]).forEach((v,vi)=>{dur=0;bar=1;v.forEach(e=>{
        if(e.el_type==='note'){let d=e.duration; if(e.rest&&e.rest.type==='spacer'){} dur+=d;}
        if(e.el_type==='bar'){ if(dur>0&&Math.abs(dur-full)>1e-6) bad.push(`line staff${si} v${vi} bar${bar} dur=${dur} exp=${full}`); if(dur>0)bar++; dur=0;}
      });
      if(dur>0&&Math.abs(dur-full)>1e-6)bad.push(`line staff${si} v${vi} bar${bar}(last) dur=${dur}`);});
    }));
    console.log(`block ${i} tune ${j} "${(t.metaText||{}).title}" warnings=${JSON.stringify(w)} bars=${JSON.stringify(bad)}`);
  });
});
