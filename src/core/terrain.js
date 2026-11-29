import * as THREE from 'three';

const SEA_LEVEL = -1.35;
const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function smooth(t) { return t * t * (3 - 2 * t); }
function hash2(x, z, seed) {
  const v = Math.sin(x * 127.1 + z * 311.7 + seed * .017) * 43758.5453123;
  return v - Math.floor(v);
}
function valueNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, fx), THREE.MathUtils.lerp(c, d, fx), fz) * 2 - 1;
}
function lakeEdge(body, angle) {
  const seed = Number(body.shapeSeed ?? 1);
  const ripple = Math.sin(angle * 3 + seed * .71) * .055 + Math.sin(angle * 5 - seed * .37) * .035 + Math.sin(angle * 9 + seed * .13) * .018;
  return 1 + (Number(body.irregularity ?? .8) * ripple);
}
function pointInPolygon(x,z,points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    const crosses=((a.z>z)!==(b.z>z))&&(x<(b.x-a.x)*(z-a.z)/(b.z-a.z||1e-9)+a.x);
    if(crosses)inside=!inside;
  }
  return inside;
}
function polygonEdgeDistance(x,z,points) {
  let best=Infinity;
  for(let i=0;i<points.length;i++)best=Math.min(best,segmentProjection(x,z,points[i],points[(i+1)%points.length]).distance);
  return best;
}
function segmentProjection(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const l2 = dx * dx + dz * dz || 1;
  const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
  const px = a.x + dx * t, pz = a.z + dz * t;
  return { distance: Math.hypot(x - px, z - pz), t, x: px, z: pz };
}

