// Generate the original tileable waterfall map as raw RGBA.
// Rebuild: node tools/bake-waterfall-v10.mjs | python -c "from PIL import Image; import sys; Image.frombytes('RGBA',(512,1024),sys.stdin.buffer.read()).save('assets/pbr/waterfall-v10.png',optimize=True)"
import {waterfallTexel} from '../src/nature-motion.js';
const w=512,h=1024,rgba=Buffer.alloc(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)rgba.set(waterfallTexel(x/w,y/h),(y*w+x)*4);
process.stdout.write(rgba);