export class Terrain {
  constructor(scene, config = {}) {
    this.scene = scene;
    this.mapData = config.mapData || null;
    this.size = THREE.MathUtils.clamp(Number(this.mapData?.size || config.mapSize) || 1024, 256, 4096);
    this.half = this.size / 2;
    this.seed = Number(this.mapData?.seed || config.seed) || 1333;
    this.generator = this.mapData?.generator || config.generator || 'continents';
    this.relief = THREE.MathUtils.clamp(Number(this.mapData?.relief ?? config.relief ?? 64) / 100, 0, 1);
    this.elevation = THREE.MathUtils.clamp(Number(this.mapData?.elevation ?? config.elevation ?? 58) / 100, 0, 1);
    this.lakeCount = Math.round(THREE.MathUtils.clamp(Number(this.mapData?.lakeCount ?? config.lakeCount ?? 10), 0, 60));
    this.lakeSize = THREE.MathUtils.clamp(Number(this.mapData?.lakeSize ?? config.lakeSize ?? 100) / 100, .35, 2.5);
    this.riverCount = Math.round(THREE.MathUtils.clamp(Number(this.mapData?.riverCount ?? config.riverCount ?? 2), 0, 12));
    this.resourceDensity = THREE.MathUtils.clamp(Number(config.resourceDensity ?? 100) / 100, .25, 2.5);
    this.forestDensity = THREE.MathUtils.clamp(Number(config.forestDensity ?? 100) / 100, .1, 3);
    this.hills = Array.isArray(this.mapData?.hills) ? this.mapData.hills.map(h => ({ ...h })) : [];
    this.edits = Array.isArray(this.mapData?.edits) ? this.mapData.edits.map(e => ({ ...e })) : [];
    this.waterBodies = Array.isArray(this.mapData?.water) ? this.mapData.water.map((w,i) => ({ irregularity: .85, shapeSeed: this.seed + i + 1, ...w, points: Array.isArray(w.points) ? w.points.map(p=>({x:Number(p.x),z:Number(p.z)})) : undefined })) : [];
    this.rivers = Array.isArray(this.mapData?.rivers) ? this.mapData.rivers.map(r => ({ ...r, points: (r.points || []).map(p => ({ ...p })) })) : [];
    this.landmasses = Array.isArray(this.mapData?.landmasses) ? this.mapData.landmasses.map(m => ({ ...m })) : [];
    this.waterMeshes = [];
    this.oceanMesh = null;
    this.riverMeshes = [];
    this.random = mulberry32(this.seed ^ 0x5f3759df);
    if (!this.hills.length) this.makeHills();
    if (!this.landmasses.length) this.makeLandmasses();
    if (!Array.isArray(this.mapData?.water)) this.makeInitialWater();
    if (!Array.isArray(this.mapData?.rivers)) this.makeInitialRivers();

    const quality = config.clientSettings?.graphicsQuality || 'medium';
    const maxSegments = quality === 'high' ? 520 : quality === 'low' ? 280 : 400;
    this.segments = Math.max(128, Math.min(maxSegments, Math.round(this.size / 7.4)));
    this.geometry = new THREE.PlaneGeometry(this.size, this.size, this.segments, this.segments);
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, this.getHeight(pos.getX(i), -pos.getY(i)));
    this.geometry.rotateX(-Math.PI / 2);
    this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.geometry.attributes.position.count * 3, 3));
    this.updateColors();
    this.geometry.computeVertexNormals();
    // Local tileable 2D surface maps add ground detail without placing image-based 3D objects.
    const textureLoader = new THREE.TextureLoader();
    this.groundTexture = textureLoader.load(new URL('../../assets/textures/grass.png', import.meta.url).href);
    this.groundTexture.wrapS = this.groundTexture.wrapT = THREE.RepeatWrapping;
    this.groundTexture.repeat.set(Math.max(1, this.size / 34), Math.max(1, this.size / 34));
    this.groundTexture.colorSpace = THREE.SRGBColorSpace;
    this.groundTexture.anisotropy = 4;
    this.waterTexture = textureLoader.load(new URL('../../assets/textures/water.png', import.meta.url).href);
    this.waterTexture.wrapS = this.waterTexture.wrapT = THREE.RepeatWrapping;
    this.waterTexture.repeat.set(1, 1);
    this.waterTexture.colorSpace = THREE.SRGBColorSpace;
    this.waterNormalTexture = textureLoader.load(new URL('../../assets/textures/water-normal.png', import.meta.url).href);
    this.waterNormalTexture.wrapS = this.waterNormalTexture.wrapT = THREE.RepeatWrapping;
    this.waterNormalTexture.repeat.set(1, 1);
    this.mesh = new THREE.Mesh(this.geometry, new THREE.MeshStandardMaterial({ map: this.groundTexture, vertexColors: true, roughness: 1, metalness: 0 }));
    this.mesh.receiveShadow = true;
    this.mesh.userData.ground = true;
    this.mesh.name = 'Editable terrain';
    this.scene.add(this.mesh);
    this.makeWaterMeshes();
  }

  makeLandmasses() {
    const s = this.size;
    if (this.generator === 'island') this.landmasses = [{ x: 0, z: 0, rx: s * .455, rz: s * .425, coast: .12 }];
    else if (this.generator === 'archipelago') this.landmasses = [
      { x: -s * .285, z: 0, rx: s * .285, rz: s * .37, coast: .15 },
      { x: s * .285, z: 0, rx: s * .285, rz: s * .37, coast: .15 },
      { x: 0, z: -s * .285, rx: s * .16, rz: s * .19, coast: .12 },
      { x: 0, z: s * .285, rx: s * .16, rz: s * .19, coast: .12 }
    ];
    else if (this.generator === 'continents') this.landmasses = [
      { x: -s * .275, z: 0, rx: s * .34, rz: s * .49, coast: .1 },
      { x: s * .275, z: 0, rx: s * .34, rz: s * .49, coast: .1 }
    ];
    else this.landmasses = [{ x: 0, z: 0, rx: s * .7, rz: s * .7, coast: 0 }];
  }

  onLand(x, z) {
    if (Math.abs(x) >= this.half || Math.abs(z) >= this.half) return false;
    if (!['island', 'archipelago', 'continents'].includes(this.generator)) return true;
    return this.landmasses.some(land => {
      const nx = (x - land.x) / land.rx, nz = (z - land.z) / land.rz;
      const angle = Math.atan2(nz, nx);
      const edgeNoise = valueNoise(x * .012, z * .012, this.seed + 91) * (land.coast || 0);
      return nx * nx + nz * nz < 1 + edgeNoise + .035 * Math.sin(angle * 5 + this.seed);
    });
  }

  makeHills() {
    const rand = mulberry32(this.seed);
    const mountainMode = this.generator === 'mountains';
    const highlandMode = this.generator === 'highlands';
    const count = mountainMode ? 70 : highlandMode ? 52 : this.generator === 'plains' ? 20 : 36;
    for (let i = 0; i < count; i++) {
      const angle = rand() * TAU, distance = this.size * (.05 + rand() * .42);
      const radius = this.size * (mountainMode ? (.018 + rand() * .052) : highlandMode ? (.025 + rand() * .06) : (.018 + rand() * .045));
      const height = (mountainMode ? 19 + rand() * 30 : highlandMode ? 8 + rand() * 18 : this.generator === 'plains' ? 1.5 + rand() * 4 : 4 + rand() * 12) * (.45 + this.elevation) * (.35 + this.relief * .9);
      const x = Math.cos(angle) * distance, z = Math.sin(angle) * distance;
      if (!this.onLand(x, z)) continue;
      this.hills.push({ x, z, radius, height });
    }
  }

  makeInitialWater() {
    const rand = mulberry32(this.seed ^ 0x5f3759df);
    let created = 0, attempts = 0;
    while (created < this.lakeCount && attempts++ < this.lakeCount * 100 + 50) {
      const x = (rand() - .5) * this.size * .88, z = (rand() - .5) * this.size * .88;
      if (!this.onLand(x, z)) continue;
      if (Math.hypot(x + this.size * .31, z) < this.size * .11 || Math.hypot(x - this.size * .31, z) < this.size * .11) continue;
      const rx = this.size * (.0065 + rand() * .014) * this.lakeSize;
      const rz = this.size * (.0055 + rand() * .012) * this.lakeSize;
      if (this.waterBodies.some(w => Math.hypot((x-w.x)/Math.max(rx,w.rx),(z-w.z)/Math.max(rz,w.rz)) < 2.2)) continue;
      this.waterBodies.push({ x, z, rx, rz, level: this.baseHeight(x, z) - 1.65, irregularity: .75 + rand()*.55, shapeSeed: Math.floor(rand()*100000) });
      created++;
    }
  }

  makeInitialRivers() {
    const rand = mulberry32(this.seed ^ 0x27182818);
    const landmasses = this.landmasses.length ? this.landmasses : [{x:0,z:0,rx:this.half*.8,rz:this.half*.8}];
    for (let i=0;i<this.riverCount;i++) {
      const land = landmasses[Math.floor(rand()*landmasses.length)];
      const vertical = land.rz >= land.rx || rand() > .5;
      const points=[];
      const steps=9;
      const lateral=vertical ? land.rx : land.rz;
      const offset=(rand()-.5)*lateral*.48;
      const meander=(rand()-.5)*lateral*.22;
      for(let j=0;j<=steps;j++){
        const t=j/steps;
        let x,z;
        if(vertical){
          x=land.x+offset+Math.sin(t*Math.PI*2+i*.8)*meander;
          z=land.z+THREE.MathUtils.lerp(-land.rz*.76,land.rz*.76,t);
        }else{
          x=land.x+THREE.MathUtils.lerp(-land.rx*.76,land.rx*.76,t);
          z=land.z+offset+Math.sin(t*Math.PI*2+i*.8)*meander;
        }
        if(!this.onLand(x,z)){
          const inward=vertical?{x:land.x+(x-land.x)*.55,z:land.z+(z-land.z)*.92}:{x:land.x+(x-land.x)*.92,z:land.z+(z-land.z)*.55};
          x=inward.x;z=inward.z;
        }
        points.push({x,z,level:this.baseHeight(x,z)-1.15});
      }
      if(points.length>=2)this.rivers.push({points,width:Math.max(4,this.size*.0065),seed:Math.floor(rand()*99999)});
    }
  }

  baseHeight(x, z) {
    const broad=valueNoise(x*.0036,z*.0036,this.seed)*12.5;
    const medium=valueNoise(x*.011,z*.011,this.seed+11)*6.8;
    const fine=valueNoise(x*.034,z*.034,this.seed+29)*2.35;
    const mountain=this.generator==='mountains'?Math.pow(1-Math.abs(valueNoise(x*.009,z*.009,this.seed+47)),1.5)*18:0;
    const plainsScale=this.generator==='plains'?.42:1;
    const elevationScale=.3+this.elevation*1.72;
    let h=(broad+medium*(.55+this.relief*1.15)+fine*(.35+this.relief*1.05)+mountain)*elevationScale*plainsScale;
    if(this.generator==='highlands')h+=Math.abs(valueNoise(x*.007,z*.007,this.seed+63))*12*elevationScale;
    if(this.generator==='mountains')h+=Math.abs(valueNoise(x*.018,z*.018,this.seed+71))*9*elevationScale;
    for(const hill of this.hills){const d=Math.hypot(x-hill.x,z-hill.z);if(d<hill.radius*2.8)h+=hill.height*Math.exp(-(d*d)/(hill.radius*hill.radius*.82));}
    return h;
  }

  lakeAt(x,z) {
    for(const body of this.waterBodies){
      if(Array.isArray(body.points)&&body.points.length>=3){
        if(pointInPolygon(x,z,body.points))return {body,edgeDistance:polygonEdgeDistance(x,z,body.points)};
      }else{
        const nx=(x-body.x)/Math.max(1,body.rx),nz=(z-body.z)/Math.max(1,body.rz),angle=Math.atan2(nz,nx),radius=Math.hypot(nx,nz),edge=lakeEdge(body,angle);
        if(radius<edge)return {body,edgeDistance:Math.max(0,(edge-radius)*Math.min(body.rx,body.rz))};
      }
    }
    return null;
  }

  riverAt(x,z) {
    let best=null,bestDistance=Infinity;
    for(const river of this.rivers){
      const points=river.points||[];
      for(let i=0;i<points.length-1;i++){
        const projection=segmentProjection(x,z,points[i],points[i+1]);
        if(projection.distance<bestDistance&&projection.distance<river.width*.58){
          const a=points[i],b=points[i+1];
          bestDistance=projection.distance;
          best={river,projection,level:THREE.MathUtils.lerp(Number(a.level??-1),Number(b.level??-1),projection.t)};
        }
      }
    }
    return best;
  }

  isWater(x,z) { return !this.onLand(x,z)||!!this.lakeAt(x,z)||!!this.riverAt(x,z); }

  getHeight(x,z) {
    if(!this.onLand(x,z))return SEA_LEVEL-1.1;
    const lake=this.lakeAt(x,z);
    if(lake){
      const shore=Number(lake.body.shoreWidth)||Math.max(4,Math.min(lake.body.rx||10,lake.body.rz||10)*.24);
      const depth=Number(lake.body.depth)||2.1;
      const basin=THREE.MathUtils.smoothstep(lake.edgeDistance,0,shore);
      return lake.body.level-.08-depth*basin;
    }
    const river=this.riverAt(x,z);if(river)return river.level-.62;
    let h=this.baseHeight(x,z);
    for(const edit of this.edits){
      const d=Math.hypot(x-edit.x,z-edit.z);if(d>edit.radius*1.7)continue;
      const influence=Math.exp(-(d*d)/(edit.radius*edit.radius*.55));
      if(edit.mode==='flatten'&&Number.isFinite(edit.target))h=THREE.MathUtils.lerp(h,edit.target,influence);
      else h+=(Number(edit.delta)||0)*influence;
    }
    if(['island','archipelago','continents'].includes(this.generator))h=Math.max(-.2,h);
    return h;
  }

  makeWaterMeshes() {
    for(const mesh of [...this.waterMeshes,...this.riverMeshes]){
      this.scene.remove(mesh);mesh.geometry?.dispose?.();
      if(Array.isArray(mesh.material))mesh.material.forEach(m=>m.dispose?.());else mesh.material?.dispose?.();
    }
    this.waterMeshes=[];this.riverMeshes=[];
    if(this.oceanMesh){this.scene.remove(this.oceanMesh);this.oceanMesh.geometry.dispose();this.oceanMesh.material.dispose();this.oceanMesh=null;}
    if(['island','archipelago','continents'].includes(this.generator)){
      const ocean=new THREE.MeshPhysicalMaterial({color:0x2c657b,roughness:.24,metalness:.08,clearcoat:.8,clearcoatRoughness:.18});
      this.oceanMesh=new THREE.Mesh(new THREE.PlaneGeometry(this.size*1.8,this.size*1.8,1,1),ocean);
      this.oceanMesh.rotation.x=-Math.PI/2;this.oceanMesh.position.y=SEA_LEVEL;this.oceanMesh.receiveShadow=true;this.oceanMesh.name='Open ocean';this.oceanMesh.userData.water=true;this.scene.add(this.oceanMesh);
    }
    const waterMaterial=()=>new THREE.MeshPhysicalMaterial({color:0x6f9cab,map:this.waterTexture,normalMap:this.waterNormalTexture,normalScale:new THREE.Vector2(.12,.12),roughness:.22,metalness:.08,transparent:true,opacity:.96,clearcoat:1,clearcoatRoughness:.1,side:THREE.DoubleSide});
    for(const body of this.waterBodies){
      const level=Number(body.level??-1)+.035;
      const material=waterMaterial();
      let geometry;
      if(Array.isArray(body.points)&&body.points.length>=3){
        const contour=body.points.map(p=>new THREE.Vector2(p.x,p.z));
        const triangles=THREE.ShapeUtils.triangulateShape(contour,[]);
        const vertices=body.points.flatMap(p=>[p.x,level,p.z]);
        const uvs=body.points.flatMap(p=>[p.x/34,p.z/34]);
        geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
        geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
        geometry.setIndex(triangles.flat());
      }else{
        const radial=72,positions=[body.x,level,body.z],uvs=[body.x/34,body.z/34],indices=[];
        for(let i=0;i<radial;i++){
          const a=i/radial*TAU,r=lakeEdge(body,a),px=body.x+Math.cos(a)*body.rx*r,pz=body.z+Math.sin(a)*body.rz*r;
          positions.push(px,level,pz);uvs.push(px/34,pz/34);
        }
        for(let i=0;i<radial;i++)indices.push(0,1+i,1+((i+1)%radial));
        geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);
      }
      geometry.computeVertexNormals();
      const surface=new THREE.Mesh(geometry,material);surface.name='Water body';surface.userData.water=true;surface.receiveShadow=true;this.scene.add(surface);this.waterMeshes.push(surface);
      if(Array.isArray(body.points)&&body.points.length>=3){
        const linePoints=body.points.map(p=>new THREE.Vector3(p.x,level-.025,p.z));
        const shoreGeometry=new THREE.BufferGeometry().setFromPoints([...linePoints,linePoints[0]]);
        const shore=new THREE.Line(shoreGeometry,new THREE.LineBasicMaterial({color:0xb6a47d,transparent:true,opacity:.75}));shore.name='Water shoreline';this.scene.add(shore);this.waterMeshes.push(shore);
      }else{
        const radial=72,shorePos=[],shoreIdx=[];
        for(let i=0;i<radial;i++){
          const a=i/radial*TAU,r=lakeEdge(body,a);
          shorePos.push(body.x+Math.cos(a)*body.rx*r,body.level+.01,body.z+Math.sin(a)*body.rz*r);
          shorePos.push(body.x+Math.cos(a)*body.rx*r*1.17,body.level+.025,body.z+Math.sin(a)*body.rz*r*1.17);
        }
        for(let i=0;i<radial;i++){const k=i*2,n=((i+1)%radial)*2;shoreIdx.push(k,k+1,n+1,k,n+1,n);}
        const shoreGeo=new THREE.BufferGeometry();shoreGeo.setAttribute('position',new THREE.Float32BufferAttribute(shorePos,3));shoreGeo.setIndex(shoreIdx);shoreGeo.computeVertexNormals();
        const shore=new THREE.Mesh(shoreGeo,new THREE.MeshStandardMaterial({color:0xb5a47a,roughness:1,side:THREE.DoubleSide}));shore.name='Lake shore';shore.receiveShadow=true;this.scene.add(shore);this.waterMeshes.push(shore);
      }
    }
    for(const river of this.rivers){
      const points=river.points||[];if(points.length<2)continue;
      const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p.x,Number(p.level??-1),p.z)),false,'centripetal');
      const steps=Math.max(24,points.length*12),verts=[],uv=[],idx=[];
      for(let i=0;i<=steps;i++){
        const t=i/steps,p=curve.getPoint(t),tangent=curve.getTangent(t).normalize();
        const width=river.width*(.83+.17*Math.sin(t*Math.PI));
        const nx=-tangent.z,nz=tangent.x;
        const bankLevel=p.y+.035;
        verts.push(p.x+nx*width*.5,bankLevel,p.z+nz*width*.5,p.x-nx*width*.5,bankLevel,p.z-nz*width*.5);
        uv.push(0,t*4,1,t*4);
        if(i<steps){const k=i*2;idx.push(k,k+1,k+3,k,k+3,k+2);}
      }
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
      const mesh=new THREE.Mesh(geo,waterMaterial());mesh.name='River surface';mesh.userData.water=true;mesh.receiveShadow=true;this.scene.add(mesh);this.riverMeshes.push(mesh);
    }
  }

  refreshGeometry(){
    const pos=this.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setY(i,this.getHeight(pos.getX(i),pos.getZ(i)));
    pos.needsUpdate=true;this.updateColors();this.geometry.computeVertexNormals();this.geometry.computeBoundingSphere();
    this.makeWaterMeshes();
  }

  updateColors(){
    const pos=this.geometry.attributes.position,colors=this.geometry.attributes.color;
    const low=new THREE.Color(0x5e714b),meadow=new THREE.Color(0x899762),high=new THREE.Color(0x77786b),rock=new THREE.Color(0xa8a18c),snow=new THREE.Color(0xd2d0c4);
    for(let i=0;i<pos.count;i++){
      const h=pos.getY(i);let c;
      if(h<-1)c=new THREE.Color(0x597a79);
      else if(h<2)c=low.clone().lerp(meadow,THREE.MathUtils.clamp((h+.8)/2.8,0,1));
      else c=meadow.clone().lerp(high,THREE.MathUtils.clamp((h-2)/20,0,1));
      if(h>14)c.lerp(rock,THREE.MathUtils.clamp((h-14)/24,0,.85));
      if(h>36)c.lerp(snow,THREE.MathUtils.clamp((h-36)/32,0,.8));
      colors.setXYZ(i,c.r,c.g,c.b);
    }
    colors.needsUpdate=true;
  }

  sculpt(x,z,mode='raise',radius=12,strength=.9,targetHeight=null){
    if(mode==='flatten'){
      const target=Number.isFinite(targetHeight)?targetHeight:this.getHeight(x,z);
      this.edits.push({x,z,radius,delta:0,mode:'flatten',target});
    } else if(mode==='smooth') {
      const center=this.getHeight(x,z);let sum=0,count=0;
      for(let i=0;i<16;i++){const a=i/16*TAU,r=radius*.62;sum+=this.getHeight(x+Math.cos(a)*r,z+Math.sin(a)*r);count++;}
      const average=sum/count,delta=THREE.MathUtils.clamp((average-center)*Math.min(1,Math.abs(strength)*.8),-3,3);
      this.edits.push({x,z,radius,delta,mode:'smooth'});
    } else {
      const delta=mode==='lower'?-Math.abs(strength):Math.abs(strength);
      this.edits.push({x,z,radius,delta,mode:'sculpt'});
    }
    this.refreshGeometry();
  }

  addWater(x,z,radius=12){
    return this.addWaterStroke([{x,z}],radius);
  }

  addWaterStroke(points,width=24){
    if(!Array.isArray(points)||!points.length||this.waterBodies.length>=100)return false;
    const clean=[];
    for(const point of points){
      const x=THREE.MathUtils.clamp(Number(point.x),-this.half+5,this.half-5),z=THREE.MathUtils.clamp(Number(point.z),-this.half+5,this.half-5);
      if(!Number.isFinite(x)||!Number.isFinite(z)||!this.onLand(x,z))continue;
      if(!clean.length||Math.hypot(x-clean.at(-1).x,z-clean.at(-1).z)>2)clean.push({x,z});
    }
    if(!clean.length)return false;
    let sampled=clean;
    if(clean.length>=2){
      const curve=new THREE.CatmullRomCurve3(clean.map(p=>new THREE.Vector3(p.x,0,p.z)),false,'centripetal');
      const steps=Math.min(120,Math.max(12,clean.length*7));
      sampled=curve.getPoints(steps).map(p=>({x:p.x,z:p.z}));
    }
    const halfWidth=THREE.MathUtils.clamp(Number(width)||20,5,95)*.5;
    let polygon;
    if(sampled.length===1){
      polygon=Array.from({length:40},(_,i)=>({x:sampled[0].x+Math.cos(i/40*TAU)*halfWidth,z:sampled[0].z+Math.sin(i/40*TAU)*halfWidth}));
    }else{
      const left=[],right=[];
      for(let i=0;i<sampled.length;i++){
        const prev=sampled[Math.max(0,i-1)],next=sampled[Math.min(sampled.length-1,i+1)];
        let dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1;const nx=-dz/len,nz=dx/len;
        left.push({x:sampled[i].x+nx*halfWidth,z:sampled[i].z+nz*halfWidth});
        right.push({x:sampled[i].x-nx*halfWidth,z:sampled[i].z-nz*halfWidth});
      }
      polygon=[...left,...right.reverse()];
    }
    // Keep only outlines that are safely inside the map and have enough land support.
    if(polygon.some(p=>Math.abs(p.x)>=this.half-2||Math.abs(p.z)>=this.half-2))return false;
    const center=sampled[Math.floor(sampled.length/2)];
    const xMin=Math.min(...polygon.map(p=>p.x)),xMax=Math.max(...polygon.map(p=>p.x));
    const zMin=Math.min(...polygon.map(p=>p.z)),zMax=Math.max(...polygon.map(p=>p.z));
    const level=this.baseHeight(center.x,center.z)-.85;
    this.waterBodies.push({x:center.x,z:center.z,rx:(xMax-xMin)/2,rz:(zMax-zMin)/2,points:polygon,level,depth:2.0,shoreWidth:Math.max(4,halfWidth*.45),irregularity:.9,shapeSeed:Math.floor(this.random()*100000)});
    this.refreshGeometry();return true;
  }

  addRiver(points,width=8){
    if(!Array.isArray(points)||points.length<2||this.rivers.length>=32)return false;
    const clean=[];
    for(const p of points){
      const x=THREE.MathUtils.clamp(Number(p.x),-this.half+3,this.half-3),z=THREE.MathUtils.clamp(Number(p.z),-this.half+3,this.half-3);
      if(!Number.isFinite(x)||!Number.isFinite(z))continue;
      if(!clean.length||Math.hypot(x-clean[clean.length-1].x,z-clean[clean.length-1].z)>2.5)clean.push({x,z,level:this.baseHeight(x,z)-1.1});
    }
    if(clean.length<2)return false;
    this.rivers.push({points:clean,width:THREE.MathUtils.clamp(Number(width)||8,3,48),seed:Math.floor(this.random()*100000)});
    this.refreshGeometry();return true;
  }

  removeWater(x,z){
    let best={kind:'lake',index:-1,distance:Infinity};
    this.waterBodies.forEach((body,i)=>{
      const d=Array.isArray(body.points)&&body.points.length>=3
        ? (pointInPolygon(x,z,body.points)?0:polygonEdgeDistance(x,z,body.points)/Math.max(3,body.shoreWidth||8))
        : Math.hypot((x-body.x)/Math.max(1,body.rx),(z-body.z)/Math.max(1,body.rz));
      if(d<best.distance)best={kind:'lake',index:i,distance:d};
    });
    this.rivers.forEach((river,i)=>{for(let j=0;j<(river.points||[]).length-1;j++){const d=segmentProjection(x,z,river.points[j],river.points[j+1]).distance/Math.max(1,river.width*.5);if(d<best.distance)best={kind:'river',index:i,distance:d};}});
    if(best.index<0||best.distance>1.3)return false;
    if(best.kind==='lake')this.waterBodies.splice(best.index,1);else this.rivers.splice(best.index,1);
    this.refreshGeometry();return true;
  }

  isWalkable(x,z){return Math.abs(x)<this.half-4&&Math.abs(z)<this.half-4&&!this.isWater(x,z);}
  nearestWalkable(x,z){
    if(this.isWalkable(x,z))return{x,z};
    const maxRadius=Math.min(this.size*.48,420);
    for(let r=3;r<=maxRadius;r+=4){const samples=Math.max(24,Math.round(r*.75));for(let a=0;a<samples;a++){const angle=a/samples*TAU,px=THREE.MathUtils.clamp(x+Math.cos(angle)*r,-this.half+8,this.half-8),pz=THREE.MathUtils.clamp(z+Math.sin(angle)*r,-this.half+8,this.half-8);if(this.isWalkable(px,pz))return{x:px,z:pz};}}
    return{x:THREE.MathUtils.clamp(x,-this.half+8,this.half-8),z:THREE.MathUtils.clamp(z,-this.half+8,this.half-8)};
  }

  getFootprintStats(x,z,halfExtent,rotation=0,samples=4){
    const cosine=Math.cos(rotation),sine=Math.sin(rotation);let minHeight=Infinity,maxHeight=-Infinity,blocked=false;const count=Math.max(2,Math.floor(samples));
    for(let iz=0;iz<=count;iz++)for(let ix=0;ix<=count;ix++){
      const localX=((ix/count)*2-1)*halfExtent*.9,localZ=((iz/count)*2-1)*halfExtent*.9;
      const px=x+localX*cosine-localZ*sine,pz=z+localX*sine+localZ*cosine;
      if(!this.isWalkable(px,pz))blocked=true;const h=this.getHeight(px,pz);minHeight=Math.min(minHeight,h);maxHeight=Math.max(maxHeight,h);
    }
    return{minHeight,maxHeight,heightRange:maxHeight-minHeight,blocked};
  }

  exportData(){
    return{title:'Heroism 1333 custom map',version:3,size:this.size,seed:this.seed,generator:this.generator,relief:this.relief*100,elevation:this.elevation*100,lakeCount:this.waterBodies.length,lakeSize:this.lakeSize*100,riverCount:this.rivers.length,landmasses:this.landmasses.map(m=>({...m})),water:this.waterBodies.map(w=>({...w,points:Array.isArray(w.points)?w.points.map(p=>({...p})):undefined})),rivers:this.rivers.map(r=>({...r,points:r.points.map(p=>({...p}))})),hills:this.hills.map(h=>({...h})),edits:this.edits.map(e=>({...e}))};
  }

  dispose(){
    this.scene.remove(this.mesh);this.geometry.dispose();this.mesh.material.dispose();
    for(const mesh of [...this.waterMeshes,...this.riverMeshes]){this.scene.remove(mesh);mesh.geometry?.dispose?.();mesh.material?.dispose?.();}
    if(this.oceanMesh){this.scene.remove(this.oceanMesh);this.oceanMesh.geometry.dispose();this.oceanMesh.material.dispose();}
    this.groundTexture?.dispose?.();this.waterTexture?.dispose?.();this.waterNormalTexture?.dispose?.();
  }
}
